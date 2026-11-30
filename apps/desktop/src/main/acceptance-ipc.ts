/* eslint-disable no-unused-vars -- taskId names the scoped read contract. */
import type Database from 'better-sqlite3';
import type { AcceptanceListProjection, AcceptanceRendererProjection } from '../shared/ipc-contract.js';
import { findLocalWorkspace, requireLocalTaskAuthority } from './local-workspace.js';

export interface AcceptanceReadPort { read(taskId: string): AcceptanceListProjection; }
export function projectAcceptanceForRenderer(port: AcceptanceReadPort, input: { taskId: string }): AcceptanceListProjection { return port.read(input.taskId); }

export class LocalTaskAcceptance implements AcceptanceReadPort {
  constructor(private readonly database: Database.Database) {}
  read(taskId: string): AcceptanceListProjection {
    try {
      return this.database.transaction(() => {
        const workspace = findLocalWorkspace(this.database);
        const task = requireLocalTaskAuthority(this.database, workspace, taskId, 'ACCEPTANCE_HISTORY_UNAVAILABLE');
        const rows = this.database.prepare(`SELECT e.*, v.task_id AS artifact_task, v.work_item_id AS artifact_work,
          v.attempt_id AS artifact_attempt, v.project_id AS artifact_project, v.authorization_grant_id AS artifact_grant,
          v.checksum AS artifact_checksum, w.task_id AS producer_task, a.work_item_id AS attempt_work,
          w.agent_id AS producer_agent, w.function_id AS producer_function, ag.workspace_id AS producer_workspace, f.agent_id AS function_agent,
          legacy.agent_id AS original_agent, legacy.function_id AS original_function
          FROM acceptance_evidence e LEFT JOIN artifact_versions v ON v.artifact_version_id=e.artifact_version_id
          LEFT JOIN work_items w ON w.work_item_id=e.work_item_id
          LEFT JOIN execution_attempts a ON a.attempt_id=e.attempt_id
          LEFT JOIN agents ag ON ag.agent_id=w.agent_id LEFT JOIN functions f ON f.function_id=w.function_id
          LEFT JOIN tasks t ON t.task_id=e.task_id LEFT JOIN proposal_versions legacy ON legacy.proposal_version_id=t.proposal_version_id
          WHERE e.task_id=? ORDER BY e.created_at DESC,e.evidence_id DESC LIMIT 101`).all(taskId) as Record<string,unknown>[];
        const id = (value:unknown):value is string => typeof value==='string' && /^[a-z0-9_-]{1,128}$/i.test(value);
        const text = (value:unknown,max:number):value is string => typeof value==='string' && value.length>0 && value.length<=max
          && !/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(value);
        const items: AcceptanceRendererProjection[] = rows.map(row => {
          if (!id(row.evidence_id) || !id(row.work_item_id) || !id(row.attempt_id) || !id(row.artifact_version_id)
            || !text(row.evaluator_id,256) || !text(row.created_at,128) || !['ACCEPTED','REJECTED'].includes(String(row.outcome))
            || row.task_id!==taskId || row.producer_task!==taskId || row.attempt_work!==row.work_item_id
            || row.artifact_task!==taskId || row.artifact_work!==row.work_item_id || row.artifact_attempt!==row.attempt_id
            || row.artifact_project!==task.project_id || row.artifact_grant!==task.authorization_grant_id
            || row.producer_workspace!==workspace || row.function_agent!==row.producer_agent
            || (task.source_kind==='LEGACY' && (row.producer_agent!==row.original_agent || row.producer_function!==row.original_function))
            || typeof row.artifact_checksum!=='string' || !/^sha256:[a-f0-9]{64}$/.test(row.artifact_checksum)
            || (task.source_kind==='PROTECTED' && (row.work_item_id!==task.protected_work || row.attempt_id!==task.protected_attempt)))
            throw new Error('ACCEPTANCE_HISTORY_UNAVAILABLE');
          return { evidenceId:row.evidence_id,workItemId:row.work_item_id,attemptId:row.attempt_id,artifactVersionId:row.artifact_version_id,
            evaluatorId:row.evaluator_id,outcome:row.outcome as 'ACCEPTED'|'REJECTED',createdAt:row.created_at };
        });
        return { items:items.slice(0,100),truncated:items.length>100 };
      })();
    } catch { throw new Error('ACCEPTANCE_HISTORY_UNAVAILABLE'); }
  }
}
