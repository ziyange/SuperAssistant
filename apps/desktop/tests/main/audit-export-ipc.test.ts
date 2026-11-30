import { expect, test } from 'vitest';
import { projectAuditExportForRenderer } from '../../src/main/audit-export-ipc.js';

test('projects a redacted checksum manifest without persistence implementation details', () => {
  const response = projectAuditExportForRenderer({
    export: () => ({ manifest: { scope: { workspaceId: 'workspace-1', projectId: 'project-1' }, generatedAt: '2026-08-21T00:00:00.000Z', recordCount: 1, checksum: 'sha256:abc' }, records: [{ kind: 'ACTIVITY', taskId: 'task-1' }] })
  }, { workspaceId: 'workspace-1', projectId: 'project-1', generatedAt: '2026-08-21T00:00:00.000Z' });

  expect(response).toEqual({ manifest: { generatedAt: '2026-08-21T00:00:00.000Z', recordCount: 1, checksum: 'sha256:abc' }, records: [{ kind: 'ACTIVITY', taskId: 'task-1' }] });
});

import { Buffer } from 'node:buffer';
import { createAuditExport } from '@super-assistant/domain';
import { createFoundationDatabase } from '@super-assistant/persistence';
import * as auditModule from '../../src/main/audit-export-ipc.js';
import { ExclusivePromptGate } from '../../src/main/prompt-gate.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';
import { routeIpc } from '../../src/main/ipc-router.js';

const stamp='2026-11-29T00:00:00.000Z';
function fixture(activity:Record<string,unknown>|null={}) {
  const db=createFoundationDatabase(':memory:');
  for(const id of ['local','foreign']) {
    db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE',stamp,stamp,1);
    db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run(id,id,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
    db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,stamp,stamp,1);
    db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
    const digest='sha256:'+(id==='local'?'a':'b').repeat(64);
    db.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,id,id,'Fixture','["COMMAND"]','1','1','1','1','base','2027',stamp,digest);
    db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run(id,id,digest,'local-owner',id,'["COMMAND"]','CONSUMED',stamp,'2027');
    db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,id,'QUEUED',stamp);
    db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run(id,id,id,id,'WAITING');
    db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,'UNKNOWN',0,stamp);
  }
  const source={activityId:'activity',taskId:'local',attemptId:'local',sequence:1,eventType:'private token-value',occurredAt:stamp,...activity};
  const insertActivity=(id:string,sequence:number,overrides:Record<string,unknown>={})=>{
    const row={activity_id:id,workspace_id:'local',project_id:'local',task_id:'local',attempt_id:'local',sequence,event_type:'private token-value',occurred_at:stamp,...overrides};
    db.prepare('INSERT INTO activity_history VALUES (?,?,?,?,?,?,?,?)').run(row.activity_id,row.workspace_id,row.project_id,row.task_id,row.attempt_id,row.sequence,row.event_type,row.occurred_at);
  };
  if(activity!==null) insertActivity(String(source.activityId),Number(source.sequence),{task_id:source.taskId,attempt_id:source.attemptId,event_type:source.eventType,occurred_at:source.occurredAt,...(activity.workspace_id?{workspace_id:activity.workspace_id}:{})});
  const legacy=(overrides:Record<string,unknown>={},generatedAt=stamp)=>{
    const records=[{kind:'ACTIVITY',...source}];
    const audit=createAuditExport({scope:{workspaceId:'local',projectId:'local'},generatedAt,records});
    const row={export_id:'audit:'+audit.manifest.checksum,scope_workspace_id:'local',scope_project_id:'local',generated_at:generatedAt,checksum:audit.manifest.checksum,record_count:records.length,records_json:JSON.stringify(records),...overrides};
    db.prepare('INSERT INTO audit_exports VALUES (?,?,?,?,?,?,?)').run(row.export_id,row.scope_workspace_id,row.scope_project_id,row.generated_at,row.checksum,row.record_count,row.records_json);
    return row;
  };
  // eslint-disable-next-line no-unused-vars -- names in the callback type document injected native approval values.
  const port=(approve: (...values:unknown[])=>Promise<boolean>=async()=>true,gate=new ExclusivePromptGate(),isCurrent=()=>true)=>{
    const Constructor=Reflect.get(auditModule,'LocalAuditExports');expect(typeof Constructor).toBe('function');return new Constructor(db,async(...values:unknown[])=>({approved:await approve(...values),isCurrent}),gate,()=>stamp);
  };
  return {db,source,legacy,port,insertActivity};
}

test('formal audit IPC accepts Project only and never returns raw records',async()=>{
  for(const channel of ['audit-export:list','audit-export:create']){
    expect(validateRequest({channel,payload:{projectId:'local'}})).toEqual({channel,payload:{projectId:'local'}});
    for(const extra of [{workspaceId:'local'},{records:[]},{checksum:'sha256:'+'a'.repeat(64)}])expect(()=>validateRequest({channel,payload:{projectId:'local',...extra}})).toThrow();
  }
  const f=fixture();try {f.legacy();const onboarding={get:async()=>({completed:false}),set:async()=>({completed:false})};const response=await routeIpc({channel:'audit-export:list',payload:{projectId:'local'}},onboarding,undefined,undefined,undefined,undefined,undefined,undefined,undefined,f.port());expect(response).toHaveProperty('auditExports.items');expect(JSON.stringify(response)).not.toContain('private token-value');expect(JSON.stringify(response)).not.toContain('records');}finally{f.db.close();}
});

test('lists checksum-verified legacy metadata with scope and producer checks and zero writes',()=>{
  const f=fixture();try {const saved=f.legacy(),before=f.db.serialize(),reader=f.port();expect(reader.list('local')).toEqual({items:[{exportId:saved.export_id,generatedAt:stamp,recordCount:1,activityCount:1,checksum:saved.checksum,coverage:'ACTIVITY_ONLY',format:'LEGACY_ACTIVITY'}],truncated:false});for(const id of ['foreign','missing'])expect(()=>reader.list(id)).toThrow();expect(f.db.serialize().equals(before)).toBe(true);f.db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");expect(()=>reader.list('local')).toThrow();f.db.exec("UPDATE workspaces SET status='ACTIVE',owner_id='local-owner'");expect(()=>reader.list('local')).toThrow();}finally{f.db.close();}
});

test.each([{scope_workspace_id:'foreign'},{checksum:'sha256:'+'f'.repeat(64)},{record_count:2},{records_json:'[]'},{records_json:JSON.stringify([{kind:'ACTIVITY',activityId:'activity',taskId:'local',attemptId:'local',sequence:1,eventType:'private token-value',occurredAt:stamp,token:'secret'}])},{records_json:' '.repeat(1048577)}])('rejects inconsistent or oversized saved Audit metadata case %#',overrides=>{
  const f=fixture();try {f.legacy(overrides);const before=f.db.serialize();expect(()=>f.port().list('local')).toThrow('AUDIT_SNAPSHOT_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});

test.each([{taskId:'foreign',attemptId:'foreign'},{attemptId:'foreign'},{workspace_id:'foreign'},{occurredAt:'not-a-date'}])('denies wrong source identity before any native approval %j',async activity=>{
  const f=fixture(activity);try {let prompts=0;const before=f.db.serialize();expect(await f.port(async()=>{prompts++;return true;}).create('local')).toEqual({status:'UNAVAILABLE'});expect(prompts).toBe(0);expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});

test('native consent saves exact safe metadata and its receipt once and replays after restart',async()=>{
  const f=fixture();try {
    let prompts=0;const before=f.db.serialize();const port=f.port(async review=>{prompts++;expect(Object.isFrozen(review)).toBe(true);expect(JSON.stringify(review)).not.toContain('private');expect(f.db.serialize().equals(before)).toBe(true);return true;});
    const created=await port.create('local');expect(created.status).toBe('SAVED');if(!created.snapshot)throw Error('Saved snapshot metadata is required');expect(created.snapshot.format).toBe('LOCAL_ACTIVITY_V1');expect(created.snapshot.recordCount).toBe(2);expect(created.snapshot.activityCount).toBe(1);
    const stored=f.db.prepare('SELECT * FROM audit_exports').get() as {records_json:string;checksum:string;record_count:number};const records=JSON.parse(stored.records_json);
    expect(records[0]).toMatchObject({kind:'LOCAL_AUDIT_APPROVAL',actorId:'local-owner',purpose:'ACTIVITY_SNAPSHOT',approvedAt:stamp});expect(records[1]).toMatchObject({workItemId:'local',authorizationGrantId:'local',proposalVersionId:'local',eventType:'ACTIVITY_RECORDED'});expect(stored.records_json).not.toContain('private token-value');
    expect(JSON.stringify(created)).not.toContain('records');expect((await port.create('local')).status).toBe('EXISTING');expect(prompts).toBe(1);expect(f.port().list('local').items).toEqual([created.snapshot]);
    expect(f.db.prepare('SELECT state FROM execution_attempts').get()).toEqual({state:'UNKNOWN'});expect(f.db.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:1});
  }finally{f.db.close();}
});

test('cancel, prompt busy and concurrent repeats leave a single approved snapshot',async()=>{
  const f=fixture();try {
    const before=f.db.serialize();expect(await f.port(async()=>false).create('local')).toEqual({status:'DISMISSED'});expect(f.db.serialize().equals(before)).toBe(true);
    let finish=()=>{};const gate=new ExclusivePromptGate();const port=f.port(()=>new Promise<boolean>(resolve=>{finish=()=>resolve(true);}),gate);const first=port.create('local');expect(await port.create('local')).toEqual({status:'BUSY'});expect(f.db.serialize().equals(before)).toBe(true);finish();expect((await first).status).toBe('SAVED');expect(f.db.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:1});
  }finally{f.db.close();}
});

test.each(['activity','scope','authority'])('confirmation refuses changed %s without partial audit insertion',async kind=>{
  const f=fixture();try {
    const port=f.port(async()=>{
      if(kind==='activity')f.insertActivity('new-activity',2);
      if(kind==='scope')f.db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");
      if(kind==='authority'){
        f.db.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('successor','local','local','local','local','new','["COMMAND"]','1','1','1','1','base','2027',stamp,'sha256:'+'c'.repeat(64));
        f.db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('successor','successor','sha256:'+'c'.repeat(64),'local-owner','successor','["COMMAND"]','CONSUMED',stamp,'2027');
        f.db.exec("UPDATE tasks SET proposal_version_id='successor',authorization_grant_id='successor' WHERE task_id='local'");
      }return true;
    });expect(await port.create('local')).toEqual({status:'STALE'});expect(f.db.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:0});
  }finally{f.db.close();}
});

test('SQL failure rolls back and empty or oversized histories do not create misleading snapshots',async()=>{
  const f=fixture();try {f.db.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_exports BEGIN SELECT RAISE(ABORT,'fixture failure'); END");const before=f.db.serialize();expect(await f.port().create('local')).toEqual({status:'UNAVAILABLE'});expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
  const empty=fixture(null);try {expect(await empty.port().create('local')).toEqual({status:'EMPTY'});}finally{empty.db.close();}
  const large=fixture();try {for(let n=2;n<=1001;n++)large.insertActivity('activity-'+n,n);let prompts=0;const before=large.db.serialize();expect(await large.port(async()=>{prompts++;return true;}).create('local')).toEqual({status:'LIMIT_EXCEEDED'});expect(prompts).toBe(0);expect(large.db.serialize().equals(before)).toBe(true);}finally{large.db.close();}
});

test('saved metadata is bounded to 20 and rejects aggregate JSON limits',()=>{
  const f=fixture();try {for(let n=0;n<21;n++)f.legacy({},new Date(Date.UTC(2026,10,29,0,0,n)).toISOString());const result=f.port().list('local');expect(result.items).toHaveLength(20);expect(result.truncated).toBe(true);}finally{f.db.close();}
  const large=fixture();try {for(let n=0;n<10;n++)large.legacy({records_json:' '.repeat(900000)+'[]'},new Date(Date.UTC(2026,10,29,0,0,n)).toISOString());expect(()=>large.port().list('local')).toThrow('AUDIT_SNAPSHOT_UNAVAILABLE');}finally{large.db.close();}
});

test.each(['task','work','attempt','grant'])('original Protected %s identity vetoes snapshot listing and creation',async kind=>{
  const f=fixture(),db=f.db;try {
    f.legacy();db.prepare('INSERT INTO protected_key_reservations VALUES (?,?,?,?,?,?,?,?)').run('protected','local','local','fixture-key','a'.repeat(64),'LINKED',stamp,stamp);
    db.prepare('INSERT INTO protected_payloads VALUES (?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','PROPOSAL',1,'fixture-key',Buffer.alloc(12),Buffer.from('fixture'),Buffer.alloc(16),stamp);
    db.prepare('INSERT INTO proposal_authority_refs VALUES (?,?,?,?,?,?)').run('protected','local','local','PROTECTED',1,stamp);
    db.prepare('INSERT INTO protected_proposal_bindings VALUES (?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','local','local','protected','fixture-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
    db.prepare('INSERT INTO protected_execution_bindings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','local','local','local','local','sha256:'+'c'.repeat(64),kind==='grant'?'local':'reserved-grant',kind==='task'?'local':'reserved-task',kind==='work'?'local':'reserved-work',kind==='attempt'?'local':'reserved-attempt','reserved-lease','reserved-request',stamp);
    const before=db.serialize();expect(()=>f.port().list('local')).toThrow('AUDIT_SNAPSHOT_UNAVAILABLE');expect(await f.port().create('local')).toEqual({status:'UNAVAILABLE'});expect(db.serialize().equals(before)).toBe(true);
  }finally{db.close();}
});

test('native owner lifetime is rechecked immediately before persistence',async()=>{
  const f=fixture();try {let current=true;const before=f.db.serialize();const port=f.port(async()=>{current=false;return true;},new ExclusivePromptGate(),()=>current);expect(await port.create('local')).toEqual({status:'STALE'});expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});

test('rejects ambiguous duplicate JSON keys even if the parsed checksum matches',()=>{
  const f=fixture();try {const records=[{kind:'ACTIVITY',...f.source}];const ambiguous=JSON.stringify(records).replace('"eventType":','"eventType":"discarded-secret","eventType":');f.legacy({records_json:ambiguous});expect(()=>f.port().list('local')).toThrow('AUDIT_SNAPSHOT_UNAVAILABLE');}finally{f.db.close();}
});

test.each(['actor','work','grant','proposal','digest'])('valid checksums cannot authorize forged V1 %s evidence',kind=>{
  const f=fixture();try {
    const activity={kind:'ACTIVITY',...f.source,eventType:'ACTIVITY_RECORDED',workItemId:kind==='work'?'foreign':'local',authorizationGrantId:kind==='grant'?'foreign':'local',proposalVersionId:kind==='proposal'?'foreign':'local'};
    const scope={workspaceId:'local',projectId:'local'};
    const contentDigest=createAuditExport({scope,generatedAt:'1970-01-01T00:00:00.000Z',records:[{kind:'LOCAL_ACTIVITY_PROFILE',version:1},activity]}).manifest.checksum;
    const receipt={kind:'LOCAL_AUDIT_APPROVAL',actorId:kind==='actor'?'other':'local-owner',purpose:'ACTIVITY_SNAPSHOT',approvedAt:stamp,contentDigest:kind==='digest'?'sha256:'+'f'.repeat(64):contentDigest};
    const records=[receipt,activity],audit=createAuditExport({scope,generatedAt:stamp,records});
    f.legacy({export_id:'local-activity-v1:'+contentDigest,record_count:2,records_json:JSON.stringify(records),checksum:audit.manifest.checksum});
    const before=f.db.serialize();expect(()=>f.port().list('local')).toThrow('AUDIT_SNAPSHOT_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
  }finally{f.db.close();}
});

test('legacy snapshots above the new creation count remain readable within byte limits',async()=>{
  const f=fixture();try {
    const records=[{kind:'ACTIVITY',...f.source}];
    for(let n=2;n<=1002;n++){const activityId='activity-'+n;f.insertActivity(activityId,n);records.push({kind:'ACTIVITY',...f.source,activityId,sequence:n});}
    const scope={workspaceId:'local',projectId:'local'},audit=createAuditExport({scope,generatedAt:stamp,records});
    const payload=JSON.stringify(records);expect(Buffer.byteLength(payload,'utf8')).toBeLessThan(1024*1024);
    f.legacy({export_id:'audit:'+audit.manifest.checksum,checksum:audit.manifest.checksum,record_count:records.length,records_json:payload});
    const before=f.db.serialize();expect(f.port().list('local').items[0]?.activityCount).toBe(1002);
    expect(await f.port().create('local')).toEqual({status:'LIMIT_EXCEEDED'});expect(f.db.serialize().equals(before)).toBe(true);
  }finally{f.db.close();}
});

test('replay preserves the original confirmation and generation time under a later clock',async()=>{
  const f=fixture();try {
    const saved=await f.port().create('local');
    const Constructor=Reflect.get(auditModule,'LocalAuditExports');
    const later=new Constructor(f.db,async()=>{throw Error('Replay must not request new consent');},new ExclusivePromptGate(),()=> '2026-12-01T00:00:00.000Z');
    const before=f.db.serialize(),replay=await later.create('local');expect(replay.status).toBe('EXISTING');expect(replay.snapshot).toEqual(saved.snapshot);expect(replay.snapshot?.generatedAt).toBe(stamp);expect(f.db.serialize().equals(before)).toBe(true);
    for(const projectId of ['foreign','missing'])expect(await later.create(projectId)).toEqual({status:'UNAVAILABLE'});
  }finally{f.db.close();}
});
