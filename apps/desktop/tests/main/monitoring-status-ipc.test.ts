import { expect, test } from 'vitest';
import { routeIpc } from '../../src/main/ipc-router.js';
import { createFoundationDatabase } from '@super-assistant/persistence';
import * as monitoringModule from '../../src/main/monitoring-status-ipc.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';

const stamp='2026-11-30T00:00:00.000Z';
function fixture(){
  const db=createFoundationDatabase(':memory:');
  for(const id of ['local','foreign']){
    db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(id,id==='local'?'local-owner':'other',id,'ACTIVE',stamp,stamp,1);
    db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',null,1,stamp,stamp,1);
  }
  const raw=(id:string,project='local',workspace='local')=>db.prepare('INSERT INTO raw_monitoring_events VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,workspace,project,'source',id,'BUILD_FAILED',stamp,'private-payload','sha256:'+'a'.repeat(64),stamp);
  const group=(id:string,project='local',key='local:BUILD_FAILED')=>db.prepare('INSERT INTO event_aggregation_groups VALUES(?,?,?,?)').run(id,project,key,stamp);
  const port=()=>{const Constructor=Reflect.get(monitoringModule,'LocalProjectMonitoring');expect(typeof Constructor).toBe('function');return new Constructor(db);};
  return {db,raw,group,port};
}

test('formal monitoring IPC permits only a bounded Project ID',()=>{
  for(const projectId of ['x:y','x%','x y','', 'x'.repeat(129),'local\n','x'.repeat(128)+'\n'])expect(()=>validateRequest({channel:'monitoring:status',payload:{projectId}})).toThrow();
  for(const extra of [{workspaceId:'local'},{actor:'local-owner'},{sql:'select 1'}])expect(()=>validateRequest({channel:'monitoring:status',payload:{projectId:'local',...extra}})).toThrow();
});

test('local Project monitoring derives Workspace and reads counts without writes or payload',()=>{
  const f=fixture();try{
    f.raw('r1');f.raw('r2');f.raw('foreign','foreign','foreign');f.group('g');
    f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','r1');
    f.db.prepare('INSERT INTO follow_up_budget_decisions VALUES(?,?,?,?)').run('d','local:BUILD_FAILED','COOLDOWN',stamp);
    const before=f.db.serialize();const result=f.port().get('local');
    expect(result).toEqual({rawEventCount:2,aggregateCount:1,blockedFollowUpCount:1,collector:'UNAVAILABLE'});
    expect(JSON.stringify(result)).not.toContain('private-payload');
    for(const id of ['foreign','missing'])expect(()=>f.port().get(id)).toThrow('MONITORING_STATUS_UNAVAILABLE');
    expect(f.db.serialize().equals(before)).toBe(true);
  }finally{f.db.close();}
});

test.each(['PAUSED','ARCHIVED'])('own %s Project stays inspectable without authorizing follow-up',status=>{
  const f=fixture();try{f.db.prepare('UPDATE projects SET status=? WHERE project_id=?').run(status,'local');const before=f.db.serialize();expect(f.port().get('local')).toEqual({rawEventCount:0,aggregateCount:0,blockedFollowUpCount:0,collector:'UNAVAILABLE'});expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});

test.each(['locked','ambiguous','missing'])('refuses %s local Workspace without writing',mode=>{
  const f=fixture();try{
    if(mode==='locked')f.db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");
    if(mode==='ambiguous')f.db.exec("UPDATE workspaces SET owner_id='local-owner' WHERE workspace_id='foreign'");
    if(mode==='missing')f.db.exec("UPDATE workspaces SET owner_id='other' WHERE workspace_id='local'");
    const before=f.db.serialize();expect(()=>f.port().get('local')).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
  }finally{f.db.close();}
});

test.each(['raw-workspace','group-prefix','lineage-project','lineage-workspace','lineage-unregistered-project'])('refuses inconsistent monitoring identity: %s',kind=>{
  const f=fixture();try{
    if(kind==='raw-workspace')f.raw('r','local','foreign');
    else{
      f.group('g','local',kind==='group-prefix'?'foreign:BUILD':'local:BUILD');
      if(kind==='lineage-project'){f.raw('r','foreign','foreign');f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','r');}
      if(kind==='lineage-workspace'){f.raw('r','local','foreign');f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','r');}
      if(kind==='lineage-unregistered-project'){
        // The legacy schema has no FK on Project; a group may reference a raw row whose identity is inconsistent.
        f.raw('r','missing','local');f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','r');
      }
    }
    const before=f.db.serialize();expect(()=>f.port().get('local')).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);
  }finally{f.db.close();}
});

test('retains the foreign key against a missing raw lineage identity',()=>{
  const f=fixture();try{f.group('g');const before=f.db.serialize();expect(()=>f.db.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('g','missing')).toThrow('FOREIGN KEY');expect(f.db.serialize().equals(before)).toBe(true);expect(f.port().get('local').aggregateCount).toBe(1);}finally{f.db.close();}
});

test('database read failure is sanitized and cannot write or fabricate counts',()=>{
  const f=fixture();try{f.db.exec('DROP TABLE follow_up_budget_decisions');const before=f.db.serialize();expect(()=>f.port().get('local')).toThrow('MONITORING_STATUS_UNAVAILABLE');expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}
});

test('routes a read-only redacted monitoring status projection', async () => {
  const onboarding = { get: async () => ({ completed: false }), set: async () => ({ completed: false }) };
  const monitoring = { get: (projectId: string) => ({ rawEventCount: projectId === 'project-1' ? 3 : 0, aggregateCount: 1, blockedFollowUpCount: 2, collector: 'UNAVAILABLE' as const }) };
  await expect(routeIpc({ channel: 'monitoring:status', payload: { projectId: 'project-1' } }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, monitoring)).resolves.toEqual({ monitoring: { rawEventCount: 3, aggregateCount: 1, blockedFollowUpCount: 2, collector: 'UNAVAILABLE' } });
  await expect(routeIpc({ channel: 'monitoring:status', payload: { projectId: 'project-1', payload: '{}' } }, onboarding, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, monitoring)).rejects.toThrow('IPC channel or payload is not allowed.');
});
