import type Database from 'better-sqlite3';
import type { FoundationId } from '@super-assistant/domain';
import { SqliteFoundationRepository } from '@super-assistant/persistence';

export function findLocalWorkspace(database: Database.Database): FoundationId | null {
  const rows = database.prepare("SELECT workspace_id, status FROM workspaces WHERE owner_id = ? AND status IN ('ACTIVE', 'LOCKED') ORDER BY workspace_id LIMIT 2").all('local-owner') as { workspace_id: string; status: string }[];
  if (rows.length > 1) throw new Error('Ambiguous local workspace.');
  if (rows[0]?.status === 'LOCKED') throw new Error('Local workspace is locked.');
  return rows[0] ? rows[0].workspace_id as FoundationId : null;
}

export function ensureLocalWorkspace(database: Database.Database): FoundationId {
  return findLocalWorkspace(database) ?? new SqliteFoundationRepository(database).createWorkspace({ ownerId: 'local-owner', name: 'Local Workspace' }).workspaceId;
}

// Callers own the consistent read transaction and derive Workspace in the main process.
export function readLocalTaskAuthorities(database: Database.Database, workspace: string | null, unavailable: string, taskId?: string) {
  type Authority = {task_id:string;project_id:string;authorization_grant_id:string;source_kind:string;protected_work:string|null;protected_attempt:string|null;valid:number};
  const authorities = new Map<string,Authority>();
  if (!workspace) return authorities;
  const filter = `t.workspace_id=?${taskId===undefined?'':' AND t.task_id=?'}`;
  const parameters = taskId===undefined?[workspace]:[workspace,taskId];
  // LEFT JOIN is intentional: an invalid owned Task must refuse the batch, not disappear.
  const rows=database.prepare(`SELECT t.task_id,t.project_id,t.authorization_grant_id,r.source_kind,
    b.work_item_id AS protected_work,b.attempt_id AS protected_attempt,
    CASE WHEN p.project_id IS NOT NULL AND g.proposal_version_id=t.proposal_version_id
      AND r.workspace_id=t.workspace_id AND r.project_id=t.project_id AND (
      (r.source_kind='LEGACY' AND b.task_id IS NULL AND legacy.workspace_id=t.workspace_id
        AND legacy.project_id=t.project_id AND legacy.digest=g.proposal_digest)
      OR (r.source_kind='PROTECTED' AND b.workspace_id=t.workspace_id AND b.project_id=t.project_id
        AND b.proposal_version_id=t.proposal_version_id AND b.grant_id=g.grant_id AND b.envelope_digest=g.proposal_digest
        AND EXISTS (SELECT 1 FROM work_items w JOIN execution_attempts a ON a.work_item_id=w.work_item_id
          WHERE w.work_item_id=b.work_item_id AND w.task_id=t.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id
          AND a.attempt_id=b.attempt_id AND a.request_id=b.request_id AND a.idempotency_key=b.proposal_version_id))
    ) THEN 1 ELSE 0 END AS valid
    FROM tasks t LEFT JOIN projects p ON p.project_id=t.project_id AND p.workspace_id=t.workspace_id
    LEFT JOIN authorization_grants g ON g.grant_id=t.authorization_grant_id
    LEFT JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id
    LEFT JOIN proposal_versions legacy ON legacy.proposal_version_id=t.proposal_version_id
    LEFT JOIN protected_execution_bindings b ON b.task_id=t.task_id WHERE ${filter}`).all(...parameters) as Authority[];
  for (const row of rows) {
    if (row.valid!==1) throw new Error(unavailable);
    authorities.set(row.task_id,row);
  }
  // Indexed joins preserve the original veto for reserved Grant, WorkItem and Attempt
  // without scanning every immutable binding separately for every Task in a catalog.
  const conflicts=database.prepare(`SELECT t.task_id FROM tasks t
    JOIN protected_execution_bindings b ON b.grant_id=t.authorization_grant_id
    WHERE ${filter} AND b.task_id<>t.task_id
    UNION ALL SELECT t.task_id FROM tasks t JOIN work_items w ON w.task_id=t.task_id
    JOIN protected_execution_bindings b ON b.work_item_id=w.work_item_id
    WHERE ${filter} AND b.task_id<>t.task_id
    UNION ALL SELECT t.task_id FROM tasks t JOIN work_items w ON w.task_id=t.task_id
    JOIN execution_attempts a ON a.work_item_id=w.work_item_id
    JOIN protected_execution_bindings b ON b.attempt_id=a.attempt_id
    WHERE ${filter} AND b.task_id<>t.task_id LIMIT 1`).get(...parameters,...parameters,...parameters);
  if (conflicts) throw new Error(unavailable);
  return authorities;
}

export function requireLocalTaskAuthority(database: Database.Database, workspace: string | null, taskId: string, unavailable: string) {
  const task=readLocalTaskAuthorities(database,workspace,unavailable,taskId).get(taskId);
  if (!task) throw new Error(unavailable);
  return task;
}
