/* eslint-disable no-unused-vars -- type-only callback names describe the IPC port. */
import { expect, test, vi } from 'vitest';
import { routeIpc } from '../../src/main/ipc-router.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import process from 'node:process';

const onboarding = { get: async () => ({ completed: false }), set: async () => ({ completed: false }) };
function authorize(draftId: string, port?: (id: string) => Promise<{ taskId: string; attemptId: string }>) {
  return routeIpc({ channel: 'proposal:authorize', payload: { draftId } }, onboarding, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, port);
}
test('formal authorization accepts only the draft ID and returns the derived original identity', async () => {
  const port = vi.fn(async () => ({ taskId: 'task-original', attemptId: 'attempt-original' }));
  expect(await authorize('goal-original', port)).toEqual({ proposalAuthorization: { status: 'QUEUED', taskId: 'task-original', attemptId: 'attempt-original' } });
  expect(port).toHaveBeenCalledExactlyOnceWith('goal-original');
});
test('missing or failed authority returns a sanitized unavailable projection', async () => {
  expect(await authorize('goal-original')).toEqual({ proposalAuthorization: { status: 'UNAVAILABLE' } });
  expect(await authorize('goal-original', async () => { throw Error('private/path'); })).toEqual({ proposalAuthorization: { status: 'UNAVAILABLE' } });
});
test.each(['approved','workspaceId','grantId','proposal','terminationProof'])('formal authorization refuses injected %s', key => {
  expect(() => validateRequest({ channel: 'proposal:authorize', payload: { draftId: 'goal-original', [key]: true } })).toThrow();
});

test('adding a queued-only native presenter preserves ESM loading with the original two-export native-consent fixture', () => {
  const child = spawnSync(process.execPath, ['--experimental-loader', pathToFileURL(resolve('apps/desktop/tests/fixtures/protected-process-loader.mjs')).href,
    '--input-type=module', '-e', 'const value=await import(process.argv[1]);if(typeof value.ProtectedProposalAuthority!=="function")process.exit(2);',
    pathToFileURL(resolve('apps/desktop/dist/main/protected-proposal-authority.js')).href],
  { env: { ...process.env, SA_PROTECTED_PROCESS_FIXTURE: '1' }, encoding: 'utf8', windowsHide: true, timeout: 4000 });
  expect(child.error).toBeUndefined();
  expect(child.status, child.stderr).toBe(0);
});
