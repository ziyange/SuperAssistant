import {Buffer} from 'node:buffer';
import {deepStrictEqual} from 'node:assert';
import {expect,test,vi} from 'vitest';
import {createProposalVersion} from '@super-assistant/domain';
import {createFoundationDatabase} from '@super-assistant/persistence';
import {LocalTaskArtifacts,projectArtifactForRenderer} from '../../src/main/artifact-ipc.js';
import {findLocalWorkspace} from '../../src/main/local-workspace.js';
import {LocalTaskCatalog} from '../../src/main/task-ipc.js';

const at='2026-12-02T00:00:00.000Z',expires='2027-01-01T00:00:00.000Z',checksum='sha256:'+'a'.repeat(64);
function fixture(protectedOriginal=false,count=1){
 const db=createFoundationDatabase(':memory:');
 for(const scope of ['local','foreign']){
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(scope,scope==='local'?'local-owner':'other-owner',scope,'ACTIVE',at,at,1);
  db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(scope,scope,scope,'1','UNAVAILABLE','PAUSED',null,1);
  db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(scope,scope,scope,'1','ACTIVE');
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(scope,scope,scope,'E:/'+scope,'e:/'+scope,'ACTIVE',scope,1,at,at,1);
 }
 const legacy=(id:string,scope='local')=>{
  const p=createProposalVersion({proposalVersionId:id,workspaceId:scope,projectId:scope,agentId:scope,functionId:scope,objective:'Artifact fixture '+id,actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expires,createdAt:at});
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id+'-grant',id,p.digest,scope==='local'?'local-owner':'other-owner',id,'["COMMAND"]','CONSUMED',at,expires);
 };
 const register=()=>{
  db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected','local','local','fake-key','b'.repeat(64),'LINKED',at,at);
  db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fake-key',Buffer.alloc(12),Buffer.from('opaque private goal'),Buffer.alloc(16),at);
  db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,at);
  db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fake-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
 };
 if(protectedOriginal){
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',checksum,'protected-grant','task','work','attempt','lease','request',at);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('protected-grant','protected',checksum,'local-owner','protected','["COMMAND"]','CONSUMED',at,expires);
 }else legacy('legacy');
 const proposal=protectedOriginal?'protected':'legacy',grant=proposal+'-grant';
 db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task','local','local',proposal,grant,'QUEUED',at);
 db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task','local','local','WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request',proposal,'UNKNOWN',1,at);
 db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:local','attempt',1,'ACTIVE',at);
 if(protectedOriginal)db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run('attempt',Buffer.alloc(12),Buffer.from('opaque receipt'),Buffer.alloc(16));
 legacy('foreign-proposal','foreign');
 db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('foreign-task','foreign','foreign','foreign-proposal','foreign-proposal-grant','QUEUED',at);
 db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('foreign-work','foreign-task','foreign','foreign','WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('foreign-attempt','foreign-work','foreign-request','foreign-proposal','SUCCEEDED',1,at);
 const reader=new LocalTaskArtifacts(db);
 const add=(id:string,overrides:Partial<Parameters<typeof reader.create>[0]>={})=>{
  reader.create({artifactVersionId:id,artifactId:'logical',taskId:'task',workItemId:'work',attemptId:'attempt',projectId:'local',baselineCommit:'a'.repeat(40),authorizationGrantId:grant,logicalName:'Result '+id,mimeType:'text/plain',byteSize:1,checksum,storageRef:'artifact://'+id,createdAt:at,...overrides});
 };
 for(let n=0;n<count;n++)add('artifact-'+String(n).padStart(3,'0'));
 add('foreign-artifact',{taskId:'foreign-task',workItemId:'foreign-work',attemptId:'foreign-attempt',projectId:'foreign',authorizationGrantId:'foreign-proposal-grant',logicalName:'Other owner private metadata'});
 const read=(id='artifact-000',claim=grant,digest=checksum)=>projectArtifactForRenderer(reader,{artifactVersionId:id,authorizationGrantId:claim,checksum:digest});
 const deny=(id='artifact-000',claim=grant,beforeDescriptor=false)=>{
  const before=db.serialize(),spy=vi.spyOn(db,'prepare');
  try{
   expect.soft(()=>read(id,claim)).toThrow('ARTIFACT_ACCESS_DENIED');
   if(beforeDescriptor)expect.soft(spy.mock.calls.some(args=>/SELECT\s+(?:v\.\*|\*)\s*(?:,.*)?\s+FROM\s+artifact_versions/i.test(String(args[0])))).toBe(false);
   expect(spy.mock.calls.some(args=>/\bFROM protected_payloads\b/i.test(String(args[0])))).toBe(false);
  }finally{spy.mockRestore();}
  deepStrictEqual(db.serialize(),before,'Refused Artifact read must leave every database byte unchanged');
  expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
 };
 const reserve=(kind:'grant'|'work'|'attempt')=>{
  register();db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',checksum,kind==='grant'?grant:'reserved-grant','original',kind==='work'?'work':'reserved-work',kind==='attempt'?'attempt':'reserved-attempt','reserved-lease','reserved-request',at);
 };
 return{db,reader,add,read,deny,legacy,grant,reserve};
}

test.each([false,true])('original Artifact metadata remains readable without secret or state changes, Protected=%s',protectedOriginal=>{
 const f=fixture(protectedOriginal);try{
  const before=f.db.serialize();
  expect(f.read()).toEqual({logicalName:'Result artifact-000',mimeType:'text/plain',checksum,state:'AVAILABLE'});
  expect(f.reader.listMetadata('task').items).toHaveLength(1);
  expect(f.read()).toEqual(f.read());
  expect(JSON.stringify(f.read())).not.toMatch(/opaque|fake-key|storageRef|artifact:\/\//);
  deepStrictEqual(f.db.serialize(),before);
  expect(f.db.prepare('SELECT state FROM resource_leases').pluck().get()).toBe('ACTIVE');
  expect(f.db.prepare('SELECT state FROM execution_attempts WHERE attempt_id=?').pluck().get('attempt')).toBe('UNKNOWN');
 }finally{f.db.close();}
});
test('matching other Owner Grant and checksum cannot authorize direct Artifact metadata',()=>{
 const f=fixture();try{
  expect(()=>f.reader.listMetadata('foreign-task')).toThrow();
  f.deny('foreign-artifact','foreign-proposal-grant',true);
 }finally{f.db.close();}
});
test.each(['missing','unknown-id'])('unknown Artifact %s returns no description',id=>{
 const f=fixture();try{f.deny(id,f.grant,true);}finally{f.db.close();}
});
test.each(['locked','ambiguous','no-local'])('direct Artifact read rejects %s owner before description',mode=>{
 const f=fixture();try{
  f.db.exec(mode==='locked'?"UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'":mode==='ambiguous'?"UPDATE workspaces SET owner_id='local-owner'":"UPDATE workspaces SET owner_id='other-owner' WHERE workspace_id='local'");
  f.deny('artifact-000',f.grant,true);
 }finally{f.db.close();}
});
test.each(['PAUSED','ARCHIVED'])('historical %s Project and deprecated Function keep read-only Artifact access',status=>{
 const f=fixture();try{
  f.db.prepare("UPDATE projects SET status=? WHERE project_id='local'").run(status);f.db.exec("UPDATE functions SET lifecycle='DEPRECATED' WHERE function_id='local'");
  const before=f.db.serialize();expect(f.read().logicalName).toBe('Result artifact-000');deepStrictEqual(f.db.serialize(),before);
 }finally{f.db.close();}
});
test.each(['proposal_authority_refs','protected_proposal_bindings'])('unavailable %s cannot expose the direct description',table=>{
 const f=fixture();try{f.db.exec('ALTER TABLE '+table+' RENAME TO unavailable_metadata');f.deny('artifact-000',f.grant,true);}finally{f.db.close();}
});
test.each(['agent-workspace','function-agent','work-function','unknown-state'])('both Artifact ports reject inconsistent parent %s',mode=>{
 const f=fixture();try{
  if(mode==='agent-workspace')f.db.exec("UPDATE agents SET workspace_id='foreign' WHERE agent_id='local'");
  if(mode==='function-agent')f.db.exec("UPDATE functions SET agent_id='foreign' WHERE function_id='local'");
  if(mode==='work-function')f.db.exec("UPDATE work_items SET function_id='foreign' WHERE work_item_id='work'");
  if(mode==='unknown-state')f.db.exec("UPDATE execution_attempts SET state='UNRECOGNIZED' WHERE attempt_id='attempt'");
  f.deny('artifact-000',f.grant,true);
  const before=f.db.serialize();expect(()=>f.reader.listMetadata('task')).toThrow('ARTIFACT_METADATA_UNAVAILABLE');deepStrictEqual(f.db.serialize(),before);
 }finally{f.db.close();}
});
test('original Protected source vetoes a legal Legacy reassociation even for a new matching Artifact',()=>{
 const f=fixture(true);try{
  f.legacy('successor');f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor-grant' WHERE task_id='task'");
  f.add('reassociated',{authorizationGrantId:'successor-grant'});f.deny('reassociated','successor-grant',true);
  expect(f.db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(1);
 }finally{f.db.close();}
});
test.each(['grant','work','attempt'] as const)('another immutable Protected %s reservation vetoes direct Artifact read',kind=>{
 const f=fixture();try{f.reserve(kind);f.deny('artifact-000',f.grant,true);}finally{f.db.close();}
});
test.each([
 ['work_item_id','foreign-work'],['attempt_id','foreign-attempt'],['project_id','foreign'],
 ['authorization_grant_id','foreign-proposal-grant'],['logical_name','bad\u0000name'],['mime_type','bad\nmime'],
 ['byte_size',1.5],['created_at',''],['work_item_id','']
] as const)('inconsistent registered Artifact %s=%j is not a direct-read capability',(column,value)=>{
 const f=fixture();try{
  if(column==='work_item_id'&&value===''){
   f.db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('','task','local','local','WAITING');
  }
  const columns=f.db.pragma('table_info(artifact_versions)') as {name:string}[];
  const selected=columns.map(({name})=>name===column?'?':name==='artifact_version_id'?"'bad-registered'":name==='storage_ref'?"'artifact://bad-registered'":name).join(',');
  f.db.prepare("INSERT INTO artifact_versions SELECT "+selected+" FROM artifact_versions WHERE artifact_version_id='artifact-000'").run(value);
  f.deny('bad-registered',column==='authorization_grant_id'?String(value):f.grant);
 }finally{f.db.close();}
});
test('single lookup reaches valid versions beyond the 101 candidate window and rejects a malformed old version',()=>{
 const f=fixture(false,102);try{
  expect(f.reader.listMetadata('task')).toMatchObject({truncated:true});expect(f.reader.listMetadata('task').items).toHaveLength(100);
  const before=f.db.serialize();expect(f.read('artifact-000').logicalName).toBe('Result artifact-000');deepStrictEqual(f.db.serialize(),before);
  f.add('artifact--older-invalid',{authorizationGrantId:'foreign-proposal-grant'});
  expect(f.reader.listMetadata('task').items).toHaveLength(100);f.deny('artifact--older-invalid','foreign-proposal-grant');
 }finally{f.db.close();}
});
test.each(['text/plain','application/json','image/png','application/pdf'])('keeps original MIME metadata classification for %s',mime=>{
 const f=fixture();try{
  f.add('mime-artifact',{mimeType:mime});
  const before=f.db.serialize();expect(f.read('mime-artifact').state).toBe(mime==='application/pdf'?'DOWNLOAD_ONLY':'AVAILABLE');deepStrictEqual(f.db.serialize(),before);
 }finally{f.db.close();}
});
test('bad caller checksum or Grant remains denied after main-owned qualification',()=>{
 const f=fixture();try{const before=f.db.serialize();expect(()=>f.read('artifact-000','wrong-grant')).toThrow('ARTIFACT_ACCESS_DENIED');expect(()=>f.read('artifact-000',f.grant,'sha256:'+'b'.repeat(64))).toThrow('ARTIFACT_ACCESS_DENIED');deepStrictEqual(f.db.serialize(),before);}finally{f.db.close();}
});
test('database query faults are sanitized without reading any secret or changing the profile',()=>{
 const f=fixture();try{f.db.exec('ALTER TABLE artifact_versions RENAME TO unavailable_artifacts');f.deny();}finally{f.db.close();}
});

// SQLite preserves raw TEXT bytes which the driver can decode to the same JS string.
// Keep foreign keys and immutable triggers enabled: distinct database identities must stay distinct.
function rawIdentityFixture(mode:'owner'|'project'|'grant'|'unicode'){
 const db=createFoundationDatabase(':memory:');
 const ws=mode==='owner'?'\ufffd':mode==='unicode'?'本地':'local';
 const project=mode==='project'?'\ufffd':'project',grant=mode==='grant'?'\ufffd':'grant';
 db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(ws,mode==='owner'?'other-owner':'local-owner','Scope','ACTIVE',at,at,1);
 if(mode==='owner')db.prepare("INSERT INTO workspaces VALUES(CAST(x'80' AS TEXT),?,?,?,?,?,?)").run('local-owner','Malformed owned key','ACTIVE',at,at,1);
 db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('agent',ws,'Agent','1','UNAVAILABLE','PAUSED',null,1);
 db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('fn','agent','Function','1','ACTIVE');
 db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(project,ws,'Project','E:/project','e:/project','ACTIVE','agent',1,at,at,1);
 if(mode==='project')db.prepare("INSERT INTO projects VALUES(CAST(x'80' AS TEXT),?,?,?,?,?,?,?,?,?,?)").run(ws,'Different project','E:/different','e:/different','ACTIVE','agent',1,at,at,1);
 const p=createProposalVersion({proposalVersionId:'proposal',workspaceId:ws,projectId:project,agentId:'agent',functionId:'fn',objective:'Raw identity fixture',actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expires,createdAt:at});
 db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
 db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(grant,'proposal',p.digest,mode==='owner'?'other-owner':'local-owner','original','["COMMAND"]','CONSUMED',at,expires);
 if(mode==='grant')db.prepare("INSERT INTO authorization_grants VALUES(CAST(x'80' AS TEXT),?,?,?,?,?,?,?,?)").run('proposal',p.digest,'other-owner','different','["COMMAND"]','CONSUMED',at,expires);
 db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task',ws,project,'proposal',grant,'QUEUED',at);
 db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task','agent','fn','WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request','proposal','UNKNOWN',1,at);
 const columns=['artifact_version_id','artifact_id','task_id','work_item_id','attempt_id','project_id','baseline_commit','authorization_grant_id','logical_name','mime_type','byte_size','checksum','storage_ref','created_at'];
 const values:Record<string,unknown>={artifact_version_id:'raw-version',artifact_id:'logical',task_id:'task',work_item_id:'work',attempt_id:'attempt',project_id:project,baseline_commit:'a'.repeat(40),authorization_grant_id:grant,logical_name:'Raw identity private metadata',mime_type:'text/plain',byte_size:1,checksum,storage_ref:'artifact://raw',created_at:at};
 const rawColumn=mode==='project'?'project_id':mode==='grant'?'authorization_grant_id':null;
 db.prepare('INSERT INTO artifact_versions VALUES('+columns.map(c=>c===rawColumn?"CAST(x'80' AS TEXT)":'?').join(',')+')').run(...columns.filter(c=>c!==rawColumn).map(c=>values[c]));
 expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
 expect(db.prepare("SELECT typeof(CAST(x'80' AS TEXT)) AS kind,hex(CAST(x'80' AS TEXT)) AS bytes").get()).toEqual({kind:'text',bytes:'80'});
 return{db,reader:new LocalTaskArtifacts(db),grant};
}

test.each(['owner','project','grant'] as const)('raw TEXT %s identity collisions refuse get and list without writes',mode=>{
 const f=rawIdentityFixture(mode);try{
  const before=f.db.serialize();
  expect.soft(()=>projectArtifactForRenderer(f.reader,{artifactVersionId:'raw-version',authorizationGrantId:f.grant,checksum})).toThrow(new Error('ARTIFACT_ACCESS_DENIED'));
  expect.soft(()=>f.reader.listMetadata('task')).toThrow(new Error('ARTIFACT_METADATA_UNAVAILABLE'));
  deepStrictEqual(f.db.serialize(),before);expect(f.db.pragma('foreign_key_check')).toEqual([]);
 }finally{f.db.close();}
});
test('valid Unicode Workspace identity keeps both original metadata projections',()=>{
 const f=rawIdentityFixture('unicode');try{
  const before=f.db.serialize();expect(projectArtifactForRenderer(f.reader,{artifactVersionId:'raw-version',authorizationGrantId:f.grant,checksum})).toMatchObject({logicalName:'Raw identity private metadata'});
  expect(f.reader.listMetadata('task').items).toHaveLength(1);deepStrictEqual(f.db.serialize(),before);
 }finally{f.db.close();}
});

test('shared Workspace resolver refuses raw TEXT identity rebinding to another Owner',()=>{
 const f=rawIdentityFixture('owner');try{
  const before=f.db.serialize();expect(()=>findLocalWorkspace(f.db)).toThrow('Local workspace identity is invalid.');
  deepStrictEqual(f.db.serialize(),before);expect(f.db.pragma('foreign_key_check')).toEqual([]);
 }finally{f.db.close();}
});
test.each(['get','page'] as const)('formal Task catalog %s cannot inherit another Owner after Workspace decoding',method=>{
 const f=rawIdentityFixture('owner');try{
  const before=f.db.serialize(),catalog=new LocalTaskCatalog(f.db);
  expect(()=>method==='get'?catalog.get('task'):catalog.page()).toThrow('TASK_CATALOG_UNAVAILABLE');
  deepStrictEqual(f.db.serialize(),before);expect(f.db.pragma('foreign_key_check')).toEqual([]);
 }finally{f.db.close();}
});
test('shared Workspace guard preserves legitimate Unicode Task catalog and existing uncertainty',()=>{
 const f=rawIdentityFixture('unicode');try{
  const before=f.db.serialize(),catalog=new LocalTaskCatalog(f.db);
  expect(findLocalWorkspace(f.db)).toBe('本地');expect(catalog.get('task')).toMatchObject({goal:'Raw identity fixture',state:'RUNNING / RECONCILING'});
  expect(catalog.page()).toMatchObject({total:1,tasks:[{taskId:'task',goal:'Raw identity fixture'}]});
  deepStrictEqual(f.db.serialize(),before);
 }finally{f.db.close();}
});
test.each([null,'',Buffer.from('blob-workspace')])('shared Workspace guard refuses an invalid Owner identity %j',identity=>{
 const db=createFoundationDatabase(':memory:');try{
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(identity,'local-owner','Invalid','ACTIVE',at,at,1);
  const before=db.serialize();expect.soft(()=>findLocalWorkspace(db)).toThrow('Local workspace identity is invalid.');
  expect(()=>new LocalTaskCatalog(db).page()).toThrow('TASK_CATALOG_UNAVAILABLE');
  deepStrictEqual(db.serialize(),before);expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
 }finally{db.close();}
});
test('missing local Owner still has no Workspace and an empty Task catalog without writes',()=>{
 const db=createFoundationDatabase(':memory:');try{
  const before=db.serialize(),catalog=new LocalTaskCatalog(db);expect(findLocalWorkspace(db)).toBeNull();
  expect(catalog.get('task')).toBeNull();expect(catalog.page()).toMatchObject({tasks:[],total:0});deepStrictEqual(db.serialize(),before);
 }finally{db.close();}
});
