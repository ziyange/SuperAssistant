import {Buffer} from 'node:buffer';
import {expect,test,vi} from 'vitest';
import {createFoundationDatabase} from '@super-assistant/persistence';
import {createProposalVersion} from '@super-assistant/domain';
import {QueuedTaskCancellation} from '../../src/main/queued-task-cancellation.js';

const at='2026-11-30T00:00:00.000Z',expiry='2027-01-01T00:00:00.000Z',envelope='sha256:'+'a'.repeat(64);
function fixture(options:{protectedOriginal?:boolean;receipt?:boolean;agent?:string;fn?:string}={}){
 const db=createFoundationDatabase(':memory:');
 for(const scope of ['local','foreign']){
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(scope,scope==='local'?'local-owner':'other',scope,'ACTIVE',at,at,1);
  db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(scope,scope,scope,'1','CONNECTED','AVAILABLE',null,1);
  db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(scope,scope,scope,'1','ACTIVE');
 }
 db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('project','local','Fixture','E:/fixture','e:/fixture','ACTIVE','local',1,at,at,1);
 const proposal=(id:string)=>{
  const p=createProposalVersion({proposalVersionId:id,workspaceId:'local',projectId:'project',agentId:options.agent??'local',functionId:options.fn??'local',objective:'Legacy '+id,actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expiry,createdAt:at});
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id+'-grant',id,p.digest,'local-owner',id,'["COMMAND"]','CONSUMED',at,expiry);
 };
 const register=()=>{
  db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected','local','project','fake-key','a'.repeat(64),'LINKED',at,at);
  db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected','local','project','PROPOSAL',1,'fake-key',Buffer.alloc(12),Buffer.from('opaque goal'),Buffer.alloc(16),at);
  db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected','local','project','PROTECTED',1,at);
  db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','project','protected','fake-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
 };
 const protectedOriginal=options.protectedOriginal===true;
 if(protectedOriginal){
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','project','local','local',envelope,'protected-grant','task','work','attempt','lease','request',at);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('protected-grant','protected',envelope,'local-owner','protected','["COMMAND"]','CONSUMED',at,expiry);
 }else proposal('legacy');
 const initial=protectedOriginal?'protected':'legacy';
 db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task','local','project',initial,initial+'-grant','QUEUED',at);
 db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task',options.agent??'local',options.fn??'local','WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request',initial,'DISPATCH_PENDING',0,at);
 db.prepare('INSERT INTO outbox(message_id,attempt_id,request_id,idempotency_key,message_type,payload_json,state,created_at) VALUES(?,?,?,?,?,?,?,?)').run('outbox:attempt','attempt','request',initial,'start','{"attempt_id":"attempt"}','PENDING',at);
 db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:project','attempt',1,'ACTIVE',at);
 if(protectedOriginal&&options.receipt)db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run('attempt',Buffer.alloc(12),Buffer.from('opaque receipt'),Buffer.alloc(16));
 const relink=()=>{proposal('successor');db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor-grant' WHERE task_id='task'");};
 const reserve=(kind:'grant'|'work'|'attempt')=>{
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','project','local','local',envelope,kind==='grant'?'legacy-grant':'reserved-grant','original',kind==='work'?'work':'reserved-work',kind==='attempt'?'attempt':'reserved-attempt','reserved-lease','reserved-request',at);
 };
 const reserveLease=(leaseId='lease')=>{
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','project','local','local',envelope,'reserved-grant','original','reserved-work','reserved-attempt',leaseId,'reserved-request',at);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('reserved-grant','protected',envelope,'local-owner','reserved-grant','["COMMAND"]','CONSUMED',at,expiry);
  db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('original','local','project','protected','reserved-grant','QUEUED',at);
  db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('reserved-work','original','local','local','WAITING');
  db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('reserved-attempt','reserved-work','reserved-request','protected','DISPATCH_PENDING',0,at);
  db.prepare('INSERT INTO outbox(message_id,attempt_id,request_id,idempotency_key,message_type,payload_json,state,created_at) VALUES(?,?,?,?,?,?,?,?)').run('outbox:reserved-attempt','reserved-attempt','reserved-request','protected','start','{"attempt_id":"reserved-attempt"}','PENDING',at);
  db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run('reserved-attempt',Buffer.alloc(12),Buffer.from('opaque other receipt'),Buffer.alloc(16));
 };
 const states=()=>[['tasks','task_id','task'],['work_items','work_item_id','work'],['execution_attempts','attempt_id','attempt'],['outbox','message_id','outbox:attempt'],['resource_leases','lease_id','lease']].map(([table,key,id])=>db.prepare('SELECT state FROM '+table+' WHERE '+key+'=?').pluck().get(id));
 const deny=async()=>{
  const before=db.serialize(),confirm=vi.fn(async()=>true);
  const result=await new QueuedTaskCancellation(db,confirm,()=>at).cancel('task');
  expect.soft(result).toBe('NOT_CANCELLABLE');expect.soft(confirm).not.toHaveBeenCalled();expect.soft(db.serialize().equals(before)).toBe(true);
 };
 return{db,relink,reserve,reserveLease,states,deny};
}

test.each([false,true])('original Protected identity vetoes generic cancellation with receipt=%s before confirmation',async receipt=>{
 const f=fixture({protectedOriginal:true,receipt});try{await f.deny();expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);}finally{f.db.close();}
});
test.each([false,true])('legal Legacy reassociation cannot cancel the original Protected Attempt, confirm=%s',async choice=>{
 const f=fixture({protectedOriginal:true,receipt:true});try{
  f.relink();const before=f.db.serialize(),confirm=vi.fn(async()=>choice);
  const result=await new QueuedTaskCancellation(f.db,confirm,()=>at).cancel('task');
  expect.soft(result).toBe('NOT_CANCELLABLE');expect.soft(confirm).not.toHaveBeenCalled();expect.soft(f.db.serialize().equals(before)).toBe(true);
  expect.soft(f.states()).toEqual(['QUEUED','WAITING','DISPATCH_PENDING','PENDING','ACTIVE']);
  expect(f.db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(1);
 }finally{f.db.close();}
});
test.each(['grant','work','attempt']as const)('reserved original %s cannot pass Legacy queue cancellation',async kind=>{
 const f=fixture();try{f.reserve(kind);await f.deny();}finally{f.db.close();}
});
test.each([{agent:'foreign',fn:'foreign'},{agent:'local',fn:'foreign'}])('Agent and Function directory ownership rejects %j',async options=>{
 const f=fixture(options);try{await f.deny();}finally{f.db.close();}
});
test('missing authority registry refuses cancellation instead of inferring Legacy from plaintext',async()=>{
 const f=fixture();try{f.db.exec('ALTER TABLE proposal_authority_refs RENAME TO unavailable_registry');await f.deny();}finally{f.db.close();}
});
test('a new immutable reservation during confirmation vetoes every generic update',async()=>{
 const f=fixture();try{
  let afterExternal:Buffer|undefined;
  const confirm=vi.fn(async()=>{f.reserve('attempt');afterExternal=f.db.serialize();return true;});
  const result=await new QueuedTaskCancellation(f.db,confirm,()=>at).cancel('task');
  expect.soft(result).toBe('NOT_CANCELLABLE');expect(confirm).toHaveBeenCalledOnce();expect.soft(f.db.serialize().equals(afterExternal!)).toBe(true);
  expect.soft(f.states()).toEqual(['QUEUED','WAITING','DISPATCH_PENDING','PENDING','ACTIVE']);
 }finally{f.db.close();}
});
test('legitimate Legacy reassociation still cancels once and remains idempotent with a paused Agent',async()=>{
 const f=fixture();try{
  f.relink();f.db.exec("UPDATE agents SET availability='PAUSED' WHERE agent_id='local'");
  const confirm=vi.fn(async()=>true),service=new QueuedTaskCancellation(f.db,confirm,()=>at);
  expect(await service.cancel('task')).toBe('CANCELLED');expect(await service.cancel('task')).toBe('CANCELLED');
  expect(confirm).toHaveBeenCalledOnce();expect(f.states()).toEqual(['CANCELLED','CANCELLED','CANCELLED','CANCELLED','RELEASED']);
  expect(f.db.prepare('SELECT count(*) FROM execution_attempts').pluck().get()).toBe(1);
 }finally{f.db.close();}
});
test('an independent Protected Attempt and receipt reserving only the Lease ID veto cancellation before prompting',async()=>{
 const f=fixture();try{
  f.reserveLease();expect(f.db.pragma('foreign_key_check')).toEqual([]);await f.deny();
  expect(f.states()).toEqual(['QUEUED','WAITING','DISPATCH_PENDING','PENDING','ACTIVE']);
  expect(f.db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(1);
 }finally{f.db.close();}
});
test('a Protected Lease ID reservation added while confirming vetoes every update and preserves its separate receipt',async()=>{
 const f=fixture();try{
  let afterExternal:Buffer|undefined;
  const confirm=vi.fn(async()=>{f.reserveLease();afterExternal=f.db.serialize();return true;});
  expect.soft(await new QueuedTaskCancellation(f.db,confirm,()=>at).cancel('task')).toBe('NOT_CANCELLABLE');
  expect(confirm).toHaveBeenCalledOnce();expect.soft(f.db.serialize().equals(afterExternal!)).toBe(true);
  expect.soft(f.states()).toEqual(['QUEUED','WAITING','DISPATCH_PENDING','PENDING','ACTIVE']);
  expect(f.db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(1);
 }finally{f.db.close();}
});
test('an independent Protected receipt reserving a different Lease does not block valid Legacy withdrawal',async()=>{
 const f=fixture();try{
  f.reserveLease('unrelated');const receiptBefore=f.db.prepare('SELECT * FROM protected_start_receipts').get();
  expect(await new QueuedTaskCancellation(f.db,async()=>true,()=>at).cancel('task')).toBe('CANCELLED');
  expect(f.states()).toEqual(['CANCELLED','CANCELLED','CANCELLED','CANCELLED','RELEASED']);
  expect(f.db.prepare('SELECT * FROM protected_start_receipts').get()).toEqual(receiptBefore);
 }finally{f.db.close();}
});
