import { expect, test, vi } from 'vitest';
import { deepStrictEqual } from 'node:assert';
import Database from 'better-sqlite3';
import { createProposalVersion } from '@super-assistant/domain';
import { SqliteOutboxRepository, SqliteProposalRepository, createFoundationDatabase } from '@super-assistant/persistence';
import * as recoveryService from '../../src/main/recovery-service.js';
import { reconcileAfterRestart } from '../../src/main/recovery-service.js';

test('keeps dispatch disabled when a restarted adapter has no durable attempt result', async () => {
  const recovery = await reconcileAfterRestart(
    [{ attemptId: 'attempt-1', state: 'UNKNOWN', lastSequence: 2 }],
    { status: async () => 'RUNNING', events: async () => 'AVAILABLE', result: async () => 'MISSING' }
  );

  expect(recovery).toEqual({ mode: 'DEGRADED_READ_ONLY', attempts: [{ attemptId: 'attempt-1', state: 'RECONCILING', dispatchAllowed: false, mode: 'READ_ONLY' }] });
});

test('reports normal read-only diagnostics after a durable terminal result', async () => {
  const recovery = await reconcileAfterRestart(
    [{ attemptId: 'attempt-1', state: 'RECONCILING', lastSequence: 2 }],
    { status: async () => 'UNAVAILABLE', events: async () => 'AVAILABLE', result: async () => 'CANCELLED' }
  );

  expect(recovery).toEqual({ mode: 'NORMAL', attempts: [{ attemptId: 'attempt-1', state: 'CANCELLED', dispatchAllowed: false, mode: 'READ_ONLY' }] });
});

const created = '2026-08-13T00:00:00.000Z';

function ownerIdentityFixture(kind: 'raw' | 'null' | 'blob' | 'empty' | 'unicode'): Database.Database {
  const db = createFoundationDatabase(':memory:');
  const workspace = kind === 'unicode' ? '本地工作区' : '\ufffd';
  const actor = kind === 'unicode' ? 'local-owner' : 'other-owner';
  db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(workspace, actor, 'Scope', 'ACTIVE', created, created, 1);
  if (kind === 'raw') {
    db.prepare("INSERT INTO workspaces VALUES (CAST(x'80' AS TEXT),?,?,?,?,?,?)").run('local-owner', 'Bad identity', 'ACTIVE', created, created, 1);
  } else if (kind !== 'unicode') {
    const key = kind === 'null' ? null : kind === 'blob' ? new Uint8Array([0x6c]) : '';
    db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(key, 'local-owner', 'Bad identity', 'ACTIVE', created, created, 1);
  }
  db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('owner-agent', workspace, 'Codex', '1', 'UNAVAILABLE', 'PAUSED', null, 1);
  db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('owner-project', workspace, 'Project', 'E:/owner-fixture', 'e:/owner-fixture', 'ACTIVE', 'owner-agent', 1, created, created, 1);
  db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('owner-function', 'owner-agent', 'Develop', '1', 'ACTIVE');
  for (const [id, state, delivery] of [['owner-claimed', 'DISPATCH_PENDING', 'DISPATCHING'], ['owner-running', 'RUNNING', 'ACKNOWLEDGED']]) {
    const proposal = createProposalVersion({
      proposalVersionId: 'proposal-' + id, workspaceId: workspace, projectId: 'owner-project', agentId: 'owner-agent', functionId: 'owner-function',
      objective: 'Owner recovery fixture', actions: ['COMMAND'], projectSnapshotVersion: '1', agentVersion: '1', functionVersion: '1',
      capabilityVersion: '1', baselineCommit: '0'.repeat(40), expiresAt: '2026-08-14T00:00:00.000Z', createdAt: created
    });
    new SqliteProposalRepository(db).save(proposal);
    db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('grant-' + id, proposal.proposalVersionId, proposal.digest, actor, 'grant-key-' + id, '["COMMAND"]', 'CONSUMED', created, proposal.expiresAt);
    db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run('task-' + id, workspace, 'owner-project', proposal.proposalVersionId, 'grant-' + id, 'QUEUED', created);
    db.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run('work-' + id, 'task-' + id, 'owner-agent', 'owner-function', 'WAITING');
    db.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run(id, 'work-' + id, 'request-' + id, 'key-' + id, state, 4, created);
    db.prepare('INSERT INTO outbox(message_id,attempt_id,request_id,idempotency_key,message_type,payload_json,state,created_at,claim_token) VALUES (?,?,?,?,?,?,?,?,?)')
      .run('message-' + id, id, 'request-' + id, 'outbox-key-' + id, 'start', '{}', delivery, created, delivery === 'DISPATCHING' ? 'old-claim' : null);
    db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES (?,?,?,?,?,?)').run('lease-' + id, 'project:' + id, id, 1, 'ACTIVE', created);
  }
  return db;
}

test.each(['raw', 'null', 'blob', 'empty'] as const)('startup refuses %s local Owner identity before either generic recovery update', kind => {
  const db = ownerIdentityFixture(kind);
  const recovery = vi.spyOn(SqliteOutboxRepository.prototype, 'recoverInterrupted');
  try {
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    const before = db.serialize();
    expect.soft(() => recoveryService.recoverLocalStartup(db)).toThrow('Local workspace identity is invalid.');
    expect.soft(recovery).not.toHaveBeenCalled();
    deepStrictEqual(db.serialize(), before);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    expect(db.inTransaction).toBe(false);
  } finally { recovery.mockRestore(); db.close(); }
});

test('startup preserves legitimate Unicode Owner recovery and idempotency', () => {
  const db = ownerIdentityFixture('unicode');
  try {
    const retained = () => ['authorization_grants', 'resource_leases'].map(table => db.prepare('SELECT * FROM ' + table).all());
    const before = retained();
    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 1, inFlightAttempts: 1 });
    expect(db.prepare('SELECT state FROM execution_attempts').pluck().all()).toEqual(['UNKNOWN', 'UNKNOWN']);
    expect(db.prepare('SELECT state,claim_token FROM outbox ORDER BY attempt_id').all()).toEqual([
      { state: 'RECONCILING', claim_token: null }, { state: 'ACKNOWLEDGED', claim_token: null }
    ]);
    deepStrictEqual(retained(), before);
    const after = db.serialize();
    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 0, inFlightAttempts: 0 });
    deepStrictEqual(db.serialize(), after);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally { db.close(); }
});

test.each(['missing', 'locked', 'ambiguous'] as const)('startup keeps the existing no-op policy for %s local Owner', kind => {
  const db = startupFixture();
  try {
    if (kind === 'missing') db.prepare("UPDATE workspaces SET owner_id='other-owner' WHERE workspace_id='local'").run();
    if (kind === 'locked') db.prepare("UPDATE workspaces SET status='LOCKED' WHERE workspace_id='local'").run();
    if (kind === 'ambiguous') db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run('second-local', 'local-owner', 'Second', 'ACTIVE', created, created, 1);
    const before = db.serialize();
    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 0, inFlightAttempts: 0 });
    deepStrictEqual(db.serialize(), before);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally { db.close(); }
});

function seedAttempt(db: Database.Database, workspace: string, id: string, attemptState: string, outboxState: string): void {
  const proposal = `proposal-${id}`;
  const grant = `grant-${id}`;
  const task = `task-${id}`;
  const work = `work-${id}`;
  const project = `project-${workspace}`;
  const agent = `agent-${workspace}`;
  const fn = `function-${workspace}`;
  const reviewed = createProposalVersion({
    proposalVersionId: proposal, workspaceId: workspace, projectId: project, agentId: agent, functionId: fn,
    objective: 'Fixture goal', actions: ['COMMAND'], projectSnapshotVersion: '1', agentVersion: '1', functionVersion: '1',
    capabilityVersion: '1', baselineCommit: '0'.repeat(40), expiresAt: '2026-08-14T00:00:00.000Z', createdAt: created
  });
  new SqliteProposalRepository(db).save(reviewed);
  db.prepare('INSERT INTO authorization_grants VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    grant, proposal, reviewed.digest, workspace === 'local' ? 'local-owner' : 'other-owner', `grant-key-${id}`, '["COMMAND"]',
    'CONSUMED', created, '2026-08-14T00:00:00.000Z'
  );
  db.prepare('INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?)').run(task, workspace, project, proposal, grant, 'QUEUED', created);
  db.prepare('INSERT INTO work_items VALUES (?, ?, ?, ?, ?)').run(work, task, agent, fn, 'WAITING');
  db.prepare('INSERT INTO execution_attempts VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, work, `request-${id}`, `attempt-key-${id}`, attemptState, 4, created);
  db.prepare('INSERT INTO outbox (message_id, attempt_id, request_id, idempotency_key, message_type, payload_json, state, created_at, claim_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    `message-${id}`, id, `request-${id}`, `outbox-key-${id}`, 'start', JSON.stringify({ attempt_id: id }), outboxState, created,
    outboxState === 'DISPATCHING' ? `old-token-${id}` : null
  );
  db.prepare('INSERT INTO resource_leases (lease_id, resource_key, attempt_id, fencing_token, state, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    `lease-${id}`, `project:${id}`, id, 1, 'ACTIVE', created
  );
}

function startupFixture(): Database.Database {
  const db = createFoundationDatabase(':memory:');
  for (const workspace of ['local', 'foreign']) {
    db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)').run(workspace, workspace === 'local' ? 'local-owner' : 'other-owner', workspace, 'ACTIVE', created, created, 1);
    db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('agent-' + workspace, workspace, 'Codex', '1', 'UNAVAILABLE', 'PAUSED', null, 1);
    db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?,?)').run('project-' + workspace, workspace, 'Fixture', 'E:/' + workspace, 'e:/' + workspace, 'ACTIVE', 'agent-' + workspace, 1, created, created, 1);
    db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('function-' + workspace, 'agent-' + workspace, 'Fixture', '1', 'ACTIVE');
  }
  seedAttempt(db, 'local', 'claimed', 'DISPATCH_PENDING', 'DISPATCHING');
  seedAttempt(db, 'local', 'running', 'RUNNING', 'ACKNOWLEDGED');
  return db;
}

test.each(['missing', 'wrong Workspace', 'wrong Project'])(
  'startup does not guess Legacy authority from %s registry identity', kind => {
    const db = startupFixture();
    try {
      // A deliberately inconsistent disposable database is a denial corpus, not valid issuance.
      db.pragma('foreign_keys = OFF');
      db.exec('DROP TRIGGER proposal_authority_refs_immutable_update; DROP TRIGGER proposal_authority_refs_immutable_delete');
      if (kind === 'missing') db.exec("DELETE FROM proposal_authority_refs WHERE proposal_version_id='proposal-running'");
      else db.prepare('UPDATE proposal_authority_refs SET ' + (kind === 'wrong Workspace' ? 'workspace_id' : 'project_id') + '=? WHERE proposal_version_id=?')
        .run(kind === 'wrong Workspace' ? 'foreign' : 'project-foreign', 'proposal-running');
      const before = ['execution_attempts', 'authorization_grants', 'resource_leases'].map(table => db.prepare('SELECT * FROM ' + table + (table === 'execution_attempts' ? " WHERE attempt_id='running'" : '')).all());
      expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 1, inFlightAttempts: 0 });
      expect(['execution_attempts', 'authorization_grants', 'resource_leases'].map(table => db.prepare('SELECT * FROM ' + table + (table === 'execution_attempts' ? " WHERE attempt_id='running'" : '')).all())).toEqual(before);
      expect(db.prepare("SELECT state,claim_token FROM outbox WHERE attempt_id='claimed'").get()).toEqual({ state: 'RECONCILING', claim_token: null });
      expect(db.prepare("SELECT state,claim_token FROM outbox WHERE attempt_id='running'").get()).toEqual({ state: 'ACKNOWLEDGED', claim_token: null });
      expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 0, inFlightAttempts: 0 });
    } finally { db.close(); }
  }
);

test('startup rolls back the already quarantined Legacy claim if later Attempt isolation fails', () => {
  const db = startupFixture();
  try {
    db.exec("CREATE TRIGGER fixture_startup_abort BEFORE UPDATE OF state ON execution_attempts WHEN OLD.attempt_id='running' AND NEW.state='UNKNOWN' BEGIN SELECT RAISE(ABORT,'fixture startup failure'); END");
    const before = db.serialize();
    expect(() => recoveryService.recoverLocalStartup(db)).toThrow('fixture startup failure');
    expect(db.serialize().equals(before)).toBe(true);
    expect(db.inTransaction).toBe(false);
  } finally { db.close(); }
});

test('startup refuses a missing authority registry without changing Attempts or Outbox', () => {
  const db = startupFixture();
  try {
    db.pragma('foreign_keys = OFF');
    db.exec('DROP TABLE proposal_authority_refs');
    const before = db.serialize();
    expect(() => recoveryService.recoverLocalStartup(db)).toThrow('proposal_authority_refs');
    expect(db.serialize().equals(before)).toBe(true);
    expect(db.inTransaction).toBe(false);
  } finally { db.close(); }
});

test('desktop startup quarantines local interrupted work exactly once and keeps it out of the dispatcher', () => {
  const original = createFoundationDatabase(':memory:');
  let saved: ReturnType<Database.Database['serialize']>;
  try {
    const add = original.prepare('INSERT INTO workspaces VALUES (?, ?, ?, ?, ?, ?, ?)');
    add.run('local', 'local-owner', 'Local', 'ACTIVE', created, created, 1);
    add.run('foreign', 'other-owner', 'Foreign', 'ACTIVE', created, created, 1);
    for (const scope of ['local', 'foreign']) {
      original.prepare('INSERT INTO agents VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(`agent-${scope}`, scope, 'Codex', '1', 'UNAVAILABLE', 'PAUSED', null, 1);
      original.prepare('INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        `project-${scope}`, scope, 'Fixture', `E:/${scope}`, `e:/${scope}`, 'ACTIVE', `agent-${scope}`, 1, created, created, 1
      );
      original.prepare('INSERT INTO functions VALUES (?, ?, ?, ?, ?)').run(`function-${scope}`, `agent-${scope}`, 'Fixture', '1', 'ACTIVE');
    }
    seedAttempt(original, 'local', 'claimed', 'DISPATCH_PENDING', 'DISPATCHING');
    seedAttempt(original, 'local', 'running', 'RUNNING', 'ACKNOWLEDGED');
    seedAttempt(original, 'local', 'pending', 'DISPATCH_PENDING', 'PENDING');
    seedAttempt(original, 'local', 'terminal', 'SUCCEEDED', 'DISPATCHING');
    seedAttempt(original, 'foreign', 'foreign', 'RUNNING', 'DISPATCHING');
    saved = original.serialize();
  } finally { original.close(); }

  const db = new Database(saved);
  try {
    const attempt = (id: string) => db.prepare('SELECT state, last_sequence FROM execution_attempts WHERE attempt_id = ?').get(id);
    const message = (id: string) => db.prepare('SELECT state, claim_token FROM outbox WHERE attempt_id = ?').get(id);
    const leases = db.prepare('SELECT * FROM resource_leases ORDER BY lease_id');
    const grants = db.prepare('SELECT * FROM authorization_grants ORDER BY grant_id');
    const before = { leases: leases.all(), grants: grants.all() };
    db.prepare("UPDATE workspaces SET status = 'LOCKED' WHERE workspace_id = 'local'").run();
    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 0, inFlightAttempts: 0 });
    expect(message('claimed')).toEqual({ state: 'DISPATCHING', claim_token: 'old-token-claimed' });
    db.prepare("UPDATE workspaces SET status = 'ACTIVE', owner_id = 'local-owner'").run();
    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 0, inFlightAttempts: 0 });
    expect(message('claimed')).toEqual({ state: 'DISPATCHING', claim_token: 'old-token-claimed' });
    db.prepare("UPDATE workspaces SET owner_id = 'other-owner' WHERE workspace_id = 'foreign'").run();

    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 2, inFlightAttempts: 1 });
    expect(attempt('claimed')).toEqual({ state: 'UNKNOWN', last_sequence: 4 });
    expect(attempt('running')).toEqual({ state: 'UNKNOWN', last_sequence: 4 });
    expect(attempt('pending')).toEqual({ state: 'DISPATCH_PENDING', last_sequence: 4 });
    expect(attempt('terminal')).toEqual({ state: 'SUCCEEDED', last_sequence: 4 });
    expect(attempt('foreign')).toEqual({ state: 'RUNNING', last_sequence: 4 });
    expect(message('claimed')).toEqual({ state: 'RECONCILING', claim_token: null });
    expect(message('foreign')).toEqual({ state: 'DISPATCHING', claim_token: 'old-token-foreign' });
    expect(message('running')).toEqual({ state: 'ACKNOWLEDGED', claim_token: null });
    expect(recoveryService.recoverLocalStartup(db)).toEqual({ orphanedClaims: 0, inFlightAttempts: 0 });
    const outbox = new SqliteOutboxRepository(db);
    expect(outbox.acknowledge('message-claimed', 'old-token-claimed')).toBe(false);
    expect(outbox.claimNext()?.attemptId).toBe('pending');
    expect(outbox.claimNext()).toBeNull();
    expect(leases.all()).toEqual(before.leases);
    expect(grants.all()).toEqual(before.grants);
    expect(db.prepare('SELECT COUNT(*) AS count FROM execution_attempts').get()).toEqual({ count: 5 });
  } finally { db.close(); }
});
