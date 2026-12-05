import { deepStrictEqual } from 'node:assert';
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, expect, test, vi } from 'vitest';
import { createFoundationDatabase, createFoundationDatabaseAsync } from '../src/sqlite/database.js';
import { applyMigrations, foundationMigrations } from '../src/sqlite/migration-runner.js';

const folders: string[] = [];
const workIndex = 'work_items_task_identity', attemptIndex = 'execution_attempts_work_identity';
afterEach(() => {
  vi.restoreAllMocks();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});
function ownedPath() {
  const folder = mkdtempSync(join(tmpdir(), 'sa-identity-indexes-')); folders.push(folder);
  return { folder, path: join(folder, 'control.sqlite') };
}
function legacy(path: string) {
  const db = new Database(':memory:'); db.pragma('foreign_keys = ON');
  applyMigrations(db, foundationMigrations.filter(item => item.version <= 34));
  db.exec("INSERT INTO workspaces VALUES('w','local-owner','Local','ACTIVE','2026','2026',1);" +
    "INSERT INTO agents VALUES('a','w','Agent','1','UNAVAILABLE','PAUSED',NULL,1);" +
    "INSERT INTO functions VALUES('f','a','Function','1','ACTIVE');" +
    "INSERT INTO projects VALUES('p','w','Project','E:/owned','e:/owned','ACTIVE','a',1,'2026','2026',1)");
  const digest = 'sha256:' + 'a'.repeat(64);
  db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run('proposal','w','p','a','f','goal','[]','1','1','1','1','base','2027','2026',digest);
  db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)')
    .run('grant','proposal',digest,'local-owner','confirm','[]','CONSUMED','2026','2027');
  db.exec("INSERT INTO tasks(rowid,task_id,workspace_id,project_id,proposal_version_id,authorization_grant_id,state,created_at) VALUES(707,'task','w','p','proposal','grant','QUEUED','2026');" +
    "INSERT INTO work_items VALUES('work','task','a','f','WAITING');" +
    "INSERT INTO execution_attempts VALUES('attempt','work','request','key','UNKNOWN',1,'2026');" +
    "INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES('lease','project:p','attempt',1,'ACTIVE','2026');" +
    "INSERT INTO activity_history VALUES('activity','w','p','task','attempt',1,'EXECUTION_STARTED','2026');" +
    "CREATE TABLE user_notes(value BLOB); INSERT INTO user_notes(rowid,value) VALUES(101,X'00FF42')");
  if (path === ':memory:') return db;
  try { db.prepare('VACUUM INTO ?').run(path); } finally { db.close(); }
  const persisted = new Database(path); persisted.pragma('foreign_keys = ON'); return persisted;
}
function content(db: Database.Database) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'schema_migrations' ORDER BY name").all() as { name: string }[];
  return tables.map(({ name }) => ({ name, rows: db.prepare('SELECT * FROM "' + name.replaceAll('"', '""') + '"').all() }));
}
function existingSchema(db: Database.Database) {
  return db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT IN (?,?) ORDER BY type,name').all(workIndex, attemptIndex);
}
function check(db: Database.Database) {
  expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
  expect(db.pragma('foreign_key_check')).toEqual([]);
  expect(db.pragma('integrity_check', { simple: true })).toBe('ok');
}
function indexes(db: Database.Database) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name IN (?,?) ORDER BY name").pluck().all(workIndex, attemptIndex);
}

test('fresh current schema installs nonunique covering identity indexes without changing table constraints', () => {
  const db = createFoundationDatabase(':memory:');
  try {
    expect(db.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
    expect(indexes(db)).toEqual([attemptIndex, workIndex]);
    for (const [table, name, columns] of [
      ['work_items', workIndex, ['task_id','work_item_id','agent_id','function_id']],
      ['execution_attempts', attemptIndex, ['work_item_id','attempt_id','state']]
    ] as const) {
      const index = (db.pragma('index_list(' + table + ')') as { name: string; unique: number }[]).find(item => item.name === name);
      expect(index?.unique).toBe(0);
      expect((db.pragma('index_info(' + name + ')') as { name: string }[]).map(item => item.name)).toEqual(columns);
    }
    check(db);
  } finally { db.close(); }
});

test('production async opening upgrades 034, restores its actual backup and does not remigrate on reopen', async () => {
  const { folder, path } = ownedPath(), source = legacy(path);
  const rows = content(source), schema = existingSchema(source); source.close();
  // Current-head upgrade adds exactly the declared 036 objects. Keep every
  // original schema object/row in the expected snapshot, including user tables.
  const declared = new Set(['decision_request_bindings', 'bound_decision_identity_immutable',
    'decision_request_binding_scope', 'decision_request_binding_no_replace', 'decision_request_binding_no_update', 'decision_request_binding_no_delete',
    'sqlite_autoindex_decision_request_bindings_1', 'sqlite_autoindex_decision_request_bindings_2']);
  const reference = createFoundationDatabase(':memory:');
  let added: Array<{ type: string; name: string; tbl_name: string; sql: string | null }>;
  try {
    added = (existingSchema(reference) as Array<{ type: string; name: string; tbl_name: string; sql: string | null }>).filter(row => declared.has(row.name));
    expect(added.map(row => row.name).sort()).toEqual([...declared].sort());
  } finally { reference.close(); }
  const compare = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
  const expectedSchema = [...schema as typeof added, ...added].sort((a,b) => compare(a.type,b.type) || compare(a.name,b.name));
  const expectedRows = [...rows, { name: 'decision_request_bindings', rows: [] }].sort((a,b) => compare(a.name,b.name));
  const db = await createFoundationDatabaseAsync(path);
  try {
    expect(db.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
    expect(indexes(db)).toEqual([attemptIndex, workIndex]);
    expect(existingSchema(db)).toEqual(expectedSchema); expect(content(db)).toEqual(expectedRows);
    expect(db.prepare('SELECT rowid FROM tasks').get()).toEqual({ rowid: 707 });
    expect(db.prepare('SELECT rowid,hex(value) AS value FROM user_notes').get()).toEqual({ rowid: 101, value: '00FF42' });
    check(db);
  } finally { db.close(); }
  const backups = readdirSync(folder).filter(name => name.startsWith('control.sqlite.pre-migration-'));
  expect(backups).toHaveLength(1);
  const restoredPath = join(folder, 'restored.sqlite');
  copyFileSync(join(folder, backups[0]!, 'backup.sqlite'), restoredPath);
  const restored = new Database(restoredPath);
  try {
    restored.pragma('foreign_keys = ON');
    expect(restored.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 34 });
    expect(indexes(restored)).toEqual([]); expect(existingSchema(restored)).toEqual(schema);
    expect(content(restored)).toEqual(rows); check(restored);
  } finally { restored.close(); }
  const reopened = await createFoundationDatabaseAsync(path);
  try {
    expect(reopened.prepare('SELECT version FROM schema_migrations ORDER BY version').all())
      .toEqual(Array.from({ length: 36 }, (_, index) => ({ version: index + 1 })));
    expect(content(reopened)).toEqual(expectedRows);
    const before = reopened.serialize(); applyMigrations(reopened); deepStrictEqual(reopened.serialize(), before);
    expect(readdirSync(folder).filter(name => name.startsWith('control.sqlite.pre-migration-'))).toEqual(backups);
  } finally { reopened.close(); }
});

test('a real failure after the first index rolls back both 035 indexes and history on the production async path', async () => {
  const { folder, path } = ownedPath(), source = legacy(path), before = source.serialize();
  const rows = content(source), schema = existingSchema(source);
  const history = source.prepare('SELECT * FROM schema_migrations ORDER BY version').all();
  const identityRows = (db: Database.Database) => ['tasks','authorization_grants','work_items','execution_attempts','resource_leases','user_notes']
    .map(table => db.prepare('SELECT rowid,* FROM ' + table + ' ORDER BY rowid').all());
  const originalIdentityRows = identityRows(source);
  source.close(); const execute = Database.prototype.exec;
  let observedFirst = false;
  vi.spyOn(Database.prototype, 'exec').mockImplementation(function (this: Database.Database, sql: string) {
    if (sql.includes('CREATE INDEX ' + workIndex)) {
      expect(this.inTransaction).toBe(true); expect(this.pragma('foreign_keys', { simple: true })).toBe(1);
      const second = sql.indexOf('CREATE INDEX ' + attemptIndex);
      expect(second).toBeGreaterThan(0); execute.call(this, sql.slice(0, second));
      observedFirst = indexes(this).includes(workIndex);
      expect(indexes(this)).not.toContain(attemptIndex);
      throw new Error('SECOND_IDENTITY_INDEX_FAULT');
    }
    return execute.call(this, sql);
  });
  await expect(createFoundationDatabaseAsync(path).then(db => { db.close(); return 'unexpected successful migration'; }))
    .rejects.toThrow('SECOND_IDENTITY_INDEX_FAULT');
  expect(observedFirst).toBe(true); vi.restoreAllMocks();
  const original = new Database(path);
  try {
    original.pragma('foreign_keys = ON'); deepStrictEqual(original.serialize(), before);
    expect(indexes(original)).toEqual([]);
    expect(original.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 34 });
    check(original);
  } finally { original.close(); }
  const backups = readdirSync(folder).filter(name => name.startsWith('control.sqlite.pre-migration-'));
  expect(backups).toHaveLength(1);
  const backup = new Database(join(folder, backups[0]!, 'backup.sqlite'), { readonly: true });
  try {
    // Online backup may reset SQLite's schema cookie; compare restored schema
    // and every business row, not an engine-owned file-header counter.
    backup.pragma('foreign_keys = ON'); check(backup);
    deepStrictEqual(existingSchema(backup), schema); deepStrictEqual(content(backup), rows);
    deepStrictEqual(backup.prepare('SELECT * FROM schema_migrations ORDER BY version').all(), history);
    deepStrictEqual(identityRows(backup), originalIdentityRows);
  } finally { backup.close(); }
});

test('an existing conflicting second index fails without silently installing a partial migration', () => {
  const db = legacy(':memory:');
  try {
    db.exec('CREATE INDEX ' + attemptIndex + ' ON user_notes(value)');
    const before = db.serialize();
    expect(() => applyMigrations(db)).toThrow('already exists');
    deepStrictEqual(db.serialize(), before);
    expect(db.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 34 });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name=?").get(workIndex)).toBeUndefined();
    check(db);
  } finally { db.close(); }
});

test('new nonunique indexes retain multiple legitimate WorkItems and Attempts per Legacy Task', () => {
  const db = legacy(':memory:');
  try {
    applyMigrations(db);
    expect(indexes(db)).toEqual([attemptIndex, workIndex]);
    db.exec("INSERT INTO work_items VALUES('second-work','task','a','f','WAITING');" +
      "INSERT INTO execution_attempts VALUES('second-attempt','work','request-2','key-2','CREATED',0,'2026')");
    expect(db.prepare("SELECT count(*) AS n FROM work_items WHERE task_id='task'").get()).toEqual({ n: 2 });
    expect(db.prepare("SELECT count(*) AS n FROM execution_attempts WHERE work_item_id='work'").get()).toEqual({ n: 2 });
    check(db);
  } finally { db.close(); }
});
