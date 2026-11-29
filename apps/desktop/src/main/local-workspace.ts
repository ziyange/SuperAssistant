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
export function requireLocalTaskAuthority(database: Database.Database, workspace: string | null, taskId: string, unavailable: string) {
      const task=database.prepare(`SELECT t.project_id,t.authorization_grant_id,r.source_kind,
        b.work_item_id AS protected_work,b.attempt_id AS protected_attempt
        FROM tasks t JOIN projects p ON p.project_id=t.project_id AND p.workspace_id=t.workspace_id
        JOIN authorization_grants g ON g.grant_id=t.authorization_grant_id AND g.proposal_version_id=t.proposal_version_id
        JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id AND r.workspace_id=t.workspace_id AND r.project_id=t.project_id
        LEFT JOIN proposal_versions legacy ON legacy.proposal_version_id=t.proposal_version_id
        LEFT JOIN protected_execution_bindings b ON b.task_id=t.task_id
        WHERE t.task_id=? AND t.workspace_id=? AND (
          (r.source_kind='LEGACY' AND b.task_id IS NULL AND legacy.workspace_id=t.workspace_id
            AND legacy.project_id=t.project_id AND legacy.digest=g.proposal_digest)
          OR (r.source_kind='PROTECTED' AND b.workspace_id=t.workspace_id AND b.project_id=t.project_id
            AND b.proposal_version_id=t.proposal_version_id AND b.grant_id=g.grant_id AND b.envelope_digest=g.proposal_digest
            AND EXISTS (SELECT 1 FROM work_items w JOIN execution_attempts a ON a.work_item_id=w.work_item_id
              WHERE w.work_item_id=b.work_item_id AND w.task_id=t.task_id AND w.agent_id=b.agent_id AND w.function_id=b.function_id
              AND a.attempt_id=b.attempt_id AND a.request_id=b.request_id AND a.idempotency_key=b.proposal_version_id))
        )`).get(taskId,workspace ?? '') as {project_id:string;authorization_grant_id:string;source_kind:string;protected_work:string|null;protected_attempt:string|null}|undefined;
      if (!workspace || !task) throw new Error(unavailable);
      // A binding owns each original identity even if its Task association is now inconsistent.
      const conflictingBinding=database.prepare(`SELECT 1 FROM protected_execution_bindings b
        WHERE b.task_id<>? AND (b.grant_id=?
          OR EXISTS (SELECT 1 FROM work_items w WHERE w.work_item_id=b.work_item_id AND w.task_id=?)
          OR EXISTS (SELECT 1 FROM execution_attempts a JOIN work_items w ON w.work_item_id=a.work_item_id
            WHERE a.attempt_id=b.attempt_id AND w.task_id=?)) LIMIT 1`)
        .get(taskId,task.authorization_grant_id,taskId,taskId);
      if (conflictingBinding) throw new Error(unavailable);
      return task;
}
