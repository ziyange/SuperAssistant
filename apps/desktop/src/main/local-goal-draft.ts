import { protectedStartDiagnostics, protectedStartDiagnosticError } from './protected-start-diagnostics.js';
/* eslint-disable no-unused-vars -- constructor properties are used at runtime. */
/* global setTimeout, clearTimeout, process */
import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { open, stat } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import type { BigIntStats } from 'node:fs';
import { isAbsolute } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type Database from 'better-sqlite3';
import { createH1ReviewedProposal, type ProposalVersion } from '@super-assistant/domain';
import { builtinCodexFunctionId, isBuiltinCodexFunction } from './local-codex-function.js';
import { findLocalWorkspace } from './local-workspace.js';
import { readProjectHeadAsync } from './async-project-baseline.js';
import { readCanonicalPreflightPath as realpath } from './project-git-baseline.js';

export interface GoalDraftInput { projectId: string; objective: string; criterion: string; }

export function validGoalText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 1000
    && !Array.from(value).some(character => { const code = character.codePointAt(0) ?? 0; return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127; })
    && !/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(value)
    && !/(?:password|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*\S+/i.test(value)
    && !/\bBearer\s+[a-z0-9._~+/-]{12,}/i.test(value)
    && !/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/.test(value)
    && !/\b(?:sk|ghp|github_pat)[-_][a-z0-9_-]{16,}/i.test(value)
    && !/\bAKIA[A-Z0-9]{16}\b/.test(value)
    && !/\beyJ[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\b/i.test(value);
}


export type FileFingerprint = { hash: string; dev: string; ino: string; size: string; modified: string; changed: string };
type CatalogAuthority = { workspace: string; canonical_path: string; executable_path: string; snapshot_version: number; project_row_version: number; agent_id: string; agent_version: string; agent_row_version: number };
type Authority = { catalog: CatalogAuthority; binary: FileFingerprint };
type Entry = { proposal: ProposalVersion; authority: Authority; expires: number; timer: ReturnType<typeof setTimeout> };
const genuineDrafts = new WeakSet<LocalGoalDraft>();

let activeFingerprintReads = 0;
export function fingerprintExecutable(path: string): Promise<FileFingerprint> {
  const diagnostics = protectedStartDiagnostics('fingerprint-read');
  if (typeof path !== 'string' || path.length === 0 || path.length > 32767 || !isAbsolute(path)
    || path.startsWith('\\') || path.startsWith('//')
    || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(path)) || activeFingerprintReads >= 2) {
    return Promise.reject(new Error('GOAL_UNAVAILABLE'));
  }
  activeFingerprintReads++;
  const deadline = performance.now() + 5000;
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true; clearTimeout(timer); reject(new Error('GOAL_UNAVAILABLE'));
    };
    const timer = setTimeout(() => { diagnostics.emit('timeout', { timeoutMs: 5000 }); fail(); }, 5000);
    timer.unref();
    const read = async (): Promise<FileFingerprint> => {
      let handle: Awaited<ReturnType<typeof open>> | undefined;
      try {
        diagnostics.emit('start');
        if (await realpath(path) !== path) throw new Error('GOAL_UNAVAILABLE');
        handle = await open(path, 'r');
        const before = await handle.stat({ bigint: true });
        if (!before.isFile() || before.size <= 0n || before.size > 134217728n) throw new Error('GOAL_UNAVAILABLE');
        const hash = createHash('sha256'), buffer = Buffer.allocUnsafe(262144);
        let position = 0;
        while (position < Number(before.size)) {
          const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, Number(before.size) - position), position);
          if (!Number.isSafeInteger(bytesRead) || bytesRead <= 0 || bytesRead > Math.min(buffer.length, Number(before.size) - position)) throw new Error('GOAL_UNAVAILABLE');
          hash.update(buffer.subarray(0, bytesRead)); position += bytesRead;
        }
        diagnostics.emit('read_ready');
        const same = (other: BigIntStats) => other.isFile() && other.dev === before.dev && other.ino === before.ino
          && other.size === before.size && other.mtimeNs === before.mtimeNs && other.ctimeNs === before.ctimeNs;
        if (!same(await handle.stat({ bigint: true })) || !same(await stat(path, { bigint: true })) || await realpath(path) !== path) {
          throw new Error('GOAL_UNAVAILABLE');
        }
        return { hash: hash.digest('hex'), dev: String(before.dev), ino: String(before.ino), size: String(before.size),
          modified: String(before.mtimeNs), changed: String(before.ctimeNs) };
      } finally {
        // A stalled or failed close must retain its capacity, even after timeout.
        if (handle) await handle.close();
        activeFingerprintReads--;
        diagnostics.emit('closed');
      }
    };
    void read().then(value => {
      if (settled) return;
      if (performance.now() >= deadline) { diagnostics.emit('timeout', { timeoutMs: 5000 }); fail(); return; }
      settled = true; clearTimeout(timer); diagnostics.emit('result', { hasResult: true }); resolve(value);
    }, error => { diagnostics.emit('failed', protectedStartDiagnosticError(error)); fail(); });
  });
}

/** Ephemeral review only: user text never enters SQLite or a Grant. */
export class LocalGoalDraft {
  readonly #drafts = new Map<string, Entry>();
  readonly #clock: () => Date;
  private readonly reviewing = new Set<string>();
  private creating = 0;

  constructor(private readonly db: Database.Database, clock: () => Date = () => new Date()) { this.#clock = clock; genuineDrafts.add(this); }

  /** Restrictive, synchronous liveness check; this is not authorization. */
  matchesSnapshot(id: string, expected: ProposalVersion): boolean {
    try {
      if (!genuineDrafts.has(this) || typeof id !== 'string' || !/^goal-[a-z0-9-]{1,100}$/i.test(id)) return false;
      const entry = this.#drafts.get(id);
      const now = this.#clock().getTime();
      return !!entry && this.#drafts.get(id) === entry && Number.isSafeInteger(now) && now >= Date.parse(entry.proposal.createdAt)
        && entry.proposal.proposalVersionId === 'goal-review-' + id.slice(5)
        && now < entry.expires && now < Date.parse(entry.proposal.fullReview?.deadlineAt ?? '')
        && isDeepStrictEqual(entry.proposal, expected);
    } catch { return false; }
  }

  private authority(projectId: string): CatalogAuthority {
    const workspace = findLocalWorkspace(this.db);
    if (!workspace) throw new Error('GOAL_UNAVAILABLE');
    const row = this.db.prepare(`
      SELECT p.canonical_path, r.executable_path, p.snapshot_version, p.row_version AS project_row_version,
        a.agent_id, a.agent_version, a.row_version AS agent_row_version
      FROM projects p JOIN agents a ON a.agent_id=p.default_agent_id AND a.workspace_id=p.workspace_id
      JOIN local_codex_registrations r ON r.agent_id=a.agent_id AND r.workspace_id=a.workspace_id
      WHERE p.workspace_id=? AND p.project_id=? AND p.status='ACTIVE'
    `).get(workspace, projectId) as Omit<CatalogAuthority, 'workspace'> | undefined;
    if (!row || !Number.isSafeInteger(row.snapshot_version) || row.snapshot_version <= 0
      || !Number.isSafeInteger(row.project_row_version) || row.project_row_version <= 0
      || !Number.isSafeInteger(row.agent_row_version) || row.agent_row_version <= 0
      || !isBuiltinCodexFunction(this.db, workspace, row.agent_id, builtinCodexFunctionId(row.agent_id), '1')) throw new Error('GOAL_UNAVAILABLE');
    return { workspace, ...row };
  }

  private prune(now: number): void {
    for (const [id, entry] of this.#drafts) if (entry.expires <= now) this.discard(id);
  }

  discard(id: string): void {
    const entry = this.#drafts.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    this.#drafts.delete(id);
  }

  async create(input: GoalDraftInput): Promise<string> {
    if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).sort().join(',') !== 'criterion,objective,projectId'
      || typeof input.projectId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(input.projectId)
      || !validGoalText(input.objective) || !validGoalText(input.criterion)) throw new Error('GOAL_INVALID');
    const created = this.#clock().getTime();
    if (!Number.isSafeInteger(created)) throw new Error('GOAL_UNAVAILABLE');
    this.prune(created);
    if (this.#drafts.size + this.creating >= 8) throw new Error('GOAL_UNAVAILABLE');
    this.creating += 1;
    try {
    const observed = this.authority(input.projectId);
    const binary = await fingerprintExecutable(observed.executable_path);
    const baselineCommit = await readProjectHeadAsync(observed.canonical_path);
    if (!baselineCommit) throw new Error('GOAL_UNAVAILABLE');
    const authority = this.db.transaction(() => {
      const current = this.authority(input.projectId);
      if (JSON.stringify(current) !== JSON.stringify(observed)) throw new Error('GOAL_UNAVAILABLE');
      return current;
    }).immediate();
    const iso = (offset: number) => new Date(created + offset).toISOString();
    const objective = input.objective.trim();
    const token = randomUUID();
    const draftId = 'goal-' + token;
    const functionId = builtinCodexFunctionId(authority.agent_id);
    const proposal = createH1ReviewedProposal('goal-review-' + token, {
      objective, workspaceId: authority.workspace, projectId: input.projectId, agentId: authority.agent_id, functionId,
      projectSnapshotVersion: String(authority.snapshot_version), agentVersion: authority.agent_version,
      functionVersion: '1', capabilityVersion: '1', baselineCommit,
      createdAt: iso(0), expiresAt: iso(900000), deadlineAt: iso(900000),
      budget: { maxDurationMs: 300000, maxTokens: null, maxCost: null },
      capabilities: [{ id: 'codex-file-write', version: '1' }],
      workItems: [{ id: randomUUID(), projectId: input.projectId, agentId: authority.agent_id, functionId, objective, required: true, dependencies: [] }],
      resources: [{ key: 'project:' + input.projectId, intent: 'WRITE' }],
      allowedActions: ['FILE_WRITE'], forbiddenActions: ['COMMAND', 'NETWORK', 'EXTERNAL_WRITE', 'CREDENTIAL'],
      reconfirmationTriggers: ['Project, Agent, Function, baseline or permissions change'],
      risk: 'HIGH', acceptanceCriteria: [{ criterion: input.criterion.trim(), evidence: 'User review of the resulting Project changes' }]
    });
    const timer = setTimeout(() => this.discard(draftId), 900000);
    timer.unref();
    this.#drafts.set(draftId, { proposal, authority: { catalog: authority, binary }, expires: created + 900000, timer });
    return draftId;
    } finally { this.creating -= 1; }
  }

  async prepare(id: string): Promise<ProposalVersion> {
    if (!/^goal-[a-z0-9-]{1,100}$/i.test(id)) throw new Error('GOAL_UNAVAILABLE');
    const proposal = await this.read('goal-review-' + id.slice(5));
    if (!proposal) throw new Error('GOAL_UNAVAILABLE');
    return proposal;
  }

  async review(id: string, presenter: (proposal: ProposalVersion) => Promise<boolean>): Promise<boolean> {
    if (this.reviewing.has(id)) return false;
    this.reviewing.add(id);
    try { return await presenter(await this.prepare(id)) === true; }
    catch { return false; }
    finally { this.reviewing.delete(id); this.discard(id); }
  }

  async read(id: string): Promise<ProposalVersion | null> {
    try {
      if (!/^goal-review-[a-z0-9-]{1,100}$/i.test(id)) return null;
      const now = this.#clock().getTime();
      if (!Number.isSafeInteger(now)) return null;
      this.prune(now);
      const draftId = 'goal-' + id.slice('goal-review-'.length);
      const entry = this.#drafts.get(draftId);
      if (!entry?.proposal.fullReview || now < Date.parse(entry.proposal.createdAt) || now >= entry.expires) return null;
      const observed = this.authority(entry.proposal.projectId);
      if (JSON.stringify(observed) !== JSON.stringify(entry.authority.catalog)
        || JSON.stringify(await fingerprintExecutable(observed.executable_path)) !== JSON.stringify(entry.authority.binary)
        || await readProjectHeadAsync(observed.canonical_path) !== entry.proposal.baselineCommit) return null;
      const afterHash = this.#clock().getTime();
      if (!Number.isSafeInteger(afterHash) || afterHash >= entry.expires || this.#drafts.get(draftId) !== entry) return null;
      return this.db.transaction(() => {
        if (JSON.stringify(this.authority(entry.proposal.projectId)) !== JSON.stringify(entry.authority.catalog)) return null;
        const reconstructed = createH1ReviewedProposal(id, entry.proposal.fullReview);
        return reconstructed.digest === entry.proposal.digest ? reconstructed : null;
      }).immediate();
    } catch { return null; }
  }
}
