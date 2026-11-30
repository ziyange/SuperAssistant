import { Buffer } from 'node:buffer';
import { expect, test } from 'vitest';
import { createFoundationDatabase } from '@super-assistant/persistence';
import * as acceptance from '../../src/main/acceptance-ipc.js';
import { routeIpc } from '../../src/main/ipc-router.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';
const stamp='2026-11-30T00:00:00.000Z',digest='sha256:'+'a'.repeat(64);
function fixture(){
 const db=createFoundationDatabase(':memory:');
 for(const id of ['local','foreign']){
 db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE',stamp,stamp,1);
 db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run(id,id,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
 db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,stamp,stamp,1);
 db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
 db.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,id,id,'fixture','["COMMAND"]','1','1','1','1','base','2027',stamp,id==='local'?digest:'sha256:'+'b'.repeat(64));
 db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run(id,id,id==='local'?digest:'sha256:'+'b'.repeat(64),'local-owner',id,'["COMMAND"]','CONSUMED',stamp,'2027');
 db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,id,'QUEUED',stamp);
 db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run(id,id,id,id,'WAITING');
 db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,'UNKNOWN',0,stamp);
 }
 const insert=(id:string,overrides:Record<string,unknown>={},artifactOverrides:Record<string,unknown>={})=>{
  const row={evidence:id,task:'local',work:'local',attempt:'local',artifact:'artifact-'+id,evaluator:'inspector',outcome:'ACCEPTED',created:stamp,...overrides};
  const a={task_id:row.task,work_item_id:row.work,attempt_id:row.attempt,project_id:'local',authorization_grant_id:'local',checksum:digest,...artifactOverrides};
  db.prepare('INSERT INTO artifact_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(row.artifact,'logical',a.task_id,a.work_item_id,a.attempt_id,a.project_id,'base',a.authorization_grant_id,'result','text/plain',1,a.checksum,'private://never-send-'+id,stamp);
  db.prepare('INSERT INTO acceptance_evidence VALUES (?,?,?,?,?,?,?,?)').run(row.evidence,row.task,row.work,row.attempt,row.artifact,row.evaluator,row.outcome,row.created);
 };
 const reader=()=>{const Type=Reflect.get(acceptance,'LocalTaskAcceptance');expect(typeof Type).toBe('function');return new Type(db);};
 const refuses=()=>{const before=db.serialize();expect(()=>reader().read('local')).toThrow('ACCEPTANCE_HISTORY_UNAVAILABLE');expect(db.serialize().equals(before)).toBe(true);};
 return{db,insert,reader,refuses};
}
test('projects scoped acceptance lineage without provider fields or writes',()=>{const f=fixture();try{f.insert('e1');const before=f.db.serialize();const result=acceptance.projectAcceptanceForRenderer(f.reader(),{taskId:'local'});expect(result).toEqual({items:[{evidenceId:'e1',workItemId:'local',attemptId:'local',artifactVersionId:'artifact-e1',evaluatorId:'inspector',outcome:'ACCEPTED',createdAt:stamp}],truncated:false});expect(JSON.stringify(result)).not.toContain('private://');expect(f.db.serialize().equals(before)).toBe(true);expect(f.db.pragma('foreign_keys',{simple:true})).toBe(1);}finally{f.db.close();}});
test('Task-only IPC rejects caller scope and unsafe identity before querying',async()=>{for(const taskId of ['bad\nidentity','../local','x'.repeat(129)])expect(()=>validateRequest({channel:'acceptance:list',payload:{taskId}})).toThrow();for(const extra of [{workspaceId:'foreign'},{actorId:'other'},{sql:'SELECT 1'}])expect(()=>validateRequest({channel:'acceptance:list',payload:{taskId:'local',...extra}})).toThrow();const f=fixture();try{const onboarding={get:async()=>({completed:false}),set:async()=>({completed:false})};await expect(routeIpc({channel:'acceptance:list',payload:{taskId:'local'}},onboarding,undefined,undefined,undefined,undefined,undefined,undefined,f.reader())).resolves.toEqual({acceptance:[]});}finally{f.db.close();}});
test.each(['unknown','foreign'])('denies %s Task even when its evidence is empty',task=>{const f=fixture();try{const before=f.db.serialize();expect(()=>f.reader().read(task)).toThrow('ACCEPTANCE_HISTORY_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test.each(['LOCKED','AMBIGUOUS','MISSING'])('denies %s local Workspace',state=>{const f=fixture();try{if(state==='LOCKED')f.db.prepare("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'").run();if(state==='AMBIGUOUS')f.db.prepare("UPDATE workspaces SET owner_id='local-owner' WHERE workspace_id='foreign'").run();if(state==='MISSING')f.db.prepare("UPDATE workspaces SET owner_id='other' WHERE workspace_id='local'").run();f.refuses();}finally{f.db.close();}});
test.each(['PAUSED','ARCHIVED'])('reads historical metadata for a legitimate %s Project',state=>{const f=fixture();try{f.db.prepare('UPDATE projects SET status=? WHERE project_id=?').run(state,'local');f.insert('old');expect(f.reader().read('local').items).toHaveLength(1);}finally{f.db.close();}});
test.each([{evidence:'bad/id'},{evaluator:'line\nsecret'},{created:'line\nsecret'},{work:'foreign'},{attempt:'foreign'}])('refuses inconsistent evidence %j',override=>{const f=fixture();try{f.insert('bad',override);f.refuses();}finally{f.db.close();}});
test.each([{task_id:'foreign'},{work_item_id:'foreign'},{attempt_id:'foreign'},{project_id:'foreign'},{authorization_grant_id:'foreign'},{checksum:'sha256:a'}])('refuses an Artifact with conflicting %j',override=>{const f=fixture();try{f.insert('bad',{},override);f.refuses();}finally{f.db.close();}});
test.each(['function','agent'])('refuses mismatched producer %s',kind=>{const f=fixture();try{f.insert('bad');if(kind==='function')f.db.prepare("UPDATE work_items SET function_id='foreign' WHERE work_item_id='local'").run();else f.db.prepare("UPDATE agents SET workspace_id='foreign' WHERE agent_id='local'").run();f.refuses();}finally{f.db.close();}});
test('missing Artifact fails closed rather than disappearing as no evidence',()=>{const f=fixture();try{f.db.prepare('INSERT INTO acceptance_evidence VALUES (?,?,?,?,?,?,?,?)').run('orphan','local','local','local','missing','inspector','REJECTED',stamp);f.refuses();}finally{f.db.close();}});
test('missing registry alone refuses a previously valid history',()=>{const f=fixture();try{f.insert('e');expect(f.reader().read('local').items).toHaveLength(1);f.db.exec('ALTER TABLE proposal_authority_refs RENAME TO unavailable_registry');f.refuses();}finally{f.db.close();}});
test.each([100,101])('bounds %i records and keeps the truncation truth',count=>{const f=fixture();try{for(let n=0;n<count;n++)f.insert('e'+String(n).padStart(3,'0'));const before=f.db.serialize();const result=f.reader().read('local');expect(result.items).toHaveLength(100);expect(result.truncated).toBe(count>100);expect(result.items[0]?.evidenceId).toBe('e'+String(count-1).padStart(3,'0'));expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test('validates the unseen 101st row before returning a bounded history',()=>{const f=fixture();try{for(let n=0;n<101;n++)f.insert('e'+String(n).padStart(3,'0'),n===0?{evaluator:'unsafe\nmetadata'}:{});f.refuses();}finally{f.db.close();}});
function protectedTask(f:ReturnType<typeof fixture>,withEvidence=true,withHistoricExtra=false){const db=f.db;db.prepare('INSERT INTO protected_key_reservations VALUES (?,?,?,?,?,?,?,?)').run('protected','local','local','fixture-key','a'.repeat(64),'LINKED',stamp,stamp);db.prepare('INSERT INTO protected_payloads VALUES (?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fixture-key',Buffer.alloc(12),Buffer.from('fixture'),Buffer.alloc(16),stamp);db.prepare('INSERT INTO proposal_authority_refs VALUES (?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,stamp);db.prepare('INSERT INTO protected_proposal_bindings VALUES (?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fixture-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');if(withHistoricExtra){db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('historic','local',digest,'local-owner','historic','["COMMAND"]','CONSUMED',stamp,'2027');db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('pt','local','local','local','historic','QUEUED',stamp);db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('extra-work','pt','local','local','WAITING');db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('extra-attempt','extra-work','extra-request','extra-key','UNKNOWN',0,stamp);}db.prepare('INSERT INTO protected_execution_bindings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local',digest,'pg','pt','pw','pa','pl','pr',stamp);db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('pg','protected',digest,'local-owner','protected','["COMMAND"]','CONSUMED',stamp,'2027');if(withHistoricExtra)db.prepare("UPDATE tasks SET proposal_version_id='protected',authorization_grant_id='pg' WHERE task_id='pt'").run();else db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run('pt','local','local','protected','pg','QUEUED',stamp);db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run('pw','pt','local','local','WAITING');db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run('pa','pw','pr','protected','UNKNOWN',0,stamp);if(withEvidence){db.prepare('INSERT INTO artifact_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('pv','plogical','pt','pw','pa','local','base','pg','output','text/plain',1,digest,'private://protected-only',stamp);db.prepare('INSERT INTO acceptance_evidence VALUES (?,?,?,?,?,?,?,?)').run('pe','pt','pw','pa','pv','inspector','REJECTED',stamp);}}
test('original Protected metadata is readable without authenticating its envelope',()=>{const f=fixture();try{protectedTask(f);expect(f.reader().read('pt').items[0]?.attemptId).toBe('pa');}finally{f.db.close();}});
test('Protected original identity vetoes a legal Legacy relink even when all history matches the new Grant',()=>{const f=fixture();try{
 protectedTask(f,false);f.db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('successor','local',digest,'local-owner','successor','["COMMAND"]','CONSUMED',stamp,'2027');
 f.db.prepare("UPDATE tasks SET proposal_version_id='local',authorization_grant_id='successor' WHERE task_id='pt'").run();
 f.insert('relinked',{task:'pt',work:'pw',attempt:'pa'},{authorization_grant_id:'successor'});
 const before=f.db.serialize();expect(()=>f.reader().read('pt')).toThrow('ACCEPTANCE_HISTORY_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
}finally{f.db.close();}});
test('Protected history refuses another internally matching producer tuple under the same Task',()=>{const f=fixture();try{
 protectedTask(f,true,true);expect(f.reader().read('pt').items).toHaveLength(1);
 f.insert('extra',{task:'pt',work:'extra-work',attempt:'extra-attempt'},{authorization_grant_id:'pg'});
 const before=f.db.serialize();expect(()=>f.reader().read('pt')).toThrow('ACCEPTANCE_HISTORY_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
}finally{f.db.close();}});

test('outcome constraint and append-only history remain enforced',()=>{const f=fixture();try{f.insert('e');expect(()=>f.db.prepare("UPDATE acceptance_evidence SET outcome='REJECTED'").run()).toThrow();expect(()=>f.db.prepare('DELETE FROM acceptance_evidence').run()).toThrow();expect(()=>f.insert('bad',{outcome:'UNKNOWN'})).toThrow();expect(f.reader().read('local').items[0]?.outcome).toBe('ACCEPTED');}finally{f.db.close();}});

test.each(['function','agent-and-function'])('rejects a legal same-Workspace producer relink: %s',kind=>{const f=fixture();try{
 f.db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('another','local','Another','1','UNAVAILABLE','PAUSED',null,1);
 f.db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('another',kind==='function'?'local':'another','Another','1','ACTIVE');
 f.insert('e');f.db.prepare('UPDATE work_items SET agent_id=?,function_id=? WHERE work_item_id=?').run(kind==='function'?'local':'another','another','local');f.refuses();
}finally{f.db.close();}});
test.each(['\u0085','\u202e','\u2028','\u2067'])('rejects invisible evaluator and timestamp control %j',control=>{for(const field of ['evaluator','created']){const f=fixture();try{f.insert('e',{[field]:'name'+control+'tail'});f.refuses();}finally{f.db.close();}}});
test('accepts ordinary multilingual evaluator text',()=>{const f=fixture();try{f.insert('e',{evaluator:'评审员 Élodie العربية'});expect(f.reader().read('local').items[0]?.evaluatorId).toBe('评审员 Élodie العربية');}finally{f.db.close();}});
