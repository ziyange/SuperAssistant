/* eslint-disable no-unused-vars -- Controlled fault callback types name their boundary arguments. */
import { Buffer } from 'node:buffer';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import { expect, test, vi } from 'vitest';
import { createH1ReviewedProposal } from '@super-assistant/domain';
import { applyMigrations } from '../../../../packages/persistence/src/sqlite/migration-runner.js';
import { ProtectedProposalAuthority } from '../../src/main/protected-proposal-authority.js';

vi.mock('../../dist/main/protected-native-consent.js', () => ({
  presentProtectedConsent: vi.fn(async () => true), presentProtectedCancellation: vi.fn(async () => false)
}));

const fixtureScope = { workspaceId: 'broker-w', projectId: 'broker-p', proposalVersionId: 'broker-proposal' };
async function brokerFixture(options: { budgetMs?: number; initialized?: boolean } = {}) {
  // Load the actual production main build, including its ordinary ../native path.
  const module = async (name: string) => import('../../dist/main/' + name + '.js');
  const [{ NativeConfinedOwner }, { verifyTrustedRuntimeInstallation }, { ProtectedBrokerTransport },
    { ProtectedEffectBroker, readProtectedBrokerDrain }, { ProtectedProposalAuthority: Authority },
    { ProtectedKeyReservations }, { ReservedPayloadService }, { EncryptedProposalStore },
    { builtinCodexFunctionId, provisionBuiltinCodexFunction }, { GitWorktreeService }] = await Promise.all([
    module('native-confined-owner'), module('trusted-runtime-installation'), module('protected-broker-transport'),
    module('protected-effect-broker'), module('protected-proposal-authority'), module('protected-key-reservations'),
    module('reserved-payload-service'), module('encrypted-proposal-store'), module('local-codex-function'), module('worktree-service')
  ]);
  // Windows TEMP may be an 8.3 alias. Register the same long path the native handle reports.
  const parent = mkdtempSync(join(realpathSync.native(tmpdir()), 'sa-real-file-broker-'));
  const resources: Array<() => void | Promise<void>> = [];
  let disposed = false;
  const dispose = async () => {
    if (disposed) return;
    disposed = true;
    const errors: unknown[] = [];
    for (const close of [...resources].reverse()) { try { await close(); } catch (error) { errors.push(error); } }
    if (errors.length) throw new AggregateError(errors, 'Owned broker resources remain uncertain');
    rmSync(parent, { recursive: true, force: true });
  };
  try {
  const project = join(parent, 'project'), installed = join(parent, 'installed');
  mkdirSync(project); mkdirSync(join(installed, 'dist', 'native'), { recursive: true });
  const git = (args: string[]) => execFileSync('git', ['--no-optional-locks', '-C', project, ...args],
    { encoding: 'utf8', windowsHide: true, timeout: 4000, stdio: 'pipe' }).trim();
  git(['init', '--initial-branch=main']); git(['config', '--local', 'user.name', 'Broker fixture']);
  git(['config', '--local', 'user.email', 'broker@example.invalid']);
  writeFileSync(join(project, 'README.md'), 'audited baseline\n'); git(['add', 'README.md']);
  git(['-c', 'commit.gpgsign=false', 'commit', '-m', 'owned broker baseline']); const baseline = git(['rev-parse', 'HEAD']);
  copyFileSync(process.execPath, join(installed, 'runtime.exe'));
  copyFileSync(resolve('apps/desktop/native/build/Release/protected_mcp_bridge.exe'), join(installed, 'dist/native/protected_mcp_bridge.exe'));
  const certificate = execFileSync(join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', String.raw`Import-Module Microsoft.PowerShell.Security -ErrorAction Stop; (Get-AuthenticodeSignature -LiteralPath $env:SA_BROKER_SIGNED_RUNTIME).SignerCertificate.GetCertHashString([System.Security.Cryptography.HashAlgorithmName]::SHA256).ToLowerInvariant()`],
    { encoding: 'utf8', windowsHide: true, timeout: 15000, stdio: 'pipe', env: {
      SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, SA_BROKER_SIGNED_RUNTIME: process.execPath,
      PSModulePath: join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/Modules')
    } }).trim();
  expect(certificate).toMatch(/^[a-f0-9]{64}$/);
  const entries = ['runtime.exe', 'dist/native/protected_mcp_bridge.exe'].map(path => {
    const bytes = readFileSync(join(installed, path));
    return { path, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length };
  });
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const manifest = Buffer.from(JSON.stringify({ version: 1, entries }));
  const installation = verifyTrustedRuntimeInstallation(installed, manifest, sign(null, manifest, privateKey), {
    manifestPublicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(), requiredPaths: entries.map(entry => entry.path),
    signedImages: [{ path: 'runtime.exe', certificateSha256: certificate }]
  });
  resources.push(() => { expect(installation.close()).toBe(true); });
  const db = new Database(':memory:'); resources.push(() => { db.close(); }); applyMigrations(db);
  const keys = new Map<string, Buffer>();
  let readHook: (() => void | Promise<void>) | undefined;
  resources.push(() => { for (const key of keys.values()) key.fill(0); });
  const vault = { async create(ref: string) { const key = randomBytes(32); keys.set(ref, Buffer.from(key)); return key; },
    async read(ref: string) { await readHook?.(); const key = keys.get(ref); return key ? Buffer.from(key) : null; } };
  db.prepare("INSERT INTO workspaces VALUES ('broker-w','local-owner','Owned','ACTIVE','2026','2026',1)").run();
  db.prepare("INSERT INTO agents VALUES ('broker-agent','broker-w','Codex','0.121.0','CONNECTED','AVAILABLE',NULL,1)").run();
  db.prepare("INSERT INTO projects VALUES ('broker-p','broker-w','Owned',?,?,'ACTIVE','broker-agent',1,'2026','2026',1)").run(project, project);
  db.prepare("INSERT INTO local_codex_registrations VALUES ('broker-w','broker-agent',?,'0.121.0','2026')").run(realpathSync(process.execPath));
  provisionBuiltinCodexFunction(db, 'broker-w', 'broker-agent', '0.121.0');
  const proposal = createH1ReviewedProposal(fixtureScope.proposalVersionId, {
    objective: 'write one owned regular file', workspaceId: fixtureScope.workspaceId, projectId: fixtureScope.projectId,
    agentId: 'broker-agent', functionId: builtinCodexFunctionId('broker-agent'),
    projectSnapshotVersion: '1', agentVersion: '0.121.0', functionVersion: '1', capabilityVersion: '1', baselineCommit: baseline,
    createdAt: '2026-01-01T00:00:00.000Z', expiresAt: '2027-01-01T00:00:00.000Z', deadlineAt: '2027-01-01T00:00:00.000Z',
    budget: { maxDurationMs: options.budgetMs ?? 5000, maxTokens: null, maxCost: null }, capabilities: [{ id: 'codex-file-write', version: '1' }],
    workItems: [{ id: 'broker-work', projectId: 'broker-p', agentId: 'broker-agent', functionId: builtinCodexFunctionId('broker-agent'),
      objective: 'write one owned regular file', required: true, dependencies: [] }],
    resources: [{ key: 'project:broker-p', intent: 'WRITE' }], allowedActions: ['FILE_WRITE'],
    forbiddenActions: ['COMMAND', 'NETWORK', 'EXTERNAL_WRITE', 'CREDENTIAL'], reconfirmationTriggers: ['change'], risk: 'HIGH',
    acceptanceCriteria: [{ criterion: 'original authorized file bytes', evidence: 'real LPAC broker test' }]
  });
  const store = new EncryptedProposalStore(new ReservedPayloadService(db, new ProtectedKeyReservations(db), vault));
  await store.save(fixtureScope, proposal);
  db.prepare("INSERT INTO proposal_authority_refs VALUES (?, ?, ?, 'PROTECTED', 1, ?)")
    .run(fixtureScope.proposalVersionId, fixtureScope.workspaceId, fixtureScope.projectId, proposal.createdAt);
  db.prepare(`INSERT INTO protected_proposal_bindings SELECT ?, 'PROTECTED', ?, ?, record_id,key_ref,'PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1'
    FROM protected_payloads WHERE record_id=?`).run(fixtureScope.proposalVersionId, fixtureScope.workspaceId, fixtureScope.projectId, fixtureScope.proposalVersionId);
  let now = '2026-08-01T00:00:00.000Z';
  const authority = new Authority(db, vault, () => now, () => Date.parse(now));
  await authority.confirmAndQueue(fixtureScope); const claim = await authority.claimQueuedContext(fixtureScope);
  const checkout = new GitWorktreeService().create({ projectId: fixtureScope.projectId, taskId: claim.taskId,
    projectPath: project, worktreeRoot: join(parent, 'worktrees'), baselineCommit: baseline });
  db.prepare("INSERT INTO managed_worktrees VALUES (?,?,?,?,?,?,'ACTIVE','2026')")
    .run(claim.taskId, fixtureScope.projectId, checkout.path, checkout.branch, baseline, checkout.resourceKey);
  const owner = await NativeConfinedOwner.startBroker(installation, join(parent, 'runtime'), claim.attemptId);
  resources.push(async () => {
    expect(await owner.stop()).toBe('TERMINATED_UNVERIFIED'); expect(owner.cleanup()).toBe(true);
  });
  const accepting = ProtectedBrokerTransport.accept(owner);
  void accepting.catch(() => undefined);
  await owner.write(Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'owned-test', version: '1' } } }) + '\n'));
  const transport = await accepting;
  resources.push(async () => { await transport.close(); });
  const identity = (await module('native-confined-owner')).nativeBrokerIdentity(owner);
  const writer = await authority.prepareReceipt(fixtureScope, claim.claimToken, { cwd: checkout.path, principalHash: identity.principalHash });
  resources.push(() => writer.dispose());
  expect(writer.record({ threadId: 'owned-thread', turnId: 'owned-turn', cwd: checkout.path, principalHash: identity.principalHash })).toBe(true);
  writer.dispose();
  const broker = await ProtectedEffectBroker.create(authority, fixtureScope, claim.claimToken, transport);
  let expectedUnknown = false;
  resources.push(async () => {
    const proof = await broker.stopAccepting();
    if (expectedUnknown) expect(proof, 'An uncertain operation cannot produce a drain credential').toBeNull();
    else expect(proof, 'Known file and channel drain required for cleanup').not.toBeNull();
  });
  let nextId = 2;
  let replyBuffer = Buffer.alloc(0);
  const readReply = async () => {
    const deadline = Date.now() + 10000;
    while (!replyBuffer.includes(10) && Date.now() < deadline) {
      const chunk = await owner.read(); if (chunk === null) throw new Error('Owned bridge output closed');
      replyBuffer = Buffer.concat([replyBuffer, chunk]); if (replyBuffer.length > 1048576) throw new Error('Oversized fixture reply');
    }
    const newline = replyBuffer.indexOf(10);
    if (newline < 0) throw new Error('Owned bridge reply unavailable');
    const bytes = replyBuffer.subarray(0, newline); replyBuffer = replyBuffer.subarray(newline + 1);
    return JSON.parse(bytes.toString('utf8'));
  };
  const send = async (method: string, params?: unknown) => {
    const id = nextId++; await owner.write(Buffer.from(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }) + '\n'));
    const reply = await readReply(); expect(reply.id).toBe(id); return reply;
  };
  expect((await readReply()).result.protocolVersion).toBe('2025-06-18');
  if (options.initialized !== false) await owner.write(Buffer.from('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'));
  return { db, authority, owner, broker, send, readReply, checkout, readProtectedBrokerDrain, parent, claim, git, baseline,
    restartAuthority() { return new Authority(db, vault, () => now, () => Date.parse(now)); },
    expectUnknown() { expectedUnknown = true; },
    setReadHook(hook: (() => void | Promise<void>) | undefined) { readHook = hook; },
    setClock(value: string) { now = value; },
    cleanup: dispose };
  } catch (error) {
    try { await dispose(); } catch (cleanup) { throw new AggregateError([error, cleanup], 'Broker initialization and cleanup failed'); }
    throw error;
  }
}

test('forged file effect permits are rejected before touching a target or Lease', async () => {
  const db = new Database(':memory:'); applyMigrations(db);
  const authority = new ProtectedProposalAuthority(db, { create: async () => randomBytes(32), read: async () => null });
  try {
    const before = db.serialize();
    const write = Reflect.get(authority, 'writeFileEffect');
    expect(typeof write, 'Only an original authenticated effect permit may reach native writes').toBe('function');
    await expect(Reflect.apply(write, authority, [Object.freeze({ attemptId: 'forged', leaseId: 'forged', fencingToken: 1 }),
      { write: () => { throw new Error('FORGED_TARGET_REACHED'); }, isCurrent: () => true }, 'result.txt', Buffer.from('unauthorized')]))
      .rejects.toThrow('PROTECTED_EFFECT_DENIED');
    expect(db.serialize().equals(before)).toBe(true);
  } finally { db.close(); }
});

test('a forged transport cannot construct a file effect Broker or a drain credential', async () => {
  const modulePath = '../../src/main/protected-effect-broker.js';
  const { ProtectedEffectBroker, readProtectedBrokerDrain } = await import(modulePath);
  expect(readProtectedBrokerDrain({ kind: 'PROTECTED_BROKER_DRAINED' })).toBeNull();
  await expect(ProtectedEffectBroker.create({ prepareFileEffects: () => { throw new Error('FORGED_AUTHORITY_REACHED'); } },
    { workspaceId: 'w', projectId: 'p', proposalVersionId: 'pv' }, 'forged', { isCurrent: () => true }))
    .rejects.toThrow('PROTECTED_EFFECT_DENIED');
});

test('a real original LPAC completes one authenticated file effect and drains without releasing its Lease', async () => {
  const fixture = await brokerFixture();
  try {
    const before = fixture.db.serialize();
    const parameters = { name: 'sa_file_write', arguments: { requestId: 'write-1', relativePath: 'result.txt', content: 'approved\n' } };
    const first = await fixture.send('tools/call', parameters);
    expect(first.error).toBeUndefined(); expect(first.result.isError).toBe(false);
    expect(readFileSync(join(fixture.checkout.path, 'result.txt'), 'utf8')).toBe('approved\n');
    expect(fixture.db.serialize().equals(before)).toBe(true);
    const repeated = await fixture.send('tools/call', parameters);
    expect(repeated.result).toEqual(first.result);
    const conflict = await fixture.send('tools/call', { ...parameters, arguments: { ...parameters.arguments, content: 'conflicting' } });
    expect(conflict.error).toEqual({ code: -32602, message: 'Request identity conflict' });
    expect(readFileSync(join(fixture.checkout.path, 'result.txt'), 'utf8')).toBe('approved\n');
    expect(existsSync(join(fixture.parent, 'project', 'result.txt'))).toBe(false);
    const proof = await fixture.broker.stopAccepting();
    const bound = fixture.readProtectedBrokerDrain(proof);
    expect(bound.effects).toMatchObject({ cwd: fixture.checkout.path, leaseId: expect.any(String), fencingToken: 1 });
    expect(fixture.readProtectedBrokerDrain({ ...proof })).toBeNull();
    expect(fixture.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'RUNNING' });
    expect(fixture.db.prepare('SELECT state FROM resource_leases').get()).toEqual({ state: 'ACTIVE' });
  } finally { await fixture.cleanup(); }
}, 30000);

test('a new authority on the same database cannot replay the original acknowledged Attempt', async () => {
  const fixture = await brokerFixture();
  try {
    const before = fixture.db.serialize();
    await expect(fixture.restartAuthority().prepareFileEffects(fixtureScope, fixture.claim.claimToken, fixture.owner))
      .rejects.toThrow('PROTECTED_EFFECT_DENIED');
    expect(fixture.db.serialize().equals(before)).toBe(true);
    expect(fixture.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'RUNNING' });
    expect(fixture.db.prepare('SELECT state FROM resource_leases').get()).toEqual({ state: 'ACTIVE' });
  } finally { await fixture.cleanup(); }
}, 30000);

test('the real MCP channel enforces initialization, request grammar and the original file-only Grant', async () => {
  const fixture = await brokerFixture({ initialized: false });
  try {
    const before = fixture.db.serialize();
    expect((await fixture.send('tools/list')).error.code).toBe(-32002);
    expect((await fixture.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {} })).error.code).toBe(-32602);
    await fixture.owner.write(Buffer.from('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'));
    expect((await fixture.send('tools/list')).result.tools.map((tool: { name: string }) => tool.name)).toEqual(['sa_file_write']);
    for (const name of ['shell', 'network', 'plugin']) {
      expect((await fixture.send('tools/call', { name, arguments: { requestId: name, relativePath: 'forbidden.txt', content: 'no' } })).error.code).toBe(-32602);
    }
    expect((await fixture.send('tools/call', { name: 'sa_file_write', arguments: {
      requestId: 'extra', relativePath: 'forbidden.txt', content: 'no', attemptId: fixture.claim.attemptId } })).error.code).toBe(-32602);
    await fixture.owner.write(Buffer.from('{\n'));
    expect(await fixture.readReply()).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    await fixture.owner.write(Buffer.from('{"jsonrpc":"2.0","id":null,"method":"ping"}\n'));
    expect(await fixture.readReply()).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } });
    expect(existsSync(join(fixture.checkout.path, 'forbidden.txt'))).toBe(false);
    expect(fixture.db.serialize().equals(before)).toBe(true);
  } finally { await fixture.cleanup(); }
}, 30000);

test('uncertain closure of the genuine native root prevents drain and retains the original Lease', async () => {
  const fixture = await brokerFixture();
  const modulePath = '../../dist/main/native-confined-owner.js';
  const { NativeEffectRoot } = await import(modulePath);
  const close = NativeEffectRoot.prototype.close;
  let retained: unknown;
  const failure = vi.spyOn(NativeEffectRoot.prototype, 'close').mockImplementation(function (this: unknown) {
    retained = this; return false;
  });
  fixture.expectUnknown();
  try {
    const lease = fixture.db.prepare('SELECT * FROM resource_leases').get();
    const receipt = fixture.db.prepare('SELECT * FROM protected_start_receipts').get();
    expect(await fixture.broker.stopAccepting()).toBeNull();
    expect(fixture.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'UNKNOWN' });
    expect(fixture.db.prepare('SELECT * FROM resource_leases').get()).toEqual(lease);
    expect(fixture.db.prepare('SELECT * FROM protected_start_receipts').get()).toEqual(receipt);
    expect(retained).toBeDefined();
    failure.mockRestore(); expect(Reflect.apply(close, retained, [])).toBe(true);
    expect(await fixture.broker.stopAccepting()).toBeNull();
  } finally {
    failure.mockRestore();
    if (retained) expect(Reflect.apply(close, retained, [])).toBe(true);
    await fixture.cleanup();
  }
}, 30000);

test('moving the source branch preserves the original audited worktree execution baseline', async () => {
  const fixture = await brokerFixture();
  try {
    fixture.git(['-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'source advances independently']);
    expect(fixture.git(['rev-parse', 'HEAD'])).not.toBe(fixture.baseline);
    const reply = await fixture.send('tools/call', { name: 'sa_file_write', arguments: {
      requestId: 'source-moved', relativePath: 'source-moved.txt', content: 'original audited baseline' } });
    expect(reply.error).toBeUndefined();
    expect(readFileSync(join(fixture.checkout.path, 'source-moved.txt'), 'utf8')).toBe('original audited baseline');
    expect(fixture.checkout.baselineCommit).toBe(fixture.baseline);
  } finally { await fixture.cleanup(); }
}, 30000);

test('the original audited worktree metadata cannot be replaced while effects are admitted', async () => {
  const fixture = await brokerFixture();
  try {
    const marker = join(fixture.checkout.path, '.git');
    const metadata = readFileSync(marker, 'utf8').trim().slice('gitdir: '.length);
    const ref = join(fixture.parent, 'project', '.git', 'refs', 'heads', fixture.checkout.branch);
    for (const path of [marker, join(metadata, 'HEAD'), join(metadata, 'commondir'), ref]) {
      const before = readFileSync(path);
      expect(() => writeFileSync(path, 'replaced')).toThrow();
      expect(readFileSync(path)).toEqual(before);
    }
    expect((await fixture.send('tools/call', { name: 'sa_file_write', arguments: {
      requestId: 'pinned-baseline', relativePath: 'pinned.txt', content: 'still original' } })).error).toBeUndefined();
  } finally { await fixture.cleanup(); }
}, 30000);

test('a Lease which expires during final real custody observations denies the first native mutation', async () => {
  // A separately approved 60s fixture budget isolates the original 30s Lease.
  const fixture = await brokerFixture({ budgetMs: 60000 });
  const modulePath = '../../dist/main/native-confined-owner.js';
  const { NativeBaselineCustody } = await import(modulePath);
  const owns = NativeBaselineCustody.prototype.owns;
  const observation = vi.spyOn(NativeBaselineCustody.prototype, 'owns').mockImplementation(function (this: unknown, root: unknown) {
    const result = Reflect.apply(owns, this, [root]); fixture.setClock('2026-08-01T00:00:30.000Z'); return result;
  });
  try {
    const before = fixture.db.serialize();
    const reply = await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'late-expiry', relativePath: 'late-expiry.txt', content: 'no' } });
    expect(reply.error).toBeDefined();
    expect(existsSync(join(fixture.checkout.path, 'late-expiry.txt'))).toBe(false);
    expect(fixture.db.serialize().equals(before)).toBe(true);
  } finally { observation.mockRestore(); await fixture.cleanup(); }
}, 30000);

test('the original Attempt duration cannot be extended by a new effect permit', async () => {
  const fixture = await brokerFixture();
  try {
    fixture.setClock('2026-08-01T00:00:05.000Z');
    const before = fixture.db.serialize();
    const reply = await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'duration', relativePath: 'duration.txt', content: 'no' } });
    expect(reply.error).toBeDefined(); expect(existsSync(join(fixture.checkout.path, 'duration.txt'))).toBe(false);
    await expect(fixture.authority.prepareFileEffects(fixtureScope, fixture.claim.claimToken, fixture.owner))
      .rejects.toThrow('PROTECTED_EFFECT_DENIED');
    expect(fixture.db.serialize().equals(before)).toBe(true);
  } finally { await fixture.cleanup(); }
}, 30000);

test('an expired Lease refuses a new effect permit atomically without advancing its observed time', async () => {
  const fixture = await brokerFixture();
  try {
    fixture.setClock('2026-08-01T00:00:30.000Z');
    const before = fixture.db.serialize();
    await expect(fixture.authority.prepareFileEffects(fixtureScope, fixture.claim.claimToken, fixture.owner))
      .rejects.toThrow('PROTECTED_EFFECT_DENIED');
    expect(fixture.db.serialize().equals(before), 'Denied preparation must roll back Lease observation as well').toBe(true);
    expect(fixture.db.prepare('SELECT state FROM resource_leases').get()).toEqual({ state: 'ACTIVE' });
  } finally { await fixture.cleanup(); }
}, 30000);

test.each([
  ['revoked Grant', "UPDATE authorization_grants SET status='REVOKED'"],
  ['UNKNOWN Attempt', "UPDATE execution_attempts SET state='UNKNOWN'"],
  ['unavailable Agent', "UPDATE agents SET availability='PAUSED'"],
  ['changed Function', "UPDATE functions SET function_version='2'"],
  ['missing registration', 'DELETE FROM local_codex_registrations'],
  ['changed Project', 'UPDATE projects SET row_version=row_version+1'],
  ['changed worktree binding', "UPDATE managed_worktrees SET branch='other'"],
  ['wrong fence', 'DROP TRIGGER protected_lease_update; UPDATE resource_leases SET fencing_token=99'],
  ['forged approval MAC', "DROP TRIGGER protected_execution_context_no_update; UPDATE protected_execution_context SET approval_tag='hmac-sha256:'||printf('%064d',0)"],
  ['tampered receipt', "DROP TRIGGER protected_start_receipt_no_update; UPDATE protected_start_receipts SET ciphertext=zeroblob(length(ciphertext))"],
  ['foreign Workspace Owner', "UPDATE workspaces SET owner_id='other-owner'"]
])('real file effects refuse %s without changing the rejected database or Lease', async (_name, sql) => {
  const fixture = await brokerFixture();
  try {
    fixture.db.exec(sql); const before = fixture.db.serialize();
    const reply = await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'denied-1', relativePath: 'denied.txt', content: 'must not appear' } });
    expect(reply.error).toEqual({ code: -32000, message: 'Protected operation unavailable' });
    expect(existsSync(join(fixture.checkout.path, 'denied.txt'))).toBe(false);
    expect(fixture.db.serialize().equals(before)).toBe(true);
    expect(fixture.db.prepare('SELECT state FROM resource_leases').get()).toEqual({ state: 'ACTIVE' });
  } finally { await fixture.cleanup(); }
}, 30000);

test('foreign Workspace scope and the existing immutable Project Workspace guard both deny reassignment', async () => {
  const fixture = await brokerFixture();
  try {
    fixture.db.exec("INSERT INTO workspaces VALUES ('foreign','other-owner','Other','ACTIVE','2026','2026',1)");
    const before = fixture.db.serialize();
    expect(() => fixture.db.exec("UPDATE projects SET workspace_id='foreign'"))
      .toThrow('Project with Proposal identities cannot change Workspace');
    await expect(fixture.authority.prepareFileEffects({ ...fixtureScope, workspaceId: 'foreign' }, fixture.claim.claimToken, fixture.owner))
      .rejects.toThrow('PROTECTED_EFFECT_DENIED');
    expect(fixture.db.serialize().equals(before)).toBe(true);
    expect(existsSync(join(fixture.checkout.path, 'foreign.txt'))).toBe(false);
  } finally { await fixture.cleanup(); }
}, 30000);

test('eight accepted effects stay bounded while proof IO waits and the ninth keeps its JSON-RPC identity', async () => {
  const fixture = await brokerFixture();
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  try {
    await fixture.send('ping');
    let entered = false;
    fixture.setReadHook(() => { entered = true; return gate; });
    const requests = Array.from({ length: 9 }, (_, index) => ({ jsonrpc: '2.0', id: 1001 + index, method: 'tools/call',
      params: { name: 'sa_file_write', arguments: { requestId: 'bounded-' + index, relativePath: 'bounded-' + index + '.txt', content: 'approved' } } }));
    await fixture.owner.write(Buffer.from(requests.map(request => JSON.stringify(request) + '\n').join('')));
    await vi.waitFor(() => expect(entered).toBe(true), { timeout: 5000, interval: 10 });
    const ninth = await fixture.readReply();
    expect(ninth).toEqual({ jsonrpc: '2.0', id: 1009, error: { code: -32000, message: 'Broker capacity reached' } });
    expect(existsSync(join(fixture.checkout.path, 'bounded-0.txt'))).toBe(false);
    fixture.setReadHook(undefined); release();
    const ids: number[] = [];
    for (let count = 0; count < 8; count++) {
      const reply = await fixture.readReply(); expect(reply.error).toBeUndefined(); expect(reply.result.isError).toBe(false); ids.push(reply.id);
    }
    expect(ids.sort()).toEqual(requests.slice(0, 8).map(request => request.id));
    for (let index = 0; index < 8; index++) expect(readFileSync(join(fixture.checkout.path, 'bounded-' + index + '.txt'), 'utf8')).toBe('approved');
    expect(existsSync(join(fixture.checkout.path, 'bounded-8.txt'))).toBe(false);
  } finally { fixture.setReadHook(undefined); release(); await fixture.cleanup(); }
}, 30000);

test('the 256 request identities are not evicted and capacity refuses the next identity', async () => {
  const fixture = await brokerFixture();
  try {
    fixture.db.exec("UPDATE authorization_grants SET status='REVOKED'"); const before = fixture.db.serialize();
    const tool = (requestId: string) => ({ name: 'sa_file_write', arguments: { requestId, relativePath: 'capacity.txt', content: 'denied' } });
    let first: unknown;
    for (let index = 0; index < 256; index++) {
      const reply = await fixture.send('tools/call', tool('identity-' + index));
      expect(reply.error).toEqual({ code: -32000, message: 'Protected operation unavailable' });
      if (index === 0) first = reply.error;
    }
    expect((await fixture.send('tools/call', tool('identity-256'))).error)
      .toEqual({ code: -32000, message: 'Broker capacity reached' });
    expect((await fixture.send('tools/call', tool('identity-0'))).error).toEqual(first);
    expect(fixture.db.serialize().equals(before)).toBe(true);
    expect(existsSync(join(fixture.checkout.path, 'capacity.txt'))).toBe(false);
  } finally { await fixture.cleanup(); }
}, 30000);

test('stop during admitted proof IO denies queued effects and drains only after they settle', async () => {
  const fixture = await brokerFixture();
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  try {
    await fixture.send('ping'); let entered = false;
    fixture.setReadHook(() => { entered = true; return gate; });
    await fixture.owner.write(Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: 1001, method: 'tools/call',
      params: { name: 'sa_file_write', arguments: { requestId: 'stop-1', relativePath: 'stop.txt', content: 'must not appear' } } }) + '\n'));
    await vi.waitFor(() => expect(entered).toBe(true), { timeout: 5000, interval: 10 });
    let settled = false; const draining = fixture.broker.stopAccepting(); void draining.then(() => { settled = true; });
    await Promise.resolve(); expect(settled).toBe(false);
    fixture.setReadHook(undefined); release();
    expect(fixture.readProtectedBrokerDrain(await draining)).not.toBeNull();
    expect(existsSync(join(fixture.checkout.path, 'stop.txt'))).toBe(false);
    expect(fixture.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'RUNNING' });
    expect(fixture.db.prepare('SELECT state FROM resource_leases').get()).toEqual({ state: 'ACTIVE' });
  } finally { fixture.setReadHook(undefined); release(); await fixture.cleanup(); }
}, 30000);

test('a database failure after the actual file write preserves UNKNOWN and the original Lease and receipt', async () => {
  const fixture = await brokerFixture();
  const descriptor = Object.getOwnPropertyDescriptor(fixture.db, 'transaction');
  const original = fixture.db.transaction.bind(fixture.db);
  const target = join(fixture.checkout.path, 'uncertain.txt');
  let armed = true;
  fixture.expectUnknown();
  try {
    const lease = fixture.db.prepare('SELECT * FROM resource_leases').get();
    const receipt = fixture.db.prepare('SELECT * FROM protected_start_receipts').get();
    const grant = fixture.db.prepare('SELECT * FROM authorization_grants').get();
    expect(Reflect.set(fixture.db, 'transaction', (fn: (...args: unknown[]) => unknown) => Reflect.apply(original, fixture.db, [function (this: unknown, ...args: unknown[]) {
      const result = Reflect.apply(fn, this, args);
      if (armed && existsSync(target)) { armed = false; throw new Error('SQLITE_IOERR controlled after effect'); }
      return result;
    }]))).toBe(true);
    const reply = await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'uncertain', relativePath: 'uncertain.txt', content: 'authorized but transaction failed' } });
    expect(reply.error).toEqual({ code: -32000, message: 'Protected operation unavailable' });
    expect(readFileSync(target, 'utf8')).toBe('authorized but transaction failed');
    expect(fixture.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'UNKNOWN' });
    expect(fixture.db.prepare('SELECT * FROM resource_leases').get()).toEqual(lease);
    expect(fixture.db.prepare('SELECT * FROM protected_start_receipts').get()).toEqual(receipt);
    expect(fixture.db.prepare('SELECT * FROM authorization_grants').get()).toEqual(grant);
    expect(await fixture.broker.stopAccepting()).toBeNull();
  } finally {
    if (descriptor) Object.defineProperty(fixture.db, 'transaction', descriptor); else Reflect.deleteProperty(fixture.db, 'transaction');
    await fixture.cleanup();
  }
}, 30000);

test('the original claim and expired Lease deny effects while the audited worktree ref remains pinned', async () => {
  const fixture = await brokerFixture();
  try {
    const before = fixture.db.serialize();
    await expect(fixture.authority.prepareFileEffects(fixtureScope, '00000000-0000-4000-8000-000000000000', fixture.owner))
      .rejects.toThrow('PROTECTED_EFFECT_DENIED');
    expect(fixture.db.serialize().equals(before)).toBe(true);
    fixture.setClock('2026-08-01T00:00:30.000Z');
    expect((await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'expired', relativePath: 'expired.txt', content: 'no' } })).error).toBeDefined();
    expect(fixture.db.serialize().equals(before)).toBe(true);
    expect(() => execFileSync('git', ['-C', fixture.checkout.path, '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'advance owned checkout'],
      { windowsHide: true, timeout: 4000, stdio: 'pipe' })).toThrow();
    expect((await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'baseline', relativePath: 'baseline.txt', content: 'no' } })).error).toBeDefined();
    expect(existsSync(join(fixture.checkout.path, 'expired.txt'))).toBe(false);
    expect(existsSync(join(fixture.checkout.path, 'baseline.txt'))).toBe(false);
    expect(fixture.db.serialize().equals(before)).toBe(true);
  } finally { await fixture.cleanup(); }
}, 30000);

test('revocation during asynchronous proof preparation is rechecked before the native write', async () => {
  const fixture = await brokerFixture();
  try {
    const lease = fixture.db.prepare('SELECT * FROM resource_leases').get();
    fixture.setReadHook(() => { fixture.setReadHook(undefined); fixture.db.exec("UPDATE authorization_grants SET status='REVOKED'"); });
    const reply = await fixture.send('tools/call', { name: 'sa_file_write', arguments: { requestId: 'late-revoke', relativePath: 'late.txt', content: 'no' } });
    expect(reply.error).toBeDefined(); expect(existsSync(join(fixture.checkout.path, 'late.txt'))).toBe(false);
    expect(fixture.db.prepare('SELECT * FROM resource_leases').get()).toEqual(lease);
    expect(fixture.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'RUNNING' });
  } finally { await fixture.cleanup(); }
}, 30000);
