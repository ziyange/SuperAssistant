/* global URL */
import { spawn } from 'node:child_process';
import { deepStrictEqual } from 'node:assert';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import process from 'node:process';
import { vi } from 'vitest';
import { AppServerExecutionClient } from '../../../../packages/codex-adapter/src/app-server-execution-client.js';
import { LocalDecisionResume } from '../../src/main/decision-resume.js';
import { NativeDecisionResolution } from '../../src/main/native-decision-resolution.js';
import { LocalDecisionCatalog } from '../../src/main/decision-ipc.js';
import { afterEach, expect, test } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createH1ReviewedProposal, createDecision } from '@super-assistant/domain';
import { createFoundationDatabase, SqliteProposalRepository, SqliteExecutionRepository, SqliteDecisionRepository, SqliteResourceLeaseRepository, SqliteOutboxRepository } from '@super-assistant/persistence';
import { CodexAttemptRecovery } from '../../src/main/codex-attempt-recovery.js';
const opened = new Set<ReturnType<typeof createFoundationDatabase>>();
const directories: string[] = [];
afterEach(() => { for (const db of opened) if (db.open) db.close(); opened.clear(); for (const dir of directories.splice(0)) rmSync(dir, { recursive: true }); });
const now = '2026-11-19T00:00:00.000Z', expires = '2026-11-20T00:00:00.000Z';
const identity = { principalHash: '5436e781e3c2db4e810e7e5bc12feb86b6a01a2521a0a49f9f598adb6f4fb483', executable: join(tmpdir(), 'codex.exe'), binaryHash: 'a'.repeat(64), version: '0.121.0' };
const receipt = { attemptId: 'original', claim: 'owned-claim', threadId: 'thread', turnId: 'turn', cwd: join(tmpdir(), 'sa-worktree') };

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'sa-reconcile-')); directories.push(root);
  const file = join(root, 'control.sqlite'), db = createFoundationDatabase(file); opened.add(db);
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run('local','local-owner','Local','ACTIVE',now,now,1);
  db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('agent','local','Codex',identity.version,'CONNECTED','AVAILABLE',null,1);
  db.prepare('INSERT INTO local_codex_registrations (workspace_id,agent_id,executable_path,observed_version,updated_at) VALUES (?,?,?,?,?)').run('local','agent',identity.executable,identity.version,now);
  db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('project','local','Project','project','project','ACTIVE','agent',1,now,now,1);
  db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('func','agent','Develop','1','ACTIVE');
  const review = createH1ReviewedProposal('approval', {
    objective:'Write a report',workspaceId:'local',projectId:'project',agentId:'agent',functionId:'func',projectSnapshotVersion:'1',agentVersion:identity.version,functionVersion:'1',capabilityVersion:'1',baselineCommit:'b'.repeat(40),createdAt:now,expiresAt:expires,deadlineAt:expires,
    budget:{maxDurationMs:5000,maxTokens:null,maxCost:null},capabilities:[{id:'write',version:'1'}],
    workItems:[{id:'work',projectId:'project',agentId:'agent',functionId:'func',objective:'Write a report',required:true,dependencies:[]}],
    resources:[{key:'project:project',intent:'WRITE'}],allowedActions:['FILE_WRITE'],forbiddenActions:['COMMAND'],reconfirmationTriggers:['scope'],risk:'LOW',acceptanceCriteria:[{criterion:'report exists',evidence:'report'}]
  });
  new SqliteProposalRepository(db).save(review);
  db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('grant','approval',review.digest,'local-owner','confirm','["FILE_WRITE"]','ISSUED',now,expires);
  new SqliteExecutionRepository(db,()=>now).createAuthorizedExecution({taskId:'task',workItemId:'work',attemptId:'original',leaseId:'lease',requestId:'req',idempotencyKey:'approval',workspaceId:'local',projectId:'project',agentId:'agent',functionId:'func',proposalVersionId:'approval',authorizationGrantId:'grant',resourceKey:'project:project',fencingToken:1,createdAt:now});
  db.exec("UPDATE outbox SET state='DISPATCHING',claim_token='owned-claim'");
  return { db, file, recovery:new CodexAttemptRecovery(db) };
}


test('directed resume claim cannot consume a pending start or another Decision', () => {
  const { db, recovery } = setup(); recovery.recordStart(identity, receipt);
  db.exec("UPDATE execution_attempts SET state='WAITING_USER'");
  const repo = new SqliteDecisionRepository(db, () => 'local-owner', () => now);
  repo.create(createDecision({ decisionId: 'decision', workspaceId: 'local', projectId: 'project', taskId: 'task', workItemId: 'work', question: 'Continue?', level: 'L3', createdAt: now }));
  repo.resolveAndEnqueueResume('decision', { resolutionId: 'resolution', idempotencyKey: 'answer', actorId: 'local-owner', option: 'ALLOW', resolvedAt: now });
  const outbox = new SqliteOutboxRepository(db, () => now);
  // eslint-disable-next-line no-unused-vars -- parameter names describe the directed claim API.
  const claim = Reflect.get(outbox, 'claimResume') as undefined | ((decision: string, attempt: string) => unknown);
  expect(typeof claim).toBe('function');
  const before = db.serialize(); expect(claim!.call(outbox, 'foreign', 'original')).toBeNull(); deepStrictEqual(db.serialize(), before, 'SQLite snapshot changed');
  expect(claim!.call(outbox, 'decision', 'foreign')).toBeNull(); deepStrictEqual(db.serialize(), before, 'SQLite snapshot changed');
  expect(claim!.call(outbox, 'decision', 'original')).toMatchObject({ messageId: 'resume:decision', attemptId: 'original', kind: 'resume' });
  expect(claim!.call(outbox, 'decision', 'original')).toBeNull();
  expect(db.prepare("SELECT state FROM outbox WHERE message_type='start'").pluck().get()).toBe('ACKNOWLEDGED');
});

async function live(mode = 'normal', guard: () => Promise<boolean> = async () => true, clock = () => now) {
  const f = setup(), runtime = { ...identity, principalHash: createHash('sha256').update('codex-personal-v1:fixture@example.invalid:plus').digest('hex') };
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../../../packages/codex-adapter/tests/fixtures/decision-app-server.mjs', import.meta.url)), mode], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const closed = once(child, 'close'), writes = vi.spyOn(child.stdin, 'write');
  const client = new AppServerExecutionClient(child, runtime.version, runtime.principalHash, async actual => actual === child,
    () => f.recovery.markUnknown(runtime, receipt), actual => { try { f.recovery.recordStart(runtime, { ...receipt, ...actual }); return true; } catch { return false; } });
  const changed: string[] = [], service = new LocalDecisionResume(f.db, id => changed.push(id), clock);
  service.connect({ attemptId: 'original', claim: receipt.claim, runtime, client, verify: guard });
  await client.initialize(); await client.start(receipt.cwd, 'Write a report');
  await vi.waitFor(() => expect(f.db.prepare('SELECT count(*) FROM decisions').pluck().get()).toBe(1));
  const id = f.db.prepare('SELECT decision_id FROM decisions').pluck().get() as string;
  return { ...f, service, client, writes, changed, id,
    close: async () => { client.dispose(); if (!child.stdin.destroyed) child.stdin.end(); await closed; } };
}

function important(db: ReturnType<typeof createFoundationDatabase>) {
  return { grants: db.prepare('SELECT * FROM authorization_grants').all(), receipts: db.prepare('SELECT * FROM codex_start_receipts').all(),
    leases: db.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,renewed_at,expires_at,released_at FROM resource_leases').all() };
}

test.each(['ALLOW','DENY'] as const)('native review delivers %s to the original live request once without settling execution', async option => {
  const f = await live('duplicate');
  try {
    const before = important(f.db); let prompts = 0;
    const review = new NativeDecisionResolution(f.db, new SqliteDecisionRepository(f.db, () => 'local-owner', () => now), async context => {
      prompts++; expect(context.input?.question).toBe('Continue within the approved task scope?'); expect(context.input?.options.map(item => item.label)).toEqual(['Allow','Deny']); return option;
    }, () => now, f.service);
    expect(await review.review(f.id)).toBe('RECORDED'); expect(await review.review(f.id)).toBe('UNAVAILABLE');
    expect(prompts).toBe(1); await f.service.deliver(f.id);
    expect(f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result)).toEqual([{ id: 501, result: { answers: { choice: { answers: [option === 'ALLOW' ? 'Allow' : 'Deny'] } } } }]);
    expect(f.db.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{ attempt_id: 'original', state: 'WAITING_USER' }]);
    expect(f.db.prepare("SELECT state FROM outbox WHERE message_type='resume'").pluck().get()).toBe('ACKNOWLEDGED');
    expect(new LocalDecisionCatalog(f.db).get(f.id)).toMatchObject({ status: 'RESOLVED', resumeDelivery: 'DELIVERED' });
    expect(important(f.db)).toEqual(before); expect(f.changed.length).toBeGreaterThanOrEqual(3);
    expect(f.db.serialize().includes('Continue within the approved task scope?')).toBe(false);
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
  } finally { await f.close(); }
}, 15000);

test('lost original reply acknowledgement quarantines once and restart cannot resend', async () => {
  const f = await live('lost-ack');
  try {
    const before = important(f.db);
    const review = new NativeDecisionResolution(f.db, new SqliteDecisionRepository(f.db, () => 'local-owner', () => now), async () => 'ALLOW', () => now, f.service);
    expect(await review.review(f.id)).toBe('RECORDED');
    expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('UNKNOWN');
    expect(f.db.prepare("SELECT state FROM outbox WHERE message_type='resume'").pluck().get()).toBe('RECONCILING');
    expect(new LocalDecisionCatalog(f.db).get(f.id)).toMatchObject({ resumeDelivery: 'RECONCILING' });
    const snapshot = f.db.serialize();
    const restarted = new LocalDecisionResume(f.db, () => {}, () => now);
    await expect(restarted.deliver(f.id)).rejects.toThrow(); expect(f.db.serialize()).toEqual(snapshot);
    expect(important(f.db)).toEqual(before);
  } finally { await f.close(); }
}, 15000);

test.each(['baseline','grant','lease','owner'] as const)('a changed %s during native review saves and sends nothing', async changed => {
  const f = await live();
  try {
    const review = new NativeDecisionResolution(f.db, new SqliteDecisionRepository(f.db, () => 'local-owner', () => now), async () => {
      if (changed === 'baseline') f.db.exec('UPDATE projects SET snapshot_version=2');
      if (changed === 'grant') f.db.exec("UPDATE authorization_grants SET status='REVOKED'");
      if (changed === 'lease') f.db.exec("UPDATE resource_leases SET state='RELEASING'");
      if (changed === 'owner') f.db.exec("UPDATE workspaces SET owner_id='foreign'");
      return 'ALLOW';
    }, () => now, f.service);
    expect(await review.review(f.id)).toBe('UNAVAILABLE');
    expect(f.db.prepare('SELECT status FROM decisions').pluck().get()).toBe('OPEN');
    expect(f.db.prepare("SELECT count(*) FROM outbox WHERE message_type='resume'").pluck().get()).toBe(0);
    expect(f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result)).toEqual([]);
  } finally { await f.close(); }
}, 15000);

test('an authorization change during the async owner guard is rejected before the original stream write', async () => {
  let mutate = () => {};
  const f = await live('normal', async () => { mutate(); return true; });
  try {
    mutate = () => f.db.exec('UPDATE projects SET snapshot_version=2');
    const review = new NativeDecisionResolution(f.db, new SqliteDecisionRepository(f.db, () => 'local-owner', () => now), async () => 'ALLOW', () => now, f.service);
    expect(await review.review(f.id)).toBe('RECORDED');
    expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('UNKNOWN');
    expect(f.db.prepare("SELECT state FROM outbox WHERE message_type='resume'").pluck().get()).toBe('RECONCILING');
    expect(f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result)).toEqual([]);
  } finally { await f.close(); }
}, 15000);

test('an unconnected original question cannot be confirmed after restart', async () => {
  const f = await live();
  try {
    const restarted = new LocalDecisionResume(f.db, () => {}, () => now), before = f.db.serialize(); let prompts = 0;
    const review = new NativeDecisionResolution(f.db, new SqliteDecisionRepository(f.db, () => 'local-owner', () => now), async () => { prompts++; return 'ALLOW'; }, () => now, restarted);
    expect(await review.review(f.id)).toBe('UNAVAILABLE'); expect(prompts).toBe(0); expect(f.db.serialize()).toEqual(before);
  } finally { await f.close(); }
}, 15000);


test('an owned Lease renewal retains the immutable request and can deliver within the renewed window', async () => {
  let time = now; const clock = () => time;
  const f = await live('normal', async () => true, clock);
  try {
    time = '2026-11-19T00:00:01.000Z';
    expect(new SqliteResourceLeaseRepository(f.db, clock).renew({ leaseId: 'lease', attemptId: 'original', fencingToken: 1 })).toBe(true);
    const review = new NativeDecisionResolution(f.db, new SqliteDecisionRepository(f.db, () => 'local-owner', clock), async () => 'ALLOW', clock, f.service);
    expect(await review.review(f.id)).toBe('RECORDED');
    expect(f.db.prepare("SELECT state FROM outbox WHERE message_type='resume'").pluck().get()).toBe('ACKNOWLEDGED');
    expect(f.db.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{ attempt_id: 'original', state: 'WAITING_USER' }]);
  } finally { await f.close(); }
}, 15000);


test.each(['native snapshot','resolution callback','expired Grant callback'] as const)('expired Lease watermark survives rejection in the %s and prevents clock rollback', async stage => {
  let time = now; const clock = () => time;
  const f = await live('normal', async () => true, clock);
  try {
    const repo = new SqliteDecisionRepository(f.db, () => 'local-owner', clock);
    const expiry = stage === 'expired Grant callback' ? expires : '2026-11-19T00:00:30.000Z';
    if (stage === 'native snapshot') time = expiry;
    const port = stage !== 'native snapshot' ? { resolveAndEnqueueResume(...args: Parameters<typeof repo.resolveAndEnqueueResume>) {
      time = expiry; return repo.resolveAndEnqueueResume(...args);
    } } as SqliteDecisionRepository : repo;
    const review = new NativeDecisionResolution(f.db, port, async () => 'ALLOW', clock, f.service);
    expect(await review.review(f.id)).toBe('UNAVAILABLE');
    expect(f.db.prepare('SELECT last_observed_at FROM resource_leases').pluck().get()).toBe(expiry);
    time = '2026-11-19T00:00:01.000Z';
    expect(new SqliteResourceLeaseRepository(f.db, clock).renew({ leaseId: 'lease', attemptId: 'original', fencingToken: 1 })).toBe(false);
    expect(await review.review(f.id)).toBe('UNAVAILABLE');
    expect(f.db.prepare('SELECT status FROM decisions').pluck().get()).toBe('OPEN');
    expect(f.db.prepare("SELECT count(*) FROM outbox WHERE message_type='resume'").pluck().get()).toBe(0);
  } finally { await f.close(); }
}, 15000);


test.each(['connect','capture'] as const)('expired Lease observation commits without creating a Decision on %s rejection', stage => {
  const f = setup(); let time = now; const clock = () => time;
  type Owner = Parameters<LocalDecisionResume['connect']>[0];
  type Input = NonNullable<ReturnType<Owner['client']['pendingUserInput']>>;
  const input: Input = Object.freeze({ sessionHash: 'a'.repeat(64), requestHash: 'b'.repeat(64), payloadHash: 'c'.repeat(64), header: 'Question', question: 'Continue?', options: Object.freeze([{ label: 'Allow', description: 'Continue' }, { label: 'Deny', description: 'Refuse' }]) });
  // eslint-disable-next-line no-unused-vars -- controlled private receiver contract.
  let receive!: (value: Input) => boolean;
  let started = false;
  const client: Owner['client'] = { bindUserInput: callback => { receive = callback; }, pendingUserInput: () => input,
    status: () => started ? 'WAITING_USER' : 'NEW', activeContext: () => ({ ...receipt, version: identity.version, principalHash: identity.principalHash, sessionHash: input.sessionHash }), answerUserInput: async () => { throw Error('must not send'); } };
  const service = new LocalDecisionResume(f.db, () => {}, clock), expiry = '2026-11-19T00:00:30.000Z';
  const owner = { attemptId: 'original', claim: receipt.claim, runtime: identity, client, verify: async () => true };
  if (stage === 'connect') { time = expiry; expect(() => service.connect(owner)).toThrow(); }
  else { service.connect(owner); f.recovery.recordStart(identity, receipt); started = true; time = expiry; expect(receive(input)).toBe(false); }
  expect(f.db.prepare('SELECT last_observed_at FROM resource_leases').pluck().get()).toBe(expiry);
  expect(f.db.prepare('SELECT count(*) FROM decisions').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM decision_request_bindings').pluck().get()).toBe(0);
  time = '2026-11-19T00:00:01.000Z';
  expect(new SqliteResourceLeaseRepository(f.db, clock).renew({ leaseId: 'lease', attemptId: 'original', fencingToken: 1 })).toBe(false);
});
