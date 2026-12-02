/* eslint-disable no-unused-vars -- parameter names are part of this public port contract. */
import { reconcileAttempt, type RecoveryObservation, type RecoveryOutcome, type RecoveryState } from '@super-assistant/domain';
import type Database from 'better-sqlite3';
import { SqliteOutboxRepository } from '@super-assistant/persistence';
import { findLocalWorkspace } from './local-workspace.js';

export function recoverLocalStartup(database: Database.Database): { orphanedClaims: number; inFlightAttempts: number } {
  return database.transaction(() => {
    const workspaces = database.prepare("SELECT workspace_id, status FROM workspaces WHERE owner_id = 'local-owner' AND status IN ('ACTIVE', 'LOCKED') ORDER BY workspace_id LIMIT 2").all() as { workspace_id: string; status: string }[];
    const workspace = workspaces[0];
    if (workspaces.length !== 1 || !workspace || workspace.status !== 'ACTIVE') return { orphanedClaims: 0, inFlightAttempts: 0 };
    const workspaceId = findLocalWorkspace(database);
    if (workspaceId === null) return { orphanedClaims: 0, inFlightAttempts: 0 };
    // A mutable Task parent cannot downgrade the original Attempt's immutable authority.
    // Check before either generic recovery pass, under the same writer transaction.
    const conflict = database.prepare(`
      SELECT 1 FROM protected_execution_bindings b
      LEFT JOIN execution_attempts a ON a.attempt_id=b.attempt_id
      LEFT JOIN work_items w ON w.work_item_id=a.work_item_id
      LEFT JOIN tasks t ON t.task_id=w.task_id
      LEFT JOIN proposal_authority_refs p ON p.proposal_version_id=t.proposal_version_id
      WHERE (b.workspace_id=? OR t.workspace_id=?) AND (
        a.work_item_id IS NOT b.work_item_id OR a.request_id IS NOT b.request_id
        OR w.task_id IS NOT b.task_id OR w.agent_id IS NOT b.agent_id OR w.function_id IS NOT b.function_id
        OR t.workspace_id IS NOT b.workspace_id OR t.project_id IS NOT b.project_id
        OR t.proposal_version_id IS NOT b.proposal_version_id OR t.authorization_grant_id IS NOT b.grant_id
        OR p.source_kind IS NOT 'PROTECTED' OR p.workspace_id IS NOT b.workspace_id OR p.project_id IS NOT b.project_id
      ) LIMIT 1
    `).get(workspaceId, workspaceId);
    if (conflict) throw new Error('RECOVERY_AUTHORITY_CONFLICT');
    const orphanedClaims = new SqliteOutboxRepository(database).recoverInterrupted(workspaceId);
    const inFlightAttempts = database.prepare(`
      UPDATE execution_attempts SET state = 'UNKNOWN'
      WHERE state IN ('DISPATCHED', 'RUNNING', 'CANCELLING', 'WAITING_USER', 'WAITING_INPUT')
        AND work_item_id IN (
          SELECT w.work_item_id FROM work_items w JOIN tasks t ON w.task_id = t.task_id
          JOIN proposal_authority_refs p ON p.proposal_version_id=t.proposal_version_id
            AND p.workspace_id=t.workspace_id AND p.project_id=t.project_id AND p.source_kind='LEGACY'
          WHERE t.workspace_id = ?
        )
    `).run(workspaceId).changes;
    return { orphanedClaims, inFlightAttempts };
  }).immediate();
}

export interface RecoveryAdapterPort {
  status(attemptId: string): Promise<RecoveryObservation['status']>;
  events(attemptId: string): Promise<RecoveryObservation['events']>;
  result(attemptId: string): Promise<RecoveryObservation['result']>;
}

export async function reconcileAfterRestart(attempts: readonly Readonly<{ attemptId: string; state: RecoveryState; lastSequence: number }>[], adapter: RecoveryAdapterPort): Promise<Readonly<{ mode: 'NORMAL' | 'DEGRADED_READ_ONLY'; attempts: readonly RecoveryOutcome[] }>> {
  const outcomes = await Promise.all(attempts.map(async (attempt) => reconcileAttempt(attempt, {
    status: await adapter.status(attempt.attemptId),
    events: await adapter.events(attempt.attemptId),
    result: await adapter.result(attempt.attemptId)
  })));
  return { mode: outcomes.some((outcome) => outcome.state === 'RECONCILING') ? 'DEGRADED_READ_ONLY' : 'NORMAL', attempts: outcomes };
}
