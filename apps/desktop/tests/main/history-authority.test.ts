import {Buffer} from 'node:buffer';
import * as directoryModule from '../../src/main/local-workspace.js';
import {deepStrictEqual} from 'node:assert';
import {expect,test,vi} from 'vitest';
import {createFoundationDatabase} from '@super-assistant/persistence';
import {createProposalVersion} from '@super-assistant/domain';
import {LocalTaskHistory} from '../../src/main/history-ipc.js';
import {LocalTaskCatalog} from '../../src/main/task-ipc.js';
import type Database from 'better-sqlite3';
import {readLocalTaskAuthorities,requireLocalTaskAuthority,validateLocalTaskMetadata} from '../../src/main/local-workspace.js';

const at='2026-12-01T00:00:00.000Z',expiry='2027-01-01T00:00:00.000Z',digest='sha256:'+'a'.repeat(64);
function fixture(protectedOriginal=false,history=true){
 const db=createFoundationDatabase(':memory:');
 for(const scope of ['local','foreign']){
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(scope,scope==='local'?'local-owner':'other',scope,'ACTIVE',at,at,1);
  db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(scope,scope,scope,'1','UNAVAILABLE','PAUSED',null,1);
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(scope,scope,scope,'E:/'+scope,'e:/'+scope,'ACTIVE',scope,1,at,at,1);
  db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(scope,scope,scope,'1','ACTIVE');
 }
 const legacy=(id:string,scope='local')=>{
  const p=createProposalVersion({proposalVersionId:id,workspaceId:scope,projectId:scope,agentId:scope,functionId:scope,objective:'History '+id,actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expiry,createdAt:at});
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id+'-grant',id,p.digest,'local-owner',id,'["COMMAND"]','CONSUMED',at,expiry);
 };
 const register=()=>{
  db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected','local','local','fake-key','a'.repeat(64),'LINKED',at,at);
  db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fake-key',Buffer.alloc(12),Buffer.from('opaque goal'),Buffer.alloc(16),at);
  db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,at);
  db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fake-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
 };
 if(protectedOriginal){
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',digest,'protected-grant','task','work','attempt','lease','request',at);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('protected-grant','protected',digest,'local-owner','protected','["COMMAND"]','CONSUMED',at,expiry);
 }else legacy('legacy');
 const original=protectedOriginal?'protected':'legacy';
 db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task','local','local',original,original+'-grant','QUEUED',at);
 db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task','local','local','WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request',original,'UNKNOWN',1,at);
 db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:local','attempt',1,'ACTIVE',at);
 if(protectedOriginal)db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run('attempt',Buffer.alloc(12),Buffer.from('opaque receipt'),Buffer.alloc(16));
 legacy('foreign-proposal','foreign');
 db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('foreign-task','foreign','foreign','foreign-proposal','foreign-proposal-grant','QUEUED',at);
 db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('foreign-work','foreign-task','foreign','foreign','WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('foreign-attempt','foreign-work','foreign-request','foreign-proposal','UNKNOWN',1,at);
 if(history){
  db.prepare('INSERT INTO activity_history VALUES(?,?,?,?,?,?,?,?)').run('activity','local','local','task','attempt',1,'EXECUTION_STARTED',at);
  db.prepare('INSERT INTO human_history VALUES(?,?,?,?,?,?,?,?,?)').run('human','local','local','task',null,'local-owner','PROPOSAL_CONFIRMED',original,at);
 }
 const reader=new LocalTaskHistory(db);
 const deny=(id='task')=>{
  const before=db.serialize();
  const spy=vi.spyOn(db,'prepare');
  try{
   expect.soft(()=>reader.read(id)).toThrow('TASK_HISTORY_UNAVAILABLE');
   expect.soft(spy.mock.calls.some(args=>/\bFROM (activity_history|human_history)\b/i.test(String(args[0])))).toBe(false);
   expect.soft(()=>new LocalTaskCatalog(db).get(id)).toThrow('TASK_CATALOG_UNAVAILABLE');
  }finally{spy.mockRestore();}
  deepStrictEqual(db.serialize(),before,'Refused history must leave every database byte unchanged');
  expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
 };
 const reserve=(kind:'grant'|'work'|'attempt')=>{
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',digest,kind==='grant'?'legacy-grant':'reserved-grant','original',kind==='work'?'work':'reserved-work',kind==='attempt'?'attempt':'reserved-attempt','reserved-lease','reserved-request',at);
 };
 return{db,reader,legacy,reserve,deny};
}

test('shared production metadata query uses persistent covering indexes without read-time DDL',()=>{
 const f=fixture(),before=f.db.serialize(),prepare=vi.spyOn(f.db,'prepare'),exec=vi.spyOn(f.db,'exec');
 try{
  expect(new LocalTaskCatalog(f.db).page().total).toBe(1);
  const queries=prepare.mock.calls.map(args=>String(args[0])).filter(value=>value.includes('AS valid')&&value.includes('AS identity_flags'));
  expect(queries).toHaveLength(1);const sql=queries[0];
  expect(sql).toBeTruthy();
  expect(sql).toContain('t.workspace_id=$workspace');expect(sql).not.toContain('$taskId');expect(sql).not.toMatch(/\b(LIMIT|OFFSET)\b/i);
  expect(f.reader.read('task').activity).toHaveLength(1);
  const plan=f.db.prepare('EXPLAIN QUERY PLAN '+sql).all({workspace:'local'}) as {detail:string}[];
  const details=plan.map(row=>row.detail).join('\n');
  expect(details).toContain('COVERING INDEX work_items_task_identity');
  expect(details).toContain('COVERING INDEX execution_attempts_work_identity');
  expect(details).not.toContain('AUTOMATIC');
  expect(prepare.mock.calls.some(args=>/\b(CREATE|ALTER|DROP)\b/.test(String(args[0])))).toBe(false);
  expect(exec).not.toHaveBeenCalled();
  deepStrictEqual(f.db.serialize(),before);
 }finally{prepare.mockRestore();exec.mockRestore();f.db.close();}
});
test.each([false,true])('original source history remains readable and zero-write, Protected=%s',protectedOriginal=>{
 const f=fixture(protectedOriginal);try{
  const before=f.db.serialize(),result=f.reader.read('task');
  expect(result.activity).toEqual([{activityId:'activity',attemptId:'attempt',sequence:1,eventType:'Execution started',occurredAt:at}]);
  expect(result.human).toEqual([{historyId:'human',actorId:'local-owner',action:'PROPOSAL_CONFIRMED',occurredAt:at}]);
  expect(new LocalTaskCatalog(f.db).get('task')?.taskId).toBe('task');expect(JSON.stringify(result)).not.toMatch(/opaque|fake-key/);
  deepStrictEqual(f.db.serialize(),before,'History must be read-only');
 }finally{f.db.close();}
});
test.each([false,true])('qualified empty history stays empty, Protected=%s',protectedOriginal=>{
 const f=fixture(protectedOriginal,false);try{const before=f.db.serialize();expect(f.reader.read('task')).toEqual({activity:[],human:[],truncated:false});deepStrictEqual(f.db.serialize(),before);}finally{f.db.close();}
});
test.each(['PAUSED','ARCHIVED'])('legitimate %s Project and deprecated Function history remains inspectable',status=>{
 const f=fixture();try{f.db.prepare("UPDATE projects SET status=? WHERE project_id='local'").run(status);f.db.exec("UPDATE functions SET lifecycle='DEPRECATED' WHERE function_id='local'");expect(f.reader.read('task').activity).toHaveLength(1);}finally{f.db.close();}
});
test.each(['foreign-task','missing'])('refuses non-owned history %s',id=>{
 const f=fixture();try{const before=f.db.serialize();expect(()=>f.reader.read(id)).toThrow('TASK_HISTORY_UNAVAILABLE');deepStrictEqual(f.db.serialize(),before);}finally{f.db.close();}
});
test.each(['locked','ambiguous','no-local'])('history refuses %s local authority',mode=>{
 const f=fixture();try{
  f.db.exec(mode==='locked'?"UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'":mode==='ambiguous'?"UPDATE workspaces SET owner_id='local-owner'":"UPDATE workspaces SET owner_id='other' WHERE workspace_id='local'");
  const before=f.db.serialize();expect(()=>f.reader.read('task')).toThrow('TASK_HISTORY_UNAVAILABLE');deepStrictEqual(f.db.serialize(),before);
 }finally{f.db.close();}
});
test.each(['proposal_authority_refs','protected_proposal_bindings'])('unavailable %s refuses before history SQL',table=>{
 const f=fixture();try{f.db.exec('ALTER TABLE '+table+' RENAME TO unavailable_registry');f.deny();}finally{f.db.close();}
});
test.each(['agent-workspace','function-agent','work-function','root-function'])('history and catalog reject %s directory substitution',mode=>{
 const f=fixture();try{
  if(mode==='agent-workspace')f.db.exec("UPDATE agents SET workspace_id='foreign' WHERE agent_id='local'");
  if(mode==='function-agent')f.db.exec("UPDATE functions SET agent_id='foreign' WHERE function_id='local'");
  if(mode==='work-function')f.db.exec("UPDATE work_items SET function_id='foreign' WHERE work_item_id='work'");
  if(mode==='root-function')f.db.exec("INSERT INTO functions VALUES('extra','local','Extra','1','ACTIVE');UPDATE work_items SET function_id='extra' WHERE work_item_id='work';UPDATE functions SET agent_id='foreign' WHERE function_id='local'");
  f.deny();
 }finally{f.db.close();}
});
test('legal Legacy reassociation cannot expose the original Protected history or alter its receipt and Lease',()=>{
 const f=fixture(true);try{f.legacy('successor');f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor-grant' WHERE task_id='task'");f.deny();expect(f.db.prepare('SELECT state FROM resource_leases').pluck().get()).toBe('ACTIVE');expect(f.db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(1);}finally{f.db.close();}
});
test.each(['grant','work','attempt'] as const)('Protected %s reservation vetoes direct Legacy history',kind=>{
 const f=fixture();try{f.reserve(kind);f.deny();}finally{f.db.close();}
});
test.each(['work','attempt'])('database immutability rejects an extra Protected %s without disabling constraints',kind=>{
 const f=fixture(true);try{
  const before=f.db.serialize();
  if(kind==='work')expect(()=>f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('extra','task','local','local','WAITING')).toThrow('Protected work item binding mismatch');
  else expect(()=>f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('extra','work','extra-request','extra-key','UNKNOWN',1,at)).toThrow('Protected Attempt binding mismatch');
  deepStrictEqual(f.db.serialize(),before,'Rejected producer insertion must leave the original database unchanged');
  expect(f.reader.read('task').activity).toHaveLength(1);
  expect(new LocalTaskCatalog(f.db).get('task')?.taskId).toBe('task');
 }finally{f.db.close();}
});
test('history query faults are sanitized and zero-write',()=>{
 const f=fixture();try{f.db.exec('ALTER TABLE activity_history RENAME TO unavailable_history');const before=f.db.serialize();expect(()=>f.reader.read('task')).toThrow('TASK_HISTORY_UNAVAILABLE');deepStrictEqual(f.db.serialize(),before);}finally{f.db.close();}
});

// Frozen pre-round-3 SQL and JavaScript rules: differential oracle only.
function compareWithOriginal(f:ReturnType<typeof fixture>,accepted:boolean,
 authorities=readLocalTaskAuthorities(f.db,'local','DIFFERENTIAL_UNAVAILABLE'),workspace='local',taskId?:string){
 const before=f.db.serialize();
 const read=(reader:typeof originalMetadata)=>{
  try{return{accepted:true,states:Array.from(reader(f.db,workspace,authorities,'DIFFERENTIAL_UNAVAILABLE',taskId)).sort()};}
  catch{return{accepted:false};}
 };
 const original=read(originalMetadata),current=read(validateLocalTaskMetadata);
 expect(original.accepted).toBe(accepted);
 deepStrictEqual(current,original,'Compact metadata must preserve the original qualification and Protected states');
 deepStrictEqual(f.db.serialize(),before,'Both qualification paths must leave every database byte unchanged');
 expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);expect(f.db.pragma('foreign_key_check')).toEqual([]);
}

test.each([false,true])('differential original source and exact Protected state, Protected=%s',protectedOriginal=>{
 const f=fixture(protectedOriginal);try{
  compareWithOriginal(f,true);
  compareWithOriginal(f,true,undefined,'local','task');
 }finally{f.db.close();}
});

test.each([
 ...['CREATED','DISPATCH_PENDING','DISPATCHED','RUNNING','CANCELLING','CANCELLED','SUCCEEDED','FAILED','UNKNOWN','RECONCILING','NOT_STARTED','WAITING_USER','WAITING_INPUT'].map(state=>({name:state,state,accepted:true})),
 {name:'blank',state:'',accepted:false},{name:'lowercase',state:'running',accepted:false},
 {name:'space',state:'RUNNING ',accepted:false},{name:'unknown',state:'UNRECOGNIZED',accepted:false},
 {name:'number',state:1,accepted:false},{name:'NUL suffix',state:'RUNNING\u0000suffix',accepted:false},
 {name:'blob valid UTF8',state:Buffer.from('RUNNING'),accepted:true},
 {name:'blob unknown UTF8',state:Buffer.from('unrecognized'),accepted:false}
])('differential Attempt state $name',({state,accepted})=>{
 const f=fixture();try{f.db.prepare("UPDATE execution_attempts SET state=? WHERE attempt_id='attempt'").run(state);compareWithOriginal(f,accepted);}finally{f.db.close();}
});

test.each([
 {name:'empty',id:'',accepted:false},{name:'whitespace',id:' ',accepted:true},
 {name:'NUL text',id:'\u0000attempt',accepted:true},{name:'numeric affinity',id:123,accepted:true},
 {name:'NULL primary key',id:null,accepted:false},{name:'blob',id:Buffer.from('blob-attempt'),accepted:false}
])('differential additional Attempt ID $name',({id,accepted})=>{
 const f=fixture();try{
  f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,'work','extra-request','extra-attempt-key','CREATED',0,at);
  compareWithOriginal(f,accepted);
 }finally{f.db.close();}
});

test.each([
 {name:'empty',id:'',accepted:false},{name:'text',id:'additional-work',accepted:true},
 {name:'NUL text',id:'\u0000work',accepted:true},{name:'numeric affinity',id:123,accepted:true},
 {name:'NULL primary key',id:null,accepted:false},{name:'empty blob',id:Buffer.alloc(0),accepted:true},
 {name:'blob',id:Buffer.from('additional-work'),accepted:true}
])('differential additional WorkItem ID $name',({id,accepted})=>{
 const f=fixture();try{
  f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,'task','local','local','WAITING');compareWithOriginal(f,accepted);
 }finally{f.db.close();}
});

test.each(['agent-workspace','function-agent','work-function','root-function'])('differential directory mismatch %s',mode=>{
 const f=fixture();try{
  if(mode==='agent-workspace')f.db.exec("UPDATE agents SET workspace_id='foreign' WHERE agent_id='local'");
  if(mode==='function-agent')f.db.exec("UPDATE functions SET agent_id='foreign' WHERE function_id='local'");
  if(mode==='work-function')f.db.exec("UPDATE work_items SET function_id='foreign' WHERE work_item_id='work'");
  if(mode==='root-function')f.db.exec("INSERT INTO functions VALUES('extra','local','Extra','1','ACTIVE');UPDATE work_items SET function_id='extra' WHERE work_item_id='work';UPDATE functions SET agent_id='foreign' WHERE function_id='local'");
  compareWithOriginal(f,false);
 }finally{f.db.close();}
});

test.each([false,true])('differential missing or substituted authority Map, Protected=%s',protectedOriginal=>{
 const f=fixture(protectedOriginal);try{
  const source=readLocalTaskAuthorities(f.db,'local','DIFFERENTIAL_UNAVAILABLE'),original=source.get('task')!;
  compareWithOriginal(f,false,new Map());
  compareWithOriginal(f,false,new Map([['task',{...original,source_kind:protectedOriginal?'LEGACY':'PROTECTED'}]]));
  if(protectedOriginal){
   compareWithOriginal(f,false,new Map([['task',{...original,protected_work:'substituted-work'}]]));
   compareWithOriginal(f,false,new Map([['task',{...original,protected_attempt:'substituted-attempt'}]]));
  }
  const extra=new Map(source);extra.set('unrelated',{...original,task_id:'unrelated'});compareWithOriginal(f,true,extra);
 }finally{f.db.close();}
});

test.each(['bad space','x'.repeat(129),'中文','\u0000task'])('differential invalid Task ID %j is scanned outside the first page',id=>{
 const f=fixture();try{
  f.legacy('additional');
  f.db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,'local','local','additional','additional-grant','QUEUED',at);
  f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('additional-work',id,'local','local','WAITING');
  compareWithOriginal(f,false);compareWithOriginal(f,true,undefined,'local','task');
 }finally{f.db.close();}
});

test.each([
 {workspace:'LOCAL',accepted:true},{workspace:'missing',accepted:true},{workspace:'foreign',accepted:false},
 {workspace:Buffer.from('local') as unknown as string,accepted:true}
])('differential Workspace filter %j',({workspace,accepted})=>{
 const f=fixture();try{compareWithOriginal(f,accepted,undefined,workspace);}finally{f.db.close();}
});

test.each([
 ['source_kind',"'protected'",false],['source_kind','NULL',false],['source_kind',"CAST('PROTECTED' AS BLOB)",false],
 ['workspace_id',"'foreign'",false],['workspace_id','NULL',false],['workspace_id',"CAST('local' AS BLOB)",false],
 ['project_id',"'foreign'",false],['project_id','NULL',false],['project_id',"CAST('local' AS BLOB)",false],
 ['content_kind',"'proposal'",false],['content_kind','NULL',false],['content_kind',"CAST('PROPOSAL' AS BLOB)",false],
 ['binding_version','1',true],['binding_version','1.0',true],['binding_version',"'1'",false],
 ['binding_version','2',false],['binding_version','NULL',false],['binding_version',"CAST('1' AS BLOB)",false],
 ['digest_profile',"'sai_proposal_sha256_v1'",false],['digest_profile','NULL',false],
 ['digest_profile',"CAST('SAI_PROPOSAL_SHA256_V1' AS BLOB)",false]
 ] as const)('differential malformed binding projection %s=%s', (column,expression,accepted)=>{
 const f=fixture(true);try{
  const authorities=readLocalTaskAuthorities(f.db,'local','DIFFERENTIAL_UNAVAILABLE');
  // A schema-fault view simulates wrong SQLite value types without changing
  // immutable rows or disabling their foreign keys and triggers.
  f.db.exec('ALTER TABLE protected_proposal_bindings RENAME TO original_protected_bindings');
  const columns=f.db.pragma('table_info(original_protected_bindings)') as {name:string}[];
  const select=columns.map(row=>row.name===column?expression+' AS '+column:row.name).join(',');
  f.db.exec('CREATE VIEW protected_proposal_bindings AS SELECT '+select+' FROM original_protected_bindings');
  compareWithOriginal(f,accepted,authorities);
 }finally{f.db.close();}
});

test.each(['proposal_authority_refs','protected_proposal_bindings','functions','agents'])('differential unavailable metadata relation %s',table=>{
 const f=fixture();try{
  const authorities=readLocalTaskAuthorities(f.db,'local','DIFFERENTIAL_UNAVAILABLE');
  f.db.exec('ALTER TABLE '+table+' RENAME TO unavailable_metadata_relation');compareWithOriginal(f,false,authorities);
 }finally{f.db.close();}
});

test.each(['producer','project','workspace'])('differential paired binary %s values cannot satisfy JS strict identity',kind=>{
 const f=fixture(true);try{
  const authorities=readLocalTaskAuthorities(f.db,'local','DIFFERENTIAL_UNAVAILABLE');
  const faultView=(table:string,values:Record<string,string>)=>{
   const original='original_'+table;
   f.db.exec('ALTER TABLE '+table+' RENAME TO '+original);
   const columns=f.db.pragma('table_info('+original+')') as {name:string}[];
   f.db.exec('CREATE VIEW '+table+' AS SELECT '+columns.map(row=>(values[row.name]??row.name)+' AS '+row.name).join(',')+' FROM '+original);
  };
  if(kind==='producer'){
   faultView('work_items',{agent_id:"CAST('local' AS BLOB)"});
   faultView('agents',{agent_id:"CAST('local' AS BLOB)"});
   faultView('functions',{agent_id:"CAST('local' AS BLOB)"});
  }else if(kind==='project'){
   faultView('tasks',{project_id:"CAST('local' AS BLOB)"});
   faultView('protected_proposal_bindings',{project_id:"CAST('local' AS BLOB)"});
  }else{
   faultView('tasks',{workspace_id:"CAST('local' AS BLOB)"});
   faultView('agents',{workspace_id:"CAST('local' AS BLOB)"});
   faultView('protected_proposal_bindings',{workspace_id:"CAST('local' AS BLOB)"});
  }
  compareWithOriginal(f,false,authorities,kind==='workspace'?Buffer.from('local') as unknown as string:'local');
 }finally{f.db.close();}
});

function originalMetadata(database: Database.Database, workspace: string,
  authorities: ReadonlyMap<string,ReturnType<typeof requireLocalTaskAuthority>>,
  unavailable: string, taskId?: string) {
  const filter=`t.workspace_id=?${taskId===undefined?'':' AND t.task_id=?'}`;
  const rows=database.prepare(`SELECT t.task_id,r.source_kind,wi.work_item_id,wi.agent_id,
    ag.workspace_id AS agent_workspace,f.agent_id AS function_agent,ea.attempt_id,ea.work_item_id AS attempt_work,ea.state,
    root.agent_id AS root_agent,root_ag.workspace_id AS root_workspace,root_fn.agent_id AS root_function_agent,
    pb.workspace_id AS binding_workspace,pb.project_id AS binding_project,pb.source_kind AS binding_source,
    pb.content_kind,pb.binding_version,pb.digest_profile,t.project_id
    FROM tasks t LEFT JOIN proposal_authority_refs r ON r.proposal_version_id=t.proposal_version_id
    LEFT JOIN work_items wi ON wi.task_id=t.task_id LEFT JOIN agents ag ON ag.agent_id=wi.agent_id
    LEFT JOIN functions f ON f.function_id=wi.function_id LEFT JOIN execution_attempts ea ON ea.work_item_id=wi.work_item_id
    LEFT JOIN proposal_versions root ON root.proposal_version_id=t.proposal_version_id
    LEFT JOIN agents root_ag ON root_ag.agent_id=root.agent_id LEFT JOIN functions root_fn ON root_fn.function_id=root.function_id
    LEFT JOIN protected_proposal_bindings pb ON pb.proposal_version_id=t.proposal_version_id
    WHERE ${filter}`).all(...(taskId===undefined?[workspace]:[workspace,taskId])) as Record<string,unknown>[];
  const protectedStates=new Map<string,string>();
  const states=new Set(['CREATED','DISPATCH_PENDING','DISPATCHED','RUNNING','CANCELLING','CANCELLED','SUCCEEDED','FAILED','UNKNOWN','RECONCILING','NOT_STARTED','WAITING_USER','WAITING_INPUT']);
  for (const row of rows) {
    const id=String(row.task_id),authority=authorities.get(id);
    if (!/^[a-z0-9_-]{1,128}$/i.test(id) || !authority || !row.work_item_id
      || row.agent_workspace!==workspace || row.function_agent!==row.agent_id
      || (row.attempt_work!==null && (typeof row.attempt_id!=='string' || !row.attempt_id.length || !states.has(String(row.state)))))
      throw new Error(unavailable);
    if (authority.source_kind==='LEGACY') {
      if (row.binding_source!==null || row.root_workspace!==workspace || row.root_function_agent!==row.root_agent)
        throw new Error(unavailable);
    } else {
      if (row.binding_source!=='PROTECTED' || row.binding_workspace!==workspace || row.binding_project!==row.project_id
        || row.content_kind!=='PROPOSAL' || row.binding_version!==1 || row.digest_profile!=='SAI_PROPOSAL_SHA256_V1'
        || row.work_item_id!==authority.protected_work || row.attempt_id!==authority.protected_attempt)
        throw new Error(unavailable);
      protectedStates.set(id,String(row.state));
    }
  }
  return protectedStates;
}

const directoryCases=['legacy','protected','extra-legacy-work','absent-attempt','unknown-state','foreign-producer',
 'missing-registry','reserved-grant','reserved-work','reserved-attempt','null-work','blob-producer','blob-legacy-work','protected-extra-attempt'] as const;
test.each(directoryCases)('combined directory preserves split-read and frozen metadata rules: %s',kind=>{
 const f=fixture(kind==='protected'||kind==='protected-extra-attempt');
 const faultView=(table:string,changes:Record<string,string>,extra=false)=>{
  const original='snapshot_original_'+table;
  f.db.exec('ALTER TABLE '+table+' RENAME TO '+original);
  const columns=f.db.pragma('table_info('+original+')') as {name:string}[];
  const expression=columns.map(row=>(changes[row.name]??row.name)+' AS '+row.name).join(',');
  f.db.exec('CREATE VIEW '+table+' AS '+(extra?'SELECT * FROM '+original+' UNION ALL ':'')+'SELECT '+expression+' FROM '+original);
 };
 try {
  if(kind==='extra-legacy-work'){
   f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('extra-work','task','local','local','WAITING');
   f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('extra-attempt','extra-work','extra-request','extra-key','UNKNOWN',2,at);
  }
  if(kind==='absent-attempt')faultView('execution_attempts',{work_item_id:'NULL'});
  if(kind==='unknown-state')faultView('execution_attempts',{state:"'UNKNOWN_TO_PLATFORM'"});
  if(kind==='foreign-producer')f.db.exec("UPDATE work_items SET agent_id='foreign',function_id='foreign' WHERE task_id='task'");
  if(kind==='missing-registry')f.db.exec('ALTER TABLE proposal_authority_refs RENAME TO snapshot_unavailable_registry');
  if(kind==='reserved-grant')f.reserve('grant');if(kind==='reserved-work')f.reserve('work');if(kind==='reserved-attempt')f.reserve('attempt');
  if(kind==='null-work')faultView('work_items',{work_item_id:'NULL'});
  if(kind==='blob-producer'){
   faultView('work_items',{agent_id:"CAST('local' AS BLOB)"});faultView('agents',{agent_id:"CAST('local' AS BLOB)"});
   faultView('functions',{agent_id:"CAST('local' AS BLOB)"});
  }
  if(kind==='blob-legacy-work'){
   faultView('work_items',{work_item_id:"CAST('work' AS BLOB)"});
   faultView('execution_attempts',{work_item_id:"CAST('work' AS BLOB)"});
  }
  if(kind==='protected-extra-attempt')faultView('execution_attempts',{attempt_id:"'extra-attempt'",request_id:"'extra-request'",idempotency_key:"'extra-key'"},true);
  const before=f.db.serialize(),Type=Reflect.get(directoryModule,'readLocalTaskDirectory');expect(typeof Type).toBe('function');
  const normalize=(authorities:ReturnType<typeof readLocalTaskAuthorities>,states:Map<string,string>)=>({authorities,states});
  const outcome=(read:()=>ReturnType<typeof normalize>)=>{try{return{accepted:true,value:read()};}catch{return{accepted:false};}};
  const expected=f.db.transaction(()=>outcome(()=>{
   const authorities=readLocalTaskAuthorities(f.db,'local','DIRECTORY_UNAVAILABLE');
   return normalize(authorities,originalMetadata(f.db,'local',authorities,'DIRECTORY_UNAVAILABLE'));
  }))();
  const actual=f.db.transaction(()=>outcome(()=>{const snapshot=Type(f.db,'local','DIRECTORY_UNAVAILABLE');return normalize(snapshot.authorities,snapshot.protectedStates);}))();
  expect(expected.accepted).toBe(['legacy','protected','extra-legacy-work','absent-attempt','blob-legacy-work'].includes(kind));
  deepStrictEqual(actual,expected,'Joint read must preserve the independent frozen metadata oracle');
  deepStrictEqual(f.db.serialize(),before);expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);
  expect(f.db.pragma('foreign_key_check')).toEqual([]);
 } finally {f.db.close();}
});

test('combined directory requires the caller original read transaction',()=>{
 const f=fixture(),before=f.db.serialize(),read=Reflect.get(directoryModule,'readLocalTaskDirectory');
 try {expect(typeof read).toBe('function');expect(()=>read(f.db,'local','DIRECTORY_UNAVAILABLE')).toThrow('DIRECTORY_UNAVAILABLE');deepStrictEqual(f.db.serialize(),before);}
 finally{f.db.close();}
});

test('review directory keeps original authority keys values and cardinality',()=>{
 const f=fixture(),before=f.db.serialize(),read=Reflect.get(directoryModule,'readLocalTaskDirectory');
 try {f.db.transaction(()=>{
  const expected=readLocalTaskAuthorities(f.db,'local','DIRECTORY_UNAVAILABLE');
  const actual=read(f.db,'local','DIRECTORY_UNAVAILABLE');
  deepStrictEqual(actual.authorities,expected);
  deepStrictEqual(actual.protectedStates,originalMetadata(f.db,'local',expected,'DIRECTORY_UNAVAILABLE'));
 })();deepStrictEqual(f.db.serialize(),before);}finally{f.db.close();}
});

test('review binary Task fanout beyond page one preserves original directory total',()=>{
 const f=fixture(),read=Reflect.get(directoryModule,'readLocalTaskDirectory');
 try {
  const addTask=(id:string|Buffer,proposal:string,work:string)=>{
   f.db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,'local','local',proposal,proposal+'-grant','QUEUED',at);
   f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(work,id,'local','local','WAITING');
   f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(work+'-attempt',work,work+'-request',work+'-key','UNKNOWN',1,at);
  };
  for(let n=0;n<100;n++){const id='fill-'+String(n).padStart(3,'0');f.legacy(id);addTask(id,id,id+'-work');}
  f.legacy('binary-proposal');const binary=Buffer.from('task');addTask(binary,'binary-proposal','binary-work-1');
  f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('binary-work-2',binary,'local','local','WAITING');
  f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('binary-attempt-2','binary-work-2','binary-request-2','binary-key-2','UNKNOWN',2,at);
  const before=f.db.serialize();
  const expected=f.db.transaction(()=>{
   const authorities=readLocalTaskAuthorities(f.db,'local','DIRECTORY_UNAVAILABLE');
   return{authorities,protectedStates:originalMetadata(f.db,'local',authorities,'DIRECTORY_UNAVAILABLE')};
  })();
  expect(expected.authorities.size).toBe(102);
  const page=new LocalTaskCatalog(f.db).page();expect(page.tasks).toHaveLength(100);expect(page.total).toBe(102);
  const actual=f.db.transaction(()=>read(f.db,'local','DIRECTORY_UNAVAILABLE'))();
  deepStrictEqual(actual,expected);
  deepStrictEqual(f.db.serialize(),before);expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);expect(f.db.pragma('foreign_key_check')).toEqual([]);
 }finally{f.db.close();}
});

test('review repeated proposal matches transfer linear metadata rows',()=>{
 const f=fixture(),read=Reflect.get(directoryModule,'readLocalTaskDirectory');
 let restore=()=>{};
 try {
  f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('extra-work','task','local','local','WAITING');
  f.db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('extra-attempt','extra-work','extra-request','extra-key','UNKNOWN',2,at);
  f.db.exec('ALTER TABLE proposal_versions RENAME TO review_original_versions');
  f.db.exec('CREATE VIEW proposal_versions AS SELECT * FROM review_original_versions UNION ALL SELECT * FROM review_original_versions UNION ALL SELECT * FROM review_original_versions');
  const before=f.db.serialize();
  f.db.transaction(()=>{
   const authorities=readLocalTaskAuthorities(f.db,'local','DIRECTORY_UNAVAILABLE');
   const states=originalMetadata(f.db,'local',authorities,'DIRECTORY_UNAVAILABLE');
   const spy=vi.spyOn(f.db,'prepare');restore=()=>spy.mockRestore();const actual=read(f.db,'local','DIRECTORY_UNAVAILABLE');
   const sql=spy.mock.calls.map(args=>String(args[0])).find(value=>value.includes('AS valid')&&value.includes('AS identity_flags'));
   expect(sql).toBeTruthy();
   const rows=f.db.prepare(sql!).all({workspace:'local'});expect(rows).toHaveLength(6);
   deepStrictEqual(actual.authorities,authorities);deepStrictEqual(actual.protectedStates,states);
  })();
  deepStrictEqual(f.db.serialize(),before);expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);expect(f.db.pragma('foreign_key_check')).toEqual([]);
 }finally{restore();f.db.close();}
});
