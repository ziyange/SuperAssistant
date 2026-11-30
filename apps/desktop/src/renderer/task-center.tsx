import { TaskAcceptanceReader } from './acceptance-panel.js';
import { DisplayTimestamp } from './display-time.js';
import { TaskArtifactsReader } from './artifact-view.js';
import { TaskHistoryReader } from './task-history.js';
/* eslint-disable no-unused-vars -- the callback parameter identifies the persisted Task. */
import { useState } from 'react';
import type { IpcResponse } from '../shared/ipc-contract.js';
import { TaskDetail, type TaskDetailModel } from './task-detail.js';

export interface TaskCard extends TaskDetailModel { protectedMetadataOnly?: true; recordedAttemptState?: string; taskId: string; updatedAt: string; }

export function TaskCenter({ tasks, onQueuedCancelled, cancelQueuedTask, readHistory, readArtifacts, readAcceptance }: Readonly<{ tasks: readonly TaskCard[]; readAcceptance?: ((taskId: string) => Promise<IpcResponse>) | undefined; readArtifacts?: ((input: { taskId: string }) => Promise<IpcResponse>) | undefined; readHistory?: ((input: { taskId: string }) => Promise<IpcResponse>) | undefined; onQueuedCancelled?: (taskId: string) => void; cancelQueuedTask?: ((taskId: string) => Promise<IpcResponse>) | undefined }>) {
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const cancel = onQueuedCancelled && cancelQueuedTask;
  async function cancelQueued(taskId: string) {
    if (!cancel || pending) return;
    setPending(taskId);
    setNotice('');
    try {
      const result = await cancel(taskId);
      if ('queuedCancellation' in result && result.queuedCancellation === 'CANCELLED') {
        onQueuedCancelled?.(taskId);
        setNotice('Queued task cancelled.');
      } else if (!('queuedCancellation' in result) || result.queuedCancellation !== 'DISMISSED') {
        setNotice('Task not cancelled. Its queue state could not be verified.');
      }
    } catch {
      setNotice('Task not cancelled. Its queue state could not be verified.');
    } finally { setPending(null); }
  }
  return <section aria-label="Task Center"><h2>Task Center</h2>{notice && <p role="status">{notice}</p>}{tasks.length === 0
    ? <p>No Tasks yet.</p>
    : tasks.map(task => <article key={task.taskId}><p><DisplayTimestamp value={task.updatedAt}/></p>{task.protectedMetadataOnly && <><p>仅显示受保护任务的只读元数据；目标未读取，运行权限、终止与验收尚未验证。</p><p>记录状态：{task.recordedAttemptState}</p></>}<TaskDetail task={task} artifacts={<TaskArtifactsReader key={task.taskId} taskId={task.taskId} readArtifacts={readArtifacts} />} /><TaskHistoryReader key={task.taskId} taskId={task.taskId} readHistory={readHistory} /><TaskAcceptanceReader taskId={task.taskId} readAcceptance={readAcceptance} />
        {!task.protectedMetadataOnly && task.state === 'QUEUED' && cancel && <button type="button" disabled={pending !== null} onClick={() => void cancelQueued(task.taskId)}>Cancel queued task</button>}
      </article>)}</section>;
}
