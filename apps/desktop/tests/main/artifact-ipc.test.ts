import { expect, test } from 'vitest';
import { projectArtifactForRenderer } from '../../src/main/artifact-ipc.js';
import { routeIpc } from '../../src/main/ipc-router.js';

const artifact = { artifactVersionId: 'artifact-version-1', artifactId: 'artifact-1', taskId: 'task-1', workItemId: 'work-1', attemptId: 'attempt-1', projectId: 'project-1', baselineCommit: 'base', authorizationGrantId: 'grant-1', logicalName: 'result.txt', mimeType: 'text/plain', byteSize: 1, checksum: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', storageRef: 'artifact://artifact-version-1', createdAt: '2026-08-14T00:00:00.000Z' };

test('projects only checksum-verified authorized metadata to the renderer', () => {
  expect(projectArtifactForRenderer({ get: () => artifact }, { artifactVersionId: 'artifact-version-1', authorizationGrantId: 'grant-1', checksum: artifact.checksum })).toEqual({ logicalName: 'result.txt', mimeType: 'text/plain', checksum: artifact.checksum, state: 'AVAILABLE' });
  expect(() => projectArtifactForRenderer({ get: () => artifact }, { artifactVersionId: 'artifact-version-1', authorizationGrantId: 'grant-2', checksum: artifact.checksum })).toThrow('ARTIFACT_ACCESS_DENIED');
});

test('routes only validated read-only task and Artifact projections', async () => {
  const onboarding = { get: async () => ({ completed: false }), set: async () => ({ completed: false }) };
  const task = { taskId: 'task-1', goal: 'Safe goal', projectName: 'Project', agentName: 'Codex', updatedAt: '2026-08-14T00:00:00.000Z', state: 'RUNNING' as const, activity: [] };
  await expect(routeIpc({ channel: 'task:get', payload: { taskId: 'task-1' } }, onboarding, undefined, { get: () => task })).resolves.toEqual({ task });
  await expect(routeIpc({ channel: 'task:list', payload: {} }, onboarding, undefined, { get: () => task, list: () => [task] })).resolves.toEqual({ tasks: [task] });
  await expect(routeIpc({ channel: 'artifact:get', payload: { artifactVersionId: 'artifact-version-1', authorizationGrantId: 'grant-1', checksum: artifact.checksum } }, onboarding, undefined, undefined, { get: () => artifact })).resolves.toEqual({ artifact: { logicalName: 'result.txt', mimeType: 'text/plain', checksum: artifact.checksum, state: 'AVAILABLE' } });
  await expect(routeIpc({ channel: 'artifact:get', payload: { artifactVersionId: 'artifact-version-1', authorizationGrantId: 'grant-1', checksum: 'bad' } }, onboarding)).rejects.toThrow('IPC channel or payload is not allowed.');
});

import { Buffer } from 'node:buffer';
import { createFoundationDatabase } from '@super-assistant/persistence';
import * as artifactModule from '../../src/main/artifact-ipc.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';

function metadataFixture() {
  const db=createFoundationDatabase(':memory:');
  for (const id of ['local','foreign']) {
    db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE','2026','2026',1);
    db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run(id,id,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
    db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,'2026','2026',1);
    db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
    db.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,id,id,'fixture','["COMMAND"]','1','1','1','1','base','2027','2026','sha256:'+(id==='local'?'a':'b').repeat(64));
    db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run(id,id,'sha256:'+(id==='local'?'a':'b').repeat(64),'local-owner',id,'["COMMAND"]','CONSUMED','2026','2027');
    db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,id,'QUEUED','2026');
    db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run(id,id,id,id,'WAITING');
    db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,'UNKNOWN',0,'2026');
  }
  const insert=(id: string, overrides: Partial<typeof artifact>={}) => {
    const a={...artifact,artifactVersionId:id,artifactId:'stable-logical-id',taskId:'local',workItemId:'local',attemptId:'local',projectId:'local',authorizationGrantId:'local',storageRef:'private://'+id,...overrides};
    db.prepare('INSERT INTO artifact_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(a.artifactVersionId,a.artifactId,a.taskId,a.workItemId,a.attemptId,a.projectId,a.baselineCommit,a.authorizationGrantId,a.logicalName,a.mimeType,a.byteSize,a.checksum,a.storageRef,a.createdAt);
  };
  const reader=() => {
    const Constructor=Reflect.get(artifactModule,'LocalTaskArtifacts');
    expect(typeof Constructor).toBe('function');
    return new Constructor(db);
  };
  return {db,insert,reader};
}

test('artifact list accepts a Task only and routes to scoped metadata', async () => {
  expect(validateRequest({channel:'artifact:list',payload:{taskId:'local'}})).toEqual({channel:'artifact:list',payload:{taskId:'local'}});
  for (const extra of [{workspaceId:'foreign'},{projectId:'foreign'},{authorizationGrantId:'foreign'},{checksum:artifact.checksum}])
    expect(() => validateRequest({channel:'artifact:list',payload:{taskId:'local',...extra}})).toThrow();
  const f=metadataFixture();
  try {
    const onboarding={get:async()=>({completed:false}),set:async()=>({completed:false})};
    await expect(routeIpc({channel:'artifact:list',payload:{taskId:'local'}},onboarding,undefined,undefined,f.reader())).resolves.toEqual({artifacts:{items:[],truncated:false}});
  } finally {f.db.close();}
});

test('scoped Artifact metadata preserves distinct versions, bounds results and reads without writes', () => {
  const f=metadataFixture();
  try {
    for(let n=0;n<102;n++) f.insert('version-'+String(n).padStart(3,'0'),{logicalName:'<script>secret()</script>',mimeType:'text/html'});
    const before=f.db.serialize(), result=f.reader().listMetadata('local');
    expect(result.items).toHaveLength(100);
    expect(result.truncated).toBe(true);
    expect(result.items[0]).toEqual({artifactVersionId:'version-101',workItemId:'local',attemptId:'local',logicalName:'<script>secret()</script>',mimeType:'text/html',byteSize:1,checksum:artifact.checksum,createdAt:artifact.createdAt,state:'METADATA_ONLY'});
    expect(new Set(result.items.map((v: {artifactVersionId:string})=>v.artifactVersionId)).size).toBe(100);
    expect(JSON.stringify(result)).not.toMatch(/private:|authorizationGrant|storageRef|baselineCommit/);
    for(const id of ['foreign','missing']) expect(() => f.reader().listMetadata(id)).toThrow();
    expect(f.db.serialize().equals(before)).toBe(true);
    f.db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");
    expect(() => f.reader().listMetadata('local')).toThrow();
    f.db.exec("UPDATE workspaces SET status='ACTIVE',owner_id='local-owner'");
    expect(() => f.reader().listMetadata('local')).toThrow();
  } finally {f.db.close();}
});

test.each([
  {attemptId:'foreign'}, {workItemId:'foreign'}, {projectId:'foreign'}, {authorizationGrantId:'foreign'}, {checksum:'sha256:a'}
])('rejects inconsistent Artifact lineage or recorded digest: %j', overrides => {
  const f=metadataFixture();
  try {f.insert('bad',overrides); const before=f.db.serialize(); expect(() => f.reader().listMetadata('local')).toThrow('ARTIFACT_METADATA_UNAVAILABLE'); expect(f.db.serialize().equals(before)).toBe(true);}
  finally {f.db.close();}
});

test('original immutable Protected binding vetoes a Task reparented to a valid Legacy identity', () => {
  const f=metadataFixture(), db=f.db;
  try {
    db.prepare('INSERT INTO protected_key_reservations VALUES (?,?,?,?,?,?,?,?)').run('protected','local','local','fixture-key','a'.repeat(64),'LINKED','2026','2026');
    db.prepare('INSERT INTO protected_payloads VALUES (?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fixture-key',Buffer.alloc(12),Buffer.from('fixture'),Buffer.alloc(16),'2026');
    db.prepare('INSERT INTO proposal_authority_refs VALUES (?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,'2026');
    db.prepare('INSERT INTO protected_proposal_bindings VALUES (?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fixture-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
    db.prepare('INSERT INTO protected_execution_bindings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',artifact.checksum,'protected-grant','protected-task','protected-work','protected-attempt','protected-lease','protected-request','2026');
    db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('protected-grant','protected',artifact.checksum,'local-owner','protected','["COMMAND"]','CONSUMED','2026','2027');
    db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run('protected-task','local','local','protected','protected-grant','QUEUED','2026');
    db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run('protected-work','protected-task','local','local','WAITING');
    db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run('protected-attempt','protected-work','protected-request','protected','UNKNOWN',0,'2026');
    f.insert('protected-artifact',{taskId:'protected-task',workItemId:'protected-work',attemptId:'protected-attempt',authorizationGrantId:'protected-grant'});
    expect(f.reader().listMetadata('protected-task').items).toHaveLength(1);
    db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('successor-grant','local','sha256:'+'a'.repeat(64),'local-owner','successor','["COMMAND"]','CONSUMED','2026','2027');
    db.prepare('UPDATE tasks SET proposal_version_id=?,authorization_grant_id=? WHERE task_id=?').run('local','successor-grant','protected-task');
    const before=db.serialize();
    expect(() => f.reader().listMetadata('protected-task')).toThrow('ARTIFACT_METADATA_UNAVAILABLE');
    expect(db.serialize().equals(before)).toBe(true);
  } finally {db.close();}
});

test.each([['local','reserved-attempt','reserved-grant'], ['reserved-work','local','reserved-grant'], ['reserved-work','reserved-attempt','local']])('Protected original identities veto a different current Legacy Task: %s / %s / %s', (work,attempt,grant) => {
  const f=metadataFixture(), db=f.db;
  try {
    db.prepare('INSERT INTO protected_key_reservations VALUES (?,?,?,?,?,?,?,?)').run('protected','local','local','fixture-key','a'.repeat(64),'LINKED','2026','2026');
    db.prepare('INSERT INTO protected_payloads VALUES (?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fixture-key',Buffer.alloc(12),Buffer.from('fixture'),Buffer.alloc(16),'2026');
    db.prepare('INSERT INTO proposal_authority_refs VALUES (?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,'2026');
    db.prepare('INSERT INTO protected_proposal_bindings VALUES (?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fixture-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
    db.prepare('INSERT INTO protected_execution_bindings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',artifact.checksum,grant,'protected-task',work,attempt,'protected-lease','protected-request','2026');

    f.insert('legacy-with-protected-lineage');
    const before=db.serialize();
    expect(() => f.reader().listMetadata('local')).toThrow('ARTIFACT_METADATA_UNAVAILABLE');
    expect(db.serialize().equals(before)).toBe(true);
  } finally {db.close();}
});
