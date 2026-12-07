/* eslint-disable no-unused-vars -- port parameter names are interface contracts. */
import type Database from 'better-sqlite3';
import { SqliteTaskProjectionQuery } from '@super-assistant/persistence';
import type { TaskRendererProjection } from '../shared/ipc-contract.js';
import { findLocalWorkspace, readLocalTaskAuthorities, validateLocalTaskMetadata, readLocalTaskDirectory } from './local-workspace.js';
import type { TaskProjection } from '@super-assistant/domain';

type Page = {tasks: readonly (TaskProjection & TaskRendererProjection)[]; total:number; nextTaskId?:string; decisionTaskIds?:readonly string[]};
export interface TaskReadPort { get(taskId: string): TaskProjection | null; list?(): readonly TaskProjection[]; page?(afterTaskId?:string): Page; }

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
  get(taskId: string): (TaskProjection & TaskRendererProjection) | null { return this.read(taskId).tasks[0] ?? null; }
  list(): readonly (TaskProjection & TaskRendererProjection)[] { return this.page().tasks; }
  page(afterTaskId?:string): Page { return this.read(undefined,afterTaskId); }

  private read(taskId?: string, afterTaskId?:string): Page {
    try {
      return this.database.transaction(() => {
        const workspace=findLocalWorkspace(this.database);
        if (!workspace) {
          if (afterTaskId!==undefined) throw new Error('TASK_CATALOG_UNAVAILABLE');
          return {tasks:[],total:0};
        }
        const directory=taskId===undefined?readLocalTaskDirectory(this.database,workspace,'TASK_CATALOG_UNAVAILABLE'):null;
        const authorities=directory?.authorities??readLocalTaskAuthorities(this.database,workspace,'TASK_CATALOG_UNAVAILABLE',taskId);
        const protectedStates=directory?.protectedStates??validateLocalTaskMetadata(this.database,workspace,authorities,'TASK_CATALOG_UNAVAILABLE',taskId);
        const ordered=taskId===undefined?this.database.prepare('SELECT task_id FROM tasks WHERE workspace_id=? ORDER BY created_at DESC,task_id COLLATE BINARY').all(workspace) as {task_id:string}[]:[];
        const anchor=afterTaskId===undefined?-1:ordered.findIndex(row=>row.task_id===afterTaskId);
        if (afterTaskId!==undefined && anchor<0) throw new Error('TASK_CATALOG_UNAVAILABLE');
        const selected=taskId===undefined?ordered.slice(anchor+1,anchor+101).map(row=>row.task_id):Array.from(authorities.keys());
        const query=new SqliteTaskProjectionQuery(this.database);
        const projected=taskId===undefined?query.readPage(workspace,selected):query.readScoped(workspace,taskId);
        const expected=new Set(selected);
        if (projected.length!==selected.length || projected.some(row=>!expected.has(row.taskId) || !authorities.has(row.taskId)))
          throw new Error('TASK_CATALOG_UNAVAILABLE');
        const clean=(value:string)=>value.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu,'');
        const tasks=projected.map(row=>{
          const safe={...row,activitiesLoaded:taskId!==undefined,goal:clean(row.goal),projectName:clean(row.projectName),agentName:clean(row.agentName),updatedAt:clean(row.updatedAt)};
          const state=protectedStates.get(row.taskId);
          return state===undefined?safe:{...safe,goal:`受保护任务 ${row.taskId}（目标内容未读取）`,protectedMetadataOnly:true as const,
            recordedAttemptState:state,state:state==='CANCELLED'?'RUNNING / RECONCILING' as const:row.state};
        });
        const nextTaskId=taskId===undefined && anchor+1+selected.length<ordered.length?selected.at(-1):undefined;
        const decisionTaskIds=new Set<string>();
        if(taskId===undefined){
          // Discovery carries only identities, including Tasks beyond this page.
          // Protected questions are never loaded or auto-requested by the App.
          const decisions=this.database.prepare(`SELECT d.task_id,d.workspace_id,d.project_id,w.task_id AS work_task
            FROM decisions d LEFT JOIN tasks t ON t.task_id=d.task_id LEFT JOIN work_items w ON w.work_item_id=d.work_item_id
            WHERE d.workspace_id=? OR t.workspace_id=? ORDER BY d.task_id COLLATE BINARY`).all(workspace,workspace) as {task_id:string;workspace_id:string;project_id:string;work_task:string|null}[];
          for(const d of decisions){
            const authority=authorities.get(d.task_id);
            if(authority?.source_kind==='PROTECTED')continue;
            if(!authority || d.workspace_id!==workspace || d.project_id!==authority.project_id || d.work_task!==d.task_id)throw Error('TASK_CATALOG_UNAVAILABLE');
            decisionTaskIds.add(d.task_id);
          }
        }
        return {tasks,total:authorities.size,...(nextTaskId===undefined?{}:{nextTaskId}),...(taskId===undefined?{decisionTaskIds:Array.from(decisionTaskIds)}:{})};
      })();
    } catch { throw new Error('TASK_CATALOG_UNAVAILABLE'); }
  }
}
