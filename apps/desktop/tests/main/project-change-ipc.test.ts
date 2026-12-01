import { Buffer } from 'node:buffer';
import { deepStrictEqual, throws } from 'node:assert';
import { createFoundationDatabase } from '@super-assistant/persistence';
import { expect, test } from 'vitest';
import * as historyModule from '../../src/main/history-ipc.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';
import { routeIpc } from '../../src/main/ipc-router.js';

function assertSnapshotUnchanged(actual: Buffer, expected: Buffer) {
  deepStrictEqual(actual, expected, 'SQLite snapshot changed');
}

function fixture() {
  const db=createFoundationDatabase(':memory:');
  for(const id of ['local','foreign']) {
    db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE','2026','2026',1);
    db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run(id,id,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
    db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,'2026','2026',1);
    db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
    const digest='sha256:'+(id==='local'?'a':'b').repeat(64);
    db.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,id,id,'Fixture','["COMMAND"]','1','1','1','1','base','2027','2026',digest);
    db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run(id,id,digest,'local-owner',id,'["COMMAND"]','CONSUMED','2026','2027');
    db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,id,'QUEUED','2026');
    db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run(id,id,id,id,'WAITING');
    db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,'UNKNOWN',0,'2026');
  }
  const insert=(changeId:string, overrides:Record<string,string|null>={})=>{
    const c={change_id:changeId,workspace_id:'local',project_id:'local',task_id:'local',work_item_id:'local',attempt_id:'local',agent_id:'local',authorization_grant_id:'local',resource_key:'worktree:local',baseline_revision:'base',result_revision:'result',status:'APPLIED',original_change_id:null,created_at:'2026-11-29T00:00:00.000Z',...overrides};
    db.prepare('INSERT INTO project_changes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(c.change_id,c.workspace_id,c.project_id,c.task_id,c.work_item_id,c.attempt_id,c.agent_id,c.authorization_grant_id,c.resource_key,c.baseline_revision,c.result_revision,c.status,c.original_change_id,c.created_at);
  };
  const read=(projectId='local')=>{
    const Constructor=Reflect.get(historyModule,'LocalProjectChanges');expect(typeof Constructor).toBe('function');return new Constructor(db).read(projectId);
  };
  return {db,insert,read};
}

test('Project Change IPC accepts only Project identity and invokes the local scoped port',async()=>{
  expect(validateRequest({channel:'project-change:list',payload:{projectId:'local'}})).toEqual({channel:'project-change:list',payload:{projectId:'local'}});
  for(const extra of [{workspaceId:'local'},{taskId:'local'},{authorizationGrantId:'local'}]) expect(()=>validateRequest({channel:'project-change:list',payload:{projectId:'local',...extra}})).toThrow();
  const f=fixture();try {const onboarding={get:async()=>({completed:false}),set:async()=>({completed:false})};await expect(routeIpc({channel:'project-change:list',payload:{projectId:'local'}},onboarding,undefined,undefined,undefined,undefined,undefined,{read:f.read})).resolves.toEqual({changes:[],truncated:false});} finally{f.db.close();}
});

test('Project Change reads exact lineage and compensation outside the recent window without writes',()=>{
  const f=fixture();try {
    f.insert('original',{created_at:'2025-01-01T00:00:00.000Z'});
    for(let n=0;n<101;n++)f.insert('change-'+String(n).padStart(3,'0'));
    f.insert('compensation',{baseline_revision:'result',result_revision:'restored',original_change_id:'original',created_at:'2027-01-01T00:00:00.000Z'});
    const before=f.db.serialize(), result=f.read();expect(result.changes).toHaveLength(100);expect(result.truncated).toBe(true);
    expect(result.changes[0]).toEqual({changeId:'compensation',taskId:'local',workItemId:'local',attemptId:'local',resourceKey:'worktree:local',baselineRevision:'result',resultRevision:'restored',status:'APPLIED',originalChangeId:'original',createdAt:'2027-01-01T00:00:00.000Z'});
    expect(JSON.stringify(result)).not.toMatch(/authorizationGrant|workspaceId|agentId/);
    for(const id of ['foreign','missing'])expect(()=>f.read(id)).toThrow();assertSnapshotUnchanged(f.db.serialize(), before);
    f.db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");expect(()=>f.read()).toThrow();
    f.db.exec("UPDATE workspaces SET status='ACTIVE',owner_id='local-owner'");expect(()=>f.read()).toThrow();
  } finally{f.db.close();}
});

test.each([{workspace_id:'foreign'},{task_id:'foreign'},{task_id:'missing'},{work_item_id:'foreign'},{work_item_id:'missing'},{attempt_id:'foreign'},{attempt_id:'missing'},{agent_id:'foreign'},{authorization_grant_id:'foreign'},{resource_key:'x'.repeat(1025)},{result_revision:'line\nsecret'}])('denies inconsistent Change identities or unsafe metadata %j',overrides=>{
  const f=fixture();try {f.insert('bad',overrides);const before=f.db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(f.db.serialize(), before);}finally{f.db.close();}
});

test.each([{workspace_id:'foreign'},{project_id:'foreign'},{resource_key:'other'},{status:'FAILED'},{task_id:'missing'},{baseline_revision:'not-the-original-result'}])('denies mismatched original Change and compensation %j',overrides=>{
  const f=fixture();try {
    const {baseline_revision,...originalOverrides}=overrides;
    f.insert('original',originalOverrides);
    f.insert('compensation',{original_change_id:'original',baseline_revision:baseline_revision??'result'});
    const before=f.db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(f.db.serialize(), before);
  }finally{f.db.close();}
});

test('rejects self-references and excessive compensation ancestry',()=>{
  for(const mode of ['self','deep']) {
    const f=fixture();try {
      if(mode==='self') f.insert('self',{original_change_id:'self'});
      else {f.insert('original');let previous='original';for(let n=0;n<102;n++){const id='chain-'+n;f.insert(id,{original_change_id:previous,baseline_revision:'result'});previous=id;}}
      const before=f.db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(f.db.serialize(), before);
    }finally{f.db.close();}
  }
});

test.each(['task','work','attempt','grant'])('Protected original %s identity vetoes Legacy Change metadata',kind=>{
  const f=fixture(),db=f.db;try {
    db.prepare('INSERT INTO protected_key_reservations VALUES (?,?,?,?,?,?,?,?)').run('protected','local','local','fixture-key','a'.repeat(64),'LINKED','2026','2026');
    db.prepare('INSERT INTO protected_payloads VALUES (?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fixture-key',Buffer.alloc(12),Buffer.from('fixture'),Buffer.alloc(16),'2026');
    db.prepare('INSERT INTO proposal_authority_refs VALUES (?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,'2026');
    db.prepare('INSERT INTO protected_proposal_bindings VALUES (?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fixture-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
    db.prepare('INSERT INTO protected_execution_bindings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local','sha256:'+'c'.repeat(64),kind==='grant'?'local':'protected-grant',kind==='task'?'local':'protected-task',kind==='work'?'local':'protected-work',kind==='attempt'?'local':'protected-attempt','protected-lease','protected-request','2026');
    f.insert('bad');const before=db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(db.serialize(), before);
  }finally{db.close();}
});

test('retains the database status constraint and rejects a mismatched producer Function',()=>{
  const f=fixture();try {
    expect(()=>f.insert('bad-status',{status:'INVENTED'})).toThrow('CHECK constraint failed');
    f.insert('valid');f.db.exec("UPDATE functions SET agent_id='foreign',name='Other Function' WHERE function_id='local'");
    const before=f.db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(f.db.serialize(), before);
  }finally{f.db.close();}
});

test('accepts 100 ancestry nodes and rejects 101 even with cached ancestors',()=>{
  const f=fixture();try {
    f.insert('root',{created_at:'2027-01-01T00:00:00.000Z'});
    let previous='root';
    for(let n=1;n<100;n++){const id='chain-'+String(n).padStart(3,'0');f.insert(id,{original_change_id:previous,baseline_revision:'result'});previous=id;}
    const before=f.db.serialize();expect(f.read().changes).toHaveLength(100);expect(f.read().truncated).toBe(false);assertSnapshotUnchanged(f.db.serialize(), before);
    // Read the shorter ancestors first, then the 101st candidate outside the rendered 100.
    f.insert('chain-100',{original_change_id:previous,baseline_revision:'result',created_at:'2025-01-01T00:00:00.000Z'});
    const excessive=f.db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(f.db.serialize(), excessive);
  }finally{f.db.close();}
});

test('rejects a malformed original outside the recent result window instead of returning partial history',()=>{
  const f=fixture();try {
    f.insert('original',{workspace_id:'foreign',created_at:'2025-01-01T00:00:00.000Z'});
    for(let n=0;n<101;n++)f.insert('filler-'+n);
    f.insert('compensation',{original_change_id:'original',baseline_revision:'result',created_at:'2027-01-01T00:00:00.000Z'});
    const before=f.db.serialize();expect(()=>f.read()).toThrow('PROJECT_CHANGES_UNAVAILABLE');assertSnapshotUnchanged(f.db.serialize(), before);
  }finally{f.db.close();}
});

test.each(['first','middle','last','shorter','longer'] as const)('whole SQLite snapshot assertions reject %s mutation',mutation=>{
  const f=fixture();
  try {
    const before=f.db.serialize();
    assertSnapshotUnchanged(Buffer.from(before), before);
    const changed=mutation==='shorter'?before.subarray(1):mutation==='longer'?Buffer.concat([before,Buffer.from([0])]):Buffer.from(before);
    if(mutation!=='shorter' && mutation!=='longer'){
      const offset=mutation==='first'?0:mutation==='middle'?Math.floor(before.length/2):before.length-1;
      changed[offset]=changed[offset]! ^ 1;
    }
    throws(()=>assertSnapshotUnchanged(changed,before),{code:'ERR_ASSERTION',operator:'deepStrictEqual'});
    assertSnapshotUnchanged(f.db.serialize(), before);
  } finally { f.db.close(); }
});
