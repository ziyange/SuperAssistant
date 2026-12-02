/* eslint-disable no-unused-vars -- port parameter names are interface contracts. */
import type { ArtifactVersion } from '@super-assistant/domain';

export interface ArtifactReadPort { get(artifactVersionId: string): ArtifactVersion | null; listMetadata?(taskId: string): ArtifactListProjection; }

export function projectArtifactForRenderer(port: ArtifactReadPort, input: { artifactVersionId: string; authorizationGrantId: string; checksum: string }): { logicalName: string; mimeType: string; checksum: string; state: 'AVAILABLE' | 'QUARANTINED' | 'DOWNLOAD_ONLY' } {
  const artifact = port.get(input.artifactVersionId);
  if (!artifact || artifact.authorizationGrantId !== input.authorizationGrantId || artifact.checksum !== input.checksum) throw new Error('ARTIFACT_ACCESS_DENIED');
  const state = artifact.mimeType === 'text/plain' || artifact.mimeType === 'application/json' || artifact.mimeType.startsWith('image/') ? 'AVAILABLE' : 'DOWNLOAD_ONLY';
  return { logicalName: artifact.logicalName, mimeType: artifact.mimeType, checksum: artifact.checksum, state };
}

import type Database from 'better-sqlite3';
import { SqliteArtifactRepository } from '@super-assistant/persistence';
import type { ArtifactListProjection } from '../shared/ipc-contract.js';
import { findLocalWorkspace, requireLocalTaskAuthority, validateLocalTaskMetadata } from './local-workspace.js';

// Compare raw database identities before the driver's UTF-8 decoding can merge them.
const artifactRows=`SELECT v.*,w.task_id AS work_task,a.work_item_id AS attempt_work,
  CASE WHEN typeof(v.project_id)='text' AND typeof(t.project_id)='text'
    AND v.project_id=t.project_id COLLATE BINARY
    AND typeof(v.authorization_grant_id)='text' AND typeof(t.authorization_grant_id)='text'
    AND v.authorization_grant_id=t.authorization_grant_id COLLATE BINARY
    THEN 1 ELSE 0 END AS exact_lineage
  FROM artifact_versions v JOIN tasks t ON t.task_id=v.task_id
  LEFT JOIN work_items w ON w.work_item_id=v.work_item_id
  LEFT JOIN execution_attempts a ON a.attempt_id=v.attempt_id`;

export class LocalTaskArtifacts extends SqliteArtifactRepository {
  constructor(private readonly connection: Database.Database) { super(connection); }

  private localWorkspace(unavailable: string) {
    const workspace=findLocalWorkspace(this.connection);
    if (!workspace || !this.connection.prepare(`SELECT 1 FROM workspaces
      WHERE typeof(workspace_id)='text' AND workspace_id=? COLLATE BINARY
      AND owner_id='local-owner' AND status='ACTIVE'`).get(workspace)) throw new Error(unavailable);
    return workspace;
  }

  private qualifyTask(workspace: string | null, taskId: string, unavailable: string) {
    if (!workspace) throw new Error(unavailable);
    const task=requireLocalTaskAuthority(this.connection,workspace,taskId,unavailable);
    validateLocalTaskMetadata(this.connection,workspace,new Map([[taskId,task]]),unavailable,taskId);
    return task;
  }

  private projectRow(row: Record<string,unknown>, taskId: string, task: ReturnType<typeof requireLocalTaskAuthority>) {
    const id=(value:unknown):value is string => typeof value==='string' && /^[a-z0-9_-]{1,128}$/i.test(value);
    const text=(value:unknown,max:number):value is string => typeof value==='string' && value.length>0 && value.length<=max && Array.from(value).every(character => character.charCodeAt(0)>=32 && character.charCodeAt(0)!==127);
    if (row.exact_lineage!==1 || row.task_id!==taskId || row.project_id!==task.project_id || row.authorization_grant_id!==task.authorization_grant_id
      || row.work_task!==taskId || row.attempt_work!==row.work_item_id
      || (task.source_kind==='PROTECTED' && (row.work_item_id!==task.protected_work || row.attempt_id!==task.protected_attempt))
      || !id(row.artifact_version_id) || !id(row.work_item_id) || !id(row.attempt_id)
      || !text(row.logical_name,1024) || !text(row.mime_type,256) || !text(row.created_at,128)
      || typeof row.checksum!=='string' || !/^sha256:[a-f0-9]{64}$/.test(row.checksum)
      || typeof row.byte_size!=='number' || !Number.isSafeInteger(row.byte_size) || row.byte_size<0)
      throw new Error('ARTIFACT_METADATA_UNAVAILABLE');
    return {artifactVersionId:row.artifact_version_id,workItemId:row.work_item_id,attemptId:row.attempt_id,
      logicalName:row.logical_name,mimeType:row.mime_type,byteSize:row.byte_size,checksum:row.checksum,createdAt:row.created_at,state:'METADATA_ONLY' as const};
  }

  override get(artifactVersionId: string): ArtifactVersion | null {
    try {
      return this.connection.transaction(() => {
        const workspace=this.localWorkspace('ARTIFACT_ACCESS_DENIED');
        // Resolve only the owned Task identity before qualifying its source and producer.
        const identity=this.connection.prepare(`SELECT v.task_id FROM artifact_versions v
          JOIN tasks t ON t.task_id=v.task_id WHERE v.artifact_version_id=? AND t.workspace_id=?`).get(artifactVersionId,workspace) as {task_id:string}|undefined;
        if (!identity) return null;
        const task=this.qualifyTask(workspace,identity.task_id,'ARTIFACT_ACCESS_DENIED');
        const row=this.connection.prepare(artifactRows+' WHERE v.artifact_version_id=? AND v.task_id=?').get(artifactVersionId,identity.task_id) as Record<string,unknown>|undefined;
        if (!row) throw new Error('ARTIFACT_ACCESS_DENIED');
        this.projectRow(row,identity.task_id,task);
        return super.get(artifactVersionId);
      })();
    } catch { throw new Error('ARTIFACT_ACCESS_DENIED'); }
  }

  listMetadata(taskId: string): ArtifactListProjection {
    try {
    return this.connection.transaction(() => {
      const workspace=this.localWorkspace('ARTIFACT_METADATA_UNAVAILABLE');
      const task=this.qualifyTask(workspace,taskId,'ARTIFACT_METADATA_UNAVAILABLE');
      const rows=this.connection.prepare(artifactRows+' WHERE v.task_id=? ORDER BY v.created_at DESC,v.artifact_version_id DESC LIMIT 101').all(taskId) as Record<string,unknown>[];
      const items=rows.map(row => this.projectRow(row,taskId,task));
      return {items:items.slice(0,100),truncated:items.length>100};
    })();
    } catch { throw new Error('ARTIFACT_METADATA_UNAVAILABLE'); }
  }
}
