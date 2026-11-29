import { DisplayTimestamp } from './display-time.js';
import type { AuditExportRendererProjection } from '../shared/ipc-contract.js';

export function AuditExport({ audit }: Readonly<{ audit?: AuditExportRendererProjection }>) {
  if (!audit) return <section aria-label="Audit export"><p>No local audit export has been generated.</p></section>;
  return <section aria-label="Audit export"><p>Exported {audit.manifest.recordCount} governed records.</p><code>{audit.manifest.checksum}</code></section>;
}

import { useEffect, useRef, useState } from 'react';
import type { AuditSnapshotSummary, IpcResponse } from '../shared/ipc-contract.js';

// eslint-disable-next-line no-unused-vars -- argument names identify the main-process scoped Project.
type AuditRequest=(input:{projectId:string})=>Promise<IpcResponse>;
type SnapshotState={projectId:string;status:'LOADING'|'READY'|'ERROR';items?:readonly AuditSnapshotSummary[];truncated?:boolean;notice?:string};
export function AuditSnapshotsReader({projectId,readAuditExports,createAuditExport}:Readonly<{projectId:string;readAuditExports?:AuditRequest|undefined;createAuditExport?:AuditRequest|undefined}>) {
  const [command,setCommand]=useState<{projectId:string;kind:'LIST'|'CREATE';revision:number}>();
  const [state,setState]=useState<SnapshotState>();
  const cache=useRef<{projectId:string;items:readonly AuditSnapshotSummary[];truncated:boolean}|undefined>(undefined);
  const apis=useRef({readAuditExports,createAuditExport});
  apis.current={readAuditExports,createAuditExport};
  const processed=useRef<typeof command>(undefined);
  useEffect(()=>{setState(undefined);setCommand(undefined);cache.current=undefined;},[projectId]);
  useEffect(()=>{
    if(!command || command.projectId!==projectId || processed.current===command)return;
    processed.current=command;
    const {readAuditExports,createAuditExport}=apis.current;
    let active=true;
    setState({projectId,status:'LOADING'});
    void(async()=>{
      let notice='';
      if(command.kind==='CREATE'){
        if(!createAuditExport)throw Error('AUDIT_UNAVAILABLE');
        const response=await createAuditExport({projectId});
        if(!active)return;
        if(!('auditExportCreation' in response))throw Error('AUDIT_UNAVAILABLE');
        const result=response.auditExportCreation;
        if(result.status==='SAVED' || result.status==='EXISTING')notice=result.status==='SAVED'?'活动快照已保存。':'相同内容的活动快照已存在。';
        else {
          const messages={DISMISSED:'已取消，未保存快照。',STALE:'活动、作用域或确认窗口已变化，未保存；请重新加载。',BUSY:'另有确认窗口，未保存；请稍后重试。',EMPTY:'没有可保存的活动，未保存快照。',LIMIT_EXCEEDED:'活动超过本地快照上限，未保存。',UNAVAILABLE:'暂时无法确认保存结果，请重新加载核对。'};
          notice=messages[result.status];
          const previous=cache.current?.projectId===projectId?cache.current:undefined;
          setState({projectId,status:result.status==='STALE'||result.status==='UNAVAILABLE'?'ERROR':'READY',items:previous?.items??[],truncated:previous?.truncated??false,notice});
          return;
        }
      }
      try {
        if(!readAuditExports)throw Error('AUDIT_UNAVAILABLE');
        const response=await readAuditExports({projectId});
        if(!('auditExports' in response))throw Error('AUDIT_UNAVAILABLE');
        if(active){cache.current={projectId,...response.auditExports};setState({projectId,status:'READY',...response.auditExports,notice});}
      }catch{if(active)setState({projectId,status:'ERROR',notice:notice?notice+' 列表刷新失败，请重新加载。':''});}
    })().catch(()=>{if(active)setState({projectId,status:'ERROR',notice:'暂时无法确认操作结果，请重新加载核对。'});});
    return()=>{active=false;};
  },[command,projectId]);
  const current=state?.projectId===projectId?state:undefined;
  const request=(kind:'LIST'|'CREATE')=>setCommand(previous=>({projectId,kind,revision:(previous?.revision??0)+1}));
  return <section aria-label="Saved activity snapshots"><h3>本地活动快照</h3><p>仅活动元数据及本地确认记录，不代表完整企业审计导出。</p>{current?.notice&&<p role="status">{current.notice}</p>}{current?.status==='LOADING'?<p role="status">{command?.kind==='CREATE'?'正在等待原生确认…':'正在加载活动快照…'}</p>:current?.status==='READY'?<>{current.truncated&&<p role="status">最多显示最近 20 份，完整列表未在此页展示。</p>}{current.items?.length===0?<p>暂无已保存活动快照。</p>:current.items?.map(item=><article key={item.exportId}><p>快照：{item.exportId}</p><p><DisplayTimestamp value={item.generatedAt}/> · {item.activityCount} 条活动 · {item.recordCount} 条记录</p><code>{item.checksum}</code><p>{item.format==='LEGACY_ACTIVITY'?'旧格式：未记录原生确认信息。':'已附本地 Owner 原生确认记录。'}</p></article>)}<button type="button" onClick={()=>request('LIST')}>重新加载快照</button>{createAuditExport&&<button type="button" onClick={()=>request('CREATE')}>保存活动快照</button>}</>:<>{current?.status==='ERROR'&&<p role="alert">快照暂时无法加载，请重试。</p>}<button type="button" onClick={()=>request('LIST')}>{current?.status==='ERROR'?'重试加载快照':'加载活动快照'}</button></>}</section>;
}
