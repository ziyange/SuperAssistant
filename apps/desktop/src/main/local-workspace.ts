import type Database from 'better-sqlite3';
import type { FoundationId } from '@super-assistant/domain';
import { SqliteFoundationRepository } from '@super-assistant/persistence';

type Authority = {task_id:string;project_id:string;authorization_grant_id:string;source_kind:string;protected_work:string|null;protected_attempt:string|null;valid:number};

// Shared SQL fragments retain the original predicates and relation aliases.
const authorityColumns = `t.task_id,t.project_id,t.authorization_grant_id,r.source_kind,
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
    ) THEN 1 ELSE 0 END AS valid`;
const authorityRelations = `FROM tasks t LEFT JOIN projects p ON p.project_id=t.project_id AND p.workspace_id=t.workspace_id
    LEFT JOIN authorization_grants g ON g.grant_id=t.authorization_grant_id
    LEFT JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id
    LEFT JOIN proposal_versions legacy ON legacy.proposal_version_id=t.proposal_version_id
    LEFT JOIN protected_execution_bindings b ON b.task_id=t.task_id`;
const metadataColumns = `wi.work_item_id,ea.attempt_id,ea.state,
    (CASE WHEN typeof($workspace)='text' AND typeof(ag.workspace_id)='text'
      AND ag.workspace_id=$workspace COLLATE BINARY
      AND typeof(f.agent_id)='text' AND typeof(wi.agent_id)='text'
      AND f.agent_id=wi.agent_id COLLATE BINARY THEN 1 ELSE 0 END
    + CASE WHEN pb.source_kind IS NULL AND typeof(root_ag.workspace_id)='text'
      AND root_ag.workspace_id=$workspace COLLATE BINARY
      AND typeof(root_fn.agent_id)='text' AND typeof(root.agent_id)='text'
      AND root_fn.agent_id=root.agent_id COLLATE BINARY THEN 2 ELSE 0 END
    + CASE WHEN pb.source_kind='PROTECTED' COLLATE BINARY
      AND typeof(pb.workspace_id)='text' AND pb.workspace_id=$workspace COLLATE BINARY
      AND typeof(pb.project_id)='text' AND typeof(t.project_id)='text'
      AND pb.project_id=t.project_id COLLATE BINARY AND pb.content_kind='PROPOSAL' COLLATE BINARY
      AND typeof(pb.binding_version) IN ('integer','real') AND pb.binding_version=1
      AND pb.digest_profile='SAI_PROPOSAL_SHA256_V1' COLLATE BINARY THEN 4 ELSE 0 END
    + CASE WHEN ea.work_item_id IS NOT NULL THEN 8 ELSE 0 END) AS identity_flags`;
const metadataRelations = `LEFT JOIN work_items wi ON wi.task_id=t.task_id LEFT JOIN agents ag ON ag.agent_id=wi.agent_id
    LEFT JOIN functions f ON f.function_id=wi.function_id LEFT JOIN execution_attempts ea ON ea.work_item_id=wi.work_item_id
    LEFT JOIN proposal_versions root ON root.proposal_version_id=t.proposal_version_id
    LEFT JOIN agents root_ag ON root_ag.agent_id=root.agent_id LEFT JOIN functions root_fn ON root_fn.function_id=root.function_id
    LEFT JOIN protected_proposal_bindings pb ON pb.proposal_version_id=t.proposal_version_id
   `;

// Both original reads matched the same Proposal independently. Reuse that row
// in the directory so a schema-fault view cannot multiply its matches twice.
const directoryAuthorityColumns=authorityColumns.replaceAll('legacy.','root.');
const directoryAuthorityRelations=authorityRelations.replace(
  'LEFT JOIN proposal_versions legacy ON legacy.proposal_version_id=t.proposal_version_id','');

export function findLocalWorkspace(database: Database.Database): FoundationId | null {
  const rows = database.prepare("SELECT workspace_id, status FROM workspaces WHERE owner_id = ? AND status IN ('ACTIVE', 'LOCKED') ORDER BY workspace_id LIMIT 2").all('local-owner') as { workspace_id: string; status: string }[];
  if (rows.length > 1) throw new Error('Ambiguous local workspace.');
  if (rows[0]?.status === 'LOCKED') throw new Error('Local workspace is locked.');
  if (rows[0] && (typeof rows[0].workspace_id !== 'string' || rows[0].workspace_id.length === 0
    || !database.prepare(`SELECT 1 FROM workspaces WHERE workspace_id=? COLLATE BINARY
      AND typeof(workspace_id)='text' AND owner_id='local-owner' AND status='ACTIVE'`).get(rows[0].workspace_id)))
    throw new Error('Local workspace identity is invalid.');
  return rows[0] ? rows[0].workspace_id as FoundationId : null;
}

export function ensureLocalWorkspace(database: Database.Database): FoundationId {
  return findLocalWorkspace(database) ?? new SqliteFoundationRepository(database).createWorkspace({ ownerId: 'local-owner', name: 'Local Workspace' }).workspaceId;
}

// Callers own the consistent read transaction and derive Workspace in the main process.
export function readLocalTaskAuthorities(database: Database.Database, workspace: string | null, unavailable: string, taskId?: string) {
  const authorities = new Map<string,Authority>();
  if (!workspace) return authorities;
  const filter = `t.workspace_id=?${taskId===undefined?'':' AND t.task_id=?'}`;
  const parameters = taskId===undefined?[workspace]:[workspace,taskId];
  // LEFT JOIN is intentional: an invalid owned Task must refuse the batch, not disappear.
  const rows=database.prepare(`SELECT ${authorityColumns}
    ${authorityRelations} WHERE ${filter}`).all(...parameters) as Authority[];
  for (const row of rows) {
    if (row.valid!==1) throw new Error(unavailable);
    authorities.set(row.task_id,row);
  }
  assertNoForeignProtectedBindings(database,workspace,unavailable,taskId);
  return authorities;
}

export function requireLocalTaskAuthority(database: Database.Database, workspace: string | null, taskId: string, unavailable: string) {
  const task=readLocalTaskAuthorities(database,workspace,unavailable,taskId).get(taskId);
  if (!task) throw new Error(unavailable);
  return task;
}


// Identity-only metadata: callers own the read snapshot; no goals or history are loaded.
export function validateLocalTaskMetadata(database: Database.Database, workspace: string,
  authorities: ReadonlyMap<string,ReturnType<typeof requireLocalTaskAuthority>>,
  unavailable: string, taskId?: string) {
  const filter=`t.workspace_id=$workspace${taskId===undefined?'':' AND t.task_id=$taskId'}`;
  // Transfer identities and relation flags instead of repeating directory and
  // binding headers for every row. Bits: producer=1, Legacy=2, Protected=4,
  // Attempt present=8. Explicit types preserve JS strict equality for BLOBs,
  // numeric values and NULLs; SQLite's coercive equality is insufficient.
  const rows=database.prepare(`SELECT t.task_id,${metadataColumns}
    FROM tasks t LEFT JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id
    ${metadataRelations} WHERE ${filter}`).all({workspace,...(taskId===undefined?{}:{taskId})}) as Record<string,unknown>[];
  return validateMetadataRows(rows,authorities,unavailable);
}

function validateMetadataRows(rows:readonly Record<string,unknown>[],
  authorities:ReadonlyMap<string,Authority>, unavailable:string) {
  const protectedStates=new Map<string,string>();
  const states=new Set(['CREATED','DISPATCH_PENDING','DISPATCHED','RUNNING','CANCELLING','CANCELLED','SUCCEEDED','FAILED','UNKNOWN','RECONCILING','NOT_STARTED','WAITING_USER','WAITING_INPUT']);
  for (const row of rows) {
    const id=String(row.task_id),authority=authorities.get(id),flags=Number(row.identity_flags);
    if (!/^[a-z0-9_-]{1,128}$/i.test(id) || !authority || !row.work_item_id
      || !(flags&1)
      || ((flags&8)!==0 && (typeof row.attempt_id!=='string' || !row.attempt_id.length || !states.has(String(row.state)))))
      throw new Error(unavailable);
    if (authority.source_kind==='LEGACY') {
      if (!(flags&2))
        throw new Error(unavailable);
    } else {
      if (!(flags&4) || row.work_item_id!==authority.protected_work || row.attempt_id!==authority.protected_attempt)
        throw new Error(unavailable);
      protectedStates.set(id,String(row.state));
    }
  }
  return protectedStates;
}

function assertNoForeignProtectedBindings(database:Database.Database,workspace:string,
  unavailable:string,taskId?:string) {
  const filter = `t.workspace_id=?${taskId===undefined?'':' AND t.task_id=?'}`;
  const parameters = taskId===undefined?[workspace]:[workspace,taskId];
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
}

// This main-only combined read owns its authority Map; no caller trust flag or cache.
// The caller must retain the same SQLite snapshot through projection and return.
export function readLocalTaskDirectory(database:Database.Database,workspace:string,unavailable:string) {
  if (!database.inTransaction) throw new Error(unavailable);
  const rows=database.prepare(`SELECT ${directoryAuthorityColumns},${metadataColumns}
    ${directoryAuthorityRelations}
    ${metadataRelations} WHERE t.workspace_id=$workspace`).all({workspace}) as (Authority & Record<string,unknown>)[];
  // Native BLOB keys are distinct Buffer objects on each returned row. Keep
  // the exact original Map construction for non-string identities, including
  // its existing behavior when a text Task has the same decoded identity.
  if (rows.some(row=>typeof row.task_id!=='string')) {
    const authorities=readLocalTaskAuthorities(database,workspace,unavailable);
    const protectedStates=validateLocalTaskMetadata(database,workspace,authorities,unavailable);
    return {authorities,protectedStates};
  }
  const authorities=new Map<string,Authority>();
  for (const row of rows) {
    if (row.valid!==1) throw new Error(unavailable);
    authorities.set(row.task_id,{task_id:row.task_id,project_id:row.project_id,
      authorization_grant_id:row.authorization_grant_id,source_kind:row.source_kind,
      protected_work:row.protected_work,protected_attempt:row.protected_attempt,valid:row.valid});
  }
  assertNoForeignProtectedBindings(database,workspace,unavailable);
  const protectedStates=validateMetadataRows(rows,authorities,unavailable);
  return {authorities,protectedStates};
}
