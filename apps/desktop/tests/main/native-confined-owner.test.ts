/* eslint-disable no-unused-vars -- Main-only native test port signatures. */
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { createServer } from 'node:net';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';

async function withCleanup(body: () => void | Promise<void>, cleanup: () => void | Promise<void>): Promise<void> {
  const errors: unknown[] = [];
  try { await body(); } catch (error) { errors.push(error); }
  try { await cleanup(); } catch (error) { errors.push(error); }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, 'Test and owned resource cleanup failed');
}


test('a new confined owner enforces actual LPAC file boundaries and original instance identity', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-confined-'));
  const root = join(parent, 'runtime');
  const outside = join(parent, 'outside.txt');
  writeFileSync(outside, 'original');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  let owner: { read(): Promise<Buffer | null>; write(value: Buffer): Promise<void>; stop(): Promise<string>; inspect(): Record<string, unknown>; cleanup(): boolean } | undefined;
  try {
    expect(() => {
      try { owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root, 'attempt-native-test'); }
      catch (error) {
        if (error instanceof Error && /^Confined owner unavailable stage=\d+ code=\d+$/.test(error.message)) console.error(error.message);
        throw error;
      }
    }).not.toThrow();
    const active = owner!;
    const identity = active.inspect();
    expect(identity).toMatchObject({ appContainer: true, lessPrivileged: true, integrityRid: 4096, capabilities: 1, inJob: true,
      policyId: 'LPAC_REGISTRY_READ_CONSOLE_V1' });
    expect(typeof identity.packageSid).toBe('string');
    expect(addon.verifyConfined(active, 'attempt-native-test')).toBe(true);
    expect(addon.verifyConfined(active, 'another-attempt')).toBe(false);
    expect(addon.verifyConfined({}, 'attempt-native-test')).toBe(false);
    expect(active.cleanup()).toBe(false);
    await active.write(Buffer.from(JSON.stringify({ outside }) + '\n'));
    let output = '';
    const end = Date.now() + 10000;
    while (!output.includes('\n') && Date.now() < end) {
      const bytes = await active.read();
      if (bytes === null) break;
      output += bytes.toString('utf8');
    }
    expect(JSON.parse(output)).toMatchObject({ scratchWrite: true, outsideRead: false, outsideWrite: false, hasLocalAppData: true });
    expect(readFileSync(outside, 'utf8')).toBe('original');
    expect(existsSync(join(root, 'scratch', 'allowed.txt'))).toBe(true);
    expect(await active.stop()).toBe('TERMINATED');
    expect(addon.verifyConfined(active, 'attempt-native-test')).toBe(false);
    expect(active.cleanup()).toBe(true);
    expect(active.cleanup()).toBe(true);
  } finally {
    if (owner) { await owner.stop().catch(() => undefined); owner.cleanup(); }
    rmSync(parent, { recursive: true, force: true });
  }
}, 30000);

test('an ordinary AppContainer is refused before resume despite matching package identity', () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-plain-container-'));
  const root = join(parent, 'runtime');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  try {
    expect(() => addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root,
      'attempt-plain-container', 'plain-container')).toThrow('stage=64 code=5');
    expect(existsSync(join(root, 'scratch', 'allowed.txt'))).toBe(false);
  } finally { rmSync(parent, { recursive: true, force: true }); }
}, 30000);

test('an existing runtime directory is never changed or reused', () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-confined-collision-'));
  const root = join(parent, 'runtime');
  mkdirSync(root); writeFileSync(join(root, 'sentinel'), 'preserved');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  try {
    expect(() => addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root,
      'attempt-directory-collision')).toThrow('stage=3 code=183');
    expect(readFileSync(join(root, 'sentinel'), 'utf8')).toBe('preserved');
    expect(existsSync(join(root, 'scratch'))).toBe(false);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});

test('a caller cannot construct a verified wrapper using a forged binding', () => {
  const { NativeConfinedOwner } = createRequire(import.meta.url)(resolve('apps/desktop/dist/main/native-confined-owner.js'));
  expect(() => Reflect.construct(NativeConfinedOwner, [{ verifyConfined: () => true }, {}, 'forged-attempt']))
    .toThrow('Confined owner unavailable');
});

type ProbeOwner = { read(): Promise<Buffer | null>; write(bytes: Buffer): Promise<void>; stop(): Promise<string>;
  inspect?(): Record<string, unknown>; cleanup?(): boolean };

test('confined policy authenticates exact registryRead and its frozen system console image', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-confined-policy-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  let owner: ProbeOwner | undefined;
  await withCleanup(async () => {
    owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), join(parent, 'runtime'), 'attempt-policy');
    const identity = owner!.inspect!();
    expect(identity).toMatchObject({ policyId: 'LPAC_REGISTRY_READ_CONSOLE_V1', capabilities: 1, capabilitySid: expect.stringMatching(/^S-1-15-3-/) });
    expect(identity.systemConsole).toMatchObject({ catalogAuthenticated: true, microsoftRoot: true, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(identity.members).toEqual(expect.arrayContaining([expect.objectContaining({ pid: identity.pid, kind: 'WORKLOAD' })]));
  }, async () => {
    if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Policy fixture cleanup incomplete'); }
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

const policyFailures = [
  ['zero-capabilities', 68], ['wrong-capability', 68], ['host-catalog', 43], ['host-authenticode', 46],
  ['host-root-policy', 47], ['host-content', 49], ['unregistered-child', 70]
] as const;
for (const [fault, checkpoint] of policyFailures) {
  test('confined policy refuses ' + fault + ' before the workload resumes', async () => {
    const parent = mkdtempSync(join(tmpdir(), 'sa-confined-policy-denied-'));
    const root = join(parent, 'runtime');
    const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
    let owner: ProbeOwner | undefined;
    await withCleanup(async () => {
      expect(() => { owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root,
        'attempt-policy-denied', fault); }).toThrow('stage=' + checkpoint + ' code=5');
      expect(existsSync(join(root, 'scratch', 'allowed.txt'))).toBe(false);
    }, async () => {
      if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Denied policy fixture cleanup incomplete'); }
      rmSync(parent, { recursive: true, force: true });
    });
  }, 30000);
}

type FailedOwner = Error & { retainedOwner?: { profileName: string; cleanup(): boolean } };
for (const fault of ['host-trust-close', 'host-context-close']) {
  test('catalog cleanup retains original context and capacity for ' + fault, async () => {
    const parent = mkdtempSync(join(tmpdir(), 'sa-catalog-custody-'));
    const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
    const before = addon.ownerCapacityUsed();
    let owner: ProbeOwner | undefined, failure: FailedOwner | undefined;
    await withCleanup(async () => {
      try { owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), join(parent, 'runtime'),
        'attempt-catalog-custody', fault); } catch (error) { failure = error as FailedOwner; }
      expect(failure).toBeInstanceOf(Error);
      expect(failure!.message).toContain('stage=48 code=5 cleanup=INCOMPLETE');
      expect(failure!.retainedOwner).toBeDefined();
      expect(addon.ownerCapacityUsed()).toBe(before + 1);
      expect(failure!.retainedOwner!.cleanup.call({})).toBe(false);
      expect(failure!.retainedOwner!.cleanup()).toBe(false);
      expect(addon.ownerCapacityUsed()).toBe(before + 1);
      expect(failure!.retainedOwner!.cleanup()).toBe(true);
      expect(addon.ownerCapacityUsed()).toBe(before);
      expect(existsSync(join(parent, 'runtime', 'scratch', 'allowed.txt'))).toBe(false);
    }, async () => {
      if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Catalog custody fixture cleanup incomplete'); }
      if (failure?.retainedOwner && !failure.retainedOwner.cleanup()) throw new Error('Catalog context remains uncertain; own fixture retained');
      rmSync(parent, { recursive: true, force: true });
    });
  }, 30000);
}

test('final image pin failure releases capacity without a nonexistent retained handle', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-final-pin-failure-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  const before = addon.ownerCapacityUsed();
  let owner: ProbeOwner | undefined, failure: FailedOwner | undefined;
  await withCleanup(async () => {
    try { owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), join(parent, 'runtime'),
      'attempt-final-pin-failure', 'image-pin'); } catch (error) { failure = error as FailedOwner; }
    expect(failure).toBeInstanceOf(Error);
    expect(failure!.message).toBe('Confined owner unavailable stage=39 code=5');
    expect(failure!.retainedOwner).toBeUndefined();
    expect(addon.ownerCapacityUsed()).toBe(before);
    expect(existsSync(join(parent, 'runtime', 'scratch', 'allowed.txt'))).toBe(false);
  }, async () => {
    if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Final pin fixture cleanup incomplete'); }
    if (failure?.retainedOwner && !failure.retainedOwner.cleanup()) {
      // The pre-fix RED has no real image HANDLE to close. Keep its own data
      // rather than deleting an uncertain fixture; this test worker then exits.
      console.error('FINAL_PIN_RED_OWN_FIXTURE_RETAINED ' + JSON.stringify({ profileName: failure.retainedOwner.profileName })); return;
    }
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

async function probeLine(owner: ProbeOwner): Promise<Record<string, unknown>> {
  let text = ''; const end = Date.now() + 10000;
  while (!text.includes('\n') && Date.now() < end) {
    const bytes = await owner.read(); if (bytes === null) break;
    text += bytes.toString('utf8');
    if (text.length > 8192) throw new Error('Unexpected probe output');
  }
  return JSON.parse(text) as Record<string, unknown>;
}
function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { if ((error as { code?: string }).code === 'ESRCH') return false; throw error; }
}
test('LPAC denies direct network and COM with real positive controls and stops its whole owned tree', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-confined-effects-'));
  const normalRoot = join(parent, 'normal'); mkdirSync(normalRoot);
  const outside = join(parent, 'outside.txt'); writeFileSync(outside, 'original');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  const server = createServer(socket => socket.end());
  await new Promise<void>((resolveListen, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolveListen); });
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Control server unavailable');
  const probe = resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe');
  let normal: ProbeOwner | undefined, confined: ProbeOwner | undefined, confinedStopped = false, clean = true;
  await withCleanup(async () => {
    normal = addon.start(probe, [], normalRoot);
    await normal!.write(Buffer.from(JSON.stringify({ outside, port: String(address.port) }) + '\n'));
    const control = await probeLine(normal!);
    expect(control).toMatchObject({ scratchWrite: true, outsideRead: true, outsideWrite: true,
      networkSetup: true, networkConnected: true, comCreated: true, childCreated: true });
    confined = addon.startConfined(probe, join(parent, 'runtime'), 'attempt-network-com');
    await confined!.write(Buffer.from(JSON.stringify({ outside, port: String(address.port) }) + '\n'));
    const limited = await probeLine(confined!);
    const effectMetadata = Object.fromEntries(['scratchWrite', 'outsideRead', 'outsideWrite', 'networkSetup', 'networkConnected',
      'networkError', 'comCreated', 'childCreated', 'childPid', 'childError', 'imageRead', 'imageExecute',
      'networkCatalogError', 'creationCatalogError', 'providerLoaded', 'providerError'].map(key => [key,
      typeof limited[key] === 'boolean' || typeof limited[key] === 'number' ? limited[key] : 'invalid']));
    expect(limited, JSON.stringify(effectMetadata)).toMatchObject({ scratchWrite: true, outsideRead: false, outsideWrite: false,
      networkSetup: true, networkConnected: false, networkError: 10013, comCreated: false, childCreated: true });
    const identity = confined!.inspect!();
    const pids = identity.ownedProcessIds as number[];
    const members = identity.members as { pid: number; kind: string; sha256: string }[];
    expect(pids.length).toBeLessThanOrEqual(64);
    expect(new Set(pids).size).toBe(pids.length);
    expect(members.map(member => member.pid).sort()).toEqual([...pids].sort());
    expect(members.filter(member => member.kind === 'WORKLOAD').map(member => member.pid).sort())
      .toEqual([identity.pid, limited.childPid].sort());
    const workloadDigest = createHash('sha256').update(readFileSync(probe)).digest('hex');
    const consoleDigest = createHash('sha256').update(readFileSync(join(process.env.SystemRoot ?? 'C:/Windows', 'System32/conhost.exe'))).digest('hex');
    expect(identity.systemConsole).toMatchObject({ catalogAuthenticated: true, microsoftRoot: true, sha256: consoleDigest });
    for (const member of members) {
      expect(['WORKLOAD', 'SYSTEM_CONSOLE']).toContain(member.kind);
      expect(member.sha256).toBe(member.kind === 'WORKLOAD' ? workloadDigest : consoleDigest);
    }
    expect(pids.every(alive)).toBe(true);
    expect(await confined!.stop()).toBe('TERMINATED'); confinedStopped = true;
    expect(pids.every(pid => !alive(pid))).toBe(true);
    expect(alive(control.pid as number)).toBe(true);
    expect(confined!.cleanup!()).toBe(true);
    expect(readFileSync(outside, 'utf8')).toBe('original');
  }, async () => {
    if (confined) {
      if (!confinedStopped) await confined.stop().catch(() => { clean = false; });
      if (!confined.cleanup!()) clean = false;
    }
    if (normal) await normal.stop().catch(() => { clean = false; });
    await new Promise<void>((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
    if (!clean) throw new Error('Owned probe cleanup incomplete; private fixture retained');
    rmSync(parent, { recursive: true, force: true });
  });
}, 45000);

for (const fault of ['profile', 'directory', 'job', 'token', 'resume']) {
  test('confined creation refuses ' + fault + ' failure before untrusted code runs', () => {
    const parent = mkdtempSync(join(tmpdir(), 'sa-confined-fault-'));
    const root = join(parent, 'runtime');
    const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
    try {
      expect(() => addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root,
        'attempt-fixed-fault', fault)).toThrow('Confined owner unavailable');
      expect(existsSync(join(root, 'scratch', 'allowed.txt'))).toBe(false);
    } finally { rmSync(parent, { recursive: true, force: true }); }
  }, 30000);
}
test('production confined entry rejects a fourth argument and profile cleanup failure is never reported as success', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-confined-cleanup-'));
  const production = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  const testing = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  const probe = resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe');
  let owner: ProbeOwner | undefined, stopped = false;
  await withCleanup(async () => {
    expect(() => production.startConfined(probe, join(parent, 'rejected'), 'attempt-no-test-flag', 'plain-container')).toThrow('Confined owner unavailable');
    expect(existsSync(join(parent, 'rejected'))).toBe(false);
    owner = testing.startConfined(probe, join(parent, 'runtime'), 'attempt-cleanup-fault', 'cleanup');
    expect(owner!.cleanup!()).toBe(false);
    expect(await owner!.stop()).toBe('TERMINATED'); stopped = true;
    expect(owner!.cleanup!()).toBe(false);
    expect(owner!.cleanup!()).toBe(true);
  }, async () => {
    if (owner && !stopped) await owner.stop();
    if (owner && !owner.cleanup!()) throw new Error('Profile cleanup incomplete; private fixture retained');
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

test('the bundled wrapper retains UNKNOWN semantics and has an idempotent owned stop', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-confined-wrapper-'));
  const { NativeConfinedOwner } = createRequire(import.meta.url)(resolve('apps/desktop/dist/main/native-confined-owner.js'));
  const owner = NativeConfinedOwner.start(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'),
    join(parent, 'runtime'), 'attempt-bundled-owner');
  await withCleanup(async () => {
    expect(owner.isCurrentFor('attempt-bundled-owner')).toBe(true);
    expect(owner.isCurrentFor('another-attempt')).toBe(false);
    expect(owner.cleanup()).toBe(false);
    const first = owner.stop(), second = owner.stop();
    expect(first).toBe(second);
    expect(await first).toBe('TERMINATED_UNVERIFIED');
    expect(owner.isCurrentFor('attempt-bundled-owner')).toBe(false);
    expect(owner.cleanup()).toBe(true);
    expect(() => owner.inspect()).toThrow('Confined owner unavailable');
  }, async () => {
    await owner.stop();
    if (!owner.cleanup()) throw new Error('Profile cleanup incomplete; private fixture retained');
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

test('borrowed Owner stop rejects a genuine RuntimeFile before touching its native fields', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sa-owner-capsule-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  const bytes = 'owned non-process handle';
  writeFileSync(join(root, 'entry.mjs'), bytes);
  const file = addon.pinRuntimeFile(root, 'entry.mjs', createHash('sha256').update(bytes).digest('hex'), bytes.length);
  const owner = addon.start(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), [], root);
  await withCleanup(async () => {
    let caught: unknown, pending: Promise<unknown> | undefined;
    try { pending = owner.stop.call(file); } catch (error) { caught = error; }
    // On the old layout, this guarded RED supplies an open FILE handle as job,
    // never a process or job; wait for the wrong-type API rejection before cleanup.
    if (pending) await pending.catch(() => undefined);
    expect(caught).toBeInstanceOf(Error);
    expect(file.check()).toBe(true);
  }, async () => {
    await owner.stop();
    if (!file.close()) throw new Error('File cleanup incomplete');
    rmSync(root, { recursive: true, force: true });
  });
}, 30000);

test('root custody prevents substitution before any child mutation', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-root-custody-'));
  const root = join(parent, 'runtime'), substitute = root + '-substitute';
  mkdirSync(substitute); writeFileSync(join(substitute, 'sentinel'), 'untouched');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  let owner: ProbeOwner | undefined;
  await withCleanup(async () => {
    try { owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root, 'attempt-root-custody', 'replace-root'); }
    catch { /* Preservation assertions must also hold if creation itself rejects. */ }
    expect(existsSync(join(substitute, 'sentinel'))).toBe(true);
    expect(existsSync(join(root, 'sentinel'))).toBe(false);
    expect(existsSync(join(substitute, 'scratch'))).toBe(false);
  }, async () => {
    if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Profile cleanup incomplete'); }
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

test('a same-size DOS stub mutation between copy and pin refuses launch', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-image-custody-'));
  const root = join(parent, 'runtime');
  const source = resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe');
  const before = createHash('sha256').update(readFileSync(source)).digest('hex');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  let owner: ProbeOwner | undefined, caught: unknown;
  await withCleanup(async () => {
    try { owner = addon.startConfined(source, root, 'attempt-image-custody', 'image-race'); } catch (error) { caught = error; }
    expect(caught).toBeInstanceOf(Error);
    expect(existsSync(join(root, 'scratch', 'allowed.txt'))).toBe(false);
    expect((caught as Error).message).toContain('stage=39');
    expect(createHash('sha256').update(readFileSync(source)).digest('hex')).toBe(before);
  }, async () => {
    if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Profile cleanup incomplete'); }
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

function removeKnownCreatedTestProfile(name: string): void {
  if (!/^SuperAssistant\.Test\.[0-9a-f]{32}$/.test(name)) throw new Error('Unknown profile: refusing cleanup');
  const script = `Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class OwnedProfileCleanup { [DllImport("userenv.dll",CharSet=CharSet.Unicode)] public static extern int DeleteAppContainerProfile(string name); }'; if([OwnedProfileCleanup]::DeleteAppContainerProfile($env:SA_OWNED_PROFILE_NAME) -ne 0){throw 'Owned profile cleanup incomplete'}`;
  execFileSync(join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 20000,
      env: { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, SA_OWNED_PROFILE_NAME: name,
        PSModulePath: join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/Modules') } });
}
test('failed startup preserves exact native cleanup custody while profile removal is uncertain', () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-startup-cleanup-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  let name = '', cleaned = false;
  try {
    let failure: (Error & { retainedOwner?: { profileName: string; cleanup(): boolean } }) | undefined;
    try {
      addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'),
        join(parent, 'runtime'), 'attempt-startup-cleanup', 'startup-cleanup');
    } catch (error) { failure = error as typeof failure; }
    name = addon.lastCreatedTestProfile(); // Native receipt from this exact synchronous call only.
    expect(failure).toBeInstanceOf(Error);
    expect(failure!.message).toContain('stage=4 code=5 cleanup=INCOMPLETE');
    expect(failure!.retainedOwner).toBeDefined();
    expect(failure!.retainedOwner!.profileName).toBe(name);
    expect(failure!.retainedOwner!.cleanup()).toBe(false);
    expect(failure!.retainedOwner!.cleanup()).toBe(true);
    cleaned = true;
  } finally {
    // The deliberate pre-fix RED otherwise loses the profile's native owner.
    // Its fixed stage is before CreateJob/CreateProcess, so no process exists.
    if (!cleaned && name) removeKnownCreatedTestProfile(name);
    rmSync(parent, { recursive: true, force: true });
  }
}, 30000);

test('cleanup retains handles after profile deletion until every close is confirmed', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-profile-close-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  const owner: ProbeOwner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'),
    join(parent, 'runtime'), 'attempt-close-cleanup', 'close-cleanup');
  let stopped = false;
  await withCleanup(async () => {
    expect(await owner.stop()).toBe('TERMINATED'); stopped = true;
    expect(owner.cleanup!()).toBe(false);
    expect(owner.cleanup!()).toBe(true);
    expect(owner.cleanup!()).toBe(true);
  }, async () => {
    if (!stopped) await owner.stop();
    if (!owner.cleanup!()) throw new Error('Handle cleanup incomplete; private fixture retained');
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

test('borrowed callbacks cannot cross loaded addon instances', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-addon-origin-'));
  const source = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  const other = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  const bytes = 'origin';
  writeFileSync(join(parent, 'entry.mjs'), bytes);
  const file = source.pinRuntimeFile(parent, 'entry.mjs', createHash('sha256').update(bytes).digest('hex'), bytes.length);
  const owner = other.start(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), [], parent);
  const sourceOwner = source.start(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), [], parent);
  await withCleanup(async () => {
    expect(() => owner.stop.call(file)).toThrow('Process ownership unavailable');
    expect(() => owner.stop.call(sourceOwner)).toThrow('Process ownership unavailable');
    expect(other.verifyRuntimeFile(file, parent, 'entry.mjs', createHash('sha256').update(bytes).digest('hex'))).toBe(false);
    expect(file.check()).toBe(true);
  }, async () => {
    await owner.stop();
    await sourceOwner.stop();
    if (!file.close()) throw new Error('File cleanup incomplete');
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);

test('scratch custody prevents substituting a pre-existing directory as the child cwd', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-scratch-custody-'));
  const root = join(parent, 'runtime'), substitute = root + '-scratch-substitute';
  mkdirSync(substitute); writeFileSync(join(substitute, 'sentinel'), 'preserved');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node'));
  let owner: ProbeOwner | undefined;
  await withCleanup(async () => {
    try { owner = addon.startConfined(resolve('apps/desktop/native/build/Release/confined_runtime_probe.exe'), root, 'attempt-scratch-custody', 'replace-scratch'); }
    catch { /* The original directory must stay untouched even when creation refuses. */ }
    expect(existsSync(join(substitute, 'sentinel'))).toBe(true);
    expect(existsSync(join(root, 'scratch', 'sentinel'))).toBe(false);
  }, async () => {
    if (owner) { await owner.stop(); if (!owner.cleanup!()) throw new Error('Profile cleanup incomplete'); }
    rmSync(parent, { recursive: true, force: true });
  });
}, 30000);
