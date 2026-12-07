import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { beforeEach, expect, test, vi } from 'vitest';
import { applyMigrations } from '../../../../packages/persistence/src/sqlite/migration-runner.js';
import { provisionBuiltinCodexFunction } from '../../src/main/local-codex-function.js';
import { LocalGoalDraft } from '../../src/main/local-goal-draft.js';
import { ProtectedGoalAuthorization } from '../../src/main/protected-goal-authorization.js';
import { ProtectedProposalAuthority } from '../../src/main/protected-proposal-authority.js';
import { readProjectHeadAsync } from '../../src/main/async-project-baseline.js';
import { projectGitEnvironment } from '../../src/main/project-git-baseline.js';
import { presentProtectedConsent, presentProtectedQueuedCancellation } from '../../src/main/protected-native-consent.js';

vi.mock('../../src/main/protected-native-consent.js', () => ({ presentProtectedConsent: vi.fn(), presentProtectedCancellation: vi.fn(), presentProtectedQueuedCancellation: vi.fn() }));
vi.mock('../../src/main/async-project-baseline.js', () => ({ readProjectHeadAsync: vi.fn() }));

beforeEach(() => {
  vi.mocked(readProjectHeadAsync).mockReset().mockResolvedValue('a'.repeat(40));
  vi.mocked(presentProtectedConsent).mockReset().mockResolvedValue(true);
  vi.mocked(presentProtectedQueuedCancellation).mockReset().mockResolvedValue(true);
});

async function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'sa-formal-authorization-'));
  const executable = join(root, 'fixture.exe'), project = join(root, 'project');
  writeFileSync(executable, 'synthetic executable, never launched');
  const env = projectGitEnvironment();
  execFileSync('git', ['init', '--quiet', project], { env });
  execFileSync('git', ['-C', project, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'base'], { env });
  vi.mocked(readProjectHeadAsync).mockResolvedValue(execFileSync('git', ['-C', project, 'rev-parse', 'HEAD'], { env, encoding: 'utf8' }).trim());
  const db = new Database(':memory:'); applyMigrations(db);
  db.exec("INSERT INTO workspaces VALUES ('w','local-owner','Local','ACTIVE','2026','2026',1); INSERT INTO agents VALUES ('agent','w','Codex','0.121.0','CONNECTED','AVAILABLE',NULL,1); INSERT INTO projects VALUES ('p','w','P','E:/fixture','e:/fixture','ACTIVE','agent',1,'2026','2026',1); INSERT INTO local_codex_registrations VALUES ('w','agent','E:/fixture/codex.exe','0.121.0','2026')");
  provisionBuiltinCodexFunction(db, 'w', 'agent', '0.121.0');
  db.prepare('UPDATE projects SET canonical_path=?').run(realpathSync(project));
  db.prepare('UPDATE local_codex_registrations SET executable_path=?').run(realpathSync(executable));
  const keys = new Map<string, Buffer>();
  const vault = { create: vi.fn(async (ref: string) => { const key = randomBytes(32); keys.set(ref, Buffer.from(key)); return key; }),
    read: vi.fn(async (ref: string) => keys.has(ref) ? Buffer.from(keys.get(ref)!) : null) };
  let now = '2026-08-01T00:00:00.000Z';
  const clock = () => now;
  const drafts = new LocalGoalDraft(db, () => new Date(clock()));
  const draftId = await drafts.create({ projectId: 'p', objective: 'Private original goal', criterion: 'Original evidence' });
  const command = new ProtectedGoalAuthorization(db, vault, drafts, clock);
  const authority = new ProtectedProposalAuthority(db, vault, clock);
  const task = () => db.prepare('SELECT task_id FROM tasks').pluck().get() as string;
  return { db, vault, drafts, draftId, command, authority, task, advance: () => { now = '2026-08-01T00:01:00.000Z'; },
    close: () => { drafts.discard(draftId); db.close(); rmSync(root, { recursive: true, force: true }); } };
}

test('formal native authorization occurs before any encrypted staging or key allocation', async () => {
  const f = await fixture();
  try {
    const before = f.db.serialize();
    vi.mocked(presentProtectedConsent).mockImplementation(async shown => {
      expect(JSON.parse(shown)).toMatchObject({ proposal: { objective: 'Private original goal', acceptanceCriteria: [{ criterion: 'Original evidence' }] } });
      expect(f.db.serialize().equals(before)).toBe(true);
      expect(f.vault.create).not.toHaveBeenCalled();
      return true;
    });
    const original = await f.command.confirm(f.draftId);
    expect(await f.command.confirm(f.draftId)).toEqual(original);
    expect(presentProtectedConsent).toHaveBeenCalledOnce();
    expect(f.db.prepare('SELECT count(*) FROM execution_attempts').pluck().get()).toBe(1);
    expect(f.db.serialize().includes(Buffer.from('Private original goal'))).toBe(false);
  } finally { f.close(); }
});

test('dismissed authorization leaves both SQLite and the vault unchanged', async () => {
  const f = await fixture();
  try {
    const before = f.db.serialize();
    vi.mocked(presentProtectedConsent).mockResolvedValue(false);
    await expect(f.command.confirm(f.draftId)).rejects.toThrow();
    expect(f.db.serialize().equals(before)).toBe(true);
    expect(f.vault.create).not.toHaveBeenCalled();
  } finally { f.close(); }
});

test.each(['baseline', 'owner', 'function', 'draft', 'availability'] as const)('rejects changed %s at native consent before creating a key or Grant', async change => {
  const f = await fixture();
  try {
    vi.mocked(presentProtectedConsent).mockImplementation(async () => {
      if (change === 'baseline') vi.mocked(readProjectHeadAsync).mockResolvedValue('b'.repeat(40));
      if (change === 'owner') f.db.exec("UPDATE workspaces SET owner_id='other'");
      if (change === 'function') f.db.exec("UPDATE functions SET lifecycle='DISABLED'");
      if (change === 'draft') f.drafts.discard(f.draftId);
      if (change === 'availability') f.db.exec("UPDATE agents SET availability='PAUSED'");
      return true;
    });
    await expect(f.command.confirm(f.draftId)).rejects.toThrow();
    expect(f.vault.create).not.toHaveBeenCalled();
    expect(f.db.prepare('SELECT count(*) FROM authorization_grants').pluck().get()).toBe(0);
  } finally { f.close(); }
});

test('concurrent native authorization creates one original Attempt and transactional failure leaves no execution rows', async () => {
  const f = await fixture();
  try {
    f.db.exec("CREATE TRIGGER reject_start BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT,'fixture'); END");
    const result = await Promise.allSettled([f.command.confirm(f.draftId), f.command.confirm(f.draftId)]);
    expect(result.map(row => row.status)).toEqual(['rejected', 'rejected']);
    expect(presentProtectedConsent).toHaveBeenCalledOnce();
    for (const table of ['authorization_grants','tasks','work_items','execution_attempts','resource_leases','outbox','protected_execution_bindings'])
      expect(f.db.prepare('SELECT count(*) FROM ' + table).pluck().get(), table).toBe(0);
  } finally { f.close(); }
});

test('original protected never-claimed queue withdraws atomically and idempotently after its Lease expires', async () => {
  const f = await fixture();
  try {
    await f.command.confirm(f.draftId);
    const grant = f.db.prepare('SELECT * FROM authorization_grants').get();
    f.advance();
    expect(await f.authority.cancelQueued(f.task())).toBe('CANCELLED');
    expect(await f.authority.cancelQueued(f.task())).toBe('CANCELLED');
    expect(presentProtectedQueuedCancellation).toHaveBeenCalledOnce();
    expect(['tasks','work_items','execution_attempts','outbox','resource_leases'].map(table => f.db.prepare('SELECT state FROM ' + table).pluck().get()))
      .toEqual(['CANCELLED','CANCELLED','CANCELLED','CANCELLED','RELEASED']);
    expect(f.db.prepare('SELECT * FROM authorization_grants').get()).toEqual(grant);
    await expect(f.command.confirm(f.draftId)).rejects.toThrow();
    expect(f.db.prepare('SELECT count(*) FROM execution_attempts').pluck().get()).toBe(1);
  } finally { f.close(); }
});

test.each(['claim', 'receipt', 'owner', 'extra-work', 'unknown', 'sql-failure'] as const)('protected withdraw refuses %s during native confirmation without partial release', async fault => {
  const f = await fixture();
  try {
    const original = await f.command.confirm(f.draftId);
    let before: Buffer | undefined;
    vi.mocked(presentProtectedQueuedCancellation).mockImplementation(async () => {
      if (fault === 'claim') f.db.prepare("UPDATE outbox SET state='DISPATCHING',claim_token='00000000-0000-4000-8000-000000000000'").run();
      if (fault === 'receipt') f.db.prepare('INSERT INTO protected_start_receipts VALUES (?,?,?,?)').run(original.attemptId, Buffer.alloc(12), Buffer.from('opaque'), Buffer.alloc(16));
      if (fault === 'owner') f.db.exec("UPDATE workspaces SET owner_id='other'");
      if (fault === 'extra-work') f.db.exec("DROP TRIGGER protected_work_item_insert; INSERT INTO work_items SELECT 'other',task_id,agent_id,function_id,'WAITING' FROM work_items");
      if (fault === 'unknown') f.db.exec("UPDATE execution_attempts SET state='UNKNOWN'");
      if (fault === 'sql-failure') f.db.exec("CREATE TRIGGER reject_cancel BEFORE UPDATE ON resource_leases WHEN NEW.state='RELEASED' BEGIN SELECT RAISE(ABORT,'fixture'); END");
      before = f.db.serialize(); return true;
    });
    expect(await f.authority.cancelQueued(f.task())).toBe('NOT_CANCELLABLE');
    expect(presentProtectedQueuedCancellation).toHaveBeenCalledOnce();
    expect(f.db.serialize().equals(before!)).toBe(true);
    expect(f.db.prepare('SELECT state FROM resource_leases').pluck().get()).toBe('ACTIVE');
  } finally { f.close(); }
});

test('a claimed original Attempt cannot be withdrawn or replaced by repeated confirmation', async () => {
  const f = await fixture();
  try {
    const original = await f.command.confirm(f.draftId);
    await f.authority.claimQueued({ workspaceId: 'w', projectId: 'p', proposalVersionId: 'goal-review-' + f.draftId.slice(5) });
    const before = f.db.serialize();
    expect(await f.authority.cancelQueued(f.task())).toBe('NOT_CANCELLABLE');
    expect(presentProtectedQueuedCancellation).not.toHaveBeenCalled();
    await expect(f.command.confirm(f.draftId)).rejects.toThrow();
    expect(f.db.serialize().equals(before)).toBe(true);
    expect(f.db.prepare('SELECT attempt_id FROM execution_attempts').pluck().get()).toBe(original.attemptId);
  } finally { f.close(); }
});

test.each(['mac', 'ciphertext', 'foreign-task', 'locked-owner', 'fence', 'registry-key'] as const)('protected withdraw rejects %s before prompting or writing', async fault => {
  const f = await fixture();
  try {
    await f.command.confirm(f.draftId);
    if (fault === 'mac') f.db.exec("DROP TRIGGER protected_execution_context_no_update; UPDATE protected_execution_context SET approval_tag='hmac-sha256:'||lower(hex(zeroblob(32)))");
    if (fault === 'ciphertext') f.db.exec('DROP TRIGGER protected_payloads_no_update; UPDATE protected_payloads SET ciphertext=zeroblob(length(ciphertext))');
    if (fault === 'locked-owner') f.db.exec("UPDATE workspaces SET status='LOCKED'");
    if (fault === 'fence') f.db.exec('DROP TRIGGER protected_lease_update; UPDATE resource_leases SET fencing_token=fencing_token+1');
    if (fault === 'registry-key') f.db.exec("DROP TRIGGER protected_proposal_bindings_immutable_update; UPDATE protected_proposal_bindings SET key_ref='conflicting-key'");
    const before = f.db.serialize();
    expect(await f.authority.cancelQueued(fault === 'foreign-task' ? 'foreign-task' : f.task())).toBe('NOT_CANCELLABLE');
    expect(presentProtectedQueuedCancellation).not.toHaveBeenCalled();
    expect(f.db.serialize().equals(before)).toBe(true);
  } finally { f.close(); }
});

test('the preconsented queue entry is not callable through a JavaScript prototype property', async () => {
  const f = await fixture();
  try { expect(Reflect.get(f.authority, 'confirmAndQueueOnce')).toBeUndefined(); }
  finally { f.close(); }
});

test('registry key changes during the native withdraw wait veto release without any partial writes', async () => {
  const f = await fixture();
  try {
    await f.command.confirm(f.draftId);
    let before: Buffer | undefined;
    vi.mocked(presentProtectedQueuedCancellation).mockImplementation(async () => {
      f.db.exec("DROP TRIGGER protected_proposal_bindings_immutable_update; UPDATE protected_proposal_bindings SET key_ref='conflicting-key'");
      before = f.db.serialize(); return true;
    });
    expect(await f.authority.cancelQueued(f.task())).toBe('NOT_CANCELLABLE');
    expect(f.db.serialize().equals(before!)).toBe(true);
  } finally { f.close(); }
});

test('a failed queued-only native presenter never approves or releases an original protected queue', async () => {
  const f = await fixture();
  try {
    await f.command.confirm(f.draftId);
    vi.mocked(presentProtectedQueuedCancellation).mockRejectedValue(new Error('native presenter unavailable'));
    const before = f.db.serialize();
    expect(await f.authority.cancelQueued(f.task())).toBe('NOT_CANCELLABLE');
    expect(f.db.serialize().equals(before)).toBe(true);
  } finally { f.close(); }
});
