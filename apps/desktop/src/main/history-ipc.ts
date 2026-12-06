/* eslint-disable no-unused-vars -- scope parameter names document the read boundary. */
import type { Activity, HumanHistory, ProjectChange } from '@super-assistant/domain';
import type Database from 'better-sqlite3';
import type { HistoryRendererProjection, ProjectChangeRendererProjection } from '../shared/ipc-contract.js';
import { findLocalWorkspace, requireLocalTaskAuthority, validateLocalTaskMetadata } from './local-workspace.js';

export class LocalTaskHistory {
  constructor(private readonly database: Database.Database) {}
  read(taskId: string): HistoryRendererProjection {
    try {
    return this.database.transaction(() => {
      const workspace = findLocalWorkspace(this.database);
      if (!workspace) throw new Error('TASK_HISTORY_UNAVAILABLE');
      const task=requireLocalTaskAuthority(this.database,workspace,taskId,'TASK_HISTORY_UNAVAILABLE');
      validateLocalTaskMetadata(this.database,workspace,new Map([[taskId,task]]),'TASK_HISTORY_UNAVAILABLE',taskId);
      const activity = this.database.prepare(`SELECT h.activity_id AS activityId,h.attempt_id AS attemptId,
        h.sequence,CASE h.event_type WHEN 'EXECUTION_STARTED' THEN 'Execution started'
        WHEN 'EXECUTION_COMPLETED' THEN 'Execution completed' WHEN 'EXECUTION_FAILED' THEN 'Execution failed'
        WHEN 'LOCAL_OWNER_CANCEL_REQUESTED' THEN '本机所有者已请求停止；终止结果待对账，资源尚未释放。'
        ELSE 'Activity recorded' END AS eventType,h.occurred_at AS occurredAt
        FROM activity_history h JOIN execution_attempts a ON a.attempt_id=h.attempt_id
        JOIN work_items w ON w.work_item_id=a.work_item_id AND w.task_id=h.task_id
        WHERE h.workspace_id=? AND h.project_id=? AND h.task_id=?
        ORDER BY h.occurred_at DESC,h.sequence DESC,h.activity_id DESC LIMIT 101`).all(workspace,task.project_id,taskId) as HistoryRendererProjection['activity'];
      const human = this.database.prepare(`SELECT h.history_id AS historyId,CASE WHEN h.action='DECISION_RESOLVED' THEN h.decision_id END AS decisionId,h.actor_id AS actorId,h.action,h.occurred_at AS occurredAt
        FROM human_history h WHERE h.workspace_id=? AND h.project_id=? AND h.task_id=? AND h.actor_id='local-owner'
        AND ((h.action='PROPOSAL_CONFIRMED' AND h.source_version=(SELECT proposal_version_id FROM tasks WHERE task_id=h.task_id))
          OR (h.action='DECISION_RESOLVED' AND EXISTS (SELECT 1 FROM decisions d WHERE d.decision_id=h.decision_id
            AND d.task_id=h.task_id AND d.workspace_id=h.workspace_id AND d.project_id=h.project_id
            AND d.status='RESOLVED' AND d.resolution_actor_id=h.actor_id AND h.source_version=d.decision_id)))
        ORDER BY h.occurred_at DESC,h.history_id DESC LIMIT 101`).all(workspace,task.project_id,taskId) as HistoryRendererProjection['human'];
      return { activity: activity.slice(0,100), human: human.slice(0,100).map(({ decisionId, ...fields }) => ({ ...fields, ...(decisionId ? { decisionId } : {}) })), truncated: activity.length>100 || human.length>100 };
    })();
    } catch { throw new Error('TASK_HISTORY_UNAVAILABLE'); }
  }
}

export interface HistoryReadPort {
  listForTask(scope: { workspaceId: string; projectId: string; taskId: string }): { activity: readonly Activity[]; human: readonly HumanHistory[] };
}

export interface ProjectChangeReadPort {
  listForProject(scope: { workspaceId: string; projectId: string }): readonly ProjectChange[];
}

export function projectHistoryForRenderer(port: HistoryReadPort, scope: { workspaceId: string; projectId: string; taskId: string }) {
  const records = port.listForTask(scope);
  return { activity: records.activity.map(({ activityId, attemptId, sequence, eventType, occurredAt }) => ({ activityId, attemptId, sequence, eventType, occurredAt })), human: records.human.map(({ historyId, decisionId, actorId, action, occurredAt }) => ({ historyId, ...(decisionId ? { decisionId } : {}), actorId, action, occurredAt })) };
}

export function projectChangesForRenderer(port: ProjectChangeReadPort, scope: { workspaceId: string; projectId: string }) {
  return port.listForProject(scope).map(({ changeId, taskId, resourceKey, baselineRevision, resultRevision, status, originalChangeId, createdAt }) => ({ changeId, taskId, resourceKey, baselineRevision, resultRevision, status, ...(originalChangeId ? { originalChangeId } : {}), createdAt }));
}


export class LocalProjectChanges {
  constructor(private readonly connection: Database.Database) {}

  read(projectId: string): { changes: readonly ProjectChangeRendererProjection[]; truncated: boolean } {
    return this.connection.transaction(() => {
      const unavailable=() => new Error('PROJECT_CHANGES_UNAVAILABLE');
      const workspace=findLocalWorkspace(this.connection);
      const project=this.connection.prepare('SELECT workspace_id FROM projects WHERE project_id=?').get(projectId) as {workspace_id:string}|undefined;
      if (!workspace || !project || project.workspace_id!==workspace) throw unavailable();
      // Read by Project before validating Workspace: a corrupt record must not disappear as an empty result.
      const rows=this.connection.prepare(`SELECT * FROM project_changes WHERE project_id=?
        ORDER BY created_at DESC,change_id DESC LIMIT 101`).all(projectId) as Record<string,unknown>[];
      const readOriginal=this.connection.prepare('SELECT * FROM project_changes WHERE change_id=?');
      const readProducer=this.connection.prepare(`SELECT w.task_id,w.agent_id,a.work_item_id AS attempt_work,
        ag.workspace_id,f.agent_id AS function_agent FROM work_items w
        LEFT JOIN execution_attempts a ON a.attempt_id=? LEFT JOIN agents ag ON ag.agent_id=w.agent_id
        LEFT JOIN functions f ON f.function_id=w.function_id WHERE w.work_item_id=?`);
      // Both caches live only inside this read snapshot; neither carries authority to later requests.
      const tasks=new Map<string,ReturnType<typeof requireLocalTaskAuthority>>();
      const checked=new Map<string,{view:ProjectChangeRendererProjection;height:number}>();
      const id=(value:unknown):value is string => typeof value==='string' && /^[a-z0-9_-]{1,128}$/i.test(value);
      const text=(value:unknown,max:number):value is string => typeof value==='string' && value.length>0 && value.length<=max
        && Array.from(value).every(character=>character.charCodeAt(0)>=32 && character.charCodeAt(0)!==127);
      const validate=(row:Record<string,unknown>,ancestors:ReadonlySet<string>):{view:ProjectChangeRendererProjection;height:number} => {
        if (!id(row.change_id) || ancestors.has(row.change_id) || ancestors.size>=100) throw unavailable();
        const saved=checked.get(row.change_id);
        if (saved) { if (ancestors.size+saved.height>100) throw unavailable(); return saved; }
        if (row.workspace_id!==workspace || row.project_id!==projectId || !id(row.task_id)
          || !id(row.work_item_id) || !id(row.attempt_id) || !id(row.agent_id) || !id(row.authorization_grant_id)
          || !text(row.resource_key,1024) || !text(row.baseline_revision,512) || !text(row.result_revision,512)
          || !text(row.created_at,128) || !['APPLIED','FAILED','UNKNOWN'].includes(String(row.status))
          || (row.original_change_id!==null && !id(row.original_change_id))) throw unavailable();
        let task=tasks.get(row.task_id);
        if (!task) { task=requireLocalTaskAuthority(this.connection,workspace,row.task_id,'PROJECT_CHANGES_UNAVAILABLE'); tasks.set(row.task_id,task); }
        const producer=readProducer.get(row.attempt_id,row.work_item_id) as {task_id:string;agent_id:string;attempt_work:string;workspace_id:string;function_agent:string}|undefined;
        if (task.project_id!==projectId || row.authorization_grant_id!==task.authorization_grant_id
          || !producer || producer.task_id!==row.task_id || producer.attempt_work!==row.work_item_id
          || producer.agent_id!==row.agent_id || producer.workspace_id!==workspace || producer.function_agent!==row.agent_id
          || (task.source_kind==='PROTECTED' && (row.work_item_id!==task.protected_work || row.attempt_id!==task.protected_attempt))) throw unavailable();
        let height=1;
        if (row.original_change_id!==null) {
          const original=readOriginal.get(row.original_change_id) as Record<string,unknown>|undefined;
          if (!original) throw unavailable();
          const previous=validate(original,new Set([...ancestors,row.change_id]));
          if (previous.view.status!=='APPLIED' || previous.view.resourceKey!==row.resource_key || previous.view.resultRevision!==row.baseline_revision) throw unavailable();
          height+=previous.height;
        }
        const view:ProjectChangeRendererProjection={changeId:row.change_id,taskId:row.task_id,workItemId:row.work_item_id,attemptId:row.attempt_id,
          resourceKey:row.resource_key,baselineRevision:row.baseline_revision,resultRevision:row.result_revision,
          status:row.status as 'APPLIED'|'FAILED'|'UNKNOWN',createdAt:row.created_at,...(row.original_change_id?{originalChangeId:row.original_change_id}:{})};
        const result={view,height};checked.set(row.change_id,result);return result;
      };
      return {changes:rows.map(row=>validate(row,new Set()).view).slice(0,100),truncated:rows.length>100};
    })();
  }
}
