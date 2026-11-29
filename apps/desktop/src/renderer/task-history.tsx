import { DisplayTimestamp } from './display-time.js';
export interface TaskHistoryModel { activity: readonly Readonly<{ activityId: string; eventType: string; occurredAt: string }>[]; human: readonly Readonly<{ historyId: string; actorId: string; action: string; occurredAt: string }>[]; }

export function TaskHistory({ history }: Readonly<{ history: TaskHistoryModel }>) {
  return <section aria-label="Task history"><h2>Task History</h2><section aria-label="Agent activity"><h3>Agent activity</h3>{history.activity.length === 0 ? <p>No Agent activity.</p> : history.activity.map((item) => <p key={item.activityId}>{item.eventType} · <DisplayTimestamp value={item.occurredAt}/></p>)}</section><section aria-label="Human history"><h3>Human history</h3>{history.human.length === 0 ? <p>No human actions.</p> : history.human.map((item) => <p key={item.historyId}>{item.actorId} · {item.action} · <DisplayTimestamp value={item.occurredAt}/></p>)}</section></section>;
}
import { useEffect, useState } from 'react';
import type { HistoryRendererProjection, IpcResponse } from '../shared/ipc-contract.js';

// eslint-disable-next-line no-unused-vars -- parameter names document the IPC input contract.
type ReadHistory = (input: { taskId: string }) => Promise<IpcResponse>;
export function TaskHistoryReader({ taskId, readHistory }: Readonly<{ taskId: string; readHistory?: ReadHistory | undefined }>) {
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState<{ taskId: string; status: 'LOADING' | 'ERROR' | 'READY'; history?: HistoryRendererProjection }>();
  useEffect(() => {
    if (revision===0) return;
    let active=true;
    setResult({ taskId, status: 'LOADING' });
    void (async () => {
      if (!readHistory) throw new Error('HISTORY_UNAVAILABLE');
      const response=await readHistory({ taskId });
      if (!('history' in response)) throw new Error('HISTORY_UNAVAILABLE');
      if (active) setResult({ taskId, status: 'READY', history: response.history });
    })().catch(() => { if (active) setResult({ taskId, status: 'ERROR' }); });
    return () => { active=false; };
  },[taskId,readHistory,revision]);
  const current=result?.taskId===taskId ? result : undefined;
  return <section aria-label="Recent Task history">{current?.status==='LOADING' ? <p role="status">正在加载历史…</p> : current?.status==='READY' && current.history ? <>{current.history.truncated && <p role="status">最多显示每类最近 100 条，完整历史未在此页展示。</p>}<TaskHistory history={current.history} /></> : <>{current?.status==='ERROR' && <p role="alert">历史暂时无法加载，请重试。</p>}<button type="button" onClick={() => setRevision(previous => previous+1)}>{current?.status==='ERROR' ? '重试加载历史' : '加载最近历史'}</button></>}</section>;
}
