// @vitest-environment jsdom
/* global window, HTMLButtonElement */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../../src/renderer/App.js';
import { DecisionCenter, type DecisionCenterModel } from '../../src/renderer/decision-center.js';
import type { IpcResponse } from '../../src/shared/ipc-contract.js';

// Observe the real component's canonical input without replacing its behavior.
vi.mock('../../src/renderer/decision-center.js', async original => {
  const actual = await original<typeof import('../../src/renderer/decision-center.js')>();
  const Component = actual.DecisionCenter;
  return { ...actual, DecisionCenter: (props: Parameters<typeof Component>[0]) => <div data-testid="canonical-decision" data-state={props.decision.status}><Component {...props} /></div> };
});

let previous: PropertyDescriptor | undefined;
beforeEach(() => { previous = Object.getOwnPropertyDescriptor(window, 'superAssistant'); });
afterEach(() => { cleanup(); if (previous) Object.defineProperty(window, 'superAssistant', previous); else Reflect.deleteProperty(window, 'superAssistant'); });

function setup() {
  const decision: DecisionCenterModel = { decisionId: 'decision-1', taskId: 'task-1', question: 'Use network?', level: 'L3', status: 'OPEN' };
  const task = (id: string) => ({ taskId: id, goal: 'Goal ' + id, projectName: 'Project', agentName: 'Agent', updatedAt: '2026-12-05T00:00:00.000Z', state: 'RUNNING', activity: [] });
  const listTasks = vi.fn(async (_cursor?: string): Promise<IpcResponse> => { void _cursor; return { tasks: [task('task-1')] }; });
  const listDecisions = vi.fn(async (): Promise<IpcResponse> => ({ decisions: [{ ...decision }] }));
  const getDecision = vi.fn(async (): Promise<IpcResponse> => ({ decision: { ...decision } }));
  const reviewDecision = vi.fn(async (_id: string): Promise<IpcResponse> => { void _id; decision.status = 'RESOLVED'; return { decisionReview: 'RECORDED' }; });
  const api = { getOnboarding: async () => ({ onboarding: { completed: true } }), listProjects: async () => ({ projects: [] }), listTasks, listDecisions, getDecision, reviewDecision };
  Object.defineProperty(window, 'superAssistant', { configurable: true, value: api });
  return { decision, task, api, listTasks, listDecisions, getDecision, reviewDecision };
}

test('Task Detail reviews the same Decision and both surfaces receive its authoritative resolved record', async () => {
  const { reviewDecision, getDecision } = setup();
  render(<App />);
  await screen.findByText('Use network?');
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review decision' }));
  await waitFor(() => expect(getDecision).toHaveBeenCalledWith('decision-1'));
  await waitFor(() => expect(screen.getByTestId('canonical-decision').getAttribute('data-state')).toBe('RESOLVED'));
  await waitFor(() => expect(screen.queryByText(/Waiting for your decision/)).toBeNull());
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Super Assistant' }));
  await screen.findByText('Use network?');
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
  expect(reviewDecision.mock.calls).toEqual([['decision-1']]);
});

test('native review updates the canonical home projection without a directory reread', async () => {
  const f = setup(); render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  await waitFor(() => expect(screen.getByTestId('canonical-decision').getAttribute('data-state')).toBe('RESOLVED'));
  expect(f.listTasks).toHaveBeenCalledTimes(1); expect(f.listDecisions).toHaveBeenCalledTimes(1);
  expect(f.reviewDecision).toHaveBeenCalledTimes(1); expect(f.getDecision).toHaveBeenCalledTimes(1);
});

test('a native review stays locked across navigation and updates Task Detail after it completes', async () => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- deferred callback signature, not a runtime binding.
  let finish!: (value: IpcResponse) => void;
  f.reviewDecision.mockImplementation(async () => { const result = await new Promise<IpcResponse>(resolve => { finish = resolve; }); f.decision.status = 'RESOLVED'; return result; });
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  const button = screen.getByRole('button', { name: 'Review decision' }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(f.reviewDecision).toHaveBeenCalledTimes(1);
  await act(async () => { finish({ decisionReview: 'RECORDED' }); });
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull());
  expect(f.getDecision).toHaveBeenCalledTimes(1);
});

test('a recorded answer with a failed read retries only authoritative status without resubmitting', async () => {
  const f = setup(); f.getDecision.mockRejectedValueOnce(Error('read unavailable'));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  await screen.findByText('答案已记录，但状态同步失败。请刷新决策状态。');
  expect(screen.queryByText(/Waiting for your decision/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  fireEvent.click(screen.getByRole('button', { name: '刷新决策状态' }));
  await waitFor(() => expect(screen.queryByText('答案已记录，但状态同步失败。请刷新决策状态。')).toBeNull());
  expect(f.reviewDecision).toHaveBeenCalledTimes(1); expect(f.getDecision).toHaveBeenCalledTimes(2);
});

test.each([
  { decisionId: 'other' }, { taskId: 'other' }, { question: 'Unrelated private question' }, { level: 'L4' }, { status: 'OPEN' }
])('rejects a mismatched post-review record %j without replacing the displayed Decision', async patch => {
  const f = setup(); f.getDecision.mockImplementation(async () => ({ decision: { ...f.decision, ...patch } as DecisionCenterModel }));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  await screen.findByText('答案已记录，但状态同步失败。请刷新决策状态。');
  expect(screen.getByText('Use network?')).toBeTruthy();
  expect(screen.queryByText('Unrelated private question')).toBeNull();
  expect(f.reviewDecision).toHaveBeenCalledTimes(1);
});

test.each(['DISMISSED', 'UNAVAILABLE'] as const)('a %s native review may be explicitly retried and does not read an unrecorded answer', async status => {
  const f = setup(); f.reviewDecision.mockResolvedValueOnce({ decisionReview: status });
  render(<App />); fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  await screen.findByText(status === 'DISMISSED' ? 'Decision review cancelled.' : 'Decision could not be recorded.');
  expect(f.getDecision).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Review decision' }));
  await waitFor(() => expect(f.getDecision).toHaveBeenCalledTimes(1));
  expect(f.reviewDecision).toHaveBeenCalledTimes(2);
});

test('a late authoritative read cannot overwrite a new Decision identity after a catalog refresh', async () => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- deferred callback signature, not a runtime binding.
  let finish!: (value: IpcResponse) => void;
  f.getDecision.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<App />); fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  await waitFor(() => expect(f.getDecision).toHaveBeenCalledTimes(1));
  f.decision.question = 'Updated question'; f.decision.status = 'OPEN';
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  fireEvent.click(screen.getByRole('button', { name: '重新读取任务目录' }));
  await screen.findByText('Updated question');
  await act(async () => { finish({ decision: { ...f.decision, question: 'Use network?', status: 'RESOLVED' } }); });
  expect(screen.getByText('Updated question')).toBeTruthy(); expect(screen.queryByText('Use network?')).toBeNull();
  expect(screen.getByRole('button', { name: 'Review decision' })).toBeTruthy();
});

test('reviewing a loaded second-page Decision preserves the loaded catalog and uses its own identity', async () => {
  const f = setup(); f.decision.taskId = 'task-2';
  f.listTasks.mockImplementation(async cursor => ({ tasks: [f.task(cursor ? 'task-2' : 'task-1')], taskPage: cursor ? { total: 2 } : { total: 2, nextTaskId: 'task-1', decisionTaskIds: [] } }));
  render(<App />); fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  fireEvent.click(await screen.findByRole('button', { name: '加载更多任务' }));
  const card = (await screen.findByRole('heading', { name: 'Goal task-2' })).closest('article')!;
  fireEvent.click(await within(card).findByRole('button', { name: 'Review decision' }));
  await waitFor(() => expect(f.getDecision).toHaveBeenCalledTimes(1));
  expect(screen.getByText('已显示 2 / 2 个任务')).toBeTruthy(); expect(f.listTasks).toHaveBeenCalledTimes(2);
  expect(f.reviewDecision.mock.calls).toEqual([['decision-1']]);
});

test('standalone recorded confirmation never continues to tell the user to answer', async () => {
  render(<DecisionCenter decision={{ decisionId: 'd', taskId: 't', question: 'Proceed?', level: 'L3', status: 'OPEN' }} reviewDecision={async () => ({ decisionReview: 'RECORDED' })} />);
  fireEvent.click(screen.getByRole('button', { name: 'Review decision' }));
  await screen.findByText('Answer recorded; execution has not resumed.');
  expect(screen.queryByText(/Waiting for your decision/)).toBeNull();
});

test('without the native review port neither surface submits or reads an answer', async () => {
  const f = setup(); Reflect.deleteProperty(f.api, 'reviewDecision');
  render(<App />); await screen.findByText('Use network?');
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
  expect(f.getDecision).not.toHaveBeenCalled(); expect(f.reviewDecision).not.toHaveBeenCalled();
});

test('an unmounted App does not start a status read when its old native review finishes', async () => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- deferred callback signature, not a runtime binding.
  let finish!: (value: IpcResponse) => void;
  f.reviewDecision.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review decision' }));
  view.unmount();
  await act(async () => { finish({ decisionReview: 'RECORDED' }); });
  expect(f.getDecision).not.toHaveBeenCalled();
});


test.each([
  ['QUEUED', '答案已记录并排队；尚未确认投递。'],
  ['DELIVERING', '答案已记录；正在投递至原请求。'],
  ['DELIVERED', '答案已投递至原请求；正在等待经验证的执行进度。'],
  ['RECONCILING', '答案已记录；投递结果待对账，不会自动重发。']
] as const)('projects %s without claiming execution resumed', (resumeDelivery, message) => {
  render(<DecisionCenter decision={{ decisionId: 'd', taskId: 't', question: 'Generic prompt', level: 'L3', status: 'RESOLVED', resumeDelivery }} />);
  expect(screen.getByRole('status').textContent).toBe(message);
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
});

test('a Decision ID notification rereads authority, updates both surfaces and unsubscribes', async () => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- event callback describes the preload subscription contract.
  let listener: ((id: string) => void) | undefined;
  const unsubscribe = vi.fn();
  Object.assign(f.api, { onDecisionChanged: (receive: typeof listener) => { listener = receive; return unsubscribe; } });
  const rendered = render(<App />); await screen.findByText('Use network?');
  f.decision.status = 'RESOLVED'; f.decision.resumeDelivery = 'RECONCILING';
  await act(async () => { listener!('decision-1'); });
  await screen.findByText('答案已记录；投递结果待对账，不会自动重发。');
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  await screen.findByText('答案已记录；投递结果待对账，不会自动重发。');
  expect(f.getDecision).toHaveBeenCalledWith('decision-1'); expect(f.reviewDecision).not.toHaveBeenCalled();
  const before = f.getDecision.mock.calls.length; listener!('../invalid'); expect(f.getDecision).toHaveBeenCalledTimes(before);
  rendered.unmount(); expect(unsubscribe).toHaveBeenCalledOnce();
});


test('a fresh directory projection replaces an old hint when the ACK hint was lost', async () => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- preload callback signature.
  let notify!: (id: string) => void;
  Object.assign(f.api, { onDecisionChanged: (listener: typeof notify) => { notify = listener; return () => {}; } });
  render(<App />); await screen.findByText('Use network?');
  f.decision.status = 'RESOLVED'; f.decision.resumeDelivery = 'DELIVERING';
  await act(async () => notify('decision-1'));
  await screen.findByText('答案已记录；正在投递至原请求。');
  f.decision.resumeDelivery = 'DELIVERED';
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  fireEvent.click(screen.getByRole('button', { name: '重新读取任务目录' }));
  await screen.findByText('答案已投递至原请求；正在等待经验证的执行进度。');
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
});

test('a late hint read cannot replace a refreshed Decision identity', async () => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- preload callback signature.
  let notify!: (id: string) => void;
  // eslint-disable-next-line no-unused-vars -- deferred read result signature.
  let finish!: (result: IpcResponse) => void;
  Object.assign(f.api, { onDecisionChanged: (listener: typeof notify) => { notify = listener; return () => {}; } });
  f.getDecision.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<App />); await screen.findByText('Use network?');
  act(() => notify('decision-1')); const old = { ...f.decision };
  f.decision.question = 'New authoritative question';
  fireEvent.click(screen.getByRole('button', { name: 'Task Center' }));
  fireEvent.click(screen.getByRole('button', { name: '重新读取任务目录' }));
  await screen.findByText('New authoritative question');
  await act(async () => finish({ decision: old }));
  expect(screen.getByText('New authoritative question')).toBeTruthy(); expect(screen.queryByText('Use network?')).toBeNull();
});


test.each(['old result','old error'] as const)('a late notification %s cannot undo the newer native confirmation read', async mode => {
  const f = setup();
  // eslint-disable-next-line no-unused-vars -- preload callback signature.
  let notify!: (id: string) => void;
  // eslint-disable-next-line no-unused-vars -- deferred read signature.
  let finish!: (result: IpcResponse) => void;
  // eslint-disable-next-line no-unused-vars -- deferred error signature.
  let reject!: (error: Error) => void;
  Object.assign(f.api, { onDecisionChanged: (listener: typeof notify) => { notify = listener; return () => {}; } });
  f.getDecision.mockImplementationOnce(() => new Promise((yes, no) => { finish = yes; reject = no; }));
  render(<App />); await screen.findByText('Use network?'); const old = { ...f.decision };
  act(() => notify('decision-1'));
  fireEvent.click(screen.getByRole('button', { name: 'Review decision' }));
  await waitFor(() => expect(screen.getByTestId('canonical-decision').getAttribute('data-state')).toBe('RESOLVED'));
  expect(f.getDecision).toHaveBeenCalledTimes(2);
  await act(async () => { if (mode === 'old result') finish({ decision: old }); else reject(Error('old read unavailable')); });
  expect(screen.getByTestId('canonical-decision').getAttribute('data-state')).toBe('RESOLVED');
  expect(screen.queryByText('Decision status could not be loaded.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
});
