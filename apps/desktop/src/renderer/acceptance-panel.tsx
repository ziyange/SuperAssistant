export interface AcceptancePanelModel { state: 'ACCEPTED' | 'PENDING' | 'REJECTED'; reason?: string; remediationFor?: string; evidenceCount: number; }
export function AcceptancePanel({ acceptance }: Readonly<{ acceptance: AcceptancePanelModel }>) { return <section aria-label="Acceptance"><h3>Acceptance</h3><p>{acceptance.state === 'ACCEPTED' ? 'Required work accepted.' : acceptance.state === 'REJECTED' ? `Acceptance rejected. Repair Work Item: ${acceptance.remediationFor}` : `Acceptance pending: ${acceptance.reason}`}</p><p>Evidence: {acceptance.evidenceCount}</p></section>; }

import { useEffect, useRef, useState } from 'react';
import type { AcceptanceRendererProjection, IpcResponse } from '../shared/ipc-contract.js';
import { DisplayTimestamp } from './display-time.js';
// eslint-disable-next-line no-unused-vars -- parameter names document the existing preload method.
type ReadAcceptance = (taskId: string) => Promise<IpcResponse>;
type HistoryProps = Readonly<{ taskId: string; readAcceptance?: ReadAcceptance | undefined }>;

export function TaskAcceptanceReader(props: HistoryProps) { return <AcceptanceHistoryPanel key={props.taskId} {...props} />; }
function AcceptanceHistoryPanel({ taskId, readAcceptance }: HistoryProps) {
  const latest = useRef(readAcceptance);
  latest.current = readAcceptance;
  const [revision,setRevision] = useState(0);
  const [result,setResult] = useState<Readonly<{ status:'LOADING'|'ERROR'|'READY'; items?:readonly AcceptanceRendererProjection[]; truncated?:boolean }>>();
  useEffect(() => {
    if (revision===0) return;
    let active=true;
    setResult({status:'LOADING'});
    void (async()=>{
      if (!latest.current) throw new Error('ACCEPTANCE_HISTORY_UNAVAILABLE');
      const response=await latest.current(taskId);
      if (!('acceptance' in response) || !Array.isArray(response.acceptance)) throw new Error('ACCEPTANCE_HISTORY_UNAVAILABLE');
      if (active) setResult({status:'READY',items:response.acceptance,truncated:response.acceptanceTruncated===true});
    })().catch(()=>{if(active)setResult({status:'ERROR'});});
    return ()=>{active=false;};
  },[taskId,revision]);
  return <section aria-label="验收记录"><h3>验收记录</h3>
    <p>这里只显示已登记的历史元数据，不代表当前 Task 已验收或产物内容已验证。</p>
    {result?.status==='LOADING' ? <p role="status">正在加载验收记录…</p> : result?.status==='ERROR' ? <p role="alert">验收记录暂时无法加载，请重试。</p> : result?.status==='READY' && <>
      {result.truncated && <p role="status">这里只展示最近 100 条，完整验收历史未在此页显示。</p>}
      {result.items?.length===0 ? <p>暂无已登记验收记录。</p> : result.items?.map(item=><article key={item.evidenceId}>
        <p>记录：{item.evidenceId}</p><p>记录结果：{item.outcome==='ACCEPTED'?'通过':'未通过'}</p>
        <p>Work Item：{item.workItemId} · Attempt：{item.attemptId}</p><p>Artifact 版本：{item.artifactVersionId}</p>
        <p>评价者：{item.evaluatorId} · <DisplayTimestamp value={item.createdAt}/></p>
      </article>)}
    </>}
    <button type="button" disabled={result?.status==='LOADING'} onClick={()=>setRevision(value=>value+1)}>{result?.status==='ERROR'?'重试加载验收记录':result?.status==='READY'?'刷新验收记录':'加载验收记录'}</button>
  </section>;
}
