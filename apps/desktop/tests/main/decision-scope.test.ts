import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {expect,test,vi} from 'vitest';
import {createFoundationDatabase,SqliteDecisionRepository} from '@super-assistant/persistence';
import {createDecision} from '@super-assistant/domain';
import * as ports from '../../src/main/decision-ipc.js';
import {NativeDecisionResolution} from '../../src/main/native-decision-resolution.js';
import {validateRequest} from '../../src/main/ipc-schemas.js';

const stamp='2026-11-30T00:00:00.000Z';
const digest=(id:string)=>'sha256:'+createHash('sha256').update(id).digest('hex');
function fixture(){
 const db=createFoundationDatabase(':memory:');
 for(const id of ['local','foreign']){
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE',stamp,stamp,1);
  db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(id,id,id,'1','UNAVAILABLE','PAUSED',null,1);
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,stamp,stamp,1);
  db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(id,id,id,'1','ACTIVE');
 }
 const proposal=(id:string,scope='local')=>{
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,scope,scope,scope,scope,'Goal '+id,'[]','1','1','1','1','base','2027',stamp,digest(id));
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,digest(id),'local-owner',id,'[]','CONSUMED',stamp,'2027');
 };
 const decision=(id:string,task=id,scope='local',work=task)=>{
  db.prepare('INSERT INTO decisions(decision_id,workspace_id,project_id,task_id,work_item_id,question,level,fingerprint,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,scope,scope,task,work,'Question '+id,'L3','private-'+id,'OPEN',stamp);
 };
 const legacy=(id:string,scope='local')=>{
  proposal(id,scope);db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,scope,scope,id,id,'QUEUED',stamp);
  db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,id,scope,scope,'WAITING');
  db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,id,id,id,'WAITING_USER',1,stamp);decision(id,id,scope);
 };
 const protectedTask=(reserved?:'grant'|'work'|'attempt')=>{
  const id='protected';
  db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run(id,'local','local','private-key','a'.repeat(64),'LINKED',stamp,stamp);
  db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,'local','local','PROPOSAL',1,'private-key',Buffer.alloc(12),Buffer.from('opaque goal'),Buffer.alloc(16),stamp);
  db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run(id,'local','local','PROTECTED',1,stamp);
  db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run(id,'PROTECTED','local','local',id,'private-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
  db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,'local','local','local','local',digest(id),reserved==='grant'?'own':'pg','pt',reserved==='work'?'own':'pw',reserved==='attempt'?'own':'pa','pl','request',stamp);
  if(reserved)return; // Registry reservations may precede producer rows.
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('pg',id,digest(id),'local-owner',id,'[]','CONSUMED',stamp,'2027');
  db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('pt','local','local',id,'pg','QUEUED',stamp);
  db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('pw','pt','local','local','WAITING');
  db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('pa','pw','request',id,'WAITING_USER',1,stamp);
  db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('pl','project:local','pa',1,'ACTIVE',stamp);
  db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run('pa',Buffer.alloc(12),Buffer.from('opaque receipt'),Buffer.alloc(16));
  decision('pd','pt','local','pw');
 };
 // Before implementation, exercise the actual repository used by main.
 const reader=()=>{const Type=Reflect.get(ports,'LocalDecisionCatalog')??SqliteDecisionRepository;return new Type(db);};
 const refuses=(task='own')=>{const before=db.serialize();expect(()=>reader().listForTask(task)).toThrow('DECISION_UNAVAILABLE');expect(db.serialize().equals(before)).toBe(true);};
 return{db,legacy,proposal,decision,protectedTask,reader,refuses};
}

test('formal Decision port scopes get and list to the same local Task without leaking content',()=>{
 const f=fixture();try{f.legacy('own');f.legacy('outside','foreign');const before=f.db.serialize();
  expect(f.reader().get('own')).toMatchObject({decisionId:'own',taskId:'own',question:'Question own',status:'OPEN'});
  expect(f.reader().get('outside')).toBeNull();expect(f.reader().get('missing')).toBeNull();
  expect(()=>f.reader().listForTask('outside')).toThrow('DECISION_UNAVAILABLE');
  expect(f.reader().listForTask('own')).toHaveLength(1);expect(f.db.serialize().equals(before)).toBe(true);
  expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);
 }finally{f.db.close();}
});
test.each(['LOCKED','AMBIGUOUS','NO_LOCAL'])('Decision content refuses %s local authority',kind=>{
 const f=fixture();try{f.legacy('own');
  f.db.exec(kind==='LOCKED'?"UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'":kind==='AMBIGUOUS'?"UPDATE workspaces SET owner_id='local-owner' WHERE workspace_id='foreign'":"UPDATE workspaces SET owner_id='other' WHERE workspace_id='local'");
  if(kind==='NO_LOCAL')expect(f.reader().get('own')).toBeNull();else expect(()=>f.reader().get('own')).toThrow('DECISION_UNAVAILABLE');
  f.refuses();
 }finally{f.db.close();}
});
test('legitimate empty and historical Decision lists remain readable',()=>{
 const f=fixture();try{f.legacy('own');f.db.exec("DELETE FROM decisions;UPDATE projects SET status='ARCHIVED';UPDATE functions SET lifecycle='DEPRECATED'");
  expect(f.reader().listForTask('own')).toEqual([]);f.decision('history','own');expect(f.reader().get('history')?.question).toBe('Question history');
 }finally{f.db.close();}
});
test.each(['workspace','project','work','agent','function','root-function','registry'])('Decision content rejects mismatched %s before returning a partial list',kind=>{
 const f=fixture();try{f.legacy('own');f.legacy('other');f.decision('second','own');
  if(kind==='workspace')f.db.exec("UPDATE decisions SET workspace_id='foreign' WHERE decision_id='second'");
  if(kind==='project')f.db.exec("UPDATE decisions SET project_id='foreign' WHERE decision_id='second'");
  if(kind==='work')f.db.exec("UPDATE decisions SET work_item_id='other' WHERE decision_id='second'");
  if(kind==='agent')f.db.exec("UPDATE work_items SET agent_id='foreign',function_id='foreign' WHERE work_item_id='own'");
  if(kind==='function')f.db.exec("UPDATE work_items SET function_id='foreign' WHERE work_item_id='own'");
  if(kind==='root-function')f.db.exec("UPDATE functions SET agent_id='foreign' WHERE function_id='local'");
  if(kind==='registry')f.db.exec('ALTER TABLE proposal_authority_refs RENAME TO unavailable_registry');
  f.refuses();expect(()=>f.reader().get('second')).toThrow('DECISION_UNAVAILABLE');
 }finally{f.db.close();}
});
test.each(['question','level','status','identity'])('Decision rejects malformed %s rather than presenting provider text as a trusted question',kind=>{
 const f=fixture();try{f.legacy('own');
  if(kind==='question')f.db.prepare("UPDATE decisions SET question=?").run('Question\u202e hidden');
  if(kind==='level'||kind==='status'){
   const before=f.db.serialize();expect(()=>f.db.exec(kind==='level'?"UPDATE decisions SET level='L0'":"UPDATE decisions SET status='provider text'")).toThrow('CHECK constraint failed');
   expect(f.db.serialize().equals(before)).toBe(true);return;
  }
  if(kind==='identity')f.db.exec("UPDATE decisions SET decision_id='../bad'");
  f.refuses();
 }finally{f.db.close();}
});
test('Protected Decision content and native review reject a legal Legacy reassociation of the original Attempt',async()=>{
 const f=fixture();try{f.protectedTask();f.proposal('successor');f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor' WHERE task_id='pt'");
  const before=f.db.serialize(),seen:unknown[]=[];
  const service=new NativeDecisionResolution(f.db,new SqliteDecisionRepository(f.db),async context=>{seen.push(context);return null;});
  expect(await service.review('pd')).toBe('UNAVAILABLE');expect(seen).toEqual([]);
  f.refuses('pt');expect(()=>f.reader().get('pd')).toThrow('DECISION_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test('Protected question content is not available through direct formal IPC reads',()=>{
 const f=fixture();try{f.protectedTask();const before=f.db.serialize();f.refuses('pt');expect(()=>f.reader().get('pd')).toThrow('DECISION_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});
test.each(['../id','bad\nid','x'.repeat(129)])('Decision IPC rejects noncanonical identity %s',id=>{
 for(const [channel,key]of [['decision:get','decisionId'],['decision:list','taskId']] as const)expect(()=>validateRequest({channel,payload:{[key]:id}})).toThrow();
});
test('Decision IPC refuses renderer authority fields',()=>{
 for(const channel of ['decision:get','decision:list','decision:review'])for(const field of ['workspaceId','actorId','sql']){
  const key=channel==='decision:list'?'taskId':'decisionId';expect(()=>validateRequest({channel,payload:{[key]:'own',[field]:'foreign'}})).toThrow();
 }
});
test('legitimate Legacy reassociation and independent WorkItems retain readable Decisions',()=>{
 const f=fixture();try{
  f.legacy('own');f.proposal('successor');f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor' WHERE task_id='own'");
  f.db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('second','local','Second','1','UNAVAILABLE','PAUSED',null,1);
  f.db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('second','second','Second','1','ACTIVE');
  f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('second','own','second','second','WAITING');f.decision('second','own','local','second');
  const before=f.db.serialize();expect(f.reader().listForTask('own').map((d:{decisionId:string})=>d.decisionId)).toEqual(['own','second']);
  expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test('source and parent refusal occur before preparing any question query or native prompt',async()=>{
 const f=fixture();try{
  f.protectedTask();f.proposal('successor');f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor' WHERE task_id='pt'");
  const before=f.db.serialize(),spy=vi.spyOn(f.db,'prepare'),present=vi.fn(async()=>null);
  try{
   expect(()=>f.reader().get('pd')).toThrow('DECISION_UNAVAILABLE');f.refuses('pt');
   expect(await new NativeDecisionResolution(f.db,new SqliteDecisionRepository(f.db),present).review('pd')).toBe('UNAVAILABLE');
   expect(spy.mock.calls.map(([sql])=>sql).filter(sql=>/\bquestion\b/i.test(sql))).toEqual([]);expect(present).not.toHaveBeenCalled();
  }finally{spy.mockRestore();}
  expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test('the database itself rejects changing an already bound Protected WorkItem',()=>{
 const f=fixture();try{
  f.protectedTask();f.legacy('own');
  const before=f.db.serialize();expect(()=>f.db.exec("UPDATE work_items SET task_id='own' WHERE work_item_id='pw'")).toThrow('Protected work item identity is immutable');
  expect(f.db.serialize().equals(before)).toBe(true);expect(f.reader().get('own')?.question).toBe('Question own');
 }finally{f.db.close();}
});
test.each(['grant','work','attempt'] as const)('another immutable binding reserves the Legacy %s before Decision content loads',kind=>{
 const f=fixture();try{
  f.legacy('own');f.protectedTask(kind);const before=f.db.serialize();f.refuses();
  expect(()=>f.reader().get('own')).toThrow('DECISION_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test.each([['multiline','Background\nOptions'],['long','Q'.repeat(1200)],['joined-emoji','Question 👩‍💻']])('complete legitimate %s Question remains readable while native confirmation keeps its existing limit',async(_kind,question)=>{
 const f=fixture();try{
  f.legacy('own');const valid=createDecision({decisionId:'own',workspaceId:'local',projectId:'local',taskId:'own',workItemId:'own',question,level:'L3',createdAt:stamp});
  f.db.prepare("UPDATE decisions SET question=?,fingerprint=? WHERE decision_id='own'").run(valid.question,valid.fingerprint);
  const before=f.db.serialize();expect(f.reader().get('own')?.question).toBe(question);expect(f.reader().listForTask('own')[0]?.question).toBe(question);
  const present=vi.fn(async()=>null);expect(await new NativeDecisionResolution(f.db,new SqliteDecisionRepository(f.db),present).review('own')).toBe('UNAVAILABLE');
  expect(present).not.toHaveBeenCalled();expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
