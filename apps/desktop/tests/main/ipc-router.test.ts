import { describe, expect, test } from 'vitest';
import { validateRequest } from '../../src/main/ipc-schemas.js';
import { routeIpc } from '../../src/main/ipc-router.js';

describe('IPC request validation', () => {
  test('Decision review accepts only the Decision ID and requires a main-owned handler', async () => {
    const request = { channel: 'decision:review', payload: { decisionId: 'decision-1' } };
    expect(validateRequest(request)).toEqual(request);
    for (const field of ['option', 'actorId', 'timestamp', 'resolutionId']) {
      expect(() => validateRequest({ channel: 'decision:review', payload: { ...request.payload, [field]: 'ALLOW' } })).toThrow();
    }
    const onboarding = { async get() { return { completed: false }; }, async set(value: { completed: boolean }) { return value; } };
    expect(await routeIpc(request, onboarding)).toEqual({ decisionReview: 'UNAVAILABLE' });
    const calls: string[] = [];
    const port = { async review(id: string) { calls.push(id); return 'RECORDED' as const; } };
    expect(await routeIpc(request, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, port)).toEqual({ decisionReview: 'RECORDED' });
    expect(calls).toEqual(['decision-1']);
  });
  test('goal draft IPC accepts only bounded user text and a Project ID', async () => {
    const request = { channel: 'proposal:draft', payload: { projectId: 'project-1', objective: 'Write report', criterion: 'Report exists' } };
    expect(validateRequest(request)).toEqual(request);
    for (const payload of [
      { ...request.payload, agentId: 'foreign' },
      { ...request.payload, objective: '' },
      { ...request.payload, criterion: 'x'.repeat(1001) },
      { ...request.payload, projectId: '../escape' },
      { ...request.payload, objective: '\u202eunsafe' }
    ]) expect(() => validateRequest({ channel: 'proposal:draft', payload })).toThrow();
    const onboarding = { async get() { return { completed: false }; }, async set(value: { completed: boolean }) { return value; } };
    const draft = (input: { projectId: string; objective: string; criterion: string }) => input.projectId === 'project-1' ? 'draft-1' : '';
    expect(await routeIpc(request, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, draft)).toEqual({ proposalDraft: { status: 'CREATED', draftId: 'draft-1' } });
    expect(await routeIpc(request, onboarding)).toEqual({ proposalDraft: { status: 'UNAVAILABLE' } });
  });
  test('review acknowledgement accepts only a bounded draft ID and calls the main-process port', async () => {
    const request = { channel: 'proposal:review', payload: { draftId: 'draft-1' } };
    expect(validateRequest(request)).toEqual(request);
    expect(() => validateRequest({ channel: 'proposal:review', payload: { draftId: 'draft-1', digest: 'attacker' } })).toThrow();
    expect(() => validateRequest({ channel: 'proposal:review', payload: { draftId: '../escape' } })).toThrow();
    const onboarding = { async get() { return { completed: false }; }, async set(value: { completed: boolean }) { return value; } };
    const review = async (id: string) => id === 'draft-1';
    const result = await routeIpc(request, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, review);
    expect(result).toEqual({ proposalReview: 'REVIEWED_ONLY' });
  });
  test('Project-Codex assignment accepts only an explicit Project ID', async () => {
    expect(validateRequest({ channel: 'project:assign-codex', payload: { projectId: 'project-1' } })).toEqual({ channel: 'project:assign-codex', payload: { projectId: 'project-1' } });
    expect(() => validateRequest({ channel: 'project:assign-codex', payload: { projectId: 'project-1', agentId: 'foreign-agent' } })).toThrow();
    expect(() => validateRequest({ channel: 'project:assign-codex', payload: { projectId: 'project-1', path: 'C:/private' } })).toThrow();
    expect(() => validateRequest({ channel: 'project:assign-codex', payload: { projectId: '../escape' } })).toThrow();
    const onboarding = { async get() { return { completed: false }; }, async set(value: { completed: boolean }) { return value; } };
    const calls: string[] = [];
    const projects = { list: () => [], async choose() { return { status: 'CANCELLED' as const, projects: [] }; }, async assignCodex(id: string) { calls.push(id); return { status: 'ASSIGNED' as const, projects: [] }; } };
    const result = await routeIpc({ channel: 'project:assign-codex', payload: { projectId: 'project-1' } }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, projects);
    expect(result).toEqual({ status: 'ASSIGNED', projects: [] });
    expect(calls).toEqual(['project-1']);
  });
  test('reads only sanitized cached Codex registration and rejects renderer-supplied paths', async () => {
    expect(validateRequest({ channel: 'codex:registration', payload: {} })).toEqual({ channel: 'codex:registration', payload: {} });
    expect(() => validateRequest({ channel: 'codex:registration', payload: { path: 'C:/evil.exe' } })).toThrow();
    const onboarding = { async get() { return { completed: false }; }, async set(value: { completed: boolean }) { return value; } };
    const registration = () => ({ state: 'RECHECK_REQUIRED' as const, version: '0.121.0', executablePath: 'C:/private/codex.exe', functions: [{ name: 'Codex built-in development', version: '1', executablePath: 'C:/private/function.exe' }] });
    const result = await routeIpc({ channel: 'codex:registration', payload: {} }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, registration);
    expect(result).toEqual({ codexRegistration: { state: 'RECHECK_REQUIRED', version: '0.121.0', functions: [{ name: 'Codex built-in development', version: '1' }] } });
    expect(JSON.stringify(result)).not.toContain('private');
    const invalid = () => ({ state: 'RECHECK_REQUIRED' as const, version: 'not-a-version', functions: [] });
    const denied = await routeIpc({ channel: 'codex:registration', payload: {} }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, invalid);
    expect(denied).toEqual({ codexRegistration: { state: 'UNAVAILABLE' } });
    for (const functions of [[{ name: 'C:/private/forged.exe', version: '1' }], [{ name: 'Codex built-in development', version: '2' }], new Array<{ name: string; version: string }>(1)]) {
      const forged = () => ({ state: 'RECHECK_REQUIRED' as const, version: '0.121.0', functions });
      expect(await routeIpc({ channel: 'codex:registration', payload: {} }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, forged)).toEqual({ codexRegistration: { state: 'UNAVAILABLE' } });
    }
  });
  test('rejects unknown or malformed action types at the IPC boundary', () => {
    expect(validateRequest({ channel: 'proposal:classify', payload: { actions: ['READ'] } })).toEqual({ channel: 'proposal:classify', payload: { actions: ['READ'] } });
    expect(() => validateRequest({ channel: 'proposal:classify', payload: { actions: ['READ', 'SHELL'] } })).toThrow();
    expect(() => validateRequest({ channel: 'proposal:classify', payload: { actions: [null] } })).toThrow();
    expect(() => validateRequest({ channel: 'proposal:classify', payload: { actions: [] } })).toThrow();
    expect(() => validateRequest({ channel: 'proposal:classify', payload: { actions: new Array(1) } })).toThrow();
  });
  test('routes a validated check only to the injected main-process service', async () => {
    let calls = 0;
    const onboarding = { async get() { return { completed: false }; }, async set(value: { completed: boolean }) { return value; } };
    const check = async () => { calls += 1; return { state: 'CANCELLED' as const }; };
    const result = await routeIpc({ channel: 'codex:check', payload: {} }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, check);
    expect(result).toEqual({ codex: { state: 'CANCELLED' } });
    expect(calls).toBe(1);
    await expect(routeIpc({ channel: 'codex:check', payload: { path: 'C:/evil.exe' } }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, check)).rejects.toThrow();
    expect(calls).toBe(1);
  });
  test('Codex check accepts no renderer-provided executable or arguments', () => {
    expect(validateRequest({ channel: 'codex:check', payload: {} })).toEqual({ channel: 'codex:check', payload: {} });
    expect(() => validateRequest({ channel: 'codex:check', payload: { path: 'C:/evil.exe' } })).toThrow();
    expect(() => validateRequest({ channel: 'codex:check', payload: { args: ['--yolo'] } })).toThrow();
  });
  test('accepts only empty Project picker and list payloads', () => {
    for (const channel of ['project:list', 'project:choose']) {
      expect(validateRequest({ channel, payload: {} })).toEqual({ channel, payload: {} });
      expect(() => validateRequest({ channel, payload: { path: 'C:/secret' } })).toThrow();
      expect(() => validateRequest({ channel, payload: { workspaceId: 'other' } })).toThrow();
    }
  });
  test('accepts the bounded onboarding read channel', () => {
    expect(validateRequest({ channel: 'onboarding:get', payload: {} })).toEqual({ channel: 'onboarding:get', payload: {} });
  });

  test('accepts only a bounded Decision identifier for a Decision read', () => {
    expect(validateRequest({ channel: 'decision:get', payload: { decisionId: 'decision-1' } })).toEqual({ channel: 'decision:get', payload: { decisionId: 'decision-1' } });
    expect(() => validateRequest({ channel: 'decision:get', payload: { decisionId: 'decision-1', fingerprint: 'private' } })).toThrow();
  });

  test('accepts only a bounded Task identifier for Decision listing', () => {
    expect(validateRequest({ channel: 'decision:list', payload: { taskId: 'task-1' } })).toEqual({ channel: 'decision:list', payload: { taskId: 'task-1' } });
    expect(() => validateRequest({ channel: 'decision:list', payload: {} })).toThrow();
  });

  test.each([{ channel: 'shell:execute', payload: {} }, { channel: 'onboarding:get', payload: { extra: true } }, { channel: 'onboarding:set', payload: { completed: true, projectPath: '../escape' } }, { channel: 'onboarding:set', payload: { completed: 'yes' } }, { channel: 'onboarding:get', payload: { text: 'x'.repeat(1_048_577) } }])('rejects untrusted request %#', (request) => {
    expect(() => validateRequest(request)).toThrow();
  });
});
