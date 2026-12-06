import { afterEach, expect, test, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDecision, createH1ReviewedProposal } from '@super-assistant/domain';
import { createFoundationDatabase, SqliteProposalRepository, SqliteExecutionRepository, SqliteDecisionRepository, SqliteResourceLeaseRepository } from '@super-assistant/persistence';
import { LocalDecisionResume } from '../../src/main/decision-resume.js';
import { CodexAttemptRecovery } from '../../src/main/codex-attempt-recovery.js';
import { routeIpc } from '../../src/main/ipc-router.js';
import { createRequire } from 'node:module';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { AppServerExecutionClient } from '../../../../packages/codex-adapter/src/app-server-execution-client.js';
import { InProcessOwnerTransport } from '../../src/main/inprocess-owner-transport.js';
const opened = new Set<ReturnType<typeof createFoundationDatabase>>(), directories: string[] = [];
afterEach(() => { for (const db of opened) if (db.open) db.close(); opened.clear(); for (const dir of directories.splice(0)) rmSync(dir, { recursive: true }); });
const now = '2026-11-19T00:00:00.000Z', expires = '2026-11-20T00:00:00.000Z';
const identity = { principalHash: createHash('sha256').update('codex-personal-v1:fixture@example.invalid:plus').digest('hex'), executable: process.execPath, binaryHash: 'a'.repeat(64), version: '0.121.0' };
const receipt = { attemptId: 'original', claim: 'owned-claim', threadId: 'thread', turnId: 'turn', cwd: join(tmpdir(), 'sa-worktree') };

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'sa-reconcile-')); directories.push(root);
  const file = join(root, 'control.sqlite'), db = createFoundationDatabase(file); opened.add(db);
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run('local','local-owner','Local','ACTIVE',now,now,1);
  db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('agent','local','Codex',identity.version,'CONNECTED','AVAILABLE',null,1);
  db.prepare('INSERT INTO local_codex_registrations (workspace_id,agent_id,executable_path,observed_version,updated_at) VALUES (?,?,?,?,?)').run('local','agent',identity.executable,identity.version,now);
  db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('project','local','Project','project','project','ACTIVE','agent',1,now,now,1);
  db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('func','agent','Develop','1','ACTIVE');
  const review = createH1ReviewedProposal('approval', {
    objective:'Write a report',workspaceId:'local',projectId:'project',agentId:'agent',functionId:'func',projectSnapshotVersion:'1',agentVersion:identity.version,functionVersion:'1',capabilityVersion:'1',baselineCommit:'b'.repeat(40),createdAt:now,expiresAt:expires,deadlineAt:expires,
    budget:{maxDurationMs:5000,maxTokens:null,maxCost:null},capabilities:[{id:'write',version:'1'}],
    workItems:[{id:'work',projectId:'project',agentId:'agent',functionId:'func',objective:'Write a report',required:true,dependencies:[]}],
    resources:[{key:'project:project',intent:'WRITE'}],allowedActions:['FILE_WRITE'],forbiddenActions:['COMMAND'],reconfirmationTriggers:['scope'],risk:'LOW',acceptanceCriteria:[{criterion:'report exists',evidence:'report'}]
  });
  new SqliteProposalRepository(db).save(review);
  db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('grant','approval',review.digest,'local-owner','confirm','["FILE_WRITE"]','ISSUED',now,expires);
  new SqliteExecutionRepository(db,()=>now).createAuthorizedExecution({taskId:'task',workItemId:'work',attemptId:'original',leaseId:'lease',requestId:'req',idempotencyKey:'approval',workspaceId:'local',projectId:'project',agentId:'agent',functionId:'func',proposalVersionId:'approval',authorizationGrantId:'grant',resourceKey:'project:project',fencingToken:1,createdAt:now});
  db.exec("UPDATE outbox SET state='DISPATCHING',claim_token='owned-claim'");
  return { db, file, recovery:new CodexAttemptRecovery(db) };
}



function live(verify = async () => true, stop = async () => 'TERMINATED_UNVERIFIED' as const) {
  const f=setup(), effects:string[]=[];
  const client={bindUserInput:()=>{},pendingUserInput:()=>null,activeContext:()=>({...receipt,version:identity.version,principalHash:identity.principalHash,sessionHash:'c'.repeat(64)}),answerUserInput:async()=>{},status:()=> 'READY' as const,
    interrupt:async()=>{expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('UNKNOWN');effects.push('interrupt');return true;}};
  const service=new LocalDecisionResume(f.db,()=>{},()=>now);
  service.connect({attemptId:'original',claim:receipt.claim,runtime:identity,client,verify,stopOwned:async()=>{effects.push('stop');return await stop();}});
  f.recovery.recordStart(identity,receipt);
  return {...f,service,client,effects};
}
function conserved(db:ReturnType<typeof createFoundationDatabase>) {return {grants:db.prepare('SELECT * FROM authorization_grants').all(),receipts:db.prepare('SELECT * FROM codex_start_receipts').all(),leases:db.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,renewed_at,expires_at,released_at FROM resource_leases').all()};}

test('native consent quarantines only the original Attempt before I/O, preserves Lease and records one request',async()=>{
 const f=live(), before=conserved(f.db);let prompts=0;
 const request=Reflect.get(f.service,'requestCancellation');expect(typeof request).toBe('function');
 const confirm=async()=>{prompts++;expect(f.effects).toEqual([]);expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('RUNNING');return true;};
 expect(await Promise.all([request.call(f.service,'task',confirm),request.call(f.service,'task',confirm)])).toEqual(['RECONCILING','RECONCILING']);
 expect(prompts).toBe(1);expect(f.effects).toEqual(['interrupt','stop']);expect(conserved(f.db)).toEqual(before);
 expect(f.db.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{attempt_id:'original',state:'UNKNOWN'}]);
 expect(f.db.prepare("SELECT event_type FROM activity_history WHERE event_type='LOCAL_OWNER_CANCEL_REQUESTED'").all()).toEqual([{event_type:'LOCAL_OWNER_CANCEL_REQUESTED'}]);
 expect(await request.call(f.service,'task',confirm)).toBe('UNAVAILABLE');expect(prompts).toBe(1);expect(f.effects).toEqual(['interrupt','stop']);
 const reopened=new LocalDecisionResume(f.db,()=>{},()=>now);expect(await request.call(reopened,'task',confirm)).toBe('UNAVAILABLE');expect(conserved(f.db)).toEqual(before);expect(f.db.pragma('foreign_key_check')).toEqual([]);
});

test('dismissal has no durable or external effect',async()=>{const f=live(), before=f.db.serialize();expect(await f.service.requestCancellation('task',async()=>false)).toBe('DISMISSED');expect(f.effects).toEqual([]);expect(f.db.serialize()).toEqual(before);});

test('formal route rejects supplied authority and defaults unavailable without a main-owned port',async()=>{
 const onboarding={get:async()=>({completed:true}),set:async()=>({completed:true})};
 await expect(routeIpc({channel:'task:cancel-running',payload:{taskId:'task',pid:1}},onboarding)).rejects.toThrow();
 expect(await routeIpc({channel:'task:cancel-running',payload:{taskId:'task'}},onboarding)).toEqual({runningCancellation:'UNAVAILABLE'});
});

test('stopping a waiting original request quarantines its saved answer without dispatch or Lease release',async()=>{
 const f=live();f.db.exec("UPDATE execution_attempts SET state='WAITING_USER'");const repo=new SqliteDecisionRepository(f.db,()=> 'local-owner',()=>now);
 repo.create(createDecision({decisionId:'decision',workspaceId:'local',projectId:'project',taskId:'task',workItemId:'work',question:'Continue?',level:'L3',createdAt:now}));
 repo.resolveAndEnqueueResume('decision',{resolutionId:'answer',idempotencyKey:'answer',actorId:'local-owner',option:'ALLOW',resolvedAt:now});
 const before=conserved(f.db);expect(await f.service.requestCancellation('task',async()=>true)).toBe('RECONCILING');
 expect(f.db.prepare("SELECT state FROM outbox WHERE message_type='resume'").pluck().get()).toBe('RECONCILING');expect(conserved(f.db)).toEqual(before);expect(f.effects).toEqual(['interrupt','stop']);
});

test.each(['task','grant','work','attempt','lease','request'] as const)('an immutable Protected reservation of the original %s vetoes generic stopping',async kind=>{
 const f=live(),db=f.db;
 db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected','local','project','fake-key','b'.repeat(64),'LINKED',now,now);
 db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected','local','project','PROPOSAL',1,'fake-key',Buffer.alloc(12),Buffer.from('opaque'),Buffer.alloc(16),now);
 db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected','local','project','PROTECTED',1,now);
 db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','project','protected','fake-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
 db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','project','agent','func','sha256:'+'a'.repeat(64),kind==='grant'?'grant':'reserved-grant',kind==='task'?'task':'reserved-task',kind==='work'?'work':'reserved-work',kind==='attempt'?'original':'reserved-attempt',kind==='lease'?'lease':'reserved-lease',kind==='request'?'req':'reserved-request',now);
 const before=db.serialize(),confirm=vi.fn(async()=>true);expect(await f.service.requestCancellation('task',confirm)).toBe('UNAVAILABLE');expect(confirm).not.toHaveBeenCalled();expect(f.effects).toEqual([]);expect(db.serialize()).toEqual(before);
});

test.each(['multiple-attempts','foreign-agent','no-registration','fixture-correlation'] as const)('ambiguous or mismatched %s is refused without confirmation',async kind=>{
 const f=live();
 if(kind==='multiple-attempts')f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('other','work','other','other','UNKNOWN',0,now);
 if(kind==='foreign-agent'){f.db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('foreign','foreign-owner','Foreign','ACTIVE',now,now,1);f.db.exec("UPDATE agents SET workspace_id='foreign'");}
 if(kind==='no-registration')f.db.exec('DELETE FROM local_codex_registrations');
 if(kind==='fixture-correlation')f.db.prepare('INSERT INTO fixture_attempt_correlations VALUES(?,?,?)').run('original','thread','turn');
 const confirm=vi.fn(async()=>true),before=f.db.serialize();expect(await f.service.requestCancellation('task',confirm)).toBe('UNAVAILABLE');expect(confirm).not.toHaveBeenCalled();expect(f.effects).toEqual([]);expect(f.db.serialize()).toEqual(before);
});

test('a connected client with no owned tree stop port remains unavailable',async()=>{
 const f=setup(),service=new LocalDecisionResume(f.db,()=>{},()=>now);
 const client={bindUserInput:()=>{},pendingUserInput:()=>null,activeContext:()=>({...receipt,version:identity.version,principalHash:identity.principalHash,sessionHash:'c'.repeat(64)}),answerUserInput:async()=>{},status:()=> 'READY' as const,interrupt:async()=>true};
 service.connect({attemptId:'original',claim:receipt.claim,runtime:identity,client,verify:async()=>true});f.recovery.recordStart(identity,receipt);
 const confirm=vi.fn(async()=>true),before=f.db.serialize();expect(await service.requestCancellation('task',confirm)).toBe('UNAVAILABLE');expect(confirm).not.toHaveBeenCalled();expect(f.db.serialize()).toEqual(before);
});
test.each(['lease','grant'] as const)('a lawful replacement %s before clicking cannot authorize the previously connected owner',async kind=>{
 const f=live();
 if(kind==='lease'){
  const leases=new SqliteResourceLeaseRepository(f.db,()=>now);expect(leases.release('lease',1,now)).toBe(true);
  leases.acquire({leaseId:'replacement',resourceKey:'project:project',attemptId:'original',fencingToken:2,createdAt:now});
 } else {
  f.db.exec("INSERT INTO authorization_grants SELECT 'replacement',proposal_version_id,proposal_digest,actor_id,'replacement',actions_json,status,issued_at,expires_at FROM authorization_grants WHERE grant_id='grant';UPDATE tasks SET authorization_grant_id='replacement';");
 }
 const confirm=vi.fn(async()=>true),before=f.db.serialize();expect(await f.service.requestCancellation('task',confirm)).toBe('UNAVAILABLE');expect(confirm).not.toHaveBeenCalled();expect(f.effects).toEqual([]);expect(f.db.serialize()).toEqual(before);
});

test('renewal of the original Lease preserves the original connected owner identity',async()=>{
 const f=live();expect(new SqliteResourceLeaseRepository(f.db,()=>now).renew({leaseId:'lease',attemptId:'original',fencingToken:1})).toBe(true);
 expect(await f.service.requestCancellation('task',async()=>true)).toBe('RECONCILING');expect(f.effects).toEqual(['interrupt','stop']);
});

test.each(['baseline','grant','lease','owner','receipt'] as const)('changed %s during native confirmation refuses before I/O',async kind=>{
 const f=live();expect(await f.service.requestCancellation('task',async()=>{
 if(kind==='baseline')f.db.exec('UPDATE projects SET snapshot_version=2');
 if(kind==='grant')f.db.exec("UPDATE authorization_grants SET status='REVOKED'");
 if(kind==='lease')f.db.exec("UPDATE resource_leases SET state='RELEASING'");
 if(kind==='owner')f.db.exec("UPDATE workspaces SET owner_id='foreign'");
 if(kind==='receipt')f.client.activeContext=()=>({...receipt,threadId:'foreign',version:identity.version,principalHash:identity.principalHash,sessionHash:'c'.repeat(64)});
 return true;})).toBe('UNAVAILABLE');expect(f.effects).toEqual([]);expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('RUNNING');
});

test('async owner verification cannot authorize a changed baseline',async()=>{let mutate=()=>{};const f=live(async()=>{mutate();return true;});mutate=()=>f.db.exec('UPDATE projects SET snapshot_version=2');expect(await f.service.requestCancellation('task',async()=>true)).toBe('UNAVAILABLE');expect(f.effects).toEqual([]);});

test('transaction failure rolls back request and uncertainty before any process I/O',async()=>{
 const f=live();f.db.exec("CREATE TRIGGER reject_cancel BEFORE INSERT ON activity_history WHEN NEW.event_type='LOCAL_OWNER_CANCEL_REQUESTED' BEGIN SELECT RAISE(ABORT,'injected');END;");const before=f.db.serialize();
 expect(await f.service.requestCancellation('task',async()=>true)).toBe('UNAVAILABLE');expect(f.effects).toEqual([]);expect(f.db.serialize()).toEqual(before);
});

test('native-owned cancellation waits for root and descendant, preserves an unrelated owned process and the original Lease',async()=>{
 const f=setup(),folder=directories[directories.length-1]!,trace=join(folder,'tree.jsonl');
 const addon=createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
 const control=addon.start(process.execPath,['-e','setInterval(()=>{},1000)'],folder);
 const owned=addon.start(process.execPath,[resolve('apps/desktop/tests/fixtures/cancellable-app-server.mjs'),trace],folder);
 const transport=new InProcessOwnerTransport(owned),service=new LocalDecisionResume(f.db,()=>{},()=>now);
 const client=new AppServerExecutionClient(transport,identity.version,identity.principalHash,async actual=>actual===transport,
 ()=>f.recovery.markUnknown(identity,receipt),actual=>{try{f.recovery.recordStart(identity,{...receipt,...actual});return true;}catch{return false;}});
 service.connect({attemptId:'original',claim:receipt.claim,runtime:identity,client,verify:async()=>true,stopOwned:()=>transport.stop()});
 try {
  await client.initialize();await client.start(folder,'Internal fixture');
  const rows=()=>readFileSync(trace,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  await vi.waitFor(()=>expect(rows().filter(row=>row.event==='descendant')).toHaveLength(1));
  const before=conserved(f.db),tree=rows().filter(row=>['root','descendant'].includes(row.event));
  for(const row of tree)expect(()=>process.kill(row.pid,0)).not.toThrow();
  expect(await service.requestCancellation('task',async()=>true)).toBe('RECONCILING');
  for(const row of tree)expect(()=>process.kill(row.pid,0)).toThrow();
  expect(rows().filter(row=>row.event==='interrupt')).toEqual([{event:'interrupt',thread:'thread-1',turn:'turn-1'}]);
  // An unrelated Job remains live and writable until this test explicitly stops it.
  await expect(control.write(Buffer.from('still owned'))).resolves.toBeUndefined();
  expect(conserved(f.db)).toEqual(before);expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('UNKNOWN');
 } finally {client.dispose();await transport.stop();await control.stop();}
},30000);

test.each(['interrupt','stop'] as const)('a failed %s cannot settle cancellation or release the original Lease',async failure=>{
 const f=live(async()=>true,async()=>{if(failure==='stop')throw Error('failed');return 'TERMINATED_UNVERIFIED';}), before=conserved(f.db);
 if(failure==='interrupt')f.client.interrupt=async()=>{f.effects.push('interrupt');throw Error('failed');};
 expect(await f.service.requestCancellation('task',async()=>true)).toBe('RECONCILING');expect(f.effects).toEqual(['interrupt','stop']);expect(f.db.prepare('SELECT state FROM execution_attempts').pluck().get()).toBe('UNKNOWN');expect(conserved(f.db)).toEqual(before);
});

test.each(['UNKNOWN','RECONCILING','SUCCEEDED','CANCELLED'] as const)('state %s never prompts, resumes or redispatches',async state=>{const f=live();f.db.prepare('UPDATE execution_attempts SET state=?').run(state);const before=f.db.serialize(),confirm=vi.fn(async()=>true);expect(await f.service.requestCancellation('task',confirm)).toBe('UNAVAILABLE');expect(confirm).not.toHaveBeenCalled();expect(f.effects).toEqual([]);expect(f.db.serialize()).toEqual(before);});
