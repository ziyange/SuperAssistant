/* eslint-disable no-unused-vars -- parameter names are part of this public port contract. */
import type { AuditExport, AuditExportScope } from '@super-assistant/domain';
import type { AuditExportRendererProjection } from '../shared/ipc-contract.js';

export interface AuditExportPort { export(scope: AuditExportScope, generatedAt: string): AuditExport; }

export function projectAuditExportForRenderer(port: AuditExportPort, input: AuditExportScope & Readonly<{ generatedAt: string }>): AuditExportRendererProjection {
  const audit = port.export({ workspaceId: input.workspaceId, projectId: input.projectId }, input.generatedAt);
  return { manifest: { generatedAt: audit.manifest.generatedAt, recordCount: audit.manifest.recordCount, checksum: audit.manifest.checksum }, records: audit.records };
}

import { Buffer } from 'node:buffer';
import type Database from 'better-sqlite3';
import { createAuditExport } from '@super-assistant/domain';
import type { AuditSnapshotCreation, AuditSnapshotSummary } from '../shared/ipc-contract.js';
import { findLocalWorkspace, requireLocalTaskAuthority } from './local-workspace.js';
import { sharedPromptGate, type ExclusivePromptGate } from './prompt-gate.js';

type Row=Record<string,unknown>;
type Scope={workspaceId:string;projectId:string;projectName:string;revision:number};
type TaskProof=ReturnType<typeof requireLocalTaskAuthority>&{proposalVersionId:string};
export type AuditSnapshotReview=Readonly<{projectId:string;projectName:string;activityCount:number;contentDigest:string;coverage:'ACTIVITY_ONLY';schemaVersion:1}>;
export type AuditSnapshotApproval=Readonly<{approved:boolean;isCurrent:()=>boolean;dispose?:()=>void}>;
const unavailable=()=>new Error('AUDIT_SNAPSHOT_UNAVAILABLE');
const id=(value:unknown):value is string=>typeof value==='string' && /^[a-z0-9_-]{1,128}$/i.test(value);
const digest=(value:unknown):value is string=>typeof value==='string' && /^sha256:[a-f0-9]{64}$/.test(value);
const iso=(value:unknown):value is string=>typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value;
const object=(value:unknown):value is Row=>!!value && typeof value==='object' && !Array.isArray(value);
const exact=(row:Row,keys:readonly string[])=>Object.keys(row).length===keys.length && keys.every(key=>Object.hasOwn(row,key));
const legacyKeys=['kind','activityId','taskId','attemptId','sequence','eventType','occurredAt'];
const activityKeys=[...legacyKeys,'workItemId','authorizationGrantId','proposalVersionId'];
const eventSql="CASE h.event_type WHEN 'EXECUTION_STARTED' THEN 'EXECUTION_STARTED' WHEN 'EXECUTION_COMPLETED' THEN 'EXECUTION_COMPLETED' WHEN 'EXECUTION_FAILED' THEN 'EXECUTION_FAILED' ELSE 'ACTIVITY_RECORDED' END";

export class LocalAuditExports {
  constructor(private readonly connection:Database.Database,
    private readonly approve:(review:AuditSnapshotReview)=>Promise<AuditSnapshotApproval>,
    private readonly gate:ExclusivePromptGate=sharedPromptGate,private readonly now:()=>string=()=>new Date().toISOString()) {}

  private scope(projectId:string):Scope {
    const workspace=findLocalWorkspace(this.connection);
    const row=this.connection.prepare('SELECT workspace_id,name,row_version FROM projects WHERE project_id=?').get(projectId) as Row|undefined;
    if(!workspace || !row || row.workspace_id!==workspace)throw unavailable();
    const projectName=Array.from(String(row.name)).filter(c=>c.charCodeAt(0)>=32 && c.charCodeAt(0)!==127 && !/[\u202a-\u202e\u2066-\u2069]/.test(c)).join('').slice(0,80)||projectId;
    return {workspaceId:workspace,projectId,projectName,revision:Number(row.row_version)};
  }

  private activity(record:Row,scope:Scope,tasks:Map<string,TaskProof>,v1:boolean,canonicalSource=false):{workItemId:string;authorizationGrantId:string;proposalVersionId:string} {
    if(!exact(record,v1?activityKeys:legacyKeys) || record.kind!=='ACTIVITY' || !id(record.activityId) || !id(record.taskId) || !id(record.attemptId)
      || !Number.isSafeInteger(record.sequence) || Number(record.sequence)<1 || !iso(record.occurredAt)
      || typeof record.eventType!=='string' || record.eventType.length>256)throw unavailable();
    let task=tasks.get(record.taskId);
    if(!task){const authority=requireLocalTaskAuthority(this.connection,scope.workspaceId,record.taskId,'AUDIT_SNAPSHOT_UNAVAILABLE');
      const link=this.connection.prepare('SELECT proposal_version_id FROM tasks WHERE task_id=?').get(record.taskId) as {proposal_version_id:string};
      task={...authority,proposalVersionId:link.proposal_version_id};tasks.set(record.taskId,task);}
    const source=this.connection.prepare(`SELECT h.workspace_id,h.project_id,h.task_id,h.attempt_id,h.sequence,h.occurred_at,
      substr(h.event_type,1,257) AS legacy_event,${eventSql} AS normal_event,w.work_item_id,w.task_id AS work_task,
      ag.workspace_id AS agent_workspace,f.agent_id AS function_agent,w.agent_id
      FROM activity_history h LEFT JOIN execution_attempts a ON a.attempt_id=h.attempt_id
      LEFT JOIN work_items w ON w.work_item_id=a.work_item_id LEFT JOIN agents ag ON ag.agent_id=w.agent_id
      LEFT JOIN functions f ON f.function_id=w.function_id WHERE h.activity_id=?`).get(record.activityId) as Row|undefined;
    if(task.project_id!==scope.projectId || !source || source.workspace_id!==scope.workspaceId || source.project_id!==scope.projectId
      || source.task_id!==record.taskId || source.attempt_id!==record.attemptId || source.work_task!==record.taskId
      || source.sequence!==record.sequence || source.occurred_at!==record.occurredAt
      || source.agent_workspace!==scope.workspaceId || source.function_agent!==source.agent_id || !id(source.work_item_id)
      || record.eventType!==(v1||canonicalSource?source.normal_event:source.legacy_event)
      || (task.source_kind==='PROTECTED' && (source.work_item_id!==task.protected_work || record.attemptId!==task.protected_attempt)))throw unavailable();
    const proof={workItemId:source.work_item_id,authorizationGrantId:task.authorization_grant_id,proposalVersionId:task.proposalVersionId};
    if(v1 && (record.workItemId!==proof.workItemId || record.authorizationGrantId!==proof.authorizationGrantId || record.proposalVersionId!==proof.proposalVersionId))throw unavailable();
    return proof;
  }

  private contentDigest(scope:Scope,records:readonly Row[]):string {
    return createAuditExport({scope:{workspaceId:scope.workspaceId,projectId:scope.projectId},generatedAt:'1970-01-01T00:00:00.000Z',records:[{kind:'LOCAL_ACTIVITY_PROFILE',version:1},...records]}).manifest.checksum;
  }

  private capture(projectId:string) {
    const scope=this.scope(projectId);
    const rows=this.connection.prepare(`SELECT h.activity_id AS activityId,h.task_id AS taskId,h.attempt_id AS attemptId,
      h.sequence,${eventSql} AS eventType,h.occurred_at AS occurredAt FROM activity_history h
      WHERE h.project_id=? ORDER BY h.occurred_at,h.sequence,h.activity_id LIMIT 1001`).all(projectId) as Row[];
    if(rows.length>1000)throw new Error('AUDIT_SNAPSHOT_LIMIT');
    const tasks=new Map<string,TaskProof>();
    const records=rows.map(row=>{
      const record={kind:'ACTIVITY',...row};
      // Capture uses canonical labels; the original raw string never enters the new snapshot.
      const proof=this.activity(record,scope,tasks,false,true);
      return {...record,...proof};
    });
    if(Buffer.byteLength(JSON.stringify(records),'utf8')+1024>1024*1024)throw new Error('AUDIT_SNAPSHOT_LIMIT');
    const contentDigest=this.contentDigest(scope,records);
    return {scope,records,contentDigest,exportId:'local-activity-v1:'+contentDigest};
  }

  private saved(meta:Row,scope:Scope,tasks:Map<string,TaskProof>):AuditSnapshotSummary {
    if(meta.scope_workspace_id!==scope.workspaceId || meta.scope_project_id!==scope.projectId || !iso(meta.generated_at) || !digest(meta.checksum)
      || typeof meta.export_id!=='string' || !Number.isSafeInteger(meta.record_count) || Number(meta.record_count)<0
      || typeof meta.record_bytes!=='number' || meta.record_bytes>1024*1024 || meta.record_bytes<2)throw unavailable();
    const payload=this.connection.prepare('SELECT records_json FROM audit_exports WHERE export_id=?').get(meta.export_id) as {records_json:string}|undefined;
    if(!payload || typeof payload.records_json!=='string')throw unavailable();
    const records:unknown=JSON.parse(payload.records_json);
    if(!Array.isArray(records) || records.length!==meta.record_count)throw unavailable();
    if(payload.records_json!==JSON.stringify(records))throw unavailable();
    const v1=meta.export_id.startsWith('local-activity-v1:');
    let activityRecords:Row[];
    if(v1){if(records.length>1001)throw unavailable();
      const receipt:unknown=records[0];
      if(!object(receipt) || !exact(receipt,['kind','actorId','purpose','approvedAt','contentDigest']) || receipt.kind!=='LOCAL_AUDIT_APPROVAL'
        || receipt.actorId!=='local-owner' || receipt.purpose!=='ACTIVITY_SNAPSHOT' || receipt.approvedAt!==meta.generated_at || !digest(receipt.contentDigest))throw unavailable();
      activityRecords=records.slice(1) as Row[];
      for(const row of activityRecords){if(!object(row))throw unavailable();this.activity(row,scope,tasks,true);}
      if(activityRecords.length===0 || receipt.contentDigest!==this.contentDigest(scope,activityRecords) || meta.export_id!=='local-activity-v1:'+receipt.contentDigest)throw unavailable();
    } else {
      if(meta.export_id!=='audit:'+meta.checksum)throw unavailable();
      activityRecords=records as Row[];
      for(const row of activityRecords){if(!object(row))throw unavailable();this.activity(row,scope,tasks,false);}
    }
    // Exact shapes are checked before the existing redactor/canonicalizer can hide extra keys.
    const checked=createAuditExport({scope:{workspaceId:scope.workspaceId,projectId:scope.projectId},generatedAt:meta.generated_at,records:records as Row[]});
    if(checked.manifest.checksum!==meta.checksum)throw unavailable();
    return {exportId:meta.export_id,generatedAt:meta.generated_at,recordCount:Number(meta.record_count),activityCount:activityRecords.length,
      checksum:meta.checksum,coverage:'ACTIVITY_ONLY',format:v1?'LOCAL_ACTIVITY_V1':'LEGACY_ACTIVITY'};
  }

  private byId(exportId:string,scope:Scope):AuditSnapshotSummary|undefined {
    const meta=this.connection.prepare('SELECT export_id,scope_workspace_id,scope_project_id,generated_at,checksum,record_count,length(CAST(records_json AS BLOB)) AS record_bytes FROM audit_exports WHERE export_id=?').get(exportId) as Row|undefined;
    return meta?this.saved(meta,scope,new Map()):undefined;
  }

  list(projectId:string) {
    try {return this.connection.transaction(()=>{
      const scope=this.scope(projectId);
      const rows=this.connection.prepare(`SELECT export_id,scope_workspace_id,scope_project_id,generated_at,checksum,record_count,
        length(CAST(records_json AS BLOB)) AS record_bytes FROM audit_exports WHERE scope_project_id=? ORDER BY generated_at DESC,export_id DESC LIMIT 21`).all(projectId) as Row[];
      if(rows.reduce((total,row)=>total+Number(row.record_bytes),0)>8*1024*1024)throw unavailable();
      const tasks=new Map<string,TaskProof>();
      const items=rows.map(row=>this.saved(row,scope,tasks));
      return {items:items.slice(0,20),truncated:items.length>20};
    })();}catch{throw unavailable();}
  }

  async create(projectId:string):Promise<AuditSnapshotCreation> {
    try {return await this.gate.run<AuditSnapshotCreation>(async()=>{
      const {captured,existing}=this.connection.transaction(()=>{
        const captured=this.capture(projectId);
        return {captured,existing:this.byId(captured.exportId,captured.scope)};
      })();
      if(existing)return {status:'EXISTING',snapshot:existing};
      if(captured.records.length===0)return {status:'EMPTY'};
      const review=Object.freeze({projectId,projectName:captured.scope.projectName,activityCount:captured.records.length,contentDigest:captured.contentDigest,coverage:'ACTIVITY_ONLY' as const,schemaVersion:1 as const});
      const approval=await this.approve(review);
      try {
      if(!approval.approved)return {status:'DISMISSED'};
      return this.connection.transaction(():AuditSnapshotCreation=>{
        if(!approval.isCurrent())return {status:'STALE'};
        let fresh:ReturnType<LocalAuditExports['capture']>;
        try{fresh=this.capture(projectId);}catch{return {status:'STALE'};}
        if(fresh.contentDigest!==captured.contentDigest || fresh.scope.projectName!==captured.scope.projectName || fresh.scope.revision!==captured.scope.revision || !approval.isCurrent())return {status:'STALE'};
        const concurrent=this.byId(captured.exportId,fresh.scope);
        if(concurrent)return {status:'EXISTING',snapshot:concurrent};
        const generatedAt=this.now();if(!iso(generatedAt))throw unavailable();
        const receipt={kind:'LOCAL_AUDIT_APPROVAL',actorId:'local-owner',purpose:'ACTIVITY_SNAPSHOT',approvedAt:generatedAt,contentDigest:captured.contentDigest};
        const audit=createAuditExport({scope:{workspaceId:fresh.scope.workspaceId,projectId},generatedAt,records:[receipt,...captured.records]});
        const payload=JSON.stringify(audit.records);if(Buffer.byteLength(payload,'utf8')>1024*1024)throw unavailable();
        if(!approval.isCurrent())return {status:'STALE'};
        this.connection.prepare('INSERT INTO audit_exports VALUES (?,?,?,?,?,?,?)').run(captured.exportId,fresh.scope.workspaceId,projectId,generatedAt,audit.manifest.checksum,audit.manifest.recordCount,payload);
        const snapshot=this.byId(captured.exportId,fresh.scope);if(!snapshot)throw unavailable();
        if(!approval.isCurrent())throw new Error('AUDIT_OWNER_CHANGED');
        return {status:'SAVED',snapshot};
      }).immediate();
      } finally { try { approval.dispose?.(); } catch { /* Observer cleanup cannot change a committed result. */ } }
    },{status:'BUSY'});}catch(error){return {status:error instanceof Error && error.message==='AUDIT_SNAPSHOT_LIMIT'?'LIMIT_EXCEEDED':error instanceof Error && error.message==='AUDIT_OWNER_CHANGED'?'STALE':'UNAVAILABLE'};}
  }
}
