/* eslint-disable no-unused-vars -- type-only callback names document the controlled I/O port. */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import type { EventEmitter } from 'node:events';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  data: undefined as unknown as Buffer, size: 15n, changed: false, alias: false, nativeRepresentation: false, regular: true,
  closeError: false, readError: false, zeroRead: false, opened: 0, closed: 0, workerCalls: 0,
  reads: [] as number[], hold: undefined as Promise<void> | undefined,
  closeHold: undefined as Promise<void> | undefined, gitCalls: 0, gitError: false,
  gitHoldClose: false, gitChildren: [] as EventEmitter[], nativeDenied: false, callbackCalls: 0
}));
const path = resolve('approved-agent.exe');
const project = resolve('fixture-project');
const metadata = () => ({ isFile: () => state.regular, isDirectory: () => true,
  dev: 1n, ino: state.changed ? 9n : 2n, size: state.size, mtimeNs: 3n, ctimeNs: 4n });

vi.mock('node:worker_threads', async original => ({
  ...await original<typeof import('node:worker_threads')>(),
  Worker: class { constructor() { state.workerCalls++; throw new Error('Worker capability intentionally unavailable'); } }
}));
vi.mock('node:fs', async original => ({
  ...await original<typeof import('node:fs')>(),
  realpath: vi.fn((value: string, callback: (error: Error | null, canonical: string) => void) => {
    state.callbackCalls++;
    void Promise.resolve().then(() => callback(null, state.alias ? value + '-alias' : value));
  })
}));
vi.mock('node:fs/promises', async original => ({
  ...await original<typeof import('node:fs/promises')>(),
  realpath: vi.fn(async (value: string) => {
    if (state.nativeDenied) throw Object.assign(new Error('Host policy denial'), { code: 'ERR_ACCESS_DENIED' });
    return state.alias ? value + '-alias' : state.nativeRepresentation ? value + '-native' : value;
  }),
  stat: vi.fn(async () => metadata()), lstat: vi.fn(async () => metadata()),
  open: vi.fn(async () => {
    state.opened++;
    const before = metadata();
    let stats = 0;
    return {
      stat: async () => ++stats === 1 ? before : metadata(),
      read: async (buffer: Buffer, offset: number, length: number, position: number) => {
        await state.hold;
        if (state.readError) throw new Error('Injected read failure');
        state.reads.push(length);
        const count = state.zeroRead ? 0 : Math.min(length, state.data.length - position);
        if (count > 0) state.data.copy(buffer, offset, position, position + count);
        return { bytesRead: count, buffer };
      },
      close: async () => {
        await state.closeHold;
        state.closed++;
        if (state.closeError) throw new Error('Injected close failure');
      }
    };
  })
}));
vi.mock('node:child_process', async original => {
  const actual = await original<typeof import('node:child_process')>();
  const { EventEmitter } = await import('node:events');
  return { ...actual,
  execFile: vi.fn((_file: string, _args: string[], _options: unknown,
    callback: (error: Error | null, stdout: string, stderr: string) => void) => {
    state.gitCalls++;
    const child = new EventEmitter(); state.gitChildren.push(child);
    void Promise.resolve().then(() => {
      callback(state.gitError ? new Error('Injected Git failure') : null, project + '\n' + 'a'.repeat(40) + '\n', '');
      if (!state.gitHoldClose) child.emit('close', state.gitError ? 1 : 0, null);
    });
    return child;
  })
  };
});

beforeEach(() => {
  vi.resetModules();
  Object.assign(state, { data: Buffer.from('approved-binary'), size: 15n, changed: false,
    alias: false, nativeRepresentation: false, regular: true, closeError: false, readError: false, zeroRead: false,
    opened: 0, closed: 0, workerCalls: 0, reads: [], hold: undefined, closeHold: undefined,
    gitCalls: 0, gitError: false, gitHoldClose: false, gitChildren: [], nativeDenied: false, callbackCalls: 0 });
});
afterEach(() => { vi.useRealTimers(); });
const fingerprint = async () => (await import('../../src/main/local-goal-draft.js')).fingerprintExecutable;
const baseline = async () => (await import('../../src/main/async-project-baseline.js')).readProjectHeadAsync;
async function flush() { for (let i = 0; i < 30; i++) await Promise.resolve(); }

test('preflight IO: valid fingerprint needs no Worker capability', async () => {
  expect(await (await fingerprint())(path)).toEqual({ hash: createHash('sha256').update(state.data).digest('hex'),
    dev: '1', ino: '2', size: '15', modified: '3', changed: '4' });
  expect(state.workerCalls).toBe(0);
  expect(state.closed).toBe(1);
  expect(state.reads.every(length => length <= 262144)).toBe(true);
});
test('preflight IO: exact Git baseline needs no Worker capability', async () => {
  expect(await (await baseline())(project)).toBe('a'.repeat(40));
  expect(state.gitCalls).toBe(1);
  expect(state.workerCalls).toBe(0);
});
test('preflight IO: fingerprint preserves a legacy canonical path when native representation differs', async () => {
  const fn = await fingerprint(); state.nativeRepresentation = true;
  expect((await fn(path)).hash).toBe(createHash('sha256').update(state.data).digest('hex'));
  expect(state.workerCalls).toBe(0); expect(state.closed).toBe(1);
});
test('preflight IO: baseline preserves a legacy canonical path when native representation differs', async () => {
  const fn = await baseline(); state.nativeRepresentation = true;
  expect(await fn(project)).toBe('a'.repeat(40));
  expect(state.gitCalls).toBe(1); expect(state.workerCalls).toBe(0);
});
test.each(['fingerprint', 'baseline'] as const)('preflight IO: native permission denial cannot trigger %s compatibility fallback', async mode => {
  state.nativeDenied = true;
  if (mode === 'fingerprint') await expect((await fingerprint())(path)).rejects.toThrow('GOAL_UNAVAILABLE');
  else expect(await (await baseline())(project)).toBeNull();
  expect(state.callbackCalls).toBe(0);
});
test('preflight IO: a noncanonical baseline remains rejected before Git', async () => {
  const fn = await baseline(); state.alias = true;
  expect(await fn(project)).toBeNull(); expect(state.gitCalls).toBe(0);
});
test('preflight IO: fingerprint cannot publish before descriptor close', async () => {
  const fn = await fingerprint();
  let release!: () => void;
  state.closeHold = new Promise(resolve => { release = resolve; });
  let published = false;
  const op = fn(path).then(value => { published = true; return value; });
  await flush();
  expect(state.opened).toBe(1); expect(published).toBe(false);
  release(); await op;
  expect(state.closed).toBe(1); expect(published).toBe(true);
});
test.each(['closeError','readError','zeroRead','alias','regular','size'] as const)(
  'preflight IO: refuses %s without publishing a fingerprint', async mode => {
    const fn = await fingerprint();
    if (mode === 'size') state.size = 134217729n;
    else if (mode === 'regular') state.regular = false;
    else state[mode] = true;
    await expect(fn(path)).rejects.toThrow('GOAL_UNAVAILABLE');
    expect(state.closed).toBe(mode === 'alias' ? 0 : 1);
  }
);
test('preflight IO: rejects identity mutation during the read', async () => {
  const fn = await fingerprint();
  let release!: () => void;
  state.hold = new Promise(resolve => { release = resolve; });
  const checked = expect(fn(path)).rejects.toThrow('GOAL_UNAVAILABLE');
  await flush(); expect(state.opened).toBe(1);
  state.changed = true; release(); await checked;
  expect(state.closed).toBe(1);
});
test('preflight IO: timeout retains both slots until reads and closes really finish', async () => {
  const fn = await fingerprint();
  vi.useFakeTimers();
  let release!: () => void;
  state.hold = new Promise(resolve => { release = resolve; });
  let rejected = 0;
  const first = expect(fn(path)).rejects.toThrow('GOAL_UNAVAILABLE').then(() => { rejected++; });
  const second = expect(fn(path)).rejects.toThrow('GOAL_UNAVAILABLE').then(() => { rejected++; });
  await flush(); expect(state.opened).toBe(2);
  await expect(fn(path)).rejects.toThrow('GOAL_UNAVAILABLE');
  await vi.advanceTimersByTimeAsync(4999); expect(rejected).toBe(0);
  await vi.advanceTimersByTimeAsync(1); await Promise.all([first, second]);
  await expect(fn(path)).rejects.toThrow('GOAL_UNAVAILABLE');
  release(); await flush();
  expect(state.closed).toBe(2);
  expect((await fn(path)).size).toBe('15');
  expect(rejected).toBe(2);
});
test('preflight IO: Git error remains unavailable', async () => {
  const fn = await baseline(); state.gitError = true;
  expect(await fn(project)).toBeNull();
});

test('preflight IO: Git error callback cannot release a child that has not closed', async () => {
  const fn = await baseline(); vi.useFakeTimers();
  state.gitError = true; state.gitHoldClose = true;
  try {
    const first = fn(project), second = fn(project);
    await flush(); expect(state.gitCalls).toBe(2);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await first).toBeNull(); expect(await second).toBeNull();
    expect(await fn(project)).toBeNull(); expect(state.gitCalls).toBe(2);
    state.gitChildren[0]!.emit('close', 1, null); await flush();
    state.gitHoldClose = false; state.gitError = false;
    expect(await fn(project)).toBe('a'.repeat(40)); expect(state.gitCalls).toBe(3);
  } finally { for (const child of state.gitChildren) child.emit('close', 1, null); await flush(); }
});

test.each([true, false])('preflight IO: actual host file permission allowed=%s without Worker permission', async allowed => {
  const { execFileSync } = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  const { realpathSync } = await vi.importActual<typeof import('node:fs')>('node:fs');
  const runtime = realpathSync.native(process.execPath);
  const root = realpathSync.native(fileURLToPath(new URL('../../../../', import.meta.url)));
  const module = new URL('../../dist/main/local-goal-draft.js', import.meta.url).href;
  const source = `import { fingerprintExecutable } from ${JSON.stringify(module)};
    try { const value = await fingerprintExecutable(${JSON.stringify(runtime)});
      process.stdout.write(/^[a-f0-9]{64}$/.test(value.hash) ? 'ALLOWED' : 'INVALID');
    } catch { process.stdout.write('DENIED'); }`;
  const permissions = ['--permission', '--allow-fs-read=' + root];
  if (allowed) permissions.push('--allow-fs-read=' + runtime);
  expect(execFileSync(process.execPath, [...permissions, '--input-type=module', '-e', source], {
    encoding: 'utf8', timeout: 4000, windowsHide: true, maxBuffer: 4096
  })).toBe(allowed ? 'ALLOWED' : 'DENIED');
});
