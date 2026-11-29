import { DisplayTimestamp } from './display-time.js';
export interface ArtifactViewModel { logicalName: string; mimeType: string; checksum: string; state: 'AVAILABLE' | 'QUARANTINED' | 'DOWNLOAD_ONLY' | 'METADATA_ONLY'; }

export function ArtifactView({ artifact }: Readonly<{ artifact: ArtifactViewModel }>) {
  return <section aria-label="Artifact evidence"><h3>{artifact.logicalName}</h3><p>{artifact.mimeType}</p><p>{artifact.checksum}</p><p>{artifact.state === 'METADATA_ONLY' ? '仅显示元数据，内容完整性未验证。' : artifact.state === 'AVAILABLE' ? 'Safe preview available' : artifact.state === 'QUARANTINED' ? 'Artifact quarantined' : 'Download only'}</p></section>;
}

import { useEffect, useState } from 'react';
import type { ArtifactListProjection, IpcResponse } from '../shared/ipc-contract.js';

// eslint-disable-next-line no-unused-vars -- callback parameter names identify the persisted Task.
type ReadArtifacts=(input:{taskId:string})=>Promise<IpcResponse>;
export function TaskArtifactsReader({taskId,readArtifacts}:Readonly<{taskId:string;readArtifacts?:ReadArtifacts|undefined}>) {
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState<{taskId:string;status:'LOADING'|'ERROR'|'READY';artifacts?:ArtifactListProjection}>();
  useEffect(()=>{
    if(revision===0)return;
    let active=true;
    setResult({taskId,status:'LOADING'});
    void(async()=>{
      if(!readArtifacts)throw Error('ARTIFACT_METADATA_UNAVAILABLE');
      const response=await readArtifacts({taskId});
      if(!('artifacts' in response))throw Error('ARTIFACT_METADATA_UNAVAILABLE');
      if(active)setResult({taskId,status:'READY',artifacts:response.artifacts});
    })().catch(()=>{if(active)setResult({taskId,status:'ERROR'});});
    return()=>{active=false;};
  },[taskId,readArtifacts,revision]);
  const current=result?.taskId===taskId?result:undefined;
  return <section aria-label="Recent Task artifacts">{current?.status==='LOADING'?<p role="status">正在加载产物…</p>:current?.status==='READY'&&current.artifacts?<>{current.artifacts.truncated&&<p role="status">最多显示最近 100 条产物版本，完整列表未在此页展示。</p>}{current.artifacts.items.length===0?<p>暂无已登记产物。</p>:current.artifacts.items.map(item=><article key={item.artifactVersionId}><p>版本：{item.artifactVersionId}</p><p>WorkItem：{item.workItemId} · Attempt：{item.attemptId}</p><p>{item.byteSize} 字节 · <DisplayTimestamp value={item.createdAt}/></p><ArtifactView artifact={item}/></article>)}</>:<>{current?.status==='ERROR'&&<p role="alert">产物暂时无法加载，请重试。</p>}<button type="button" onClick={()=>setRevision(previous=>previous+1)}>{current?.status==='ERROR'?'重试加载产物':'加载最近产物'}</button></>}</section>;
}
