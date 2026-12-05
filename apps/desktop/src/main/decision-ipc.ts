/* eslint-disable no-unused-vars -- interface parameter names describe the public port contract. */
import type { Decision } from '@super-assistant/domain';
import type { DecisionRendererProjection } from '../shared/ipc-contract.js';
import type Database from 'better-sqlite3';
import {findLocalWorkspace,requireLocalTaskAuthority} from './local-workspace.js';

type DecisionView=Pick<Decision,'decisionId'|'taskId'|'question'|'level'|'status'> & Pick<DecisionRendererProjection,'resumeDelivery'>;
export interface DecisionReadPort { get(decisionId: string): DecisionView | null; listForTask?(taskId: string): readonly DecisionView[]; }

const identity=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9_-]{1,128}$/i.test(value);
type Header={decision_id:string;workspace_id:string;project_id:string;task_id:string;work_item_id:string};

// The repository remains an internal persistence API. App filtering and an
// arbitrary Task ID do not authorize access through the formal desktop port.
export class LocalDecisionCatalog implements DecisionReadPort {
 constructor(private readonly database:Database.Database){}
 get(decisionId:string):DecisionView|null{
  return this.read(()=>{
   if(!identity(decisionId))throw Error('DECISION_UNAVAILABLE');
   const workspace=findLocalWorkspace(this.database);
   if(!workspace)return null;
   const row=this.database.prepare('SELECT decision_id,workspace_id,project_id,task_id,work_item_id FROM decisions WHERE decision_id=?').get(decisionId) as Header|undefined;
   if(!row)return null;
   const task=this.database.prepare('SELECT workspace_id FROM tasks WHERE task_id=?').get(row.task_id) as {workspace_id:string}|undefined;
   if(row.workspace_id!==workspace&&task?.workspace_id!==workspace)return null;
   this.validate([row],workspace,row.task_id);
   return this.content([row])[0]??null;
  });
 }
 listForTask(taskId:string):readonly DecisionView[]{
  return this.read(()=>{
   if(!identity(taskId))throw Error('DECISION_UNAVAILABLE');
   const workspace=findLocalWorkspace(this.database);
   if(!workspace)throw Error('DECISION_UNAVAILABLE');
   const rows=this.database.prepare('SELECT decision_id,workspace_id,project_id,task_id,work_item_id FROM decisions WHERE task_id=? ORDER BY created_at,decision_id').all(taskId) as Header[];
   this.validate(rows,workspace,taskId);
   return this.content(rows);
  });
 }
 private read<T>(operation:()=>T):T{
  try{return this.database.transaction(operation)();}catch{throw Error('DECISION_UNAVAILABLE');}
 }
 private validate(rows:readonly Header[],workspace:string,taskId:string):void{
  const authority=requireLocalTaskAuthority(this.database,workspace,taskId,'DECISION_UNAVAILABLE');
  if(authority.source_kind!=='LEGACY')throw Error('DECISION_UNAVAILABLE');
  const root=this.database.prepare('SELECT a.workspace_id,f.agent_id,p.agent_id AS proposal_agent FROM tasks t '
    +'JOIN proposal_versions p ON p.proposal_version_id=t.proposal_version_id '
    +'LEFT JOIN agents a ON a.agent_id=p.agent_id LEFT JOIN functions f ON f.function_id=p.function_id '
    +'WHERE t.task_id=?').get(taskId) as {workspace_id:string|null;agent_id:string|null;proposal_agent:string}|undefined;
  if(!root||root.workspace_id!==workspace||root.agent_id!==root.proposal_agent)throw Error('DECISION_UNAVAILABLE');
  const producer=this.database.prepare('SELECT w.task_id,w.agent_id,a.workspace_id,f.agent_id AS function_agent '
    +'FROM work_items w LEFT JOIN agents a ON a.agent_id=w.agent_id LEFT JOIN functions f ON f.function_id=w.function_id '
    +'WHERE w.work_item_id=?');
  for(const row of rows){
   if(!identity(row.decision_id)||!identity(row.task_id)||!identity(row.work_item_id)||row.task_id!==taskId
      ||row.workspace_id!==workspace||row.project_id!==authority.project_id)throw Error('DECISION_UNAVAILABLE');
   const work=producer.get(row.work_item_id) as {task_id:string;agent_id:string;workspace_id:string|null;function_agent:string|null}|undefined;
   if(!work||work.task_id!==taskId||work.workspace_id!==workspace||work.function_agent!==work.agent_id)throw Error('DECISION_UNAVAILABLE');
  }
 }
 private content(rows:readonly Header[]):DecisionView[]{
  const read=this.database.prepare('SELECT question,level,status FROM decisions WHERE decision_id=?');
  return rows.map(header=>{
   const row=read.get(header.decision_id) as {question:unknown;level:unknown;status:unknown}|undefined;
   if(!row||typeof row.question!=='string'||row.question.length===0||row.question.trim()!==row.question
      ||/[\p{Cc}\p{Bidi_Control}]/u.test(row.question.replace(/[\t\n\r]/g,''))||(row.level!=='L3'&&row.level!=='L4')||(row.status!=='OPEN'&&row.status!=='RESOLVED'))throw Error('DECISION_UNAVAILABLE');
   const binding = this.database.prepare(`SELECT a.state AS attempt_state,o.state AS outbox_state FROM decision_request_bindings b
     JOIN execution_attempts a ON a.attempt_id=b.attempt_id LEFT JOIN outbox o ON o.message_id='resume:'||b.decision_id AND o.attempt_id=b.attempt_id
     WHERE b.decision_id=?`).get(header.decision_id) as { attempt_state: string; outbox_state: string | null } | undefined;
   const delivery: DecisionRendererProjection['resumeDelivery'] = !binding || row.status === 'OPEN' ? undefined
     : binding.outbox_state === 'ACKNOWLEDGED' ? 'DELIVERED'
     : ['UNKNOWN','RECONCILING'].includes(binding.attempt_state) || binding.outbox_state === 'RECONCILING' ? 'RECONCILING' : binding.outbox_state === 'DISPATCHING' ? 'DELIVERING' : 'QUEUED';
   return{...(delivery ? {resumeDelivery:delivery} : {}),decisionId:header.decision_id,taskId:header.task_id,question:row.question,level:row.level,status:row.status};
  });
 }
}

export function projectDecisionForRenderer(port: DecisionReadPort, input: { decisionId: string }): DecisionRendererProjection {
  const decision = port.get(input.decisionId);
  if (!decision) throw new Error('DECISION_NOT_FOUND');
  return { ...(decision.resumeDelivery ? { resumeDelivery: decision.resumeDelivery } : {}), decisionId: decision.decisionId, taskId: decision.taskId, question: decision.question, level: decision.level, status: decision.status };
}

export function listDecisionsForRenderer(port: DecisionReadPort, input: { taskId: string }): readonly DecisionRendererProjection[] {
  if (!port.listForTask) throw new Error('Decision list is unavailable.');
  return port.listForTask(input.taskId).map((decision) => ({ ...(decision.resumeDelivery ? { resumeDelivery: decision.resumeDelivery } : {}), decisionId: decision.decisionId, taskId: decision.taskId, question: decision.question, level: decision.level, status: decision.status }));
}
