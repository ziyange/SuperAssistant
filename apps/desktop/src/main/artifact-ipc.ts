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
import { findLocalWorkspace, requireLocalTaskAuthority } from './local-workspace.js';

export class LocalTaskArtifacts extends SqliteArtifactRepository {
  constructor(private readonly connection: Database.Database) { super(connection); }

  listMetadata(taskId: string): ArtifactListProjection {
    return this.connection.transaction(() => {
      const workspace=findLocalWorkspace(this.connection);
      const task=requireLocalTaskAuthority(this.connection,workspace,taskId,'ARTIFACT_METADATA_UNAVAILABLE');
      const rows=this.connection.prepare(`SELECT v.*,w.task_id AS work_task,a.work_item_id AS attempt_work
        FROM artifact_versions v LEFT JOIN work_items w ON w.work_item_id=v.work_item_id
        LEFT JOIN execution_attempts a ON a.attempt_id=v.attempt_id
        WHERE v.task_id=? ORDER BY v.created_at DESC,v.artifact_version_id DESC LIMIT 101`).all(taskId) as Record<string,unknown>[];
      const items=rows.map(row => {
        const id=(value:unknown):value is string => typeof value==='string' && /^[a-z0-9_-]{1,128}$/i.test(value);
        const text=(value:unknown,max:number):value is string => typeof value==='string' && value.length>0 && value.length<=max && Array.from(value).every(character => character.charCodeAt(0)>=32 && character.charCodeAt(0)!==127);
        if (row.project_id!==task.project_id || row.authorization_grant_id!==task.authorization_grant_id
          || row.work_task!==taskId || row.attempt_work!==row.work_item_id
          || (task.source_kind==='PROTECTED' && (row.work_item_id!==task.protected_work || row.attempt_id!==task.protected_attempt))
          || !id(row.artifact_version_id) || !id(row.work_item_id) || !id(row.attempt_id)
          || !text(row.logical_name,1024) || !text(row.mime_type,256) || !text(row.created_at,128)
          || typeof row.checksum!=='string' || !/^sha256:[a-f0-9]{64}$/.test(row.checksum)
          || typeof row.byte_size!=='number' || !Number.isSafeInteger(row.byte_size) || row.byte_size<0)
          throw new Error('ARTIFACT_METADATA_UNAVAILABLE');
        return {artifactVersionId:row.artifact_version_id,workItemId:row.work_item_id,attemptId:row.attempt_id,
          logicalName:row.logical_name,mimeType:row.mime_type,byteSize:row.byte_size,checksum:row.checksum,createdAt:row.created_at,state:'METADATA_ONLY' as const};
      });
      return {items:items.slice(0,100),truncated:items.length>100};
    })();
  }
}
