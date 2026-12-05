import type { DecisionReviewController } from './decision-center.js';
import { TaskAcceptanceReader } from './acceptance-panel.js';
import { DisplayTimestamp } from './display-time.js';
import { TaskArtifactsReader } from './artifact-view.js';
import { TaskHistoryReader } from './task-history.js';
/* eslint-disable no-unused-vars -- the callback parameter identifies the persisted Task. */
import { useEffect, useRef, useState } from 'react';
import { TaskProgress } from './task-progress.js';
import type { IpcResponse } from '../shared/ipc-contract.js';
import { TaskDetail, type TaskDetailModel } from './task-detail.js';

export interface TaskCard extends TaskDetailModel { activitiesLoaded?: boolean; protectedMetadataOnly?: true; recordedAttemptState?: string; taskId: string; updatedAt: string; }

function TaskProgressReader({taskId,readTask}:Readonly<{taskId:string;readTask?:((taskId:string)=>Promise<IpcResponse>)|undefined}>) {
  const [activity,setActivity]=useState<readonly string[]>();
  const [status,setStatus]=useState<'IDLE'|'LOADING'|'ERROR'>('IDLE');
  const active=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  async function load() {
    if (!readTask || status==='LOADING') return;
    setStatus('LOADING');
    try {
      const result=await readTask(taskId);
      if (!active.current) return;
      if (!('task' in result) || result.task.taskId!==taskId || result.task.activitiesLoaded===false) throw Error('TASK_DETAIL_UNAVAILABLE');
      setActivity(result.task.activity);setStatus('IDLE');
    } catch {if(active.current){setActivity(undefined);setStatus('ERROR');}}
  }
  return <div aria-live="polite">{activity===undefined?<section aria-label="Task progress"><h3>Progress</h3><p>进度尚未加载。</p></section>:<TaskProgress activity={activity}/>}{status==='ERROR'&&<p role="alert">任务进度读取失败，请重试。</p>}<button type="button" disabled={!readTask||status==='LOADING'} onClick={()=>void load()}>{status==='LOADING'?'正在加载进度…':activity===undefined?'加载任务进度':'刷新任务进度'}</button></div>;
}

export function TaskCenter({ decisionReview, tasks, onQueuedCancelled, cancelQueuedTask, readHistory, readArtifacts, readAcceptance, readTask, total, hasMore, loadingMore, pageError, onLoadMore, onReload, revision=0 }: Readonly<{ decisionReview?: DecisionReviewController | undefined; tasks: readonly TaskCard[]; readTask?:((taskId:string)=>Promise<IpcResponse>)|undefined; total?:number|undefined; hasMore?:boolean|undefined; loadingMore?:boolean|undefined; pageError?:string|undefined; onLoadMore?:()=>void; onReload?:()=>void; revision?:number; readAcceptance?: ((taskId: string) => Promise<IpcResponse>) | undefined; readArtifacts?: ((input: { taskId: string }) => Promise<IpcResponse>) | undefined; readHistory?: ((input: { taskId: string }) => Promise<IpcResponse>) | undefined; onQueuedCancelled?: (taskId: string) => void; cancelQueuedTask?: ((taskId: string) => Promise<IpcResponse>) | undefined }>) {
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
  return <section aria-label="Task Center"><h2>Task Center</h2><p aria-live="polite">已显示 {tasks.length} / {total??tasks.length} 个任务</p>{onReload&&<button type="button" onClick={onReload}>重新读取任务目录</button>}{pageError&&<p role="alert">{pageError}</p>}{notice && <p role="status">{notice}</p>}{tasks.length === 0
    ? <p>No Tasks yet.</p>
    : tasks.map(task => <article key={task.taskId}><p><DisplayTimestamp value={task.updatedAt}/></p>{task.protectedMetadataOnly && <><p>仅显示受保护任务的只读元数据；目标未读取，运行权限、终止与验收尚未验证。</p><p>记录状态：{task.recordedAttemptState}</p></>}<TaskDetail decisionReview={decisionReview} task={task} progress={task.activitiesLoaded===false?<TaskProgressReader key={task.taskId+':'+revision} taskId={task.taskId} readTask={readTask}/>:undefined} artifacts={<TaskArtifactsReader key={task.taskId} taskId={task.taskId} readArtifacts={readArtifacts} />} /><TaskHistoryReader key={task.taskId} taskId={task.taskId} readHistory={readHistory} /><TaskAcceptanceReader taskId={task.taskId} readAcceptance={readAcceptance} />
        {!task.protectedMetadataOnly && task.state === 'QUEUED' && cancel && <button type="button" disabled={pending !== null} onClick={() => void cancelQueued(task.taskId)}>Cancel queued task</button>}
      </article>)}{total!==undefined&&onLoadMore&&<button type="button" disabled={!hasMore||loadingMore} onClick={onLoadMore}>{loadingMore?'正在加载任务…':!hasMore?'已加载全部任务':pageError?'重试加载更多':'加载更多任务'}</button>}</section>;
}
