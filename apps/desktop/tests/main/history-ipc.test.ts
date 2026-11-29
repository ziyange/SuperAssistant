import { expect, test } from 'vitest';
import { projectChangesForRenderer, projectHistoryForRenderer } from '../../src/main/history-ipc.js';
import * as historyModule from '../../src/main/history-ipc.js';
import { createFoundationDatabase } from '@super-assistant/persistence';
import { validateRequest } from '../../src/main/ipc-schemas.js';

test('history IPC accepts only a Task identifier rather than caller authority', () => {
  expect(validateRequest({ channel: 'history:list', payload: { taskId: 'task-1' } })).toEqual({ channel: 'history:list', payload: { taskId: 'task-1' } });
  expect(() => validateRequest({ channel: 'history:list', payload: { taskId: 'task-1', workspaceId: 'foreign', projectId: 'foreign' } })).toThrow();
});

test('local Task history derives authority, rejects foreign scope and bounds untrusted records without writes', () => {
  const db = createFoundationDatabase(':memory:');
  try {
    for (const id of ['local', 'foreign']) {
      db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(id,id === 'local' ? 'local-owner' : 'other',id,'ACTIVE','2026','2026',1);
      db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run(id,id,'Codex','1','UNAVAILABLE','PAUSED',null,1);
      db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,'E:/'+id,'e:/'+id,'ACTIVE',id,1,'2026','2026',1);
      db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
      db.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,id,id,'fixture','["COMMAND"]','1','1','1','1','a'.repeat(40),'2027','2026','sha256:'+(id === 'local' ? 'a' : 'b').repeat(64));
      db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run(id,id,'sha256:'+(id === 'local' ? 'a' : 'b').repeat(64),'local-owner',id,'["COMMAND"]','CONSUMED','2026','2027');
      db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,id,'QUEUED','2026');
      db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run(id,id,id,id,'WAITING');
      db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run(id,id,id,id,'RUNNING',0,'2026');
    }
    for (let n=0;n<102;n++) db.prepare('INSERT INTO activity_history VALUES (?,?,?,?,?,?,?,?)').run('a'+n,'local','local','local','local',n+1,'untrusted secret event','2026');
    db.prepare('INSERT INTO activity_history VALUES (?,?,?,?,?,?,?,?)').run('mismatch','local','local','local','foreign',200,'EXECUTION_STARTED','2026');
    db.prepare('INSERT INTO human_history VALUES (?,?,?,?,?,?,?,?,?)').run('h','local','local','local',null,'local-owner','PROPOSAL_CONFIRMED','local','2026');
    db.prepare('INSERT INTO decisions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('decision','local','local','local','local','question','L3','fingerprint','RESOLVED','resolution','key','local-owner','ALLOW','2026','2026');
    db.prepare('INSERT INTO human_history VALUES (?,?,?,?,?,?,?,?,?)').run('decision-human','local','local','local','decision','local-owner','DECISION_RESOLVED','decision','2026');
    db.prepare('INSERT INTO human_history VALUES (?,?,?,?,?,?,?,?,?)').run('wrong-source','local','local','local','decision','local-owner','DECISION_RESOLVED','foreign-decision','2026');
    db.prepare('INSERT INTO human_history VALUES (?,?,?,?,?,?,?,?,?)').run('proposal-extra-link','local','local','local','foreign-decision','local-owner','PROPOSAL_CONFIRMED','local','2026');
    const Constructor = Reflect.get(historyModule, 'LocalTaskHistory');
    expect(typeof Constructor).toBe('function');
    const reader = new Constructor(db), before = db.serialize();
    const result = reader.read('local');
    expect(result.activity).toHaveLength(100);
    expect(result.truncated).toBe(true);
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(JSON.stringify(result)).not.toContain('mismatch');
    expect(result.human).toHaveLength(3);
    expect(JSON.stringify(result.human)).not.toContain('foreign-decision');
    expect(result.human.find((row: { historyId: string }) => row.historyId==='decision-human')?.decisionId).toBe('decision');
    expect(result.human.find((row: { historyId: string }) => row.historyId==='h')).not.toHaveProperty('decisionId');
    for (const id of ['foreign','missing']) expect(() => reader.read(id)).toThrow();
    expect(db.serialize()).toEqual(before);
    db.exec("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'");
    expect(() => reader.read('local')).toThrow();
    db.exec("UPDATE workspaces SET status='ACTIVE',owner_id='local-owner'");
    expect(() => reader.read('local')).toThrow();
  } finally { db.close(); }
});

test('projects scoped history and change evidence without credentials or internal project data', () => {
  expect(projectHistoryForRenderer({ listForTask: () => ({ activity: [{ activityId: 'a-1', workspaceId: 'workspace-1', projectId: 'project-1', taskId: 'task-1', attemptId: 'attempt-1', sequence: 1, eventType: 'START', occurredAt: 'now' }], human: [{ historyId: 'h-1', workspaceId: 'workspace-1', projectId: 'project-1', taskId: 'task-1', actorId: 'user-1', action: 'DECISION_RESOLVED', sourceVersion: 'decision-1', occurredAt: 'now' }] }) }, { workspaceId: 'workspace-1', projectId: 'project-1', taskId: 'task-1' })).toEqual({ activity: [{ activityId: 'a-1', attemptId: 'attempt-1', sequence: 1, eventType: 'START', occurredAt: 'now' }], human: [{ historyId: 'h-1', actorId: 'user-1', action: 'DECISION_RESOLVED', occurredAt: 'now' }] });
  expect(projectChangesForRenderer({ listForProject: () => [{ changeId: 'c-1', workspaceId: 'workspace-1', projectId: 'project-1', taskId: 'task-1', workItemId: 'w-1', attemptId: 'a-1', agentId: 'agent-1', authorizationGrantId: 'grant-1', resourceKey: 'worktree:project-1', baselineRevision: 'base', resultRevision: 'result', status: 'APPLIED', createdAt: 'now' }] }, { workspaceId: 'workspace-1', projectId: 'project-1' })).toEqual([{ changeId: 'c-1', taskId: 'task-1', resourceKey: 'worktree:project-1', baselineRevision: 'base', resultRevision: 'result', status: 'APPLIED', createdAt: 'now' }]);
});
