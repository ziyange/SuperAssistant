/* eslint-disable no-unused-vars -- private owner callbacks describe the authorization boundary. */
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import { createH1ReviewedProposal, createProposalVersion } from '@super-assistant/domain';
import { SqliteDecisionRepository, SqliteOutboxRepository, SqliteProposalRepository, SqliteResourceLeaseRepository } from '@super-assistant/persistence';
import type { AppServerExecutionClient, AppServerTransport, UserInputView } from '@super-assistant/codex-adapter';
import { findLocalWorkspace, requireLocalTaskAuthority } from './local-workspace.js';
import { CodexAttemptRecovery } from './codex-attempt-recovery.js';
import { OutboxDispatcher, type ResumeOutboxMessage } from './outbox-dispatcher.js';

type Client = Pick<AppServerExecutionClient<AppServerTransport>, 'bindUserInput' | 'pendingUserInput' | 'activeContext' | 'answerUserInput' | 'status'>
  & Partial<Pick<AppServerExecutionClient<AppServerTransport>, 'interrupt'>>;
type Owner = Readonly<{ attemptId: string; claim: string; runtime: Readonly<{ executable: string; binaryHash: string; version: string; principalHash: string }>;
  client: Client; verify: () => Promise<boolean>; stopOwned?: () => Promise<'TERMINATED_UNVERIFIED' | 'UNKNOWN'> }>;
type ConnectedOwner = Owner & Readonly<{ origin: string }>;
export type RunningCancellationStatus = 'DISMISSED' | 'UNAVAILABLE' | 'RECONCILING';
type Binding = { decision_id: string; attempt_id: string; session_hash: string; request_hash: string; payload_hash: string; authority_hash: string };
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const unavailable = () => Error('DECISION_RESUME_UNAVAILABLE');
export type DecisionInputReview = Readonly<{ header: string; question: string; options: UserInputView['options']; requestBinding: readonly string[] }>;
export interface DecisionResumePort {
  review(decisionId: string): DecisionInputReview | null;
  deliver(decisionId: string): Promise<void>;
}

/** Ephemeral exact-child ownership only. Decision/Outbox/Attempt retain all durable state. */
export class LocalDecisionResume implements DecisionResumePort {
  private readonly owners = new Map<string, ConnectedOwner>();
  private readonly deliveries = new Map<string, Promise<void>>();
  private readonly cancellations = new Map<string, Promise<RunningCancellationStatus>>();
  constructor(private readonly db: Database.Database, private readonly changed: (id: string) => void = () => {},
    private readonly clock: () => string = () => new Date().toISOString()) {}

  connect(input: Owner): void {
    if (this.owners.has(input.attemptId) || typeof input.verify !== 'function') throw unavailable();
    const candidate = Object.freeze({ ...input, runtime: Object.freeze({ ...input.runtime }) });
    const connected = this.db.transaction(() => {
      try {
      const row = this.db.prepare(`SELECT a.state,o.state AS outbox_state,o.claim_token FROM execution_attempts a
        JOIN outbox o ON o.attempt_id=a.attempt_id AND o.message_id='outbox:'||a.attempt_id AND o.message_type='start'
        WHERE a.attempt_id=?`).get(candidate.attemptId) as { state: string; outbox_state: string; claim_token: string | null } | undefined;
      if (!row || row.state !== 'DISPATCH_PENDING' || row.outbox_state !== 'DISPATCHING' || row.claim_token !== candidate.claim
        || !['NEW', 'READY'].includes(candidate.client.status())) throw unavailable();
      this.authority(candidate, false); return this.originalIdentity(candidate);
      } catch { return null; }
    }).immediate();
    if (!connected) throw unavailable();
    const owner = Object.freeze({ ...candidate, origin: connected });
    owner.client.bindUserInput(value => this.capture(owner, value), () => {
      new CodexAttemptRecovery(this.db).markUnknown(owner.runtime, { attemptId: owner.attemptId, claim: owner.claim });
      this.notifyAttempt(owner.attemptId);
    });
    this.owners.set(owner.attemptId, owner);
  }

  private notify(id: string): void { try { this.changed(id); } catch { /* A lost hint never changes durable state. */ } }
  private originalIdentity(owner: Owner): string {
    const row = this.db.prepare(`SELECT a.attempt_id,a.request_id,a.idempotency_key,a.work_item_id,w.task_id,w.agent_id,w.function_id,
      t.workspace_id,t.project_id,t.proposal_version_id,t.authorization_grant_id,g.actor_id,g.proposal_digest,g.actions_json,g.issued_at,g.expires_at
      FROM execution_attempts a JOIN work_items w USING(work_item_id) JOIN tasks t USING(task_id)
      JOIN authorization_grants g ON g.grant_id=t.authorization_grant_id WHERE a.attempt_id=?`).get(owner.attemptId);
    const leases = this.db.prepare("SELECT lease_id,resource_key,attempt_id,fencing_token FROM resource_leases WHERE attempt_id=? AND state<>'RELEASED'").all(owner.attemptId);
    if (!row || leases.length !== 1) throw unavailable();
    // A deny-only origin fingerprint, never a substitute for current SQLite authority.
    // Renewal windows, start ACK and protocol sequence are intentionally excluded.
    return hash([row, leases[0]]);
  }
  /** Native consent stops only the original registered owner; no stop report settles execution. */
  requestCancellation(taskId: string, confirmInMain: () => Promise<boolean>): Promise<RunningCancellationStatus> {
    const pending = this.cancellations.get(taskId); if (pending) return pending;
    const run = this.cancelRunning(taskId, confirmInMain).finally(() => this.cancellations.delete(taskId));
    this.cancellations.set(taskId, run); return run;
  }
  private cancellationAuthority(taskId: string): { owner: Owner; digest: string; taskId: string; workItemId: string; workspaceId: string; projectId: string } | null {
    return this.db.transaction(() => {
      try {
        // Ambiguous Task/Attempt selection must never choose the first process.
        const rows = this.db.prepare(`SELECT a.attempt_id FROM execution_attempts a JOIN work_items w USING(work_item_id) WHERE w.task_id=?`).all(taskId) as { attempt_id: string }[];
        if (rows.length !== 1 || this.db.prepare('SELECT count(*) FROM work_items WHERE task_id=?').pluck().get(taskId) !== 1) return null;
        const owner = this.owners.get(rows[0]!.attempt_id);
        if (!owner?.stopOwned || typeof owner.client.interrupt !== 'function') return null;
        const current = this.authority(owner);
        if (this.originalIdentity(owner) !== owner.origin || this.db.prepare(`SELECT 1 FROM protected_execution_bindings b
          WHERE b.request_id=(SELECT request_id FROM execution_attempts WHERE attempt_id=?)
          OR b.lease_id IN (SELECT lease_id FROM resource_leases WHERE attempt_id=?) LIMIT 1`).get(owner.attemptId, owner.attemptId)) return null;
        return current.taskId === taskId ? { owner, ...current } : null;
      } catch { return null; }
    }).immediate();
  }
  private async cancelRunning(taskId: string, confirmInMain: () => Promise<boolean>): Promise<RunningCancellationStatus> {
    try {
      const before = this.cancellationAuthority(taskId); if (!before) return 'UNAVAILABLE';
      if (await confirmInMain() !== true) return 'DISMISSED';
      if (await before.owner.verify() !== true) return 'UNAVAILABLE';
      const saved = this.db.transaction(() => {
        const current = this.cancellationAuthority(taskId);
        if (!current || current.owner !== before.owner || current.digest !== before.digest) return false;
        try { return this.db.transaction(() => {
          if (!new CodexAttemptRecovery(this.db).markUnknown(current.owner.runtime, { attemptId: current.owner.attemptId, claim: current.owner.claim })) throw unavailable();
          const row = this.db.prepare('SELECT last_sequence FROM execution_attempts WHERE attempt_id=?').get(current.owner.attemptId) as { last_sequence: number };
          if (!Number.isSafeInteger(row.last_sequence) || row.last_sequence >= Number.MAX_SAFE_INTEGER) throw unavailable();
          this.db.prepare('UPDATE execution_attempts SET last_sequence=last_sequence+1 WHERE attempt_id=?').run(current.owner.attemptId);
          this.db.prepare('INSERT INTO activity_history VALUES (?,?,?,?,?,?,?,?)').run('cancel-request:' + current.owner.attemptId,
            current.workspaceId, current.projectId, taskId, current.owner.attemptId, row.last_sequence + 1, 'LOCAL_OWNER_CANCEL_REQUESTED', this.clock());
          return true;
        })(); } catch { return false; }
      }).immediate();
      if (!saved) return 'UNAVAILABLE';
      try { this.notifyAttempt(before.owner.attemptId); } catch { /* A lost UI hint cannot suppress committed stop intent. */ }
      try { await before.owner.client.interrupt!(); } catch { /* Still stop the original owner after an uncertain interrupt. */ }
      try { await before.owner.stopOwned!(); } catch { /* No termination evidence: UNKNOWN and Lease remain. */ }
      return 'RECONCILING';
    } catch { return 'UNAVAILABLE'; }
  }
  private notifyAttempt(attemptId: string): void {
    for (const row of this.db.prepare('SELECT decision_id FROM decision_request_bindings WHERE attempt_id=?').all(attemptId) as { decision_id: string }[]) this.notify(row.decision_id);
  }
  private binding(id: string): Binding | undefined {
    return this.db.prepare('SELECT decision_id,attempt_id,session_hash,request_hash,payload_hash,authority_hash FROM decision_request_bindings WHERE decision_id=?').get(id) as Binding | undefined;
  }
  private authority(owner: Owner, started = true, observeLease = true): { digest: string; taskId: string; workItemId: string; workspaceId: string; projectId: string } {
    if (started) {
      const original = this.owners.get(owner.attemptId);
      if (!original || original !== owner || this.originalIdentity(owner) !== original.origin) throw unavailable();
    }
    const workspace = findLocalWorkspace(this.db);
    const a = this.db.prepare(`SELECT a.*,w.task_id,w.agent_id,w.function_id,t.workspace_id,t.project_id,t.proposal_version_id,t.authorization_grant_id,t.state AS task_state
      FROM execution_attempts a JOIN work_items w USING(work_item_id) JOIN tasks t USING(task_id) WHERE a.attempt_id=?`).get(owner.attemptId) as Record<string, unknown> | undefined;
    if (!a || !workspace || a.workspace_id !== workspace || !['QUEUED', 'RUNNING'].includes(String(a.task_state))
      || !(started ? ['RUNNING', 'WAITING_USER', 'WAITING_INPUT'] : ['DISPATCH_PENDING']).includes(String(a.state))) throw unavailable();
    if (requireLocalTaskAuthority(this.db, workspace, String(a.task_id), 'DECISION_RESUME_UNAVAILABLE').source_kind !== 'LEGACY') throw unavailable();
    const p = new SqliteProposalRepository(this.db).get(String(a.proposal_version_id));
    if (!p?.fullReview || p.agentVersion !== owner.runtime.version || p.agentId !== a.agent_id || p.functionId !== a.function_id) throw unavailable();
    const { digest, ...fields } = p;
    if (createProposalVersion(fields).digest !== digest || createH1ReviewedProposal(p.proposalVersionId, p.fullReview).digest !== digest) throw unavailable();
    const work = p.fullReview.workItems.find(item => item.id === a.work_item_id);
    if (!work || work.projectId !== a.project_id || work.agentId !== a.agent_id || work.functionId !== a.function_id) throw unavailable();
    const grant = this.db.prepare('SELECT * FROM authorization_grants WHERE grant_id=?').get(a.authorization_grant_id) as Record<string, unknown> | undefined;
    const project = this.db.prepare('SELECT status,snapshot_version FROM projects WHERE project_id=? AND workspace_id=?').get(a.project_id, workspace) as { status: string; snapshot_version: number } | undefined;
    const agent = this.db.prepare('SELECT workspace_id,agent_version,connection,availability FROM agents WHERE agent_id=?').get(a.agent_id) as Record<string, unknown> | undefined;
    const fn = this.db.prepare('SELECT agent_id,function_version,lifecycle FROM functions WHERE function_id=?').get(a.function_id) as Record<string, unknown> | undefined;
    const registration = this.db.prepare('SELECT executable_path,observed_version FROM local_codex_registrations WHERE agent_id=? AND workspace_id=?').get(a.agent_id, workspace) as Record<string, unknown> | undefined;
    const now = this.clock(), time = Date.parse(now);
    const instant = (value: unknown): number | null => {
      if (typeof value !== 'string') return null;
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) && new Date(parsed).toISOString() === value ? parsed : null;
    };
    const issued = instant(grant?.issued_at), expires = instant(grant?.expires_at);
    if (!grant || grant.status !== 'CONSUMED' || grant.actor_id !== 'local-owner' || grant.proposal_version_id !== p.proposalVersionId || grant.proposal_digest !== digest
      || grant.expires_at !== p.expiresAt || JSON.stringify(p.actions) !== JSON.stringify(JSON.parse(String(grant.actions_json)))
      || (observeLease && (!Number.isFinite(time) || new Date(time).toISOString() !== now
        || issued === null || expires === null || time < issued || time >= expires))
      || !project || project.status !== 'ACTIVE' || String(project.snapshot_version) !== p.projectSnapshotVersion
      || !agent || agent.workspace_id !== workspace || agent.agent_version !== p.agentVersion || agent.connection !== 'CONNECTED' || agent.availability !== 'AVAILABLE'
      || !fn || fn.agent_id !== a.agent_id || fn.function_version !== p.functionVersion || fn.lifecycle !== 'ACTIVE'
      || registration?.executable_path !== owner.runtime.executable || registration.observed_version !== owner.runtime.version) throw unavailable();
    const leases = this.db.prepare("SELECT lease_id,resource_key,attempt_id,fencing_token,state,renewed_at,expires_at FROM resource_leases WHERE resource_key IN (?,?) AND state<>'RELEASED'")
      .all('project:' + String(a.project_id), 'worktree:' + String(a.project_id)) as Array<Record<string, unknown>>;
    const lease = leases[0];
    if (leases.length !== 1 || !lease || lease.state !== 'ACTIVE' || lease.attempt_id !== owner.attemptId || lease.resource_key !== 'project:' + String(a.project_id)
      || (observeLease && !new SqliteResourceLeaseRepository(this.db, () => now).canWrite({ leaseId: String(lease.lease_id), attemptId: owner.attemptId, fencingToken: Number(lease.fencing_token) }))) throw unavailable();
    let receipt: Record<string, unknown> | undefined;
    if (started) {
      receipt = this.db.prepare('SELECT * FROM codex_start_receipts WHERE attempt_id=?').get(owner.attemptId) as Record<string, unknown> | undefined;
      const context = owner.client.activeContext();
      if (!receipt || !context || receipt.proposal_digest !== digest || receipt.executable_path !== owner.runtime.executable
        || receipt.binary_hash !== owner.runtime.binaryHash || receipt.principal_hash !== owner.runtime.principalHash
        || receipt.claim_hash !== createHash('sha256').update('codex-start-claim-v1:' + owner.attemptId + ':' + owner.claim).digest('hex')
        || receipt.thread_id !== context.threadId || receipt.turn_id !== context.turnId || receipt.worktree_path !== context.cwd
        || context.version !== owner.runtime.version || context.principalHash !== owner.runtime.principalHash
        || !this.db.prepare("SELECT 1 FROM outbox WHERE message_id=? AND attempt_id=? AND message_type='start' AND state='ACKNOWLEDGED' AND claim_token IS NULL AND request_id=? AND idempotency_key=?")
          .get('outbox:' + owner.attemptId, owner.attemptId, a.request_id, a.idempotency_key)) throw unavailable();
    }
    if (this.db.prepare('SELECT 1 FROM fixture_attempt_correlations WHERE attempt_id=?').get(owner.attemptId)) throw unavailable();
    return { digest: hash([a.attempt_id, a.request_id, a.idempotency_key, a.last_sequence, a.work_item_id, a.task_id, a.workspace_id, a.project_id,
      a.authorization_grant_id, p, grant, project, agent, fn, registration,
      [lease.lease_id, lease.resource_key, lease.attempt_id, lease.fencing_token, lease.state], receipt]),
      taskId: String(a.task_id), workItemId: String(a.work_item_id), workspaceId: workspace, projectId: String(a.project_id) };
  }
  private capture(owner: Owner, input: UserInputView): boolean {
    try {
      const id = 'decision-' + hash([input.sessionHash, input.requestHash]);
      const captured = this.db.transaction(() => {
        let authority: ReturnType<LocalDecisionResume['authority']>;
        try {
        if (this.owners.get(owner.attemptId) !== owner || owner.client.pendingUserInput() !== input) throw unavailable();
        authority = this.authority(owner);
        } catch { return false; }
        try { return this.db.transaction(() => {
        if (this.db.prepare("SELECT 1 FROM decisions WHERE work_item_id=? AND status='OPEN'").get(authority.workItemId)) throw unavailable();
        new SqliteDecisionRepository(this.db).create({ decisionId: id, workspaceId: authority.workspaceId, projectId: authority.projectId,
          taskId: authority.taskId, workItemId: authority.workItemId, question: 'App Server 请求答复；请打开原生窗口审阅完整问题。', level: 'L3',
          fingerprint: 'input:' + input.sessionHash + ':' + input.requestHash, status: 'OPEN', createdAt: this.clock() });
        this.db.prepare('INSERT INTO decision_request_bindings VALUES (?,?,?,?,?,?,?)').run(id, owner.attemptId, input.sessionHash, input.requestHash, input.payloadHash, authority.digest, this.clock());
        if (this.db.prepare("UPDATE execution_attempts SET state='WAITING_USER' WHERE attempt_id=? AND state='RUNNING'").run(owner.attemptId).changes !== 1) throw unavailable();
        return true;
        })(); } catch { return false; }
      }).immediate();
      if (!captured) return false;
      this.notify(id); return true;
    } catch { return false; }
  }
  private live(binding: Binding, observeLease = true): { owner: Owner; input: UserInputView } {
    const owner = this.owners.get(binding.attempt_id), input = owner?.client.pendingUserInput();
    if (!owner || !input || input.sessionHash !== binding.session_hash || input.requestHash !== binding.request_hash || input.payloadHash !== binding.payload_hash
      || this.authority(owner, true, observeLease).digest !== binding.authority_hash) throw unavailable();
    return { owner, input };
  }
  private checkedLive(binding: Binding): { owner: Owner; input: UserInputView } | null {
    // Inside the existing resolution transaction, its own Lease validator must
    // observe/commit time after the pure reviewed-identity callback. Outside it,
    // catch rejection inside this transaction so observed expiry cannot roll back.
    const observeLease = !this.db.inTransaction;
    return this.db.transaction(() => {
      try { return this.live(binding, observeLease); } catch { return null; }
    }).immediate();
  }
  review(id: string): DecisionInputReview | null {
    const binding = this.binding(id); if (!binding) return null;
    const current = this.checkedLive(binding); if (!current) return null;
    return Object.freeze({ header: current.input.header, question: current.input.question, options: current.input.options,
      requestBinding: Object.freeze([binding.session_hash, binding.request_hash, binding.payload_hash, binding.authority_hash]) });
  }
  deliver(id: string): Promise<void> {
    const pending = this.deliveries.get(id); if (pending) return pending;
    const run = this.send(id).finally(() => this.deliveries.delete(id)); this.deliveries.set(id, run); return run;
  }
  private async send(id: string): Promise<void> {
    const binding = this.binding(id); if (!binding) return;
    if (this.db.prepare(`SELECT 1 FROM outbox o JOIN decisions d ON d.decision_id=? AND d.status='RESOLVED'
      WHERE o.message_id='resume:'||d.decision_id AND o.attempt_id=? AND o.message_type='resume' AND o.state='ACKNOWLEDGED'`).get(id, binding.attempt_id)) return;
    const current = this.checkedLive(binding); if (!current) throw unavailable();
    const { owner, input } = current;
    const outbox = new SqliteOutboxRepository(this.db, this.clock);
    let message: ResumeOutboxMessage | null = null;
    const dispatcher = new OutboxDispatcher({
      claimNext: () => { message = outbox.claimResume(id, binding.attempt_id); if (message) this.notify(id); return message; },
      authorizeResume: value => outbox.authorizeResume(value),
      acknowledge: (key, claim) => { const result = outbox.acknowledge(key, claim); this.notify(id); return result; },
      markUncertain: (key, claim) => { const result = outbox.markUncertain(key, claim); this.notify(id); return result; }
    }, {
      start: async () => { throw unavailable(); },
      resume: async command => {
        await owner.client.answerUserInput(input.requestHash, input.payloadHash, command.option, () => {
          try { return this.checkedLive(binding)?.owner === owner && !!message && outbox.authorizeResume(message)?.option === command.option; }
          catch { return false; }
        });
        // The request-close notification is not execution evidence. Fence the
        // original claim again, then acknowledge only its answer delivery.
        if (!message || !outbox.authorizeResume(message) || this.authority(owner).digest !== binding.authority_hash) throw unavailable();
      }
    }, async () => await owner.verify() === true && this.checkedLive(binding)?.owner === owner);
    await dispatcher.dispatchOne();
  }
}

let desktopResume: LocalDecisionResume | undefined;
export function installDesktopDecisionResume(value: LocalDecisionResume): void {
  if (desktopResume) throw unavailable(); desktopResume = value;
}
/** Main-owned execution integration only; never exposed through preload. */
export function getDesktopDecisionResume(): LocalDecisionResume | undefined { return desktopResume; }
