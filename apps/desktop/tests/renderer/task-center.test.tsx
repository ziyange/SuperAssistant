/** @vitest-environment jsdom */
/* eslint-disable no-unused-vars -- type-only callback names describe the queued response. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { TaskCenter } from '../../src/renderer/task-center.js';

test('shows deterministic reconciliation state without provider-native detail', () => {
  render(<TaskCenter tasks={[{ taskId: 'task-1', goal: 'Fix parser', state: 'RUNNING / RECONCILING', projectName: 'Project', agentName: 'Codex', updatedAt: '2026-08-14', activity: ['Working'], artifacts: [] }]} />);
  expect(screen.getByText(/No duplicate execution/)).toBeTruthy();
  expect(screen.queryByText(/thread|turn/i)).toBeNull();
});

test('Protected pending metadata offers a native-verified withdrawal and ignores a late old directory result', async () => {
  cleanup();
  const task = { taskId: 'protected', protectedMetadataOnly: true as const, recordedAttemptState: 'DISPATCH_PENDING', goal: 'Protected goal', state: 'QUEUED', projectName: 'Project', agentName: 'Codex', updatedAt: '2026-12-07T00:00:00.000Z', activity: [], artifacts: [] };
  let answer: ((result: { queuedCancellation: 'CANCELLED' }) => void) | undefined;
  let updates = 0;
  const cancelQueuedTask = () => new Promise<{ queuedCancellation: 'CANCELLED' }>(resolve => { answer = resolve; });
  const view = render(<TaskCenter tasks={[task]} cancelQueuedTask={cancelQueuedTask} onQueuedCancelled={() => { updates++; }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel queued task' }));
  view.rerender(<TaskCenter tasks={[{ ...task, recordedAttemptState: 'RUNNING', state: 'RUNNING' }]} cancelQueuedTask={cancelQueuedTask} onQueuedCancelled={() => { updates++; }} />);
  await act(async () => answer?.({ queuedCancellation: 'CANCELLED' }));
  expect(updates).toBe(0);
  expect(screen.queryByText('Queued task cancelled.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Cancel queued task' })).toBeNull();
  cleanup();
});

test('Protected withdrawal refreshes authority without applying a Legacy optimistic terminal', async () => {
  cleanup();
  let optimistic = 0, reads = 0;
  render(<TaskCenter tasks={[{ taskId: 'protected', protectedMetadataOnly: true, recordedAttemptState: 'DISPATCH_PENDING', goal: 'Protected', state: 'QUEUED', projectName: 'Project', agentName: 'Codex', updatedAt: '2026-12-07T00:00:00.000Z', activity: [], artifacts: [] }]}
    cancelQueuedTask={async () => ({ queuedCancellation: 'CANCELLED' })} onQueuedCancelled={() => { optimistic++; }} onReload={() => { reads++; }} />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel queued task' })));
  expect(optimistic).toBe(0); expect(reads).toBe(1);
  cleanup();
});
