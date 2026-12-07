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

export function TaskCenter({ decisionReview, tasks, onQueuedCancelled, cancelQueuedTask, cancelRunningTask, readHistory, readArtifacts, readAcceptance, readTask, total, hasMore, loadingMore, pageError, onLoadMore, onReload, revision=0 }: Readonly<{ decisionReview?: DecisionReviewController | undefined; tasks: readonly TaskCard[]; readTask?:((taskId:string)=>Promise<IpcResponse>)|undefined; total?:number|undefined; hasMore?:boolean|undefined; loadingMore?:boolean|undefined; pageError?:string|undefined; onLoadMore?:()=>void; onReload?:()=>void; revision?:number; readAcceptance?: ((taskId: string) => Promise<IpcResponse>) | undefined; readArtifacts?: ((input: { taskId: string }) => Promise<IpcResponse>) | undefined; readHistory?: ((input: { taskId: string }) => Promise<IpcResponse>) | undefined; onQueuedCancelled?: (taskId: string) => void; cancelQueuedTask?: ((taskId: string) => Promise<IpcResponse>) | undefined; cancelRunningTask?: ((taskId: string) => Promise<IpcResponse>) | undefined }>) {
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const cancellationEpoch = useRef(0);
  const scope = tasks.map(task => task.taskId + ':' + task.state + ':' + (task.protectedMetadataOnly ? '1' : '0')).join('|');
  useEffect(() => {
    cancellationEpoch.current++; setPending(null); setNotice('');
    return () => { cancellationEpoch.current++; };
  }, [revision, scope]);
  const cancel = onQueuedCancelled && cancelQueuedTask;
  async function cancelRunning(taskId: string) {
    if (!cancelRunningTask || pending) return;
    const epoch = cancellationEpoch.current;
    setPending(taskId); setNotice('正在请求停止；请在原生窗口确认。');
    try {
      const result = await cancelRunningTask(taskId);
      if (epoch !== cancellationEpoch.current) return;
      if ('runningCancellation' in result && result.runningCancellation === 'RECONCILING') {
        setNotice('已请求停止；终止结果待对账，资源尚未释放。');
      } else setNotice('runningCancellation' in result && result.runningCancellation === 'DISMISSED' ? '已关闭停止请求；运行状态以重新读取结果为准。' : '停止请求不可用；未确认终止，请重新读取任务。');
    } catch { if (epoch === cancellationEpoch.current) setNotice('停止请求结果不可用；未确认终止，请重新读取任务。'); }
    finally { if (epoch === cancellationEpoch.current) { setPending(null); onReload?.(); } }
  }
  async function cancelQueued(taskId: string) {
    if (!cancel || pending) return;
    const epoch = cancellationEpoch.current;
    setPending(taskId);
    setNotice('');
    try {
      const result = await cancel(taskId);
      if (epoch !== cancellationEpoch.current) return;
      if ('queuedCancellation' in result && result.queuedCancellation === 'CANCELLED') {
        if (!tasks.find(task => task.taskId === taskId)?.protectedMetadataOnly) onQueuedCancelled?.(taskId);
        setNotice('Queued task cancelled.');
      } else if (!('queuedCancellation' in result) || result.queuedCancellation !== 'DISMISSED') {
        setNotice('Task not cancelled. Its queue state could not be verified.');
      }
    } catch {
      if (epoch === cancellationEpoch.current) setNotice('Task not cancelled. Its queue state could not be verified.');
    } finally { if (epoch === cancellationEpoch.current) { setPending(null); onReload?.(); } }
  }
  return <section aria-label="Task Center"><h2>Task Center</h2><p aria-live="polite">已显示 {tasks.length} / {total??tasks.length} 个任务</p>{onReload&&<button type="button" onClick={onReload}>重新读取任务目录</button>}{pageError&&<p role="alert">{pageError}</p>}{notice && <p role="status">{notice}</p>}{tasks.length === 0
    ? <p>No Tasks yet.</p>
    : tasks.map(task => <article key={task.taskId}><p><DisplayTimestamp value={task.updatedAt}/></p>{task.protectedMetadataOnly && <><p>仅显示受保护任务的只读元数据；目标未读取，运行权限、终止与验收尚未验证。</p><p>记录状态：{task.recordedAttemptState}</p></>}<TaskDetail decisionReview={decisionReview} task={task} progress={task.activitiesLoaded===false?<TaskProgressReader key={task.taskId+':'+revision} taskId={task.taskId} readTask={readTask}/>:undefined} artifacts={<TaskArtifactsReader key={task.taskId} taskId={task.taskId} readArtifacts={readArtifacts} />} /><TaskHistoryReader key={task.taskId} taskId={task.taskId} readHistory={readHistory} /><TaskAcceptanceReader taskId={task.taskId} readAcceptance={readAcceptance} />
        {!task.protectedMetadataOnly && ['UNKNOWN', 'RECONCILING', 'RUNNING / RECONCILING'].includes(task.state) && <p role="status">运行结果待对账；终止与资源释放尚未确认。</p>}
        {!task.protectedMetadataOnly && ['RUNNING', 'WAITING_USER', 'WAITING_INPUT'].includes(task.state) && cancelRunningTask && <button type="button" disabled={pending !== null} onClick={() => void cancelRunning(task.taskId)}>请求停止运行</button>}
        {((!task.protectedMetadataOnly && task.state === 'QUEUED') || (task.protectedMetadataOnly && task.recordedAttemptState === 'DISPATCH_PENDING')) && cancel && <button type="button" disabled={pending !== null} onClick={() => void cancelQueued(task.taskId)}>Cancel queued task</button>}
      </article>)}{total!==undefined&&onLoadMore&&<button type="button" disabled={!hasMore||loadingMore} onClick={onLoadMore}>{loadingMore?'正在加载任务…':!hasMore?'已加载全部任务':pageError?'重试加载更多':'加载更多任务'}</button>}</section>;
}
