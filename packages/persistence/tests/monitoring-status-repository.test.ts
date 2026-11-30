import { expect, test } from 'vitest';
import { createFoundationDatabase } from '../src/sqlite/database.js';
import { SqliteMonitoringStatusRepository } from '../src/repositories/monitoring-status-repository.js';

test('projects only aggregate monitoring counts for a Project', () => {
  const database = createFoundationDatabase(':memory:');
  database.prepare("INSERT INTO workspaces VALUES ('workspace-1','local-owner','Local','ACTIVE','2026','2026',1)").run();
  database.prepare("INSERT INTO projects VALUES ('project-1','workspace-1','One','E:/one','e:/one','ACTIVE',NULL,1,'2026','2026',1)").run();
  database.prepare("INSERT INTO raw_monitoring_events VALUES ('raw-1','workspace-1','project-1','source-1','key-1','BUILD_FAILED','2026-08-22T00:00:00.000Z','{}','sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','2026-08-22T00:00:00.000Z')").run();
  database.prepare("INSERT INTO event_aggregation_groups VALUES ('group-1','project-1','project-1:BUILD_FAILED','2026-08-22T00:00:00.000Z')").run();
  database.prepare("INSERT INTO follow_up_budget_decisions VALUES ('decision-1','project-1:BUILD_FAILED','COOLDOWN','2026-08-22T00:00:00.000Z')").run();
  expect(new SqliteMonitoringStatusRepository(database).get('project-1','workspace-1')).toEqual({ rawEventCount: 1, aggregateCount: 1, blockedFollowUpCount: 1, collector: 'UNAVAILABLE' });
  database.close();
});

test('literal Project prefixes do not treat underscore as a SQL wildcard', () => {
  const db=createFoundationDatabase(':memory:');
  try {
    db.exec("INSERT INTO workspaces VALUES('w','local-owner','Local','ACTIVE','2026','2026',1)");
    db.exec("INSERT INTO projects VALUES('proj_x','w','One','E:/one','e:/one','ACTIVE',NULL,1,'2026','2026',1)");
    for(const [id,key] of [['own','proj_x:BUILD'],['similar','projax:BUILD'],['longer','proj_x_other:BUILD'],['case','PROJ_X:BUILD']])db.prepare('INSERT INTO follow_up_budget_decisions VALUES(?,?,?,?)').run(id,key,'BUDGET','2026');
    const before=db.serialize();
    expect(new SqliteMonitoringStatusRepository(db).get('proj_x','w').blockedFollowUpCount).toBe(1);
    expect(db.serialize().equals(before)).toBe(true);
  }finally{db.close();}
});

test('repository requires a real Project in the explicit Workspace rather than returning fake zero', () => {
  const db=createFoundationDatabase(':memory:');
  try { const repo=new SqliteMonitoringStatusRepository(db);expect(()=>repo.get('missing','w')).toThrow('MONITORING_STATUS_UNAVAILABLE'); }
  finally{db.close();}
});
