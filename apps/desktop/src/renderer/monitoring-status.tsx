/* eslint-disable no-unused-vars -- the callback parameter is a Project identity, never Workspace authority. */
import { useEffect, useRef, useState } from 'react';
import type { IpcResponse, MonitoringStatusRendererProjection } from '../shared/ipc-contract.js';

export function MonitoringStatus({ status }: Readonly<{ status: MonitoringStatusRendererProjection | undefined }>) {
  if (!status) return <section aria-label="Monitoring status"><h2>Monitoring status</h2><p>Monitoring status unavailable</p></section>;
  const collector = status.collector === 'BACKPRESSURE' ? 'Collector backpressure' : status.collector === 'UNAVAILABLE' ? 'Collector unavailable' : 'Collector idle';
  return <section aria-label="Monitoring status"><h2>Monitoring status</h2><p>{collector}</p><p>Raw evidence: {status.rawEventCount}</p><p>Aggregates: {status.aggregateCount}</p><p>Blocked follow-ups: {status.blockedFollowUpCount}</p></section>;
}

type ProjectMonitoringProps=Readonly<{projectId:string;readMonitoring?:((projectId:string)=>Promise<IpcResponse>)|undefined}>;
export function ProjectMonitoringReader(props:ProjectMonitoringProps){
  return <ProjectMonitoringPanel key={props.projectId} {...props}/>;
}
function ProjectMonitoringPanel({projectId,readMonitoring}:ProjectMonitoringProps){
  const latestRead=useRef(readMonitoring);latestRead.current=readMonitoring;
  const [command,setCommand]=useState<{projectId:string;revision:number}>();
  const [state,setState]=useState<{projectId:string;status:'LOADING'|'READY'|'ERROR';monitoring?:MonitoringStatusRendererProjection}>();
  useEffect(()=>{
    if(!command || command.projectId!==projectId)return;
    let active=true;
    setState({projectId,status:'LOADING'});
    void(async()=>{
      const read=latestRead.current;
      if(!read)throw Error();
      const response=await read(projectId);
      if(!('monitoring' in response))throw Error();
      if(active)setState({projectId,status:'READY',monitoring:response.monitoring});
    })().catch(()=>{if(active)setState({projectId,status:'ERROR'});});
    return()=>{active=false;};
  },[command,projectId]);
  const current=state?.projectId===projectId?state:undefined;
  const load=()=>setCommand(previous=>({projectId,revision:(previous?.revision??0)+1}));
  return <section aria-label="Project monitoring"><h3>Project 监测概况</h3><p>仅已登记计数；采集器尚未接入，不能代表实时监测或后续任务授权。</p>{current?.status==='LOADING'?<p role="status">正在加载监测概况…</p>:current?.status==='READY'?<><MonitoringStatus status={current.monitoring}/><button type="button" onClick={load}>重新加载监测概况</button></>:<>{current?.status==='ERROR'&&<p role="alert">监测概况暂时无法加载，请重试。</p>}<button type="button" onClick={load}>{current?.status==='ERROR'?'重试加载监测概况':'加载监测概况'}</button></>}</section>;
}
