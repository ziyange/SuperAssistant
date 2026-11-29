/* eslint-disable no-unused-vars -- scope parameter names document the read boundary. */
import type { Activity, HumanHistory, ProjectChange } from '@super-assistant/domain';
import type Database from 'better-sqlite3';
import type { HistoryRendererProjection } from '../shared/ipc-contract.js';
import { findLocalWorkspace } from './local-workspace.js';

export class LocalTaskHistory {
  constructor(private readonly database: Database.Database) {}
  read(taskId: string): HistoryRendererProjection {
    return this.database.transaction(() => {
      const workspace = findLocalWorkspace(this.database);
      const task = this.database.prepare(`SELECT t.project_id FROM tasks t JOIN projects p
        ON p.project_id=t.project_id AND p.workspace_id=t.workspace_id
        WHERE t.task_id=? AND t.workspace_id=?`).get(taskId, workspace ?? '') as { project_id: string } | undefined;
      if (!workspace || !task) throw new Error('TASK_HISTORY_UNAVAILABLE');
      const activity = this.database.prepare(`SELECT h.activity_id AS activityId,h.attempt_id AS attemptId,
        h.sequence,CASE h.event_type WHEN 'EXECUTION_STARTED' THEN 'Execution started'
        WHEN 'EXECUTION_COMPLETED' THEN 'Execution completed' WHEN 'EXECUTION_FAILED' THEN 'Execution failed'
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
