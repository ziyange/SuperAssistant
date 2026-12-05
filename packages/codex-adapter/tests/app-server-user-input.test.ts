/* global URL */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { expect, test, vi } from 'vitest';
import { AppServerExecutionClient } from '../src/app-server-execution-client.js';

type Input = { sessionHash: string; requestHash: string; payloadHash: string; header: string; question: string; options: readonly { label: string; description: string }[] };
interface InputClient {
  // eslint-disable-next-line no-unused-vars -- main-owned callback contract.
  bindUserInput(receive: (input: Input) => boolean, lost: () => void): void;
  pendingUserInput(): Input | null;
  // eslint-disable-next-line no-unused-vars -- explicit immutable request and authority contract.
  answerUserInput(requestHash: string, payloadHash: string, option: 'ALLOW' | 'DENY', authorize: () => boolean): Promise<void>;
}
function fixture(mode: string) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./fixtures/decision-app-server.mjs', import.meta.url)), mode], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const closed = once(child, 'close'), writes = vi.spyOn(child.stdin, 'write'); let unknown = 0;
  const client = new AppServerExecutionClient(child, '0.121.0', createHash('sha256').update('codex-personal-v1:fixture@example.invalid:plus').digest('hex'), async (actual: ChildProcess) => actual === child, () => { unknown++; return true; }, () => true);
  return { client, input: client as unknown as InputClient, writes, unknown: () => unknown,
    async close() { client.dispose(); if (!child.stdin.destroyed) child.stdin.end(); await closed; } };
}

test.each(['normal', 'fragmented', 'string-id', 'duplicate'])('answers the exact original live request once with its stored option (%s)', async mode => {
  const f = fixture(mode);
  try {
    expect(typeof f.input.bindUserInput).toBe('function');
    const captured: Input[] = []; f.input.bindUserInput(input => { captured.push(input); return true; }, () => {});
    await f.client.initialize(); await f.client.start(process.cwd(), 'Write the approved change');
    await vi.waitFor(() => expect(captured).toHaveLength(1));
    expect(f.client.status()).toBe('WAITING_USER'); const input = captured[0]!;
    for (const key of ['sessionHash', 'requestHash', 'payloadHash'] as const) expect(input[key]).toMatch(/^[a-f0-9]{64}$/);
    const send = () => f.input.answerUserInput(input.requestHash, input.payloadHash, 'ALLOW', () => true);
    await Promise.all([send(), send()]); expect(f.client.status()).toBe('RUNNING');
    const replies = f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result);
    expect(replies).toEqual([{ id: mode === 'string-id' ? 'input-request' : 501, result: { answers: { choice: { answers: ['Allow'] } } } }]);
    await expect(send()).rejects.toThrow(); expect(f.unknown()).toBe(0);
  } finally { await f.close(); }
}, 15000);

test.each(['wrong-thread', 'secret', 'conflict', 'unknown-type', 'premature-ack'])('refuses an invalid or changed input without replying (%s)', async mode => {
  const f = fixture(mode);
  try {
    expect(typeof f.input.bindUserInput).toBe('function'); f.input.bindUserInput(() => true, () => {});
    await f.client.initialize(); await f.client.start(process.cwd(), 'Write the approved change');
    await vi.waitFor(() => expect(f.client.status()).toBe('UNKNOWN'));
    expect(f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result)).toEqual([]);
  } finally { await f.close(); }
}, 15000);

test('a rejected final authority guard sends no answer and retains uncertainty', async () => {
  const f = fixture('normal');
  try {
    expect(typeof f.input.bindUserInput).toBe('function'); let input: Input | undefined;
    f.input.bindUserInput(value => { input = value; return true; }, () => {});
    await f.client.initialize(); await f.client.start(process.cwd(), 'Write the approved change'); await vi.waitFor(() => expect(input).toBeDefined());
    await expect(f.input.answerUserInput(input!.requestHash, input!.payloadHash, 'DENY', () => false)).rejects.toThrow();
    expect(f.client.status()).toBe('UNKNOWN'); expect(f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result)).toEqual([]);
  } finally { await f.close(); }
}, 15000);


test('a mismatched resolved notification cannot acknowledge the sent original answer', async () => {
  const f = fixture('wrong-ack');
  try {
    let input: Input | undefined; f.input.bindUserInput(value => { input = value; return true; }, () => {});
    await f.client.initialize(); await f.client.start(process.cwd(), 'Write the approved change'); await vi.waitFor(() => expect(input).toBeDefined());
    await expect(f.input.answerUserInput(input!.requestHash, input!.payloadHash, 'ALLOW', () => true)).rejects.toThrow();
    expect(f.client.status()).toBe('UNKNOWN'); expect(f.unknown()).toBe(1);
    expect(f.writes.mock.calls.map(call => JSON.parse(String(call[0]))).filter(value => !value.method && value.result)).toHaveLength(1);
  } finally { await f.close(); }
}, 15000);
