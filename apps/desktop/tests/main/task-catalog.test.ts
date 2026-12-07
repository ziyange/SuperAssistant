import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { createFoundationDatabase, SqliteTaskProjectionQuery } from '@super-assistant/persistence';
import * as catalog from '../../src/main/task-ipc.js';
import { routeIpc } from '../../src/main/ipc-router.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';

const stamp='2026-11-30T00:00:00.000Z';
const digest=(id:string)=>'sha256:'+createHash('sha256').update(id).digest('hex');
function fixture() {
 const db=createFoundationDatabase(':memory:');
 for(const id of ['local','foreign']) {
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE',stamp,stamp,1);
  db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(id,id,id,'1','UNAVAILABLE','PAUSED',null,1);
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,stamp,stamp,1);
  db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(id,id,id,'1','ACTIVE');
 }
 const proposal=(id:string,scope='local',agent=scope,fn=scope)=> {
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,scope,scope,agent,fn,'目标 '+id+'\n第二行','[]','1','1','1','1','base','2027',stamp,digest(id));
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,digest(id),'local-owner',id,'[]','CONSUMED',stamp,'2027');
 };
 const legacy=(id:string,scope='local',state='UNKNOWN',withWork=true)=>{
  proposal(id,scope);
  db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,scope,scope,id,id,'QUEUED',stamp);
  if(withWork){db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,id,scope,scope,'WAITING');db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,id,id,id,state,1,stamp);}
 };
 const registerProtected=(id:string)=>{
  db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run(id,'local','local','private-key-'+id,'a'.repeat(64),'LINKED',stamp,stamp);
  db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,'local','local','PROPOSAL',1,'private-key-'+id,Buffer.alloc(12),Buffer.from('private ciphertext'),Buffer.alloc(16),stamp);
  db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run(id,'local','local','PROTECTED',1,stamp);
  db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run(id,'PROTECTED','local','local',id,'private-key-'+id,'PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
 };
 const protectedTask=(state='UNKNOWN',extra=false)=>{
  const id='protected';registerProtected(id);
  if(extra){proposal('historic');db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('pt','local','local','historic','historic','QUEUED',stamp);db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('extra','pt','local','local','WAITING');db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('extra','extra','extra','extra','UNKNOWN',1,stamp);}
  db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,'local','local','local','local',digest(id),'pg','pt','pw','pa','pl','private-request',stamp);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('pg',id,digest(id),'local-owner',id,'[]','CONSUMED',stamp,'2027');
  if(extra)db.exec("UPDATE tasks SET proposal_version_id='protected',authorization_grant_id='pg' WHERE task_id='pt'");else db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('pt','local','local',id,'pg','QUEUED',stamp);
  db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('pw','pt','local','local','WAITING');
  db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('pa','pw','private-request',id,state,1,stamp);
  db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('pl','project:local','pa',1,'ACTIVE',stamp);
  db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run('pa',Buffer.alloc(12),Buffer.from('opaque receipt'),Buffer.alloc(16));
 };
 // RED uses the actual previous main port so failures demonstrate the data leak,
 // rather than only asserting that a new constructor has not been exported.
 const reader=()=>{const Type=Reflect.get(catalog,'LocalTaskCatalog')??SqliteTaskProjectionQuery;return new Type(db);};
 const refuses=()=>{const before=db.serialize();expect(()=>reader().list()).toThrow('TASK_CATALOG_UNAVAILABLE');expect(db.serialize().equals(before)).toBe(true);};
 return {db,proposal,legacy,registerProtected,protectedTask,reader,refuses};
}

test('formal Task catalog scopes both list and get without changing the database',()=>{const f=fixture();try{f.legacy('own');f.legacy('foreign','foreign');const before=f.db.serialize();expect(f.reader().list().map((t:{taskId:string})=>t.taskId)).toEqual(['own']);expect(f.reader().get('foreign')).toBeNull();expect(f.reader().get('unknown')).toBeNull();expect(f.reader().get('own')).toMatchObject({goal:'目标 own第二行',state:'RUNNING / RECONCILING'});expect(f.db.serialize().equals(before)).toBe(true);expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);}finally{f.db.close();}});
test('no local Workspace yields an empty catalog without leaking foreign tasks',()=>{const f=fixture();try{f.legacy('foreign','foreign');f.db.exec("UPDATE workspaces SET owner_id='other' WHERE workspace_id='local'");expect(f.reader().list()).toEqual([]);expect(f.reader().get('foreign')).toBeNull();}finally{f.db.close();}});
test.each(['LOCKED','AMBIGUOUS'])('refuses %s local Workspace',kind=>{const f=fixture();try{f.legacy('own');f.db.exec(kind==='LOCKED'?"UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'":"UPDATE workspaces SET owner_id='local-owner' WHERE workspace_id='foreign'");f.refuses();}finally{f.db.close();}});
test.each(['PAUSED','ARCHIVED'])('retains historical %s Project and paused Agent metadata',state=>{const f=fixture();try{f.legacy('own');f.db.prepare("UPDATE projects SET status=? WHERE project_id='local'").run(state);expect(f.reader().list()).toHaveLength(1);}finally{f.db.close();}});
test.each(['project','agent','function','missing-work','root-function','registry'])('refuses invalid owned %s rather than silently omitting it',kind=>{const f=fixture();try{f.legacy('own','local','UNKNOWN',kind!=='missing-work');if(kind==='project')f.db.exec('ALTER TABLE projects RENAME TO unavailable_projects');if(kind==='agent')f.db.exec("UPDATE work_items SET agent_id='foreign',function_id='foreign' WHERE task_id='own'");if(kind==='function')f.db.exec("UPDATE work_items SET function_id='foreign' WHERE task_id='own'");if(kind==='root-function'){f.proposal('bad','local','foreign','foreign');f.db.exec("UPDATE tasks SET proposal_version_id='bad',authorization_grant_id='bad' WHERE task_id='own'");}if(kind==='registry')f.db.exec('ALTER TABLE proposal_authority_refs RENAME TO unavailable_registry');f.refuses();expect(()=>f.reader().get('own')).toThrow('TASK_CATALOG_UNAVAILABLE');}finally{f.db.close();}});
test('invalid foreign Task does not prevent an owned catalog',()=>{const f=fixture();try{f.legacy('own');f.legacy('foreign','foreign','UNKNOWN',false);expect(f.reader().list()).toHaveLength(1);}finally{f.db.close();}});
test.each(['UNKNOWN','RECONCILING','DISPATCH_PENDING','CANCELLED','SUCCEEDED'])('exposes original Protected %s only as read-only metadata',state=>{const f=fixture();try{f.legacy('own');f.protectedTask(state);const before=f.db.serialize();const result=f.reader().get('pt');expect(result).toMatchObject({taskId:'pt',goal:'受保护任务 pt（目标内容未读取）',protectedMetadataOnly:true,recordedAttemptState:state,state:state==='CANCELLED'?'RUNNING / RECONCILING':state==='SUCCEEDED'?'ACCEPTANCE_PENDING':state==='DISPATCH_PENDING'?'QUEUED':'RUNNING / RECONCILING'});expect(f.reader().list()).toContainEqual({...result,activitiesLoaded:false});const text=JSON.stringify(result);for(const secret of ['private-key','private ciphertext','private-request','opaque receipt'])expect(text).not.toContain(secret);expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test('Protected success and acceptance records do not authenticate completion',()=>{const f=fixture();try{f.protectedTask('SUCCEEDED');f.db.exec("UPDATE tasks SET state='COMPLETED'; UPDATE work_items SET state='ACCEPTED'");f.db.prepare('INSERT INTO artifact_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('artifact','logical','pt','pw','pa','local','base','pg','result','text/plain',1,digest('artifact'),'private://artifact',stamp);f.db.prepare('INSERT INTO acceptance_evidence VALUES(?,?,?,?,?,?,?,?)').run('proof','pt','pw','pa','artifact','reviewer','ACCEPTED',stamp);expect(f.reader().get('pt')?.state).toBe('ACCEPTANCE_PENDING');}finally{f.db.close();}});
test('original Protected binding vetoes a legal Legacy relink before any catalog is returned',()=>{const f=fixture();try{f.protectedTask();f.proposal('successor');f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor' WHERE task_id='pt'");f.refuses();expect(()=>f.reader().get('pt')).toThrow('TASK_CATALOG_UNAVAILABLE');}finally{f.db.close();}});
test('Protected catalog refuses additional historical producer identities',()=>{const f=fixture();try{f.protectedTask('UNKNOWN',true);f.refuses();}finally{f.db.close();}});
test.each(['grant','work','attempt'])('another immutable Protected binding reserves the original %s',kind=>{const f=fixture();try{f.legacy('own');f.registerProtected('reserved');f.db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('reserved','local','local','local','local',digest('reserved'),kind==='grant'?'own':'reserved-grant','absent',kind==='work'?'own':'reserved-work',kind==='attempt'?'own':'reserved-attempt','reserved-lease','reserved-request',stamp);f.refuses();}finally{f.db.close();}});
test('Task catalog validates canonical IPC identity and rejects renderer scope',()=>{for(const taskId of ['../own','bad\nidentity','bad space','x'.repeat(129)])expect(()=>validateRequest({channel:'task:get',payload:{taskId}})).toThrow();for(const scope of [{workspaceId:'foreign'},{actorId:'other'},{sql:'SELECT 1'}]){expect(()=>validateRequest({channel:'task:get',payload:{taskId:'own',...scope}})).toThrow();expect(()=>validateRequest({channel:'task:list',payload:scope})).toThrow();}});

test('formal task router retains safe Protected fields and masks foreign identities',async()=>{const f=fixture();try{f.legacy('foreign','foreign');f.protectedTask('CANCELLED');const onboarding={get:async()=>({completed:false}),set:async()=>({completed:false})};await expect(routeIpc({channel:'task:get',payload:{taskId:'foreign'}},onboarding,undefined,f.reader())).rejects.toThrow('TASK_NOT_FOUND');const result=await routeIpc({channel:'task:list',payload:{}},onboarding,undefined,f.reader());expect(result).toMatchObject({tasks:[{taskId:'pt',protectedMetadataOnly:true,recordedAttemptState:'CANCELLED',state:'RUNNING / RECONCILING'}]});}finally{f.db.close();}});
test('Legacy multi-item scope retains same-time ambiguity without demanding a single producer',()=>{const f=fixture();try{f.legacy('own','local','SUCCEEDED');f.db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('second','local','Second','1','UNAVAILABLE','PAUSED',null,1);f.db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('second','second','Second','1','ACTIVE');expect(f.reader().get('own')?.state).toBe('ACCEPTANCE_PENDING');f.db.exec("INSERT INTO execution_attempts VALUES('tie','own','tie','tie','SUCCEEDED',1,'2026-11-30T00:00:00.000Z')");expect(f.reader().get('own')?.state).toBe('RUNNING / RECONCILING');f.db.exec("DELETE FROM execution_attempts WHERE attempt_id='tie'");f.db.exec("INSERT INTO work_items VALUES('second','own','second','second','WAITING'); INSERT INTO execution_attempts VALUES('second','second','second','second','UNKNOWN',1,'2026-11-30')");expect(f.reader().get('own')?.state).toBe('RUNNING / RECONCILING');expect(f.reader().list()[0]?.state).toBe('RUNNING / RECONCILING');}finally{f.db.close();}});
test('catalog display strips invisible controls while keeping multilingual objectives',()=>{const f=fixture();try{f.legacy('own');f.db.prepare("UPDATE projects SET name=? WHERE project_id='local'").run('项目\u202e Élodie\u0085 العربية');const value=f.reader().get('own');expect(value?.projectName).toBe('项目 Élodie العربية');expect(value?.goal).toBe('目标 own第二行');}finally{f.db.close();}});
test('scoped query preserves nullable Protected objective without opening protected storage',()=>{const f=fixture();try{f.legacy('foreign','foreign');f.protectedTask();const query=new SqliteTaskProjectionQuery(f.db);expect(query.list().map(t=>t.taskId)).toEqual(['foreign']);expect(query.readScoped('local')).toMatchObject([{taskId:'pt',goal:'',state:'RUNNING / RECONCILING'}]);}finally{f.db.close();}});

test.each(['Legacy','Protected'])('rejects %s arbitrary provider text masquerading as an Attempt state',kind=>{const f=fixture();try{if(kind==='Legacy')f.legacy('own','local','private note\u202e');else f.protectedTask('private note\u202e');f.refuses();expect(()=>f.reader().get(kind==='Legacy'?'own':'pt')).toThrow('TASK_CATALOG_UNAVAILABLE');}finally{f.db.close();}});
test('rejects a registered Legacy Attempt whose primary identity is NULL',()=>{const f=fixture();try{f.legacy('own','local','SUCCEEDED');f.db.exec("UPDATE execution_attempts SET attempt_id=NULL WHERE work_item_id='own'");f.refuses();expect(()=>f.reader().get('own')).toThrow('TASK_CATALOG_UNAVAILABLE');}finally{f.db.close();}});
test('a legitimate Legacy WorkItem with no Attempt remains queued',()=>{const f=fixture();try{f.legacy('own');f.db.exec("DELETE FROM execution_attempts WHERE attempt_id='own'");expect(f.reader().get('own')?.state).toBe('QUEUED');}finally{f.db.close();}});
test.each(['WAITING_USER','WAITING_INPUT'])('retains the legitimate persisted waiting state %s',state=>{const f=fixture();try{f.protectedTask(state);expect(f.reader().get('pt')).toMatchObject({state:'RUNNING',recordedAttemptState:state});}finally{f.db.close();}});

test('paged catalog exposes every owned Task with an explicit total and stable cursor',()=>{
 const f=fixture();try{
  f.db.transaction(()=>{for(let n=0;n<205;n++)f.legacy('t'+String(n).padStart(3,'0'));f.legacy('foreign','foreign');})();
  const before=f.db.serialize(),reader=f.reader(),pages=[];let after:string|undefined;
  do {const page=reader.page(after);pages.push(page);expect(page.total).toBe(205);expect(page.tasks.length).toBeLessThanOrEqual(100);expect(page.tasks.every(t=>t.activitiesLoaded===false)).toBe(true);after=page.nextTaskId;}while(after);
  expect(pages.map(p=>p.tasks.length)).toEqual([100,100,5]);
  expect(pages.flatMap(p=>p.tasks.map((t:{taskId:string})=>t.taskId))).toEqual(Array.from({length:205},(_,n)=>'t'+String(n).padStart(3,'0')));
  expect(reader.list()).toEqual(pages[0]?.tasks);expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test('catalog page does not read activity storage; explicit detail keeps its read failure',()=>{
 const f=fixture();try{f.legacy('own');f.db.exec('ALTER TABLE activity_history RENAME TO unavailable_activity');const before=f.db.serialize();expect(f.reader().page().tasks).toMatchObject([{taskId:'own',activity:[],activitiesLoaded:false}]);expect(()=>f.reader().get('own')).toThrow('TASK_CATALOG_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});
test('a conflicting identity in an unseen page refuses the entire catalog',()=>{
 const f=fixture();try{f.db.transaction(()=>{for(let n=0;n<101;n++)f.legacy('t'+String(n).padStart(3,'0'));})();f.db.exec("UPDATE work_items SET function_id='foreign' WHERE work_item_id='t100'");const before=f.db.serialize();expect(()=>f.reader().page()).toThrow('TASK_CATALOG_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});
test.each(['unknown','foreign'])('catalog rejects %s cursor without exposing another scope',cursor=>{
 const f=fixture();try{f.legacy('own');f.legacy('foreign','foreign');const before=f.db.serialize();expect(()=>f.reader().page(cursor)).toThrow('TASK_CATALOG_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});
test('cursor IPC accepts only a canonical Task anchor and no caller-controlled page size',()=>{
 expect(validateRequest({channel:'task:list',payload:{afterTaskId:'own'}})).toEqual({channel:'task:list',payload:{afterTaskId:'own'}});
 for(const payload of [{afterTaskId:'../own'},{afterTaskId:''},{afterTaskId:'own',limit:1000},{afterTaskId:'own',workspaceId:'foreign'}])expect(()=>validateRequest({channel:'task:list',payload})).toThrow();
});
test('a cursor removed since the previous page is refused without changing remaining Tasks',()=>{
 const f=fixture();try{
  f.db.transaction(()=>{for(let n=0;n<101;n++)f.legacy('t'+String(n).padStart(3,'0'));})();
  const cursor=f.reader().page().nextTaskId;expect(cursor).toBe('t099');
  f.db.exec("DELETE FROM execution_attempts WHERE attempt_id='t099';DELETE FROM work_items WHERE work_item_id='t099';DELETE FROM tasks WHERE task_id='t099'");
  const before=f.db.serialize();expect(()=>f.reader().page(cursor)).toThrow('TASK_CATALOG_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test('first page discovers valid Legacy Decision Task identities from all pages, excluding Protected and foreign Tasks',()=>{
 const f=fixture();try{
  f.db.transaction(()=>{for(let n=0;n<101;n++)f.legacy('t'+String(n).padStart(3,'0'));f.legacy('foreign','foreign');f.protectedTask();})();
  const insert=f.db.prepare('INSERT INTO decisions(decision_id,workspace_id,project_id,task_id,work_item_id,question,level,fingerprint,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
  insert.run('last','local','local','t100','t100','Question','L3','last','OPEN',stamp);insert.run('private','local','local','pt','pw','Protected question','L3','private','OPEN',stamp);insert.run('outside','foreign','foreign','foreign','foreign','Foreign question','L3','outside','OPEN',stamp);
  const before=f.db.serialize(),page=f.reader().page();expect(page.decisionTaskIds).toEqual(['t100']);expect(page.tasks.map((t:{taskId:string})=>t.taskId)).not.toContain('t100');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test.each(['workspace','project','work-item','orphan'])('invalid local Decision discovery %s refuses the page without reading question content',kind=>{
 const f=fixture();try{
  f.legacy('own');f.legacy('other');
  f.db.prepare('INSERT INTO decisions(decision_id,workspace_id,project_id,task_id,work_item_id,question,level,fingerprint,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run('bad',kind==='workspace'?'foreign':'local',kind==='project'?'foreign':'local',kind==='orphan'?'missing':'own',kind==='work-item'?'other':'own','private question','L3','bad','OPEN',stamp);
  const before=f.db.serialize();expect(()=>f.reader().page()).toThrow('TASK_CATALOG_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});

test('catalog transfers full-directory authority and metadata together before paging',()=>{
 const f=fixture();f.legacy('own');f.legacy('foreign','foreign');f.protectedTask();
 const before=f.db.serialize(),spy=vi.spyOn(f.db,'prepare');
 try {
  const page=f.reader().page();
  expect(page.total).toBe(2);expect(page.tasks).toHaveLength(2);
  const scans=spy.mock.calls.map(args=>String(args[0])).filter(sql=>sql.includes('AS valid')||sql.includes('AS identity_flags'));
  expect(scans).toHaveLength(1);
  expect(scans[0]).toContain('AS valid');expect(scans[0]).toContain('AS identity_flags');
  expect(scans[0]).not.toMatch(/\b(LIMIT|OFFSET)\b/i);
  expect(page.tasks.some((task:{protectedMetadataOnly?:boolean})=>task.protectedMetadataOnly)).toBe(true);
  expect(f.db.serialize().equals(before)).toBe(true);
  expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);
  expect(f.db.pragma('foreign_key_check')).toEqual([]);
 } finally {spy.mockRestore();f.db.close();}
});
