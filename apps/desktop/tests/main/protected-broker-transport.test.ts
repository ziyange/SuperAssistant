/* eslint-disable no-unused-vars -- Native boundary signatures name the ownership parameters. */
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import { createConnection } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { NativeConfinedOwner } from '../../src/main/native-confined-owner.js';

type BrokerOwner = {
  read(): Promise<Buffer | null>;
  write(bytes: Buffer): Promise<void>;
  brokerRead(): Promise<Buffer>;
  brokerWrite(bytes: Buffer): Promise<void>;
  brokerClose(): Promise<boolean>;
  brokerStatus?(): { connected: boolean; failed: boolean; exitCode: number | null };
  brokerTestEndpoint?(): string;
  stop(): Promise<string>;
  cleanup(): boolean;
};
type BrokerAddon = {
  startBrokerConfined?(executable: string, root: string, attempt: string): BrokerOwner;
  verifyBroker(owner: BrokerOwner, attempt: string): boolean;
  brokerAccessForTest?(attacker: BrokerOwner, target: BrokerOwner): { opened: boolean; error: number };
};

test('a forged installation cannot start a private broker Owner', async () => {
  const start = Reflect.get(NativeConfinedOwner, 'startBroker');
  expect(typeof start, 'Authenticated installation must precede native creation').toBe('function');
  await expect(start.call(NativeConfinedOwner,
    { binding: { root: 'C:/forged', manifestSha256: '0'.repeat(64), policySha256: '0'.repeat(64) },
      isCurrent: () => true, close: () => true }, 'C:/forged-root', 'attempt-forged')).rejects.toThrow('Confined owner unavailable');
});

test('MCP transport rejects a forged Owner before reading or writing a channel', async () => {
  const modulePath = '../../src/main/protected-broker-transport.js';
  const { ProtectedBrokerTransport } = await import(modulePath);
  await expect(ProtectedBrokerTransport.accept({
    isBrokerCurrent: () => true,
    readBroker: () => { throw new Error('FORGED_CHANNEL_REACHED'); }
  })).rejects.toThrow('Protected broker unavailable');
});
async function outputLine(owner: BrokerOwner): Promise<Buffer> {
  let bytes = Buffer.alloc(0);
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && bytes.length <= 1048576) {
    const chunk = await owner.read();
    if (chunk === null) throw new Error('Original bridge closed before reply');
    bytes = Buffer.concat([bytes, chunk]);
    if (bytes.includes(10)) return bytes;
  }
  throw new Error('Original bridge reply unavailable');
}

// Removing peer/Job validation or replacing the original endpoint must break this round trip.
test('the original LPAC bridge exchanges a bounded frame with its main-owned endpoint', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-broker-channel-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node')) as BrokerAddon;
  let owner: BrokerOwner | undefined;
  let clean = false;
  const errors: unknown[] = [];
  try {
    owner = addon.startBrokerConfined?.(resolve('apps/desktop/native/build/Release/protected_mcp_bridge.exe'),
      join(parent, 'runtime'), 'attempt-broker-roundtrip');
    expect(owner, 'A real original-Owner endpoint is required before any MCP traffic').toBeDefined();
    const active = owner!;
    const request = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
    const response = Buffer.from('{"jsonrpc":"2.0","id":1,"result":{"tools":[]}}\n');
    const incoming = active.brokerRead();
    await active.write(request);
    expect(await incoming).toEqual(request);
    expect(addon.verifyBroker(active, 'attempt-broker-roundtrip')).toBe(true);
    expect(addon.verifyBroker(active, 'attempt-other')).toBe(false);
    await active.brokerWrite(response);
    expect(await outputLine(active)).toEqual(response);
    expect(await active.brokerClose()).toBe(true);
    expect(addon.verifyBroker(active, 'attempt-broker-roundtrip')).toBe(false);
  } catch (error) {
    const status = owner?.brokerStatus?.();
    errors.push(status && error instanceof Error
      ? new Error(error.message + '; owned broker metadata=' + JSON.stringify(status), { cause: error }) : error);
  }
  if (owner) {
    try { expect(await owner.stop()).toBe('TERMINATED'); clean = owner.cleanup(); expect(clean).toBe(true); }
    catch (error) { errors.push(error); }
  } else clean = true;
  if (clean) rmSync(parent, { recursive: true, force: true });
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Broker round trip or owned cleanup failed');
}, 30000);

test('the actual token of another LPAC Attempt cannot open the owned endpoint', async () => {
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node')) as BrokerAddon;
  expect(typeof addon.brokerAccessForTest, 'A real other-Attempt token check is required').toBe('function');
  const parent = mkdtempSync(join(tmpdir(), 'sa-broker-cross-attempt-'));
  const bridge = resolve('apps/desktop/native/build/Release/protected_mcp_bridge.exe');
  const owners: BrokerOwner[] = [];
  const errors: unknown[] = [];
  try {
    const victim = addon.startBrokerConfined!(bridge, join(parent, 'victim'), 'attempt-victim'); owners.push(victim);
    const attacker = addon.startBrokerConfined!(bridge, join(parent, 'attacker'), 'attempt-attacker'); owners.push(attacker);
    const incoming = victim.brokerRead(); void incoming.catch(() => undefined);
    expect(addon.brokerAccessForTest!(attacker, victim)).toEqual({ opened: false, error: 5 });
    expect(addon.verifyBroker(victim, 'attempt-victim')).toBe(false);
    const original = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
    await victim.write(original); expect(await incoming).toEqual(original);
    expect(addon.verifyBroker(victim, 'attempt-victim')).toBe(true);
  } catch (error) { errors.push(error); }
  for (const owner of owners.reverse()) {
    try { expect(await owner.stop()).toBe('TERMINATED'); expect(owner.cleanup()).toBe(true); }
    catch (error) { errors.push(error); }
  }
  if (!errors.length) rmSync(parent, { recursive: true, force: true });
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Cross-Attempt denial or owned cleanup failed');
}, 30000);

test('an unknown same-user peer is rejected before supplying any MCP bytes', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-broker-unknown-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner_test.node')) as BrokerAddon;
  const owner = addon.startBrokerConfined!(resolve('apps/desktop/native/build/Release/protected_mcp_bridge.exe'),
    join(parent, 'runtime'), 'attempt-broker-unknown');
  let socket: ReturnType<typeof createConnection> | undefined;
  const errors: unknown[] = [];
  try {
    const read = owner.brokerRead();
    // Attach the rejection handler before a possibly immediate native refusal.
    const rejected = expect(read).rejects.toThrow('Process ownership unavailable');
    socket = createConnection(owner.brokerTestEndpoint!());
    await new Promise<void>((resolve, reject) => socket!.once('connect', resolve).once('error', reject));
    await rejected;
    expect(owner.brokerStatus?.().failed).toBe(true);
    expect(addon.verifyBroker(owner, 'attempt-broker-unknown')).toBe(false);
  } catch (error) { errors.push(error); }
  socket?.destroy();
  try {
    expect(await owner.stop()).toBe('TERMINATED');
    expect(owner.cleanup(), 'Owned peer-test cleanup must complete').toBe(true);
    rmSync(parent, { recursive: true, force: true });
  } catch (error) { errors.push(error); }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Unknown peer refusal or owned cleanup failed');
}, 30000);

test('the original LPAC bridge forwards follow-up frames while its reply reader waits', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-broker-duplex-'));
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node')) as BrokerAddon;
  const owner = addon.startBrokerConfined!(resolve('apps/desktop/native/build/Release/protected_mcp_bridge.exe'),
    join(parent, 'runtime'), 'attempt-broker-duplex');
  const errors: unknown[] = [];
  try {
    for (const id of [1, 2]) {
      const request = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/list' }) + '\n');
      const response = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id, result: { tools: [] } }) + '\n');
      const incoming = owner.brokerRead(); await owner.write(request);
      expect(await incoming, 'Each follow-up frame must pass while the other direction is waiting').toEqual(request);
      await owner.brokerWrite(response);
      expect(await outputLine(owner)).toEqual(response);
    }
  } catch (error) { errors.push(error); }
  try {
    expect(await owner.stop()).toBe('TERMINATED'); expect(owner.cleanup()).toBe(true);
    rmSync(parent, { recursive: true, force: true });
  } catch (error) { errors.push(error); }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Full-duplex bridge or owned cleanup failed');
}, 30000);
