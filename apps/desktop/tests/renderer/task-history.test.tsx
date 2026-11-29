/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { TaskHistory } from '../../src/renderer/task-history.js';
import * as historyModule from '../../src/renderer/task-history.js';
import type { IpcResponse } from '../../src/shared/ipc-contract.js';
test('Task history loads on demand and distinguishes error retry and empty results', async () => {
  const Reader = Reflect.get(historyModule, 'TaskHistoryReader');
  expect(typeof Reader).toBe('function');
  let calls=0;
  const read = async (input: { taskId: string }): Promise<IpcResponse> => {
    expect(input).toEqual({ taskId: 'task-1' }); calls++;
    if (calls === 1) throw new Error('fixture failure');
    return { history: { activity: [], human: [], truncated: true } };
  };
  const view = render(<Reader taskId="task-1" readHistory={read} />);
  try {
    const content=within(view.container);
    expect(calls).toBe(0);
    fireEvent.click(content.getByRole('button', { name: '加载最近历史' }));
    await waitFor(() => expect(content.getByRole('alert').textContent).toContain('无法加载'));
    fireEvent.click(content.getByRole('button', { name: '重试加载历史' }));
    await waitFor(() => expect(content.getByText('No Agent activity.')).toBeTruthy());
    expect(content.getByText(/最多显示每类最近 100 条/)).toBeTruthy();
    expect(calls).toBe(2);
  } finally { view.unmount(); }
});
test('keeps Agent Activity and Human History visibly separate', () => { render(<TaskHistory history={{ activity: [{ activityId: 'a', eventType: 'START', occurredAt: 'now' }], human: [{ historyId: 'h', actorId: 'user', action: 'DECISION_RESOLVED', occurredAt: 'now' }] }} />); expect(screen.getByRole('region', { name: 'Agent activity' })).toBeTruthy(); expect(screen.getByRole('region', { name: 'Human history' })).toBeTruthy(); });

test('a late history response cannot replace a different mounted Task', async () => {
  const Reader=Reflect.get(historyModule,'TaskHistoryReader');
  let finish=() => {};
  const read=() => new Promise<IpcResponse>(resolve => { finish=() => resolve({ history: { activity: [{ activityId:'old',attemptId:'old',sequence:1,eventType:'old task event',occurredAt:'now' }], human:[] } }); });
  const view=render(<Reader key="first" taskId="first" readHistory={read} />);
  try {
    fireEvent.click(within(view.container).getByRole('button',{name:'加载最近历史'}));
    view.rerender(<Reader key="second" taskId="second" readHistory={read} />);
    finish();
    await waitFor(() => expect(within(view.container).getByRole('button',{name:'加载最近历史'})).toBeTruthy());
    expect(within(view.container).queryByText('old task event')).toBeNull();
  } finally { view.unmount(); }
});
