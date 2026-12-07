/* global URL */
/* eslint-disable no-unused-vars -- type-only callback parameters describe controlled mutation boundaries. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import process from 'node:process';
import { afterEach, expect, test, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createH1ReviewedProposal } from '@super-assistant/domain';
import { createFoundationDatabase, SqliteProposalRepository, SqliteExecutionRepository, SqliteResourceLeaseRepository, SqliteDecisionRepository } from '@super-assistant/persistence';
import { AppServerExecutionClient } from '../../../../packages/codex-adapter/src/app-server-execution-client.js';
import { LocalDecisionResume } from '../../src/main/decision-resume.js';
import { NativeDecisionResolution } from '../../src/main/native-decision-resolution.js';
import { CodexAttemptRecovery } from '../../src/main/codex-attempt-recovery.js';
const opened=new Set<ReturnType<typeof createFoundationDatabase>>(),directories:string[]=[];
afterEach(()=>{for(const db of opened)if(db.open)db.close();opened.clear();for(const dir of directories.splice(0))rmSync(dir,{recursive:true});});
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



type Db=ReturnType<typeof createFoundationDatabase>;
function important(db:Db){return {grants:db.prepare('SELECT * FROM authorization_grants ORDER BY grant_id').all(),receipts:db.prepare('SELECT * FROM codex_start_receipts').all(),leases:db.prepare('SELECT * FROM resource_leases ORDER BY lease_id').all()};}
function replace(db:Db,kind:'grant'|'lease') {
 if(kind==='grant')db.exec("INSERT INTO authorization_grants SELECT 'replacement',proposal_version_id,proposal_digest,actor_id,'replacement',actions_json,status,issued_at,expires_at FROM authorization_grants WHERE grant_id='grant';UPDATE tasks SET authorization_grant_id='replacement';");
 else {const repo=new SqliteResourceLeaseRepository(db,()=>now);expect(repo.release('lease',1,now)).toBe(true);repo.acquire({leaseId:'replacement',attemptId:'original',resourceKey:'project:project',fencingToken:2,createdAt:now});}
}
async function live(change:(db:Db,advance:(value:string)=>void)=>void=()=>{}) {
 const f=setup();let time=now,recorded=false;const clock=()=>time;
 let before:ReturnType<typeof important>;
 const child=spawn(process.execPath,[fileURLToPath(new URL('../../../../packages/codex-adapter/tests/fixtures/decision-app-server.mjs',import.meta.url)),'normal'],{stdio:['pipe','pipe','ignore'],windowsHide:true});
 const closed=once(child,'close'),writes=vi.spyOn(child.stdin,'write');
 const client=new AppServerExecutionClient(child,identity.version,identity.principalHash,async actual=>actual===child,
 ()=>f.recovery.markUnknown(identity,receipt),actual=>{try{f.recovery.recordStart(identity,{...receipt,...actual});recorded=true;change(f.db,value=>{time=value;});before=important(f.db);return true;}catch{return false;}});
 const service=new LocalDecisionResume(f.db,()=>{},clock);service.connect({attemptId:'original',claim:receipt.claim,runtime:identity,client,verify:async()=>true});
 const close=async()=>{client.dispose();if(!child.stdin.destroyed)child.stdin.end();await closed;};
 try {
  await client.initialize();try{await client.start(receipt.cwd,'Write a report');}catch(error){if(!recorded)throw error;}
  expect(recorded).toBe(true);
  await vi.waitFor(()=>expect(Number(f.db.prepare('SELECT count(*) FROM decisions').pluck().get())>0||client.status()==='UNKNOWN').toBe(true));
 }catch(error){await close();throw error;}
 const answers=()=>writes.mock.calls.map(call=>JSON.parse(String(call[0]))).filter(value=>!value.method&&value.result);
 return {...f,service,client,clock,answers,close,before:before!,advance:(value:string)=>{time=value;}};
}

test.each(['grant','lease'] as const)('a new question cannot borrow a lawful replacement %s after the original start receipt',async kind=>{
 const f=await live(db=>replace(db,kind));try{
  expect(f.db.prepare('SELECT count(*) FROM decisions').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM decision_request_bindings').pluck().get()).toBe(0);
  expect(f.db.prepare("SELECT count(*) FROM outbox WHERE message_type='resume'").pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{attempt_id:'original',state:'UNKNOWN'}]);
  expect(f.answers()).toEqual([]);expect(important(f.db)).toEqual(f.before);expect(f.db.pragma('foreign_key_check')).toEqual([]);
 }finally{await f.close();}
},15000);

test.each(['original','renewed'] as const)('the %s original identity still receives native review and one exact answer',async kind=>{
 const f=await live((db,advance)=>{if(kind==='renewed'){const at='2026-11-19T00:00:01.000Z';advance(at);expect(new SqliteResourceLeaseRepository(db,()=>at).renew({leaseId:'lease',attemptId:'original',fencingToken:1})).toBe(true);}});
 try {
  if(kind==='renewed')expect(f.db.prepare('SELECT renewed_at FROM resource_leases').pluck().get()).toBe('2026-11-19T00:00:01.000Z');
  const id=f.db.prepare('SELECT decision_id FROM decisions').pluck().get() as string;let prompts=0;
  const native=new NativeDecisionResolution(f.db,new SqliteDecisionRepository(f.db,()=> 'local-owner',f.clock),async()=>{prompts++;return 'ALLOW';},f.clock,f.service);
  expect(await native.review(id)).toBe('RECORDED');await f.service.deliver(id);expect(await native.review(id)).toBe('UNAVAILABLE');
  expect(prompts).toBe(1);expect(f.answers()).toEqual([{id:501,result:{answers:{choice:{answers:['Allow']}}}}]);
  expect(f.db.prepare("SELECT state FROM outbox WHERE message_type='resume'").pluck().get()).toBe('ACKNOWLEDGED');expect(important(f.db)).toEqual(f.before);expect(f.db.prepare('SELECT count(*) FROM execution_attempts').pluck().get()).toBe(1);
 }finally{await f.close();}
},15000);

test.each(['grant','lease'] as const)('replacement %s after capture still refuses native resolution and sends nothing',async kind=>{
 const f=await live();try{
  const id=f.db.prepare('SELECT decision_id FROM decisions').pluck().get() as string;replace(f.db,kind);const before=important(f.db);let prompts=0;
  const native=new NativeDecisionResolution(f.db,new SqliteDecisionRepository(f.db,()=> 'local-owner',f.clock),async()=>{prompts++;return 'ALLOW';},f.clock,f.service);
  expect(await native.review(id)).toBe('UNAVAILABLE');expect(prompts).toBe(0);expect(f.answers()).toEqual([]);expect(important(f.db)).toEqual(before);
  expect(f.db.prepare('SELECT status FROM decisions').pluck().get()).toBe('OPEN');expect(f.db.prepare("SELECT count(*) FROM outbox WHERE message_type='resume'").pluck().get()).toBe(0);
 }finally{await f.close();}
},15000);

test('expired original Lease observation cannot be undone by clock rollback after rejected input',async()=>{
 const expired='2026-11-19T00:00:30.000Z',f=await live((_db,advance)=>advance(expired));try{
  expect(f.db.prepare('SELECT count(*) FROM decisions').pluck().get()).toBe(0);expect(f.answers()).toEqual([]);
  expect(f.db.prepare('SELECT last_observed_at FROM resource_leases').pluck().get()).toBe(expired);
  f.advance('2026-11-19T00:00:01.000Z');expect(new SqliteResourceLeaseRepository(f.db,f.clock).renew({leaseId:'lease',attemptId:'original',fencingToken:1})).toBe(false);
 }finally{await f.close();}
},15000);
