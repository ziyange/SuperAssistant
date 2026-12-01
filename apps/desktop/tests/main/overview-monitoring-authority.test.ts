import { expect, test } from 'vitest';
import { createFoundationDatabase, SqliteMonitoringStatusRepository } from '@super-assistant/persistence';
import * as module from '../../src/main/monitoring-status-ipc.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';
const stamp='2026-12-01T00:00:00.000Z';
function fixture(){
 const db=createFoundationDatabase(':memory:');
 for(const id of ['project_a','projectXa','other']) {
  const ws=id==='other'?'foreign':'local';
  db.prepare('INSERT OR IGNORE INTO workspaces VALUES(?,?,?,?,?,?,?)').run(ws,ws==='local'?'local-owner':'other',ws,'ACTIVE',stamp,stamp,1);
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,ws,id,'E:/'+id,'e:/'+id,'ACTIVE',null,1,stamp,stamp,1);
 }
 const raw=(id:string,project='project_a',ws='local')=>db.prepare('INSERT INTO raw_monitoring_events VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,ws,project,'source',id,'BUILD_FAILED',stamp,'private','sha256:'+'a'.repeat(64),stamp);
 const group=(id:string,key='project_a:BUILD')=>db.prepare('INSERT INTO event_aggregation_groups VALUES(?,?,?,?)').run(id,'project_a',key,stamp);
 // Exercise the actual pre-integration production repository for RED, not a missing export.
 const Constructor=Reflect.get(module,'LocalProjectMonitoring');
 const port=typeof Constructor==='function'?new Constructor(db):new SqliteMonitoringStatusRepository(db);
 return {db,raw,group,port};
}
test('monitoring IPC rejects noncanonical identity and forged scope',()=>{
 for(const projectId of ['x:y','x%','x y','local\n'])expect(()=>validateRequest({channel:'monitoring:status',payload:{projectId}})).toThrow();
 expect(()=>validateRequest({channel:'monitoring:status',payload:{projectId:'project_a',workspaceId:'local'}})).toThrow();
});
test('scoped monitoring counts literal underscore prefix and never returns payload',()=>{
 const f=fixture();try{
  f.raw('r');f.group('g');f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','r');
  for(const [id,key]of [['a','project_a:BUILD'],['b','projectXa:BUILD'],['c','project_a-extra:BUILD']])f.db.prepare('INSERT INTO follow_up_budget_decisions VALUES(?,?,?,?)').run(id,key,'COOLDOWN',stamp);
  const before=f.db.serialize();expect(f.port.get('project_a')).toEqual({rawEventCount:1,aggregateCount:1,blockedFollowUpCount:1,collector:'UNAVAILABLE'});expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}
});
test.each(['other','missing'])('unknown or foreign Project %s refuses rather than zero',id=>{const f=fixture();try{const before=f.db.serialize();expect(()=>f.port.get(id)).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test.each(['locked','ambiguous','missing'])('local Workspace %s refuses zero-write',mode=>{const f=fixture();try{
 if(mode==='locked')f.db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");
 if(mode==='ambiguous')f.db.exec("UPDATE workspaces SET owner_id='local-owner' WHERE workspace_id='foreign'");
 if(mode==='missing')f.db.exec("UPDATE workspaces SET owner_id='other' WHERE workspace_id='local'");
 const before=f.db.serialize();expect(()=>f.port.get('project_a')).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}});
test.each(['raw','prefix','lineage-project','lineage-workspace'])('inconsistent monitoring %s denies whole projection',mode=>{const f=fixture();try{
 if(mode==='raw')f.raw('r','project_a','foreign');
 else {f.group('g',mode==='prefix'?'other:BUILD':'project_a:BUILD');if(mode.startsWith('lineage')){f.raw('r',mode==='lineage-project'?'projectXa':'project_a',mode==='lineage-project'?'local':'foreign');f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','r');}}
 const before=f.db.serialize();expect(()=>f.port.get('project_a')).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
 }finally{f.db.close();}});
test.each(['ACTIVE','PAUSED','ARCHIVED'])('empty own %s Project remains inspectable',status=>{const f=fixture();try{f.db.prepare('UPDATE projects SET status=? WHERE project_id=?').run(status,'project_a');const before=f.db.serialize();expect(f.port.get('project_a')).toEqual({rawEventCount:0,aggregateCount:0,blockedFollowUpCount:0,collector:'UNAVAILABLE'});expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test('read failure is sanitized and zero-write',()=>{const f=fixture();try{f.db.exec('DROP TABLE follow_up_budget_decisions');const before=f.db.serialize();expect(()=>f.port.get('project_a')).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
