import { Buffer } from 'node:buffer';
import { expect, test } from 'vitest';
import Database from 'better-sqlite3';
import { createDecision, createProposalVersion } from '@super-assistant/domain';
import { createFoundationDatabase, SqliteDecisionRepository, SqliteExecutionRepository } from '../src/index.js';
import { applyMigrations, foundationMigrations } from '../src/sqlite/migration-runner.js';

const stamp = '2026-12-05T00:00:00.000Z';
function fixture() {
  const db = createFoundationDatabase(':memory:');
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('ws', 'local-owner', 'Workspace', 'ACTIVE', stamp, stamp, 1);
  db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('agent', 'ws', 'Agent', '1', 'CONNECTED', 'AVAILABLE', null, 1);
  db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('project', 'ws', 'Project', 'E:/fixture', 'e:/fixture', 'ACTIVE', 'agent', 1, stamp, stamp, 1);
  db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('fn', 'agent', 'Function', '1', 'ACTIVE');
  const p = createProposalVersion({ proposalVersionId: 'proposal', workspaceId: 'ws', projectId: 'project', agentId: 'agent', functionId: 'fn', objective: 'Approved task', actions: ['FILE_WRITE'], projectSnapshotVersion: '1', agentVersion: '1', functionVersion: '1', capabilityVersion: '1', baselineCommit: 'base', createdAt: stamp, expiresAt: '2026-12-06T00:00:00.000Z' });
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId, p.workspaceId, p.projectId, p.agentId, p.functionId, p.objective, JSON.stringify(p.actions), p.projectSnapshotVersion, p.agentVersion, p.functionVersion, p.capabilityVersion, p.baselineCommit, p.expiresAt, p.createdAt, p.digest);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('grant', 'proposal', p.digest, 'local-owner', 'confirmation', '["FILE_WRITE"]', 'ISSUED', stamp, p.expiresAt);
  new SqliteExecutionRepository(db, () => stamp).createAuthorizedExecution({ taskId: 'task', workItemId: 'work', attemptId: 'attempt', leaseId: 'lease', requestId: 'request', idempotencyKey: 'start', workspaceId: 'ws', projectId: 'project', agentId: 'agent', functionId: 'fn', proposalVersionId: 'proposal', authorizationGrantId: 'grant', resourceKey: 'project:project', fencingToken: 1, createdAt: stamp });
  db.exec("UPDATE outbox SET state='ACKNOWLEDGED'; UPDATE execution_attempts SET state='RUNNING'");
  const repo = new SqliteDecisionRepository(db);
  repo.create(createDecision({ decisionId: 'decision', workspaceId: 'ws', projectId: 'project', taskId: 'task', workItemId: 'work', question: 'Awaiting input', level: 'L3', createdAt: stamp }));
  return db;
}
function schema(db: Database.Database) {
  expect(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='decision_request_bindings'").get()).toEqual({ n: 1 });
}
function bind(db: Database.Database, decision = 'decision', attempt = 'attempt', request = 'b'.repeat(64)) {
  db.prepare('INSERT INTO decision_request_bindings(decision_id,attempt_id,session_hash,request_hash,payload_hash,authority_hash,created_at) VALUES(?,?,?,?,?,?,?)').run(decision, attempt, 'a'.repeat(64), request, 'c'.repeat(64), 'd'.repeat(64), stamp);
}

test('migration 036 adds immutable request bindings while preserving every existing table row', () => {
  const db = new Database(':memory:'); db.pragma('foreign_keys = ON');
  try {
    applyMigrations(db, foundationMigrations.filter(m => m.version <= 35));
    db.exec('INSERT INTO onboarding_state VALUES(1,1)');
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'schema_migrations'").all() as { name: string }[]).map(r => r.name);
    const snapshot = () => tables.map(name => [name, db.prepare('SELECT * FROM "' + name + '"').all()]);
    const before = snapshot(); applyMigrations(db); schema(db);
    expect(snapshot()).toEqual(before); expect(db.pragma('foreign_key_check')).toEqual([]);
    const bytes = db.serialize(); applyMigrations(db); expect(db.serialize().equals(bytes)).toBe(true);
    expect(db.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
  } finally { db.close(); }
});

test('a binding stores hashes and the original Attempt without mutating execution or lease state', () => {
  const db = fixture();
  try {
    schema(db); const before = db.prepare('SELECT * FROM execution_attempts').all(), leases = db.prepare('SELECT * FROM resource_leases').all();
    bind(db); expect(db.prepare('SELECT attempt_id FROM decision_request_bindings').get()).toEqual({ attempt_id: 'attempt' });
    expect(db.prepare('SELECT * FROM execution_attempts').all()).toEqual(before); expect(db.prepare('SELECT * FROM resource_leases').all()).toEqual(leases);
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1); expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally { db.close(); }
});

test('bindings and bound Decision identity cannot be changed, deleted or replaced', () => {
  const db = fixture();
  try {
    schema(db); bind(db); const bytes = db.serialize();
    for (const sql of ["UPDATE decision_request_bindings SET payload_hash='" + 'e'.repeat(64) + "'", 'DELETE FROM decision_request_bindings', 'INSERT OR REPLACE INTO decision_request_bindings SELECT * FROM decision_request_bindings', "UPDATE decisions SET question='replacement' WHERE decision_id='decision'", "UPDATE decisions SET work_item_id='other' WHERE decision_id='decision'"]) {
      expect(() => db.exec(sql)).toThrow(); expect(db.serialize().equals(bytes)).toBe(true);
    }
  } finally { db.close(); }
});

test('one session request cannot be rebound to a second Decision', () => {
  const db = fixture();
  try {
    schema(db); bind(db);
    new SqliteDecisionRepository(db).create({ ...createDecision({ decisionId: 'second', workspaceId: 'ws', projectId: 'project', taskId: 'task', workItemId: 'work', question: 'Second input', level: 'L3', createdAt: stamp }), fingerprint: 'another-fingerprint' });
    const before = db.serialize(); expect(() => bind(db, 'second')).toThrow(); expect(db.serialize().equals(before)).toBe(true);
  } finally { db.close(); }
});

test.each(['UNKNOWN', 'RECONCILING', 'SUCCEEDED'])('a %s Attempt cannot acquire a new request binding', state => {
  const db = fixture();
  try { schema(db); db.prepare('UPDATE execution_attempts SET state=?').run(state); const bytes = db.serialize(); expect(() => bind(db)).toThrow(); expect(db.serialize().equals(bytes)).toBe(true); }
  finally { db.close(); }
});

test('a Decision cannot bind an unrelated Attempt or changed Workspace', () => {
  const db = fixture();
  try {
    schema(db); db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('other', 'work', 'other-request', 'other-key', 'RUNNING', 0, stamp);
    db.prepare("UPDATE decisions SET workspace_id='wrong'").run(); const before = db.serialize(); expect(() => bind(db, 'decision', 'other')).toThrow(); expect(db.serialize().equals(before)).toBe(true);
  } finally { db.close(); }
});


test.each(['task','work','attempt','grant'] as const)('an immutable Protected %s reservation vetoes a currently valid Legacy request binding', kind => {
  const db = fixture();
  try {
    db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected','ws','project','test-key','a'.repeat(64),'LINKED',stamp,stamp);
    db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected','ws','project','PROPOSAL',1,'test-key',Buffer.alloc(12),Buffer.from('opaque'),Buffer.alloc(16),stamp);
    db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected','ws','project','PROTECTED',1,stamp);
    db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED','ws','project','protected','test-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
    db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected','ws','project','agent','fn','sha256:'+'a'.repeat(64),kind==='grant'?'grant':'reserved-grant',kind==='task'?'task':'reserved-task',kind==='work'?'work':'reserved-work',kind==='attempt'?'attempt':'reserved-attempt','reserved-lease','reserved-request',stamp);
    const before = db.serialize(); expect(() => bind(db)).toThrow('scope rejected'); expect(db.serialize()).toEqual(before);
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1); expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally { db.close(); }
});
