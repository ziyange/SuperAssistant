/* eslint-disable no-unused-vars -- callback parameter names describe the trusted internal boundary. */
import { Buffer } from 'node:buffer';
import { protectedStartDiagnostics, protectedStartDiagnosticError } from './protected-start-diagnostics.js';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { nativeBrokerIdentity, isNativeEffectRootFor, NativeBaselineCustody, type NativeConfinedOwner, type NativeEffectRoot } from './native-confined-owner.js';
import { isDeepStrictEqual } from 'node:util';
import { performance } from 'node:perf_hooks';
import type Database from 'better-sqlite3';
import { createH1ReviewedProposal, type ProposalVersion } from '@super-assistant/domain';
import { SqliteResourceLeaseRepository } from '@super-assistant/persistence';
import { EncryptedProposalStore, type EncryptedProposalScope } from './encrypted-proposal-store.js';
import { ProtectedKeyReservations } from './protected-key-reservations.js';
import { ReservedPayloadService, type ReservedVault } from './reserved-payload-service.js';
import { isBuiltinCodexFunction } from './local-codex-function.js';
import { readProjectHeadAsync } from './async-project-baseline.js';
import * as nativeConsent from './protected-native-consent.js';
import { sharedPromptGate } from './prompt-gate.js';
import { fingerprintExecutable, LocalGoalDraft } from './local-goal-draft.js';
import { ProtectedProposalIntake } from './protected-proposal-intake.js';
import { findLocalWorkspace, requireLocalTaskAuthority, validateLocalTaskMetadata } from './local-workspace.js';
import type { QueuedCancellationStatus } from '../shared/ipc-contract.js';

type Envelope = {
  record_id: string; workspace_id: string; project_id: string; content_kind: string; format_version: number;
  key_ref: string; nonce: Buffer; ciphertext: Buffer; auth_tag: Buffer; created_at: string;
  owner_hash: string; reservation_state: string; reservation_created: string; reservation_updated: string;
};
type ClaimContext = Readonly<{ attemptId: string; taskId: string; projectId: string; claimToken: string; objective: string; baselineCommit: string;
  projectPath: string; executablePath: string; executableVersion: string; executableSha256: string }>;
type ProjectSnapshot = { canonical_path: string; row_version: number; agent_row_version: number; executable_path: string; observed_version: string; updated_at: string };
type ExistingResult = { attemptId: string; claimToken?: string; context?: ClaimContext; verifiedProject?: ProjectSnapshot } | { unavailable: true } | null;
type ProofSnapshot = { fields: string[]; tag: string };
type ProtectedReceipt = { threadId: string; turnId: string; cwd: string; principalHash: string };
type ReceiptEnvelope = { nonce: Buffer; ciphertext: Buffer; auth_tag: Buffer };
type AuthenticatedReceipt = { receipt: ProtectedReceipt & { attemptId: string }; snapshot: ProofSnapshot; captured: string; stored: ReceiptEnvelope };
export type ProtectedFileEffects = Readonly<{ attemptId: string; taskId: string; leaseId: string; fencingToken: number;
  cwd: string; principalHash: string }>;
type EffectPermit = { scope: EncryptedProposalScope; claimToken: string; owner: NativeConfinedOwner; authenticated: AuthenticatedReceipt;
  proposal: ProposalVersion; project: ProjectSnapshot; worktree: WorktreeSnapshot; observed: number;
  continuity: ReceiptedClaim; lastMonotonic: number; baseline?: NativeBaselineCustody };
type ReceiptedClaim = Readonly<{ claimToken: string; startedAt: number; monotonic: number; maxDurationMs: number }>;
type WorktreeSnapshot = { task_id: string; project_id: string; path: string; branch: string; baseline_commit: string;
  resource_key: string; disposition: string; created_at: string };
type InterruptedState = { state: string; delivery_state: string; claim_token: string | null };
function interruptedKind(row: InterruptedState | undefined): 'CLAIM' | 'ACK' | 'QUARANTINED' | null {
  if (!row) return null;
  if (['UNKNOWN', 'RECONCILING'].includes(row.state) && row.claim_token === null
    && ['ACKNOWLEDGED', 'RECONCILING'].includes(row.delivery_state)) return 'QUARANTINED';
  if (row.state === 'DISPATCH_PENDING' && row.delivery_state === 'DISPATCHING'
    && typeof row.claim_token === 'string' && /^[a-f0-9-]{36}$/i.test(row.claim_token)) return 'CLAIM';
  if (['DISPATCHED', 'RUNNING', 'WAITING_INPUT', 'WAITING_USER', 'CANCELLING'].includes(row.state)
    && row.delivery_state === 'ACKNOWLEDGED' && row.claim_token === null) return 'ACK';
  return null;
}
function validReceipt(value: unknown): value is ProtectedReceipt {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).sort().join(',') === 'cwd,principalHash,threadId,turnId'
    && [row.threadId, row.turnId].every(id => typeof id === 'string' && /^[a-z0-9_-]{1,128}$/i.test(id))
    && typeof row.cwd === 'string' && row.cwd.length <= 4096 && isAbsolute(row.cwd) && !/[\p{Cc}\p{Cf}]/u.test(row.cwd)
    && typeof row.principalHash === 'string' && /^[a-f0-9]{64}$/.test(row.principalHash);
}
function proofMessage(fields: readonly string[]): Buffer {
  const chunks: Buffer[] = [];
  for (const field of ['super-assistant:protected-approval:v1', ...fields]) {
    if (typeof field !== 'string' || Buffer.byteLength(field, 'utf8') > 4096) throw new Error('unavailable');
    const data = Buffer.from(field, 'utf8');
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    chunks.push(length, data);
  }
  const result = Buffer.concat(chunks);
  if (result.length > 8192) throw new Error('unavailable');
  return result;
}
function sameTag(left: string, right: string): boolean {
  if (!/^hmac-sha256:[a-f0-9]{64}$/.test(left) || !/^hmac-sha256:[a-f0-9]{64}$/.test(right)) return false;
  return timingSafeEqual(Buffer.from(left.slice(12), 'hex'), Buffer.from(right.slice(12), 'hex'));
}
function validScope(input: EncryptedProposalScope): boolean {
  return !!input && typeof input === 'object' && !Array.isArray(input)
    && Object.keys(input).sort().join(',') === 'projectId,proposalVersionId,workspaceId'
    && [input.workspaceId, input.projectId, input.proposalVersionId].every(value => typeof value === 'string' && /^[a-z0-9_-]{1,128}$/i.test(value));
}
function instant(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value ? parsed : null;
}
function executionIdentity(project: ProjectSnapshot, executable: Awaited<ReturnType<typeof fingerprintExecutable>>, baselineCommit: string) {
  return { projectPath: project.canonical_path, projectVersion: project.row_version,
    agentGeneration: project.agent_row_version, executablePath: project.executable_path,
    executableVersion: project.observed_version, executableSha256: executable.hash,
    executableFile: { dev: executable.dev, ino: executable.ino, size: executable.size, modified: executable.modified, changed: executable.changed },
    registrationUpdated: project.updated_at, baselineCommit };
}
/** Informational only: a CURRENT result is not a Grant or permission to execute. */
export class ProtectedProposalAuthority {
  private readonly store: EncryptedProposalStore;
  private readonly payloads: ReservedPayloadService;
  private readonly pending = new Map<string, Promise<{ attemptId: string }>>();
  private readonly pendingDrafts = new Map<string, { drafts: LocalGoalDraft; work: Promise<{ attemptId: string }> }>();
  readonly #guardedDrafts = new Map<string, { drafts: LocalGoalDraft; attemptId: string }>();
  readonly #receiptedClaims = new Map<string, ReceiptedClaim>();
  readonly #effectPermits = new WeakMap<object, EffectPermit>();
  readonly #retainedBaselines = new Set<NativeBaselineCustody>();
  constructor(private readonly db: Database.Database, vault: ReservedVault,
    private readonly clock: () => string = () => new Date().toISOString(),
    private readonly monotonic: () => number = () => performance.now()) {
    this.payloads = new ReservedPayloadService(db, new ProtectedKeyReservations(db), vault);
    this.store = new EncryptedProposalStore(this.payloads);
  }

  /** Main-owned native consent precedes all staging. Neither the IPC nor a caller supplies approval. */
  async authorizeDraft(drafts: LocalGoalDraft, intake: ProtectedProposalIntake, draftId: string): Promise<{ attemptId: string }> {
    if (arguments.length !== 3 || !(drafts instanceof LocalGoalDraft) || !(intake instanceof ProtectedProposalIntake)
      || typeof draftId !== 'string' || !/^goal-[a-z0-9-]{1,100}$/i.test(draftId) || this.db.inTransaction)
      throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    const result = await sharedPromptGate.run(async () => {
      const proposal = await LocalGoalDraft.prototype.prepare.call(drafts, draftId);
      if (!proposal.fullReview || !LocalGoalDraft.prototype.matchesSnapshot.call(drafts, draftId, proposal)) throw new Error('unavailable');
      const scope = { workspaceId: proposal.workspaceId, projectId: proposal.projectId, proposalVersionId: proposal.proposalVersionId };
      const key = JSON.stringify([scope.workspaceId, scope.projectId, scope.proposalVersionId]);
      if (this.db.prepare('SELECT 1 FROM protected_execution_bindings WHERE proposal_version_id=?').get(scope.proposalVersionId))
        return this.#confirmAndQueueOnce(scope, false, false, false, undefined, { drafts, draftId });
      const project = this.project(scope);
      if (!project || !this.executable(proposal)) throw new Error('unavailable');
      const binary = await fingerprintExecutable(project.executable_path);
      const identity = executionIdentity(project, binary, proposal.baselineCommit);
      const nativeReview = JSON.stringify({ proposal: proposal.fullReview, executionIdentity: identity });
      if (nativeReview.length > 8192 || /[\p{Cc}\p{Cf}]/u.test(nativeReview)
        || !isDeepStrictEqual(await LocalGoalDraft.prototype.prepare.call(drafts, draftId), proposal)
        || await nativeConsent.presentProtectedConsent(nativeReview) !== true
        || !isDeepStrictEqual(await LocalGoalDraft.prototype.prepare.call(drafts, draftId), proposal)
        || !isDeepStrictEqual(this.project(scope), project)
        || !isDeepStrictEqual(await fingerprintExecutable(project.executable_path), binary)
        || !this.executable(proposal)) throw new Error('unavailable');
      const staged = await intake.stage(draftId);
      if (!isDeepStrictEqual(staged, scope)) throw new Error('unavailable');
      // This private argument can only originate in the native branch above;
      // it must match the full independently reconstructed review at commit.
      const queued = await this.#confirmAndQueueOnce(scope, true, false, false, undefined, { drafts, draftId, nativeReview });
      this.#guardedDrafts.set(key, { drafts, attemptId: queued.attemptId });
      if (this.#guardedDrafts.size > 8) this.#guardedDrafts.delete(this.#guardedDrafts.keys().next().value!);
      return queued;
    }, null);
    if (!result) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    return result;
  }

  /** Only an authenticated original start that has never been claimed can use this release path. */
  async cancelQueued(taskId: string): Promise<QueuedCancellationStatus> {
    if (arguments.length !== 1 || typeof taskId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(taskId) || this.db.inTransaction)
      return 'NOT_CANCELLABLE';
    return sharedPromptGate.run(async () => {
      try {
        const original = this.db.transaction(() => this.queuedCancellationSnapshot(taskId))();
        if (!original) return 'NOT_CANCELLABLE';
        const proposal = await this.store.readBound(original.scope, original.envelope);
        if (!proposal?.fullReview || !isDeepStrictEqual(proposal, createH1ReviewedProposal(original.scope.proposalVersionId, proposal.fullReview))
          || proposal.workspaceId !== original.scope.workspaceId || proposal.projectId !== original.scope.projectId
          || !sameTag(await this.tag(original.scope, original.proof.fields), original.proof.tag)
          || this.db.inTransaction || !isDeepStrictEqual(this.db.transaction(() => this.queuedCancellationSnapshot(taskId))(), original)) return 'NOT_CANCELLABLE';
        if (original.terminal) return 'CANCELLED';
        const review = JSON.stringify(proposal.fullReview);
        if (review.length > 8192 || /[\p{Cc}\p{Cf}]/u.test(review)) return 'NOT_CANCELLABLE';
        if (await nativeConsent.presentProtectedQueuedCancellation(review, taskId) !== true) return 'DISMISSED';
        if (this.db.inTransaction) return 'NOT_CANCELLABLE';
        return this.db.transaction((): QueuedCancellationStatus => {
          const current = this.queuedCancellationSnapshot(taskId);
          if (!current || !isDeepStrictEqual(current, original)) return 'NOT_CANCELLABLE';
          const now = this.clock(), at = instant(now);
          const created = instant(original.proof.fields[17]);
          const observed = instant(current.lease.last_observed_at);
          if (at === null || created === null || observed === null || at < Math.max(created, observed)) return 'NOT_CANCELLABLE';
          const attemptId = current.proof.fields[10]!, workId = current.proof.fields[9]!, leaseId = current.proof.fields[11]!;
          const results = [
            this.db.prepare("UPDATE outbox SET state='CANCELLED' WHERE message_id=? AND state='PENDING' AND claim_token IS NULL").run('outbox:' + attemptId),
            this.db.prepare("UPDATE execution_attempts SET state='CANCELLED' WHERE attempt_id=? AND state='DISPATCH_PENDING' AND last_sequence=0").run(attemptId),
            this.db.prepare("UPDATE work_items SET state='CANCELLED' WHERE work_item_id=? AND state='WAITING'").run(workId),
            this.db.prepare("UPDATE tasks SET state='CANCELLED' WHERE task_id=? AND state='QUEUED'").run(taskId)
          ];
          if (results.some(row => row.changes !== 1) || !new SqliteResourceLeaseRepository(this.db).release(leaseId, Number(current.proof.fields[13]), now))
            throw new Error('unavailable');
          const final = this.queuedCancellationSnapshot(taskId);
          if (!final?.terminal || !isDeepStrictEqual(final.proof, original.proof) || final.envelope !== original.envelope) throw new Error('unavailable');
          return 'CANCELLED';
        }).immediate();
      } catch { return 'NOT_CANCELLABLE'; }
    }, 'NOT_CANCELLABLE');
  }

  private queuedCancellationSnapshot(taskId: string) {
    const workspace = findLocalWorkspace(this.db);
    const authority = requireLocalTaskAuthority(this.db, workspace, taskId, 'unavailable');
    if (!workspace || authority.source_kind !== 'PROTECTED') return null;
    validateLocalTaskMetadata(this.db, workspace, new Map([[taskId, authority]]), 'unavailable', taskId);
    const scope = this.db.prepare(`SELECT workspace_id AS workspaceId,project_id AS projectId,proposal_version_id AS proposalVersionId
      FROM protected_execution_bindings WHERE task_id=? AND workspace_id=?`).get(taskId, workspace) as EncryptedProposalScope | undefined;
    if (!scope || !validScope(scope)) return null;
    const envelope = this.envelope(scope), proof = this.proofSnapshot(scope);
    if (!envelope || !proof || proof.fields[5] !== 'sha256:' + createHash('sha256').update(envelope).digest('hex')) return null;
    const registry = this.db.prepare(`SELECT 1 FROM protected_proposal_bindings b JOIN protected_payloads p
      ON p.record_id=b.payload_record_id AND p.key_ref=b.key_ref AND p.workspace_id=b.workspace_id AND p.project_id=b.project_id
      WHERE b.proposal_version_id=? AND b.payload_record_id=? AND b.workspace_id=? AND b.project_id=?
        AND b.source_kind='PROTECTED' AND b.content_kind='PROPOSAL' AND b.binding_version=1 AND b.digest_profile='SAI_PROPOSAL_SHA256_V1'`)
      .get(scope.proposalVersionId, scope.proposalVersionId, scope.workspaceId, scope.projectId);
    if (!registry) return null;
    const row = this.db.prepare(`SELECT t.state AS task,w.state AS work,a.state AS attempt,o.state AS outbox,l.state AS lease,
      l.renewed_at,l.expires_at,l.last_observed_at,l.released_at
      FROM protected_execution_bindings b
      JOIN tasks t ON t.task_id=b.task_id AND t.workspace_id=b.workspace_id AND t.project_id=b.project_id AND t.proposal_version_id=b.proposal_version_id AND t.authorization_grant_id=b.grant_id
      JOIN authorization_grants g ON g.grant_id=b.grant_id AND g.proposal_version_id=b.proposal_version_id AND g.proposal_digest=b.envelope_digest AND g.status='CONSUMED'
      JOIN work_items w ON w.work_item_id=b.work_item_id AND w.task_id=t.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id
      JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.work_item_id=w.work_item_id AND a.request_id=b.request_id AND a.idempotency_key=b.proposal_version_id AND a.last_sequence=0
      JOIN outbox o ON o.attempt_id=a.attempt_id AND o.message_id='outbox:'||a.attempt_id AND o.request_id=b.request_id
        AND o.idempotency_key=b.proposal_version_id AND o.message_type='start' AND o.payload_json=json_object('attempt_id',a.attempt_id) AND o.claim_token IS NULL
      JOIN resource_leases l ON l.lease_id=b.lease_id AND l.attempt_id=a.attempt_id AND l.resource_key='project:'||b.project_id
      WHERE b.task_id=? AND b.workspace_id=?
        AND NOT EXISTS (SELECT 1 FROM work_items other WHERE other.task_id=t.task_id AND other.work_item_id<>w.work_item_id)
        AND NOT EXISTS (SELECT 1 FROM execution_attempts other WHERE other.work_item_id=w.work_item_id AND other.attempt_id<>a.attempt_id)
        AND NOT EXISTS (SELECT 1 FROM outbox other WHERE other.attempt_id=a.attempt_id AND other.message_id<>o.message_id)
        AND NOT EXISTS (SELECT 1 FROM resource_leases other WHERE other.attempt_id=a.attempt_id AND other.lease_id<>l.lease_id)
        AND NOT EXISTS (SELECT 1 FROM resource_leases other WHERE other.resource_key IN (l.resource_key,'worktree:'||b.project_id)
          AND other.lease_id<>l.lease_id AND l.state<>'RELEASED' AND (other.state<>'RELEASED' OR other.fencing_token>=l.fencing_token))
        AND NOT EXISTS (SELECT 1 FROM protected_execution_bindings other WHERE other.proposal_version_id<>b.proposal_version_id AND
          (other.lease_id=b.lease_id OR other.request_id=b.request_id OR other.attempt_id=b.attempt_id OR other.work_item_id=b.work_item_id OR other.grant_id=b.grant_id))
        AND NOT EXISTS (SELECT 1 FROM protected_start_receipts r WHERE r.attempt_id=a.attempt_id)
        AND NOT EXISTS (SELECT 1 FROM codex_start_receipts r WHERE r.attempt_id=a.attempt_id)
        AND NOT EXISTS (SELECT 1 FROM fixture_attempt_correlations r WHERE r.attempt_id=a.attempt_id)
        AND NOT EXISTS (SELECT 1 FROM activity_history h WHERE h.attempt_id=a.attempt_id)
      `).get(taskId, workspace) as { task: string; work: string; attempt: string; outbox: string; lease: string;
        renewed_at: string; expires_at: string; last_observed_at: string; released_at: string | null } | undefined;
    if (!row) return null;
    const states = [row.task,row.work,row.attempt,row.outbox,row.lease].join(',');
    const terminal = states === 'CANCELLED,CANCELLED,CANCELLED,CANCELLED,RELEASED';
    if (!terminal && (states !== 'QUEUED,WAITING,DISPATCH_PENDING,PENDING,ACTIVE' || row.released_at !== null)) return null;
    if (terminal && instant(row.released_at) === null) return null;
    return { scope, envelope, proof, terminal, lease: { renewed_at: row.renewed_at, expires_at: row.expires_at, last_observed_at: row.last_observed_at, released_at: row.released_at } };
  }

  async check(input: EncryptedProposalScope): Promise<'CURRENT'> {
    if (!validScope(input) || this.db.inTransaction) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    const scope = { ...input };
    const before = this.envelope(scope);
    if (!before) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    const proposal = await this.store.read(scope);
    if (!proposal?.fullReview || this.db.inTransaction) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    const rebuilt = createH1ReviewedProposal(scope.proposalVersionId, proposal.fullReview);
    if (!isDeepStrictEqual(rebuilt, proposal) || rebuilt.workspaceId !== scope.workspaceId || rebuilt.projectId !== scope.projectId) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    try {
      return this.db.transaction(() => {
        if (this.envelope(scope) !== before || !this.current(rebuilt)) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
        return 'CURRENT' as const;
      }).immediate();
    } catch { throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE'); }
  }

  /** Main-only boundary; no production caller is connected yet. */
  confirmAndQueue(input: EncryptedProposalScope): Promise<{ attemptId: string }> {
    if (arguments.length !== 1 || !validScope(input)) return Promise.reject(new Error('PROTECTED_AUTHORITY_UNAVAILABLE'));
    const scope = { ...input };
    const key = JSON.stringify([scope.workspaceId, scope.projectId, scope.proposalVersionId]);
    const prior = this.pending.get(key);
    if (prior) return prior;
    const work = sharedPromptGate.run(() => this.#confirmAndQueueOnce(scope, true), null).then(result => {
      if (result === null) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
      return result;
    });
    this.pending.set(key, work);
    void work.finally(() => { if (this.pending.get(key) === work) this.pending.delete(key); }).catch(() => undefined);
    return work;
  }

  /** The draft check only restricts native authorization; it cannot replace authentication or consent. */
  confirmDraftAndQueue(input: EncryptedProposalScope, drafts: LocalGoalDraft, draftId: string): Promise<{ attemptId: string }> {
    if (arguments.length !== 3 || !validScope(input) || !(drafts instanceof LocalGoalDraft)
      || typeof draftId !== 'string' || !/^goal-[a-z0-9-]{1,100}$/i.test(draftId)
      || input.proposalVersionId !== 'goal-review-' + draftId.slice(5)) return Promise.reject(new Error('PROTECTED_AUTHORITY_UNAVAILABLE'));
    const scope = { ...input };
    const key = JSON.stringify([scope.workspaceId, scope.projectId, scope.proposalVersionId]);
    const previous = this.pendingDrafts.get(key);
    if (previous) return previous.drafts === drafts ? previous.work : Promise.reject(new Error('PROTECTED_AUTHORITY_UNAVAILABLE'));
    const work = sharedPromptGate.run(async () => {
      const result = await this.#confirmAndQueueOnce(scope, true, false, false, undefined, { drafts, draftId });
      this.#guardedDrafts.set(key, { drafts, attemptId: result.attemptId });
      if (this.#guardedDrafts.size > 8) this.#guardedDrafts.delete(this.#guardedDrafts.keys().next().value!);
      return result;
    }, null).then(result => {
      if (result === null) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
      return result;
    });
    this.pendingDrafts.set(key, { drafts, work });
    void work.then(() => { if (this.pendingDrafts.get(key)?.work === work) this.pendingDrafts.delete(key); },
      () => { if (this.pendingDrafts.get(key)?.work === work) this.pendingDrafts.delete(key); });
    return work;
  }

  /** Verify an existing pending Attempt; never prompt, issue or dispatch. */
  verifyQueued(input: EncryptedProposalScope): Promise<{ attemptId: string }> {
    if (arguments.length !== 1 || !validScope(input)) return Promise.reject(new Error('PROTECTED_AUTHORITY_UNAVAILABLE'));
    return this.#confirmAndQueueOnce({ ...input }, false);
  }

  /** Claim is an isolated database transition, not permission to launch a worker. */
  async claimQueued(input: EncryptedProposalScope): Promise<{ attemptId: string; claimToken: string }> {
    if (arguments.length !== 1 || !validScope(input)) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    const result = await this.#confirmAndQueueOnce({ ...input }, false, true);
    if (!result.claimToken) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    return { attemptId: result.attemptId, claimToken: result.claimToken };
  }

  /** Fixture-stage snapshot only; no process, worktree or continued authority is attested. */
  async claimQueuedContext(input: EncryptedProposalScope): Promise<ClaimContext> {
    if (arguments.length !== 1 || !validScope(input)) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    const result = await this.#confirmAndQueueOnce({ ...input }, false, true, true);
    if (!result.context) throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    return result.context;
  }

  /** Fixture recheck only: not a continuing fence, process proof or launch authorization. */
  async verifyClaimedContext(input: EncryptedProposalScope, claimToken: string): Promise<boolean> {
    if (arguments.length !== 2 || !validScope(input) || typeof claimToken !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(claimToken)) return false;
    try { return !!(await this.#confirmAndQueueOnce({ ...input }, false, false, false, claimToken)).attemptId; }
    catch { return false; }
  }

  /** Preserve uncertainty, never release the Lease or infer an external outcome. */
  quarantineClaim(input: EncryptedProposalScope, claimToken: string): boolean {
    if (arguments.length !== 2 || !validScope(input) || typeof claimToken !== 'string'
      || !/^[a-f0-9-]{36}$/i.test(claimToken) || this.db.inTransaction) return false;
    try {
      return this.db.transaction(() => {
        const row = this.db.prepare(`SELECT b.attempt_id FROM protected_execution_bindings b
          JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.state='DISPATCH_PENDING'
          JOIN outbox o ON o.message_id='outbox:' || b.attempt_id AND o.attempt_id=b.attempt_id
            AND o.state='DISPATCHING' AND o.claim_token=?
          WHERE b.workspace_id=? AND b.project_id=? AND b.proposal_version_id=?`)
          .get(claimToken, input.workspaceId, input.projectId, input.proposalVersionId) as { attempt_id: string } | undefined;
        if (!row) return false;
        const outbox = this.db.prepare("UPDATE outbox SET state='RECONCILING',claim_token=NULL WHERE message_id=? AND state='DISPATCHING' AND claim_token=?")
          .run('outbox:' + row.attempt_id, claimToken);
        const attempt = this.db.prepare("UPDATE execution_attempts SET state='UNKNOWN' WHERE attempt_id=? AND state='DISPATCH_PENDING'")
          .run(row.attempt_id);
        if (outbox.changes !== 1 || attempt.changes !== 1) throw new Error('unavailable');
        return true;
      }).immediate();
    } catch { return false; }
  }

  /** Fixture-only building block: it does not authorize or attest a process launch. */
  async prepareReceipt(input: EncryptedProposalScope, claimToken: string, expected: { cwd: string; principalHash: string }): Promise<{
    record: (receipt: ProtectedReceipt) => boolean; markUnknown: () => boolean; dispose: () => void;
  }> {
    const diagnostics = protectedStartDiagnostics('authority');
    let diagnosticPhase = 'RECEIPT_INPUT';
    try {
      if (arguments.length !== 3 || !validScope(input) || typeof claimToken !== 'string'
        || !/^[a-f0-9-]{36}$/i.test(claimToken) || !expected || Object.keys(expected).sort().join(',') !== 'cwd,principalHash'
        || !validReceipt({ ...expected, threadId: 'fixture', turnId: 'fixture' }) || this.db.inTransaction) throw new Error('PROTECTED_RECEIPT_UNAVAILABLE');
      const scope = { ...input }, expectedCwd = expected.cwd, expectedPrincipal = expected.principalHash;
      diagnosticPhase = 'RECEIPT_PROOF';
      const snapshot = this.proofSnapshot(scope), captured = this.envelope(scope);
      if (!snapshot || !captured || snapshot.fields[5] !== 'sha256:' + createHash('sha256').update(captured).digest('hex')
        || !sameTag(await this.tag(scope, snapshot.fields), snapshot.tag)) throw new Error('PROTECTED_RECEIPT_UNAVAILABLE');
      diagnosticPhase = 'RECEIPT_RECHECK';
      const verified = await this.#confirmAndQueueOnce(scope, false, false, false, claimToken);
      diagnosticPhase = 'RECEIPT_PAYLOAD';
      const proposal = await this.store.readBound(scope, captured);
      const preparedProject = verified.verifiedProject;
      const observed = instant(this.clock());
      if (!proposal?.fullReview || !isDeepStrictEqual(proposal, createH1ReviewedProposal(scope.proposalVersionId, proposal.fullReview)) ||
          !preparedProject || observed === null) throw new Error('PROTECTED_RECEIPT_UNAVAILABLE');
      const attemptId = snapshot.fields[10];
      const aad = proofMessage(['receipt-v1', ...snapshot.fields, snapshot.tag]);
      diagnosticPhase = 'RECEIPT_CODEC';
      let codec: Awaited<ReturnType<ReservedPayloadService['receiptCodec']>>;
      try { codec = await this.payloads.receiptCodec({ workspaceId: scope.workspaceId, projectId: scope.projectId, recordId: scope.proposalVersionId, kind: 'PROPOSAL' }); }
      catch (error) { diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) }); aad.fill(0); throw new Error('PROTECTED_RECEIPT_UNAVAILABLE'); }
      let consumed = false, closed = false;
      let persisted: ReceiptEnvelope | undefined;
      let started: ReceiptedClaim | undefined;
      const eraseKey = () => { consumed = true; aad.fill(0); codec.dispose(); };
      const dispose = () => { closed = true; eraseKey(); };
      const claimed = () => this.db.prepare(`SELECT 1 FROM protected_execution_bindings b
        JOIN authorization_grants g ON g.grant_id=b.grant_id AND g.proposal_version_id=b.proposal_version_id
          AND g.proposal_digest=b.envelope_digest AND g.actor_id='local-owner' AND g.status='CONSUMED'
          AND g.idempotency_key=b.proposal_version_id AND g.actions_json=? AND g.issued_at=b.created_at AND g.expires_at=?
        JOIN tasks t ON t.task_id=b.task_id AND t.workspace_id=b.workspace_id AND t.project_id=b.project_id
          AND t.authorization_grant_id=b.grant_id AND t.proposal_version_id=b.proposal_version_id AND t.state='QUEUED'
        JOIN work_items w ON w.work_item_id=b.work_item_id AND w.task_id=t.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id AND w.state='WAITING'
        JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.work_item_id=w.work_item_id
        JOIN outbox o ON o.attempt_id=a.attempt_id
        WHERE b.workspace_id=? AND b.project_id=? AND b.proposal_version_id=?
          AND a.attempt_id=? AND a.work_item_id=? AND a.request_id=? AND a.idempotency_key=? AND a.state='DISPATCH_PENDING'
          AND o.message_id='outbox:'||a.attempt_id AND o.request_id=a.request_id AND o.idempotency_key=a.idempotency_key
          AND o.payload_json=json_object('attempt_id',a.attempt_id)
          AND o.message_type='start' AND o.state='DISPATCHING' AND o.claim_token=?`)
        .get(JSON.stringify(proposal.actions), proposal.expiresAt, scope.workspaceId, scope.projectId, scope.proposalVersionId,
          attemptId, snapshot.fields[9], snapshot.fields[12], scope.proposalVersionId, claimToken);
      diagnosticPhase = 'RECEIPT_BINDING';
      try {
        if (this.db.inTransaction || this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot) ||
            !isDeepStrictEqual(this.project(scope), preparedProject) || !claimed()) throw new Error('unavailable');
      } catch (error) { diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) }); dispose(); throw new Error('PROTECTED_RECEIPT_UNAVAILABLE'); }
      return {
        record: receipt => {
          if (consumed || closed) return false;
          let plain: Buffer | undefined;
          try {
            if (!validReceipt(receipt) || receipt.cwd !== expectedCwd || receipt.principalHash !== expectedPrincipal || this.db.inTransaction) return false;
            plain = Buffer.from(JSON.stringify(receipt), 'utf8');
            const sealed = codec.seal(plain, aad);
            const success = this.db.transaction(() => {
              if (this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot)) throw new Error('unavailable');
              const actual = instant(this.clock());
              const monotonic = this.monotonic();
              const leaseId = snapshot.fields[11], token = Number(snapshot.fields[13]);
              if (actual === null || !Number.isFinite(monotonic) || monotonic < 0 || !leaseId || !attemptId || !Number.isSafeInteger(token) || token <= 0) return false;
              const matchingLease = this.db.prepare("SELECT 1 FROM resource_leases WHERE lease_id=? AND attempt_id=? AND fencing_token=? AND resource_key=? AND state='ACTIVE'")
                .get(leaseId, attemptId, token, 'project:' + scope.projectId);
              if (!matchingLease) return false;
              const effective = new Date(Math.max(observed, actual)).toISOString();
              const writable = new SqliteResourceLeaseRepository(this.db, () => effective).canWrite({ leaseId, attemptId, fencingToken: token });
              if (!writable || actual < observed || !claimed() || !isDeepStrictEqual(this.project(scope), preparedProject) || !this.executable(proposal, effective)) return false;
              const collision = this.db.prepare(`SELECT 1 FROM resource_leases WHERE resource_key IN (?, ?)
                AND lease_id<>? AND state<>'RELEASED' LIMIT 1`).get('project:' + scope.projectId, 'worktree:' + scope.projectId, leaseId);
              const highest = this.db.prepare('SELECT MAX(fencing_token) AS value FROM resource_leases WHERE resource_key IN (?, ?)')
                .get('project:' + scope.projectId, 'worktree:' + scope.projectId) as { value: number | null };
              if (collision || highest.value !== token) return false;
              this.db.prepare('INSERT INTO protected_start_receipts VALUES (?, ?, ?, ?)').run(attemptId, sealed.nonce, sealed.ciphertext, sealed.authTag);
              const ack = this.db.prepare("UPDATE outbox SET state='ACKNOWLEDGED',claim_token=NULL WHERE message_id=? AND state='DISPATCHING' AND claim_token=?")
                .run('outbox:' + attemptId, claimToken);
              const running = this.db.prepare("UPDATE execution_attempts SET state='RUNNING' WHERE attempt_id=? AND state='DISPATCH_PENDING'").run(attemptId);
              if (ack.changes !== 1 || running.changes !== 1) throw new Error('unavailable');
              started = Object.freeze({ claimToken, startedAt: actual, monotonic, maxDurationMs: proposal.fullReview!.budget.maxDurationMs });
              return true;
            }).immediate();
            if (success) {
              persisted = { nonce: sealed.nonce, ciphertext: sealed.ciphertext, auth_tag: sealed.authTag };
              if (!started) throw new Error('PROTECTED_RECEIPT_UNAVAILABLE');
              this.#receiptedClaims.set(attemptId!, started);
            }
            return success;
          } catch { return false; }
          finally { plain?.fill(0); eraseKey(); }
        },
        markUnknown: () => {
          if (closed) return false;
          try {
            if (this.db.inTransaction) return false;
            if (!persisted) return this.quarantineClaim(scope, claimToken);
            return this.db.transaction(() => {
              const stored = this.db.prepare('SELECT nonce,ciphertext,auth_tag FROM protected_start_receipts WHERE attempt_id=?').get(attemptId);
              if (this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot)
                || !isDeepStrictEqual(stored, persisted)) return false;
              const ack = this.db.prepare("SELECT 1 FROM outbox WHERE message_id=? AND attempt_id=? AND state='ACKNOWLEDGED' AND claim_token IS NULL")
                .get('outbox:' + attemptId, attemptId);
              if (!ack) return false;
              return this.db.prepare("UPDATE execution_attempts SET state='UNKNOWN' WHERE attempt_id=? AND state IN ('RUNNING','CANCELLING')").run(attemptId).changes === 1;
            }).immediate();
          } catch { return false; }
          finally { dispose(); }
        }, dispose
      };
    } catch (error) {
      diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
      throw error;
    }
  }

  /** Recovery quarantine is conservative uncertainty, never termination or dispatch authority. */
  async quarantineInterrupted(input: EncryptedProposalScope): Promise<boolean> {
    if (arguments.length !== 1 || !validScope(input) || this.db.inTransaction) return false;
    const scope = { ...input };
    try {
      const accessible = this.db.prepare(`SELECT 1 FROM workspaces w JOIN projects p ON p.workspace_id=w.workspace_id
        WHERE w.workspace_id=? AND w.owner_id='local-owner' AND w.status='ACTIVE' AND p.project_id=? AND p.status='ACTIVE'`)
        .get(scope.workspaceId, scope.projectId);
      if (!accessible) return false;
      const snapshot = this.proofSnapshot(scope), captured = this.envelope(scope);
      if (!snapshot || !captured || snapshot.fields[5] !== 'sha256:' + createHash('sha256').update(captured).digest('hex')) return false;
      const initial = this.interruptedState(scope, snapshot), kind = interruptedKind(initial);
      if (!initial || !kind || !sameTag(await this.tag(scope, snapshot.fields), snapshot.tag) || this.db.inTransaction) return false;
      return this.db.transaction(() => {
        if (this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot)) return false;
        const current = this.interruptedState(scope, snapshot), currentKind = interruptedKind(current);
        if (!current || !currentKind) return false;
        // Only another recovery of this same delivery may complete the quarantine.
        const expectedDelivery = kind === 'CLAIM' ? 'RECONCILING' : initial.delivery_state;
        if (currentKind === 'QUARANTINED' && current.delivery_state === expectedDelivery) return true;
        if (!isDeepStrictEqual(current, initial)) return false;
        const attemptId = snapshot.fields[10];
        if (kind === 'CLAIM' && this.db.prepare("UPDATE outbox SET state='RECONCILING',claim_token=NULL WHERE message_id=? AND state='DISPATCHING' AND claim_token=?")
          .run('outbox:' + attemptId, initial.claim_token).changes !== 1) throw new Error('unavailable');
        if (this.db.prepare("UPDATE execution_attempts SET state='UNKNOWN' WHERE attempt_id=? AND state=?")
          .run(attemptId, initial.state).changes !== 1) throw new Error('unavailable');
        return true;
      }).immediate();
    } catch { return false; }
  }

  private interruptedState(scope: EncryptedProposalScope, snapshot: ProofSnapshot): InterruptedState | undefined {
    return this.db.prepare(`SELECT a.state,o.state AS delivery_state,o.claim_token FROM protected_execution_bindings b
          JOIN workspaces ws ON ws.workspace_id=b.workspace_id AND ws.owner_id='local-owner' AND ws.status='ACTIVE'
          JOIN projects p ON p.project_id=b.project_id AND p.workspace_id=b.workspace_id AND p.status='ACTIVE'
          JOIN tasks t ON t.task_id=b.task_id AND t.workspace_id=b.workspace_id AND t.project_id=b.project_id
            AND t.proposal_version_id=b.proposal_version_id AND t.authorization_grant_id=b.grant_id
          JOIN work_items w ON w.work_item_id=b.work_item_id AND w.task_id=t.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id
          JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.work_item_id=w.work_item_id
            AND a.request_id=b.request_id AND a.idempotency_key=b.proposal_version_id
          JOIN authorization_grants g ON g.grant_id=b.grant_id AND g.proposal_version_id=b.proposal_version_id
            AND g.proposal_digest=b.envelope_digest AND g.actor_id=ws.owner_id AND g.status='CONSUMED'
            AND g.idempotency_key=b.proposal_version_id AND g.issued_at=b.created_at
          JOIN resource_leases l ON l.lease_id=b.lease_id AND l.attempt_id=a.attempt_id
            AND l.resource_key='project:'||b.project_id AND l.fencing_token=? AND l.state='ACTIVE'
          JOIN outbox o ON o.message_id='outbox:'||b.attempt_id AND o.attempt_id=a.attempt_id
            AND o.request_id=b.request_id AND o.idempotency_key=b.proposal_version_id AND o.message_type='start'
            AND o.payload_json=json_object('attempt_id',a.attempt_id)
          WHERE b.workspace_id=? AND b.project_id=? AND b.proposal_version_id=?`)
          .get(Number(snapshot.fields[13]), scope.workspaceId, scope.projectId, scope.proposalVersionId) as InterruptedState | undefined;
  }

  /** Read encrypted receipt only; this does not infer or update execution state. */
  async readReceipt(input: EncryptedProposalScope): Promise<({ attemptId: string } & ProtectedReceipt) | null> {
    if (arguments.length !== 1 || !validScope(input) || this.db.inTransaction) return null;
    return (await this.authenticatedReceipt({ ...input }))?.receipt ?? null;
  }

  /** Begin read-only reconciliation; never infer a terminal outcome or release a Lease. */
  async beginReconciliation(input: EncryptedProposalScope): Promise<boolean> {
    if (arguments.length !== 1 || !validScope(input) || this.db.inTransaction) return false;
    const scope = { ...input }, authenticated = await this.authenticatedReceipt(scope);
    if (!authenticated || this.db.inTransaction) return false;
    const { receipt } = authenticated;
    try {
      return this.db.transaction(() => {
        const row = this.receiptState(scope, authenticated);
        if (row?.state === 'RECONCILING') return true;
        if (row?.state !== 'UNKNOWN') return false;
        return this.db.prepare("UPDATE execution_attempts SET state='RECONCILING' WHERE attempt_id=? AND state='UNKNOWN'").run(receipt.attemptId).changes === 1;
      }).immediate();
    } catch { return false; }
  }

  /** Main-only observation guard; it neither changes state nor releases a Lease. */
  async prepareObservation(input: EncryptedProposalScope): Promise<{ receipt: Readonly<{ attemptId: string } & ProtectedReceipt>; isCurrent: () => boolean } | null> {
    if (arguments.length !== 1 || !validScope(input) || this.db.inTransaction) return null;
    const scope = { ...input }, authenticated = await this.authenticatedReceipt(scope);
    if (!authenticated || this.db.inTransaction) return null;
    const isCurrent = (): boolean => {
      try {
        if (this.db.inTransaction) return false;
        return this.db.transaction(() => this.receiptState(scope, authenticated)?.state === 'RECONCILING').immediate();
      } catch { return false; }
    };
    if (!isCurrent()) return null;
    return Object.freeze({ receipt: Object.freeze({ ...authenticated.receipt }), isCurrent });
  }

  /** Fixture-only cancellation intent; interruption and process termination remain separate. */
  async requestCancellation(input: EncryptedProposalScope): Promise<'STARTED' | 'ALREADY_CANCELLING' | 'DISMISSED' | 'UNAVAILABLE'> {
    if (arguments.length !== 1 || !validScope(input) || this.db.inTransaction) return 'UNAVAILABLE';
    const scope = { ...input };
    return sharedPromptGate.run(async () => {
      try {
        const authenticated = await this.authenticatedReceipt(scope);
        if (!authenticated || this.db.inTransaction) return 'UNAVAILABLE' as const;
        const initial = this.db.transaction(() => this.cancellationState(scope, authenticated)).immediate();
        if (initial?.state === 'CANCELLING') return 'ALREADY_CANCELLING' as const;
        if (initial?.state !== 'RUNNING') return 'UNAVAILABLE' as const;
        const proposal = await this.store.readBound(scope, authenticated.captured);
        if (!proposal?.fullReview || !isDeepStrictEqual(proposal, createH1ReviewedProposal(scope.proposalVersionId, proposal.fullReview))) return 'UNAVAILABLE' as const;
        const taskId = authenticated.snapshot.fields[8];
        if (!taskId) return 'UNAVAILABLE' as const;
        const review = JSON.stringify({ taskId, proposal: proposal.fullReview });
        if (review.length > 8192 || /[\p{Cc}\p{Cf}]/u.test(review)) return 'UNAVAILABLE' as const;
        if (!await nativeConsent.presentProtectedCancellation(review, taskId)) return 'DISMISSED' as const;
        const confirmed = await this.authenticatedReceipt(scope);
        if (!confirmed || !isDeepStrictEqual(confirmed, authenticated)) return 'UNAVAILABLE' as const;
        if (this.db.inTransaction) return 'UNAVAILABLE' as const;
        return this.db.transaction(() => {
          if (this.cancellationState(scope, authenticated)?.state !== 'RUNNING') return 'UNAVAILABLE' as const;
          const changed = this.db.prepare("UPDATE execution_attempts SET state='CANCELLING' WHERE attempt_id=? AND state='RUNNING'")
            .run(authenticated.receipt.attemptId);
          return changed.changes === 1 ? 'STARTED' as const : 'UNAVAILABLE' as const;
        }).immediate();
      } catch { return 'UNAVAILABLE' as const; }
    }, 'UNAVAILABLE' as const);
  }

  private cancellationState(scope: EncryptedProposalScope, authenticated: AuthenticatedReceipt): { state: string } | undefined {
    const state = this.receiptState(scope, authenticated);
    const leaseId = authenticated.snapshot.fields[11];
    const attemptId = authenticated.snapshot.fields[10];
    const fencingToken = Number(authenticated.snapshot.fields[13]);
    if (!state || !leaseId || !attemptId || !Number.isSafeInteger(fencingToken) || fencingToken <= 0
      || !new SqliteResourceLeaseRepository(this.db, this.clock).canWrite({ leaseId, attemptId, fencingToken })) return undefined;
    return state;
  }

  private receiptState(scope: EncryptedProposalScope, authenticated: AuthenticatedReceipt): { state: string } | undefined {
    const { receipt, snapshot, captured, stored } = authenticated;
    const currentReceipt = this.db.prepare('SELECT nonce,ciphertext,auth_tag FROM protected_start_receipts WHERE attempt_id=?').get(receipt.attemptId);
    if (this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot) || !isDeepStrictEqual(currentReceipt, stored)) return undefined;
    return this.db.prepare(`SELECT a.state FROM protected_execution_bindings b
      JOIN workspaces ws ON ws.workspace_id=b.workspace_id AND ws.owner_id='local-owner' AND ws.status='ACTIVE'
      JOIN projects p ON p.workspace_id=b.workspace_id AND p.project_id=b.project_id AND p.status='ACTIVE'
      JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.work_item_id=b.work_item_id
        AND a.request_id=b.request_id AND a.idempotency_key=b.proposal_version_id
      JOIN work_items w ON w.work_item_id=b.work_item_id AND w.task_id=b.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id
      JOIN tasks t ON t.task_id=b.task_id AND t.workspace_id=b.workspace_id AND t.project_id=b.project_id
        AND t.proposal_version_id=b.proposal_version_id AND t.authorization_grant_id=b.grant_id
      JOIN authorization_grants g ON g.grant_id=b.grant_id AND g.proposal_version_id=b.proposal_version_id
        AND g.proposal_digest=b.envelope_digest AND g.actor_id='local-owner' AND g.status='CONSUMED'
      JOIN resource_leases l ON l.lease_id=b.lease_id AND l.attempt_id=a.attempt_id AND l.resource_key='project:'||b.project_id
        AND l.state='ACTIVE' AND l.fencing_token=?
      JOIN outbox o ON o.message_id='outbox:'||a.attempt_id AND o.attempt_id=a.attempt_id
        AND o.request_id=a.request_id AND o.idempotency_key=a.idempotency_key AND o.message_type='start'
        AND o.payload_json=json_object('attempt_id',a.attempt_id) AND o.state='ACKNOWLEDGED' AND o.claim_token IS NULL
      WHERE b.workspace_id=? AND b.project_id=? AND b.proposal_version_id=? AND b.attempt_id=?`)
      .get(Number(snapshot.fields[13]), scope.workspaceId, scope.projectId, scope.proposalVersionId, receipt.attemptId) as { state: string } | undefined;
  }

  private async authenticatedReceipt(scope: EncryptedProposalScope): Promise<AuthenticatedReceipt | null> {
    let codec: Awaited<ReturnType<ReservedPayloadService['receiptCodec']>> | undefined;
    let plain: Buffer | undefined, aad: Buffer | undefined;
    try {
      const snapshot = this.proofSnapshot(scope), captured = this.envelope(scope);
      if (!snapshot || !captured || snapshot.fields[5] !== 'sha256:' + createHash('sha256').update(captured).digest('hex')) return null;
      const attemptId = snapshot.fields[10];
      const read = () => this.db.prepare('SELECT nonce,ciphertext,auth_tag FROM protected_start_receipts WHERE attempt_id=?').get(attemptId) as ReceiptEnvelope | undefined;
      const stored = read();
      if (!stored || !sameTag(await this.tag(scope, snapshot.fields), snapshot.tag)) return null;
      codec = await this.payloads.receiptCodec({ workspaceId: scope.workspaceId, projectId: scope.projectId, recordId: scope.proposalVersionId, kind: 'PROPOSAL' });
      if (this.db.inTransaction || this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot) || !isDeepStrictEqual(read(), stored)) return null;
      aad = proofMessage(['receipt-v1', ...snapshot.fields, snapshot.tag]);
      plain = codec.open({ nonce: stored.nonce, ciphertext: stored.ciphertext, authTag: stored.auth_tag }, aad);
      const receipt: unknown = JSON.parse(plain.toString('utf8'));
      return validReceipt(receipt) && attemptId ? { receipt: { attemptId, ...receipt }, snapshot, captured, stored } : null;
    } catch { return null; }
    finally { plain?.fill(0); aad?.fill(0); codec?.dispose(); }
  }

  /** No restart replay: only the instance which recorded this original claim may issue an effect permit. */
  async prepareFileEffects(input: EncryptedProposalScope, claimToken: string, owner: NativeConfinedOwner): Promise<ProtectedFileEffects> {
    if (arguments.length !== 3 || !validScope(input) || this.db.inTransaction) throw new Error('PROTECTED_EFFECT_DENIED');
    const identity = nativeBrokerIdentity(owner), scope = { ...input };
    const authenticated = await this.authenticatedReceipt(scope);
    const continuity = identity && this.#receiptedClaims.get(identity.attemptId);
    if (!identity || !authenticated || identity.attemptId !== authenticated.receipt.attemptId
        || identity.principalHash !== authenticated.receipt.principalHash
        || !continuity || continuity.claimToken !== claimToken) throw new Error('PROTECTED_EFFECT_DENIED');
    const proposal = await this.store.readBound(scope, authenticated.captured), project = this.project(scope);
    const observed = instant(this.clock());
    const worktree = this.effectWorktree(authenticated.snapshot.fields[8]!, scope.projectId);
    if (!proposal?.fullReview || !project || observed === null || !worktree || worktree.path !== authenticated.receipt.cwd
        || worktree.path === project.canonical_path || worktree.baseline_commit !== proposal.baselineCommit
        || !isDeepStrictEqual(proposal, createH1ReviewedProposal(scope.proposalVersionId, proposal.fullReview))) throw new Error('PROTECTED_EFFECT_DENIED');
    const permit = Object.freeze({ attemptId: identity.attemptId, taskId: worktree.task_id, leaseId: authenticated.snapshot.fields[11]!,
      fencingToken: Number(authenticated.snapshot.fields[13]), cwd: worktree.path, principalHash: identity.principalHash });
    const record: EffectPermit = { scope, claimToken, owner, authenticated, proposal, project, worktree, observed, continuity, lastMonotonic: continuity.monotonic };
    await this.prepareEffectCheck(record);
    this.db.transaction(() => {
      // canWrite records a monotonic observation. Denial must throw inside the
      // transaction so its observation is rolled back with the whole batch.
      if (!this.effectState(record)) throw new Error('PROTECTED_EFFECT_DENIED');
      this.remainingEffectWindow(record);
    }).immediate();
    let root: NativeEffectRoot | undefined;
    try {
      root = owner.pinEffectRoot(worktree.path);
      record.baseline = NativeBaselineCustody.capture(owner, root, { attemptId: identity.attemptId,
        path: worktree.path, project: project.canonical_path, branch: worktree.branch, commit: proposal.baselineCommit! });
      // Source HEAD is a startup condition, not the moving execution baseline.
      // These observations happen with the original checkout metadata held.
      if (await readProjectHeadAsync(project.canonical_path) !== proposal.baselineCommit
          || await readProjectHeadAsync(worktree.path) !== proposal.baselineCommit) throw new Error('PROTECTED_EFFECT_DENIED');
      this.db.transaction(() => {
        if (!record.baseline?.isCurrent() || !this.effectState(record)) throw new Error('PROTECTED_EFFECT_DENIED');
        this.remainingEffectWindow(record);
      }).immediate();
      this.#effectPermits.set(permit, record);
      return permit;
    } catch (error) {
      const recovery = error instanceof Error ? Reflect.get(error, 'recovery') : undefined;
      if (recovery instanceof NativeBaselineCustody) this.#retainedBaselines.add(recovery);
      const closed = record.baseline ? record.baseline.close() : !root || root.close();
      if (!closed || recovery instanceof NativeBaselineCustody) {
        this.#effectPermits.set(permit, record);
        if (record.baseline) this.#retainedBaselines.add(record.baseline);
        this.quarantineFileEffects(permit);
      }
      this.#receiptedClaims.delete(identity.attemptId);
      throw error;
    }
  }

  fileEffectRoot(permit: ProtectedFileEffects): NativeEffectRoot {
    const record = permit && typeof permit === 'object' ? this.#effectPermits.get(permit) : undefined;
    if (!record?.baseline?.isCurrent()) throw new Error('PROTECTED_EFFECT_DENIED');
    return record.baseline.root;
  }

  closeFileEffects(permit: ProtectedFileEffects): boolean {
    const record = permit && typeof permit === 'object' ? this.#effectPermits.get(permit) : undefined;
    if (!record?.baseline) return false;
    const closed = record.baseline.close();
    if (!closed) this.#retainedBaselines.add(record.baseline);
    return closed;
  }

  private effectWorktree(taskId: string, projectId: string): WorktreeSnapshot | undefined {
    return this.db.prepare(`SELECT task_id,project_id,path,branch,baseline_commit,resource_key,disposition,created_at
      FROM managed_worktrees WHERE task_id=? AND project_id=? AND resource_key=? AND disposition='ACTIVE'`)
      .get(taskId, projectId, 'project:' + projectId) as WorktreeSnapshot | undefined;
  }

  private async prepareEffectCheck(record: EffectPermit): Promise<void> {
    const { scope, authenticated, proposal, project, worktree } = record;
    const current = await this.authenticatedReceipt(scope);
    if (!current || !isDeepStrictEqual(current, authenticated) || !this.executable(proposal)) throw new Error('PROTECTED_EFFECT_DENIED');
    const executable = await fingerprintExecutable(project.executable_path);
    const digest = 'sha256:' + createHash('sha256').update(JSON.stringify(executionIdentity(project, executable, proposal.baselineCommit!))).digest('hex');
    if (digest !== authenticated.snapshot.fields[6]) throw new Error('PROTECTED_EFFECT_DENIED');
    if (record.baseline) {
      if (!record.baseline.isCurrent()) throw new Error('PROTECTED_EFFECT_DENIED');
    } else if (await readProjectHeadAsync(project.canonical_path) !== proposal.baselineCommit
        || await readProjectHeadAsync(worktree.path) !== proposal.baselineCommit) throw new Error('PROTECTED_EFFECT_DENIED');
  }

  private effectState(record: EffectPermit): boolean {
    const { scope, owner, authenticated, proposal, project, worktree, claimToken } = record;
    const identity = nativeBrokerIdentity(owner), now = instant(this.clock()), snapshot = authenticated.snapshot;
    const leaseId = snapshot.fields[11]!, attemptId = authenticated.receipt.attemptId, fencingToken = Number(snapshot.fields[13]);
    if (!identity || identity.attemptId !== attemptId || identity.principalHash !== authenticated.receipt.principalHash
        || !owner.isBrokerCurrent() || now === null || now < record.observed || this.#receiptedClaims.get(attemptId) !== record.continuity
        || record.continuity.claimToken !== claimToken || this.durationRemaining(record) <= 0
        || this.receiptState(scope, authenticated)?.state !== 'RUNNING' || !this.executable(proposal, new Date(now).toISOString())
        || !isDeepStrictEqual(this.project(scope), project) || !isDeepStrictEqual(this.effectWorktree(worktree.task_id, scope.projectId), worktree)
        || !new SqliteResourceLeaseRepository(this.db, () => new Date(now).toISOString()).canWrite({ leaseId, attemptId, fencingToken })) return false;
    const live = this.db.prepare(`SELECT 1 FROM tasks t JOIN work_items w ON w.task_id=t.task_id
      WHERE t.task_id=? AND w.work_item_id=? AND t.state IN ('QUEUED','RUNNING') AND w.state IN ('WAITING','RUNNING')`)
      .get(snapshot.fields[8], snapshot.fields[9]);
    const collision = this.db.prepare(`SELECT 1 FROM resource_leases WHERE resource_key IN (?,?) AND lease_id<>? AND state<>'RELEASED' LIMIT 1`)
      .get('project:' + scope.projectId, 'worktree:' + scope.projectId, leaseId);
    const highest = this.db.prepare('SELECT MAX(fencing_token) AS value FROM resource_leases WHERE resource_key IN (?,?)')
      .get('project:' + scope.projectId, 'worktree:' + scope.projectId) as { value: number | null };
    if (!live || collision || highest.value !== fencingToken) return false;
    record.observed = now;
    return true;
  }

  private durationRemaining(record: EffectPermit): number {
    const monotonic = this.monotonic();
    if (!Number.isFinite(monotonic) || monotonic < record.lastMonotonic || monotonic < record.continuity.monotonic) return 0;
    record.lastMonotonic = monotonic;
    return record.continuity.maxDurationMs - (monotonic - record.continuity.monotonic);
  }

  private remainingEffectWindow(record: EffectPermit): number {
    // Read the last database inputs first, then take fresh trusted clocks. No
    // Git, installation scan or other blocking observation follows this check.
    const lease = this.db.prepare("SELECT expires_at,last_observed_at FROM resource_leases WHERE lease_id=? AND attempt_id=? AND fencing_token=? AND state='ACTIVE'")
      .get(record.authenticated.snapshot.fields[11], record.authenticated.receipt.attemptId, Number(record.authenticated.snapshot.fields[13])) as { expires_at: string; last_observed_at: string } | undefined;
    const expires = instant(lease?.expires_at), observed = instant(lease?.last_observed_at);
    const proposalExpiry = instant(record.proposal.expiresAt), deadline = instant(record.proposal.fullReview?.deadlineAt);
    const now = instant(this.clock()), duration = this.durationRemaining(record);
    if (now === null || expires === null || observed === null || proposalExpiry === null || deadline === null
        || now < observed || now < record.observed || now < record.continuity.startedAt
        || this.#receiptedClaims.get(record.authenticated.receipt.attemptId) !== record.continuity) throw new Error('PROTECTED_EFFECT_DENIED');
    const remaining = Math.floor(Math.min(5000, expires - now, proposalExpiry - now, deadline - now, duration));
    if (remaining < 1) throw new Error('PROTECTED_EFFECT_DENIED');
    record.observed = now;
    return remaining;
  }

  /** Async proof preparation precedes the final immediate transaction; native write never yields JS. */
  async writeFileEffect(permit: ProtectedFileEffects, root: NativeEffectRoot, relative: string, input: Buffer): Promise<Readonly<{ sha256: string; size: number }>> {
    const record = permit && typeof permit === 'object' ? this.#effectPermits.get(permit) : undefined;
    if (arguments.length !== 4 || !record || this.db.inTransaction || !Buffer.isBuffer(input) || input.length > 1048576
        || typeof relative !== 'string' || !isNativeEffectRootFor(root, record.owner, permit.attemptId, permit.cwd)) throw new Error('PROTECTED_EFFECT_DENIED');
    // Cheap denial before bounded asynchronous proof IO. This observation never
    // replaces the complete immediate guard and performs no Lease update.
    if (this.receiptState(record.scope, record.authenticated)?.state !== 'RUNNING') throw new Error('PROTECTED_EFFECT_DENIED');
    const bytes = Buffer.from(input); let effected = false;
    try {
      await this.prepareEffectCheck(record);
      return this.db.transaction(() => {
        if (!this.effectState(record) || !isNativeEffectRootFor(root, record.owner, permit.attemptId, permit.cwd)
            || !record.baseline?.owns(root)) throw new Error('PROTECTED_EFFECT_DENIED');
        // Custody and installation observations consume real time. Recheck the
        // complete guard, then carry only its remaining window into native IO.
        if (!this.effectState(record)) throw new Error('PROTECTED_EFFECT_DENIED');
        const remaining = this.remainingEffectWindow(record);
        root.write(relative, bytes, remaining);
        effected = true;
        return Object.freeze({ sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length });
      }).immediate();
    } catch (error) {
      if (effected || (error instanceof Error && error.message === 'PROTECTED_EFFECT_UNKNOWN')) {
        this.quarantineFileEffects(permit);
        throw new Error('PROTECTED_EFFECT_UNKNOWN');
      }
      throw new Error('PROTECTED_EFFECT_DENIED');
    } finally { bytes.fill(0); }
  }

  /** Conservative uncertainty only: no success/cancellation terminal or Lease release. */
  stopFileEffects(permit: ProtectedFileEffects): boolean {
    const record = permit && typeof permit === 'object' ? this.#effectPermits.get(permit) : undefined;
    if (!record) return false;
    this.#receiptedClaims.delete(permit.attemptId);
    return true;
  }

  /** Conservative uncertainty only: no success/cancellation terminal or Lease release. */
  quarantineFileEffects(permit: ProtectedFileEffects): boolean {
    const record = permit && typeof permit === 'object' ? this.#effectPermits.get(permit) : undefined;
    if (!record || this.db.inTransaction) return false;
    try {
      return this.db.transaction(() => {
        if (!isDeepStrictEqual(this.proofSnapshot(record.scope), record.authenticated.snapshot)
            || this.envelope(record.scope) !== record.authenticated.captured) return false;
        const receipt = this.db.prepare('SELECT nonce,ciphertext,auth_tag FROM protected_start_receipts WHERE attempt_id=?').get(permit.attemptId);
        if (!isDeepStrictEqual(receipt, record.authenticated.stored)) return false;
        const changed = this.db.prepare("UPDATE execution_attempts SET state='UNKNOWN' WHERE attempt_id=? AND state IN ('RUNNING','CANCELLING')").run(permit.attemptId);
        return changed.changes === 1 || this.db.prepare("SELECT 1 FROM execution_attempts WHERE attempt_id=? AND state='UNKNOWN'").get(permit.attemptId) !== undefined;
      }).immediate();
    } catch { return false; }
  }

  async #confirmAndQueueOnce(scope: EncryptedProposalScope, allowCreate: boolean, claim = false, includeContext = false, claimedToken?: string,
    guard?: { drafts: LocalGoalDraft; draftId: string; nativeReview?: string }): Promise<{ attemptId: string; claimToken?: string; context?: ClaimContext; verifiedProject?: ProjectSnapshot }> {
    const diagnostics = protectedStartDiagnostics('authority');
    let diagnosticPhase = 'AUTH_PROJECT';
    try {
      if (this.db.inTransaction) throw new Error('unavailable');
      const observed = instant(this.clock());
      if (observed === null) throw new Error('unavailable');
      const project = this.project(scope);
      if (!project) {
        await this.preserveObservedLease(scope, observed);
        throw new Error('unavailable');
      }
      diagnosticPhase = 'AUTH_FINGERPRINT_INITIAL';
      let executable: Awaited<ReturnType<typeof fingerprintExecutable>>;
      try { executable = await fingerprintExecutable(project.executable_path); }
      catch (error) {
        diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
        await this.preserveObservedLease(scope, observed);
        throw new Error('unavailable');
      }
      diagnosticPhase = 'AUTH_ENVELOPE';
      const captured = this.envelope(scope);
      if (!captured) throw new Error('unavailable');
      diagnosticPhase = 'AUTH_PAYLOAD';
      const proposal = await this.store.readBound(scope, captured);
      if (!proposal?.fullReview || !isDeepStrictEqual(proposal, createH1ReviewedProposal(scope.proposalVersionId, proposal.fullReview))
        || proposal.workspaceId !== scope.workspaceId || proposal.projectId !== scope.projectId) throw new Error('unavailable');
      diagnosticPhase = 'AUTH_BASELINE';
      try {
        if (await readProjectHeadAsync(project.canonical_path) !== proposal.baselineCommit) throw new Error('unavailable');
        diagnosticPhase = 'AUTH_FINGERPRINT_CURRENT';
        if (!isDeepStrictEqual(await fingerprintExecutable(project.executable_path), executable)) throw new Error('unavailable');
      } catch (error) {
        diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
        await this.preserveObservedLease(scope, observed);
        throw new Error('unavailable');
      }
      diagnosticPhase = 'AUTH_CONTEXT';
      const identity = executionIdentity(project, executable, proposal.baselineCommit);
      const contextDigest = 'sha256:' + createHash('sha256').update(JSON.stringify(identity)).digest('hex');
      const review = JSON.stringify({ proposal: proposal.fullReview, executionIdentity: identity });
      if (review.length > 8192 || /[\p{Cc}\p{Cf}]/u.test(review)) throw new Error('unavailable');
      const fingerprint = 'sha256:' + createHash('sha256').update(captured).digest('hex');
      if (this.db.inTransaction) throw new Error('unavailable');
      let maxObserved = observed;
      diagnosticPhase = 'AUTH_SNAPSHOT';
      let initial: { hasBinding: boolean; time: number; rolledBack: boolean };
      try { initial = this.db.transaction(() => {
        const transactionTime = this.clock();
        const time = instant(transactionTime);
        if (time !== null) maxObserved = Math.max(maxObserved, time);
        if (time === null || (guard && !LocalGoalDraft.prototype.matchesSnapshot.call(guard.drafts, guard.draftId, proposal)) || this.envelope(scope) !== captured
          || !isDeepStrictEqual(this.project(scope), project)) throw new Error('unavailable');
        const hasBinding = !!this.db.prepare('SELECT 1 FROM protected_execution_bindings WHERE proposal_version_id=?').get(scope.proposalVersionId);
        return { hasBinding, time: Math.max(time, observed), rolledBack: time < observed };
      }).immediate(); } catch (error) {
        diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
        await this.preserveObservedLease(scope, maxObserved);
        throw new Error('unavailable');
      }
      if (initial.hasBinding) {
        diagnosticPhase = 'AUTH_BINDING';
        const snapshot = this.proofSnapshot(scope);
        if (!snapshot || snapshot.fields[5] !== fingerprint || snapshot.fields[6] !== contextDigest) {
          await this.preserveObservedLease(scope, initial.time);
          throw new Error('unavailable');
        }
        diagnosticPhase = 'AUTH_TAG';
        const tag = await this.tag(scope, snapshot.fields);
        if (!sameTag(tag, snapshot.tag) || this.db.inTransaction) throw new Error('unavailable');
        diagnosticPhase = 'AUTH_REPLAY';
        let replay: ExistingResult;
        try { replay = this.db.transaction(() => {
          const transactionTime = this.clock();
          const time = instant(transactionTime);
          if (time === null) throw new Error('unavailable');
          maxObserved = Math.max(maxObserved, time);
          const effectiveTime = new Date(Math.max(time, initial.time)).toISOString();
          if ((guard && !LocalGoalDraft.prototype.matchesSnapshot.call(guard.drafts, guard.draftId, proposal))
            || this.envelope(scope) !== captured || !isDeepStrictEqual(this.project(scope), project)
            || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot)) throw new Error('unavailable');
          const leaseId = snapshot.fields[11], attemptId = snapshot.fields[10], token = Number(snapshot.fields[13]);
          if (!leaseId || !attemptId || !Number.isSafeInteger(token) || token <= 0) throw new Error('unavailable');
          if (guard) {
            const key = JSON.stringify([scope.workspaceId, scope.projectId, scope.proposalVersionId]);
            const origin = this.#guardedDrafts.get(key);
            if (!origin || origin.drafts !== guard.drafts || origin.attemptId !== attemptId) throw new Error('unavailable');
          }
          diagnosticPhase = 'AUTH_LEASE';
          const writable = new SqliteResourceLeaseRepository(this.db, () => effectiveTime).canWrite({ leaseId, attemptId, fencingToken: token });
          if (!writable || initial.rolledBack || time < initial.time || !this.executable(proposal, effectiveTime)) return { unavailable: true } as const;
          diagnosticPhase = 'AUTH_CLAIM';
          let checked: ExistingResult;
          try { checked = this.existing(scope, fingerprint, contextDigest, proposal, claimedToken); }
          catch (error) { diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) }); return { unavailable: true } as const; }
          if (guard && !LocalGoalDraft.prototype.matchesSnapshot.call(guard.drafts, guard.draftId, proposal)) throw new Error('unavailable');
          if ((!claim && !claimedToken) || !checked || 'unavailable' in checked) return checked;
          diagnosticPhase = 'AUTH_LEASE_FENCE';
          const lease = this.db.prepare(`SELECT l.lease_id,l.fencing_token FROM protected_execution_bindings b
            JOIN resource_leases l ON l.lease_id=b.lease_id WHERE b.attempt_id=?`).get(checked.attemptId) as { lease_id: string; fencing_token: number } | undefined;
          if (!lease) throw new Error('unavailable');
          const collision = this.db.prepare(`SELECT 1 FROM resource_leases WHERE resource_key IN (?, ?)
            AND lease_id<>? AND state<>'RELEASED' LIMIT 1`)
            .get('project:' + scope.projectId, 'worktree:' + scope.projectId, lease.lease_id);
          const highest = this.db.prepare('SELECT MAX(fencing_token) AS value FROM resource_leases WHERE resource_key IN (?, ?)')
            .get('project:' + scope.projectId, 'worktree:' + scope.projectId) as { value: number | null };
          if (collision || highest.value !== lease.fencing_token) return { unavailable: true } as const;
          if (claimedToken) return { ...checked, verifiedProject: Object.freeze({ ...project }) };
          const claimToken = randomUUID();
          const taskId = snapshot.fields[8];
          if (includeContext && (!taskId || !/^[a-z0-9_-]{1,128}$/i.test(taskId))) throw new Error('unavailable');
          const updated = this.db.prepare(`UPDATE outbox SET state='DISPATCHING',claim_token=?
            WHERE message_id=? AND attempt_id=? AND state='PENDING' AND claim_token IS NULL`)
            .run(claimToken, 'outbox:' + checked.attemptId, checked.attemptId);
          if (updated.changes !== 1) return { unavailable: true } as const;
          const context = includeContext ? Object.freeze({
            attemptId: checked.attemptId, taskId: taskId!, projectId: scope.projectId, claimToken, objective: proposal.objective, baselineCommit: proposal.baselineCommit,
            projectPath: identity.projectPath, executablePath: identity.executablePath,
            executableVersion: identity.executableVersion, executableSha256: identity.executableSha256
          }) : undefined;
          return { attemptId: checked.attemptId, claimToken, ...(context ? { context } : {}) };
        }).immediate(); } catch (error) {
          diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
          await this.preserveObservedLease(scope, maxObserved);
          throw new Error('unavailable');
        }
        if (!replay || 'unavailable' in replay || replay.attemptId !== snapshot.fields[10]) throw new Error('unavailable');
        return replay;
      }
      diagnosticPhase = 'AUTH_CONSENT';
      if (!allowCreate || initial.rolledBack || !this.executable(proposal, new Date(initial.time).toISOString())) throw new Error('unavailable');
      if ((guard?.nativeReview !== undefined ? guard.nativeReview !== review : await nativeConsent.presentProtectedConsent(review) !== true)
        || await readProjectHeadAsync(project.canonical_path) !== proposal.baselineCommit
        || !isDeepStrictEqual(await fingerprintExecutable(project.executable_path), executable)) throw new Error('unavailable');
      if (this.db.inTransaction) throw new Error('unavailable');
      const now = this.clock();
      const at = instant(now);
      if (at === null || at < initial.time || !this.current(proposal, now)) throw new Error('unavailable');
      const ids = { grant: randomUUID(), task: randomUUID(), work: randomUUID(), attempt: randomUUID(), lease: randomUUID(), request: randomUUID() };
      const resource = 'project:' + proposal.projectId;
      const latest = this.db.prepare('SELECT COALESCE(MAX(fencing_token),0) AS value FROM resource_leases WHERE resource_key IN (?, ?)')
        .get(resource, 'worktree:' + proposal.projectId) as { value: number };
      if (!Number.isSafeInteger(latest.value) || latest.value >= Number.MAX_SAFE_INTEGER) throw new Error('unavailable');
      const fields = [scope.workspaceId, scope.projectId, scope.proposalVersionId, proposal.agentId, proposal.functionId,
        fingerprint, contextDigest, ids.grant, ids.task, ids.work, ids.attempt, ids.lease, ids.request, String(latest.value + 1),
        'local-owner', scope.proposalVersionId, JSON.stringify(proposal.actions), now, now, proposal.expiresAt];
      diagnosticPhase = 'AUTH_TAG';
      const approvalTag = await this.tag(scope, fields);
      if (this.db.inTransaction) throw new Error('unavailable');
      diagnosticPhase = 'AUTH_COMMIT';
      const result = this.db.transaction((): Exclude<ExistingResult, null> => {
        const checkedAt = instant(this.clock());
        const committedTime = this.clock();
        const committedAt = instant(committedTime);
        if (checkedAt === null || committedAt === null || checkedAt < at || committedAt < checkedAt || committedAt >= at + 30_000
          || (guard && !LocalGoalDraft.prototype.matchesSnapshot.call(guard.drafts, guard.draftId, proposal))
          || this.envelope(scope) !== captured || !this.executable(proposal, committedTime)
          || !isDeepStrictEqual(this.project(scope), project)) throw new Error('unavailable');
        const concurrent = this.existing(scope, fingerprint, contextDigest, proposal);
        if (concurrent) throw new Error('unavailable');
        const latestNow = this.db.prepare('SELECT COALESCE(MAX(fencing_token),0) AS value FROM resource_leases WHERE resource_key IN (?, ?)')
          .get(resource, 'worktree:' + proposal.projectId) as { value: number };
        if (latestNow.value !== latest.value) throw new Error('unavailable');
        this.db.prepare('INSERT INTO protected_execution_bindings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(scope.proposalVersionId, scope.workspaceId, scope.projectId, proposal.agentId, proposal.functionId, fingerprint, ids.grant, ids.task, ids.work, ids.attempt, ids.lease, ids.request, now);
        this.db.prepare('INSERT INTO protected_execution_context VALUES (?, ?, ?)').run(scope.proposalVersionId, contextDigest, approvalTag);
        this.db.prepare('INSERT INTO authorization_grants VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(ids.grant, scope.proposalVersionId, fingerprint, 'local-owner', scope.proposalVersionId, JSON.stringify(proposal.actions), 'CONSUMED', now, proposal.expiresAt);
        this.db.prepare('INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(ids.task, scope.workspaceId, scope.projectId, scope.proposalVersionId, ids.grant, 'QUEUED', now);
        this.db.prepare('INSERT INTO work_items VALUES (?, ?, ?, ?, ?)').run(ids.work, ids.task, proposal.agentId, proposal.functionId, 'WAITING');
        this.db.prepare('INSERT INTO execution_attempts VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(ids.attempt, ids.work, ids.request, scope.proposalVersionId, 'DISPATCH_PENDING', 0, now);
        new SqliteResourceLeaseRepository(this.db, this.clock).acquire({ leaseId: ids.lease, resourceKey: resource, attemptId: ids.attempt, fencingToken: latest.value + 1, createdAt: now });
        this.db.prepare('INSERT INTO outbox (message_id,attempt_id,request_id,idempotency_key,message_type,payload_json,state,created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run('outbox:' + ids.attempt, ids.attempt, ids.request, scope.proposalVersionId, 'start', JSON.stringify({ attempt_id: ids.attempt }), 'PENDING', now);
        if (guard && !LocalGoalDraft.prototype.matchesSnapshot.call(guard.drafts, guard.draftId, proposal)) throw new Error('unavailable');
        return { attemptId: ids.attempt };
      }).immediate();
      if ('unavailable' in result) throw new Error('unavailable');
      return result;
    } catch (error) {
      diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
      throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE');
    }
  }

  /** Preserve only a MAC-authenticated existing Lease; this never grants dispatch. */
  private async preserveObservedLease(scope: EncryptedProposalScope, observed: number): Promise<void> {
    try {
      if (this.db.inTransaction) return;
      const captured = this.envelope(scope), snapshot = this.proofSnapshot(scope);
      if (!captured || !snapshot || snapshot.fields[5] !== 'sha256:' + createHash('sha256').update(captured).digest('hex')) return;
      const tag = await this.tag(scope, snapshot.fields);
      if (!sameTag(tag, snapshot.tag) || this.db.inTransaction) return;
      this.db.transaction(() => {
        if (this.envelope(scope) !== captured || !isDeepStrictEqual(this.proofSnapshot(scope), snapshot)) return;
        const leaseId = snapshot.fields[11], attemptId = snapshot.fields[10], token = Number(snapshot.fields[13]);
        if (!leaseId || !attemptId || !Number.isSafeInteger(token) || token <= 0) return;
        new SqliteResourceLeaseRepository(this.db, () => new Date(observed).toISOString()).canWrite({ leaseId, attemptId, fencingToken: token });
      }).immediate();
    } catch { /* A failed verification cannot advance a lease or authorize execution. */ }
  }

  private executable(proposal: ProposalVersion, transactionTime?: string): boolean {
    const review = proposal.fullReview;
    return !!review && this.current(proposal, transactionTime)
      && isBuiltinCodexFunction(this.db, proposal.workspaceId, proposal.agentId, proposal.functionId, proposal.functionVersion)
      && review.capabilities.length === 1 && review.capabilities[0]?.id === 'codex-file-write' && review.capabilities[0].version === '1'
      && review.allowedActions.length === 1 && review.allowedActions[0] === 'FILE_WRITE'
      && review.resources.length === 1 && review.resources[0]?.key === 'project:' + proposal.projectId && review.resources[0].intent === 'WRITE'
      && review.workItems.length === 1 && review.workItems[0]?.required === true && review.workItems[0].dependencies.length === 0;
  }

  private project(scope: EncryptedProposalScope): ProjectSnapshot | undefined {
    return this.db.prepare(`SELECT p.canonical_path,p.row_version,a.row_version AS agent_row_version,
      r.executable_path,r.observed_version,r.updated_at
      FROM projects p JOIN agents a ON a.agent_id=p.default_agent_id AND a.workspace_id=p.workspace_id
      JOIN local_codex_registrations r ON r.agent_id=a.agent_id AND r.workspace_id=a.workspace_id
      WHERE p.workspace_id=? AND p.project_id=? AND p.status='ACTIVE'`)
      .get(scope.workspaceId, scope.projectId) as { canonical_path: string; row_version: number; agent_row_version: number; executable_path: string; observed_version: string; updated_at: string } | undefined;
  }

  private proofSnapshot(scope: EncryptedProposalScope): ProofSnapshot | null {
    const row = this.db.prepare(`SELECT b.workspace_id,b.project_id,b.proposal_version_id,b.agent_id,b.function_id,
      b.envelope_digest,c.context_digest,c.approval_tag,b.grant_id,b.task_id,b.work_item_id,b.attempt_id,b.lease_id,b.request_id,
      l.fencing_token,g.actor_id,g.idempotency_key,g.actions_json,b.created_at,g.issued_at,g.expires_at
      FROM protected_execution_bindings b JOIN protected_execution_context c ON c.proposal_version_id=b.proposal_version_id
      JOIN authorization_grants g ON g.grant_id=b.grant_id JOIN resource_leases l ON l.lease_id=b.lease_id
      WHERE b.proposal_version_id=? AND b.workspace_id=? AND b.project_id=?`).get(scope.proposalVersionId, scope.workspaceId, scope.projectId) as Record<string, unknown> | undefined;
    if (!row || typeof row.approval_tag !== 'string' || !Number.isSafeInteger(row.fencing_token) || (row.fencing_token as number) <= 0) return null;
    const keys = ['workspace_id','project_id','proposal_version_id','agent_id','function_id','envelope_digest','context_digest',
      'grant_id','task_id','work_item_id','attempt_id','lease_id','request_id','fencing_token','actor_id','idempotency_key','actions_json','created_at','issued_at','expires_at'];
    const fields = keys.map(key => key === 'fencing_token' ? String(row[key]) : row[key]);
    if (fields.some(value => typeof value !== 'string')) return null;
    return { fields: fields as string[], tag: row.approval_tag };
  }

  private async tag(scope: EncryptedProposalScope, fields: readonly string[]): Promise<string> {
    const message = proofMessage(fields);
    try {
      return await this.payloads.approvalTag({ workspaceId: scope.workspaceId, projectId: scope.projectId,
        recordId: scope.proposalVersionId, kind: 'PROPOSAL' }, message);
    } finally { message.fill(0); }
  }

  private existing(scope: EncryptedProposalScope, fingerprint: string, contextDigest: string, proposal: ProposalVersion, claimedToken?: string): ExistingResult {
    const rows = this.db.prepare(`SELECT b.attempt_id,l.lease_id,l.fencing_token FROM protected_execution_bindings b
      JOIN protected_execution_context c ON c.proposal_version_id=b.proposal_version_id AND c.context_digest=?
      JOIN authorization_grants g ON g.grant_id=b.grant_id AND g.proposal_version_id=b.proposal_version_id AND g.proposal_digest=b.envelope_digest AND g.status='CONSUMED'
        AND g.actor_id='local-owner' AND g.idempotency_key=b.proposal_version_id AND g.actions_json=? AND g.issued_at=b.created_at AND g.expires_at=?
      JOIN tasks t ON t.task_id=b.task_id AND t.authorization_grant_id=b.grant_id AND t.proposal_version_id=b.proposal_version_id
        AND t.workspace_id=b.workspace_id AND t.project_id=b.project_id AND t.state='QUEUED'
      JOIN work_items w ON w.work_item_id=b.work_item_id AND w.task_id=t.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id AND w.state='WAITING'
      JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.work_item_id=w.work_item_id AND a.request_id=b.request_id AND a.idempotency_key=b.proposal_version_id AND a.state='DISPATCH_PENDING'
      JOIN resource_leases l ON l.lease_id=b.lease_id AND l.attempt_id=a.attempt_id AND l.resource_key='project:' || b.project_id AND l.state='ACTIVE'
      JOIN outbox o ON o.attempt_id=a.attempt_id AND o.request_id=b.request_id AND o.message_id='outbox:' || a.attempt_id
        AND o.idempotency_key=b.proposal_version_id AND o.message_type='start' AND o.payload_json=json_object('attempt_id',a.attempt_id)
        AND ((? IS NULL AND o.state='PENDING' AND o.claim_token IS NULL) OR (? IS NOT NULL AND o.state='DISPATCHING' AND o.claim_token=?))
      WHERE b.proposal_version_id=? AND b.workspace_id=? AND b.project_id=? AND b.envelope_digest=? AND b.agent_id=? AND b.function_id=?`).all(contextDigest, JSON.stringify(proposal.actions), proposal.expiresAt, claimedToken ?? null, claimedToken ?? null, claimedToken ?? null, scope.proposalVersionId, scope.workspaceId, scope.projectId, fingerprint, proposal.agentId, proposal.functionId) as { attempt_id: string; lease_id: string; fencing_token: number }[];
    const binding = this.db.prepare('SELECT 1 FROM protected_execution_bindings WHERE proposal_version_id=?').get(scope.proposalVersionId);
    if (rows.length === 1 && rows[0]) {
      const row = rows[0];
      return { attemptId: row.attempt_id };
    }
    if (binding) throw new Error('unavailable');
    return null;
  }

  private envelope(scope: EncryptedProposalScope): string | null {
    const row = this.db.prepare(`
      SELECT p.record_id,p.workspace_id,p.project_id,p.content_kind,p.format_version,p.key_ref,p.nonce,p.ciphertext,p.auth_tag,p.created_at,
        r.owner_hash,r.state AS reservation_state,r.created_at AS reservation_created,r.updated_at AS reservation_updated
      FROM protected_payloads p JOIN protected_key_reservations r ON r.record_id=p.record_id AND r.workspace_id=p.workspace_id
        AND r.project_id=p.project_id AND r.key_ref=p.key_ref
      WHERE p.record_id=? AND p.workspace_id=? AND p.project_id=? AND p.content_kind='PROPOSAL' AND r.state='LINKED'
    `).get(scope.proposalVersionId, scope.workspaceId, scope.projectId) as Envelope | undefined;
    if (!row || row.format_version !== 1 || !Buffer.isBuffer(row.nonce) || row.nonce.length !== 12
      || !Buffer.isBuffer(row.auth_tag) || row.auth_tag.length !== 16 || !Buffer.isBuffer(row.ciphertext)
      || row.ciphertext.length < 1 || row.ciphertext.length > 65536 || !/^[a-f0-9]{64}$/.test(row.owner_hash)
      || !/^pkey-[a-f0-9]{64}$/.test(row.key_ref)) return null;
    return JSON.stringify([row.record_id, row.workspace_id, row.project_id, row.content_kind, row.format_version, row.key_ref,
      row.nonce.toString('base64'), row.ciphertext.toString('base64'), row.auth_tag.toString('base64'), row.created_at,
      row.owner_hash, row.reservation_state, row.reservation_created, row.reservation_updated]);
  }

  private current(proposal: ProposalVersion, transactionTime?: string): boolean {
    const now = instant(transactionTime ?? this.clock()), created = instant(proposal.createdAt), expires = instant(proposal.expiresAt);
    const deadline = instant(proposal.fullReview?.deadlineAt);
    if (now === null || created === null || expires === null || deadline === null || now < created || now >= expires || now >= deadline) return false;
    const row = this.db.prepare(`
      SELECT p.snapshot_version,a.agent_version,a.connection,a.availability,f.function_version,f.lifecycle
      FROM workspaces w JOIN projects p ON p.workspace_id=w.workspace_id
      JOIN agents a ON a.workspace_id=w.workspace_id AND a.agent_id=?
      JOIN functions f ON f.agent_id=a.agent_id AND f.function_id=?
      WHERE w.workspace_id=? AND w.owner_id='local-owner' AND w.status='ACTIVE'
        AND p.project_id=? AND p.status='ACTIVE' AND p.default_agent_id=a.agent_id
    `).get(proposal.agentId, proposal.functionId, proposal.workspaceId, proposal.projectId) as { snapshot_version: number; agent_version: string; connection: string; availability: string; function_version: string; lifecycle: string } | undefined;
    return !!row && String(row.snapshot_version) === proposal.projectSnapshotVersion && row.agent_version === proposal.agentVersion
      && row.connection === 'CONNECTED' && row.availability === 'AVAILABLE'
      && row.function_version === proposal.functionVersion && row.lifecycle === 'ACTIVE';
  }
}
