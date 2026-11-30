/* eslint-disable no-unused-vars -- port parameter names are interface contracts. */
import type Database from 'better-sqlite3';
import { SqliteTaskProjectionQuery } from '@super-assistant/persistence';
import type { TaskRendererProjection } from '../shared/ipc-contract.js';
import { findLocalWorkspace, readLocalTaskAuthorities } from './local-workspace.js';
import type { TaskProjection } from '@super-assistant/domain';

export interface TaskReadPort { get(taskId: string): TaskProjection | null; list?(): readonly TaskProjection[]; }

export function projectTaskForRenderer(port: TaskReadPort, input: { taskId: string }): TaskProjection {
  const task = port.get(input.taskId);
  if (!task) throw new Error('TASK_NOT_FOUND');
  return task;
}

export function listTasksForRenderer(port: TaskReadPort): readonly TaskProjection[] {
  if (!port.list) throw new Error('TASK_LIST_UNAVAILABLE');
  return port.list();
}

// Only this main-process port supplies the formal desktop Task catalog.
export class LocalTaskCatalog implements TaskReadPort {
  constructor(private readonly database: Database.Database) {}
  get(taskId: string): (TaskProjection & TaskRendererProjection) | null { return this.read(taskId)[0] ?? null; }
  list(): readonly (TaskProjection & TaskRendererProjection)[] { return this.read(); }

  private read(taskId?: string): (TaskProjection & TaskRendererProjection)[] {
    try {
      return this.database.transaction(() => {
        const workspace=findLocalWorkspace(this.database);
        if (!workspace) return [];
        const authorities=readLocalTaskAuthorities(this.database,workspace,'TASK_CATALOG_UNAVAILABLE',taskId);
        const filter=`t.workspace_id=?${taskId===undefined?'':' AND t.task_id=?'}`;
        const rows=this.database.prepare(`SELECT t.task_id,r.source_kind,wi.work_item_id,wi.agent_id,
          ag.workspace_id AS agent_workspace,f.agent_id AS function_agent,ea.attempt_id,ea.work_item_id AS attempt_work,ea.state,
          root.agent_id AS root_agent,root_ag.workspace_id AS root_workspace,root_fn.agent_id AS root_function_agent,
          pb.workspace_id AS binding_workspace,pb.project_id AS binding_project,pb.source_kind AS binding_source,
          pb.content_kind,pb.binding_version,pb.digest_profile,t.project_id
          FROM tasks t LEFT JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id
          LEFT JOIN work_items wi ON wi.task_id=t.task_id LEFT JOIN agents ag ON ag.agent_id=wi.agent_id
          LEFT JOIN functions f ON f.function_id=wi.function_id LEFT JOIN execution_attempts ea ON ea.work_item_id=wi.work_item_id
          LEFT JOIN proposal_versions root ON root.proposal_version_id=t.proposal_version_id
          LEFT JOIN agents root_ag ON root_ag.agent_id=root.agent_id LEFT JOIN functions root_fn ON root_fn.function_id=root.function_id
          LEFT JOIN protected_proposal_bindings pb ON pb.proposal_version_id=t.proposal_version_id
          WHERE ${filter}`).all(...(taskId===undefined?[workspace]:[workspace,taskId])) as Record<string,unknown>[];
        const protectedStates=new Map<string,string>();
        const states=new Set(['CREATED','DISPATCH_PENDING','DISPATCHED','RUNNING','CANCELLING','CANCELLED','SUCCEEDED','FAILED','UNKNOWN','RECONCILING','NOT_STARTED','WAITING_USER','WAITING_INPUT']);
        for (const row of rows) {
          const id=String(row.task_id),authority=authorities.get(id);
          if (!/^[a-z0-9_-]{1,128}$/i.test(id) || !authority || !row.work_item_id
            || row.agent_workspace!==workspace || row.function_agent!==row.agent_id
            || (row.attempt_work!==null && (typeof row.attempt_id!=='string' || !row.attempt_id.length || !states.has(String(row.state)))))
            throw new Error('TASK_CATALOG_UNAVAILABLE');
          if (authority.source_kind==='LEGACY') {
            if (row.binding_source!==null || row.root_workspace!==workspace || row.root_function_agent!==row.root_agent)
              throw new Error('TASK_CATALOG_UNAVAILABLE');
          } else {
            if (row.binding_source!=='PROTECTED' || row.binding_workspace!==workspace || row.binding_project!==row.project_id
              || row.content_kind!=='PROPOSAL' || row.binding_version!==1 || row.digest_profile!=='SAI_PROPOSAL_SHA256_V1'
              || row.work_item_id!==authority.protected_work || row.attempt_id!==authority.protected_attempt)
              throw new Error('TASK_CATALOG_UNAVAILABLE');
            protectedStates.set(id,String(row.state));
          }
        }
        const projected=new SqliteTaskProjectionQuery(this.database).readScoped(workspace,taskId);
        if (projected.length!==authorities.size || projected.some(row=>!authorities.has(row.taskId)))
          throw new Error('TASK_CATALOG_UNAVAILABLE');
        const clean=(value:string)=>value.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu,'');
        return projected.map(row=>{
          const safe={...row,goal:clean(row.goal),projectName:clean(row.projectName),agentName:clean(row.agentName),updatedAt:clean(row.updatedAt)};
          const state=protectedStates.get(row.taskId);
          return state===undefined?safe:{...safe,goal:`受保护任务 ${row.taskId}（目标内容未读取）`,protectedMetadataOnly:true as const,
            recordedAttemptState:state,state:state==='CANCELLED'?'RUNNING / RECONCILING' as const:row.state};
        });
      })();
    } catch { throw new Error('TASK_CATALOG_UNAVAILABLE'); }
  }
}
