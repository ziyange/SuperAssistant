/* eslint-disable no-unused-vars -- controlled I/O callbacks describe the port. */
import { EventEmitter } from 'node:events';
import { resolve } from 'node:path';
import { expect, test, vi } from 'vitest';
const state = vi.hoisted(() => ({ pending: [] as ((path: string) => void)[], immediate: false }));
const project = resolve('fixture-project');
vi.mock('node:fs/promises', () => ({
  realpath: vi.fn((path: string) => state.immediate ? Promise.resolve(path)
    : new Promise<string>(done => { state.pending.push(done); })),
  stat: vi.fn(async () => ({ isDirectory: () => true })),
  lstat: vi.fn(async () => ({ isDirectory: () => true, isFile: () => false }))
}));
vi.mock('node:child_process', async original => ({
  ...await original<typeof import('node:child_process')>(),
  execFile: vi.fn((_file: string, _args: string[], _options: unknown,
    callback: (error: Error | null, stdout: string) => void) => {
    const child = new EventEmitter();
    void Promise.resolve().then(() => { callback(null, project + '\n' + 'b'.repeat(40) + '\n'); child.emit('close', 0, null); }); return child;
  })
}));
import { readProjectHeadAsync } from '../../src/main/async-project-baseline.js';
test('timeouts retain occupied slots until I/O completes and ignore late results', async () => {
  vi.useFakeTimers();
  try {
    const first = readProjectHeadAsync(project), second = readProjectHeadAsync(project);
    expect(await readProjectHeadAsync(project)).toBeNull(); expect(state.pending).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(5999);
    let settled = false; void first.then(() => { settled = true; });
    await Promise.resolve(); expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await first).toBeNull(); expect(await second).toBeNull();
    expect(await readProjectHeadAsync(project)).toBeNull();
    state.immediate = true; state.pending[0]!(project);
    for (let i = 0; i < 30; i++) await Promise.resolve();
    expect(await first).toBeNull(); expect(await readProjectHeadAsync(project)).toBe('b'.repeat(40));
    state.pending[1]!('not-an-absolute-path');
    for (let i = 0; i < 30; i++) await Promise.resolve();
  } finally { vi.useRealTimers(); }
});
