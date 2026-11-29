import { DisplayTimestamp } from './display-time.js';
export interface ProjectChangesModel { changeId: string; taskId?: string; workItemId?: string; attemptId?: string; resourceKey: string; baselineRevision: string; resultRevision: string; status: string; originalChangeId?: string; createdAt: string; }

export function ProjectChanges({ changes }: Readonly<{ changes: readonly ProjectChangesModel[] }>) {
  return <section aria-label="Project changes"><h2>Project Changes</h2>{changes.length === 0 ? <p>No Project changes.</p> : changes.map((change) => <article key={change.changeId}><p>Change：{change.changeId}</p><p>{change.resourceKey}</p><p>{change.baselineRevision} → {change.resultRevision}</p><p>{change.status}</p>{change.originalChangeId && <p>Compensates {change.originalChangeId}</p>}{change.taskId && <p>Task：{change.taskId} · WorkItem：{change.workItemId} · Attempt：{change.attemptId}</p>}<p><DisplayTimestamp value={change.createdAt}/></p></article>)}</section>;
}

import { useEffect, useState } from 'react';
import type { IpcResponse, ProjectChangeRendererProjection } from '../shared/ipc-contract.js';

// eslint-disable-next-line no-unused-vars -- the parameter identifies the selected persisted Project.
type ReadChanges=(input:{projectId:string})=>Promise<IpcResponse>;
export function ProjectChangesReader({projectId,readChanges}:Readonly<{projectId:string;readChanges?:ReadChanges|undefined}>) {
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState<{projectId:string;status:'LOADING'|'ERROR'|'READY';changes?:readonly ProjectChangeRendererProjection[];truncated?:boolean}>();
  useEffect(()=>{
    if(revision===0)return;
    let active=true;
    setResult({projectId,status:'LOADING'});
    void(async()=>{
      if(!readChanges)throw Error('PROJECT_CHANGES_UNAVAILABLE');
      const response=await readChanges({projectId});
      if(!('changes' in response))throw Error('PROJECT_CHANGES_UNAVAILABLE');
      if(active)setResult({projectId,status:'READY',changes:response.changes,truncated:response.truncated===true});
    })().catch(()=>{if(active)setResult({projectId,status:'ERROR'});});
    return()=>{active=false;};
  },[projectId,readChanges,revision]);
  const current=result?.projectId===projectId?result:undefined;
  return <section aria-label="Recent Project changes">{current?.status==='LOADING'?<p role="status">正在加载变更…</p>:current?.status==='READY'&&current.changes?<><p>这里只显示已登记变更；当前工作区未重新验证。</p>{current.truncated&&<p role="status">最多显示最近 100 条变更，完整历史未在此页展示。</p>}<ProjectChanges changes={current.changes}/></>:<>{current?.status==='ERROR'&&<p role="alert">变更暂时无法加载，请重试。</p>}<button type="button" onClick={()=>setRevision(previous=>previous+1)}>{current?.status==='ERROR'?'重试加载变更':'加载最近变更'}</button></>}</section>;
}
