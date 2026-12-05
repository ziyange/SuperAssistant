import { afterEach, describe, expect, test, vi } from 'vitest';
import { info } from 'node:console';
import { copyFileSync, linkSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { Worker } from 'node:worker_threads';
import { applyMigrations, foundationMigrations } from '../src/sqlite/migration-runner.js';
import * as migrationRunner from '../src/sqlite/migration-runner.js';
import { createFoundationDatabase, createFoundationDatabaseAsync } from '../src/sqlite/database.js';

vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs')>();
  return { ...original, statSync: vi.fn(original.statSync), fstatSync: vi.fn(original.fstatSync) };
});

const folders: string[] = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));
function pathFor(name: string): string { const folder = mkdtempSync(join(tmpdir(), 'sa-migration-')); folders.push(folder); return join(folder, name); }

describe('migration runner', () => {
  test('async backup accepts the same exact large identity across reservation and backup', async () => {
    const file = pathFor('async-large-identity.sqlite');
    const originalStat = (await vi.importActual<typeof import('node:fs')>('node:fs')).statSync;
    const fakeStat = vi.mocked(fs.statSync);
    let backupStats = 0;
    let opened: Database.Database | undefined;
    fakeStat.mockImplementation(((target: fs.PathLike, options?: fs.StatOptions) => {
      const actual = originalStat(target, options as never);
      if (typeof target !== 'string' || !target.endsWith('backup.sqlite') || backupStats >= 2) return actual;
      backupStats += 1;
      if (typeof actual.ino !== 'bigint') throw new Error('EXACT_IDENTITY_REQUIRED');
      return Object.assign(actual, { dev: 42n, ino: 9007199254740993n });
    }) as typeof fs.statSync);
    try {
      opened = await createFoundationDatabaseAsync(file);
      expect(backupStats).toBe(2);
      expect(opened.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
    } finally { opened?.close(); fakeStat.mockImplementation(originalStat); }
  });

  test('async backup rejects a replaced file whose numeric identity rounds to the reservation identity', async () => {
    const file = pathFor('async-rounded-replacement.sqlite');
    const originalStat = (await vi.importActual<typeof import('node:fs')>('node:fs')).statSync;
    const fakeStat = vi.mocked(fs.statSync);
    let backupStats = 0;
    let opened: Database.Database | undefined;
    fakeStat.mockImplementation(((target: fs.PathLike, options?: fs.StatOptions) => {
      const actual = originalStat(target, options as never);
      if (typeof target !== 'string' || !target.endsWith('backup.sqlite')) return actual;
      backupStats += 1;
      if (backupStats > 2) return actual;
      const isBigInt = typeof actual.ino === 'bigint';
      return Object.assign(actual, { dev: isBigInt ? 42n : 42,
        ino: isBigInt ? 9007199254740991n + BigInt(backupStats) : 9007199254740992 });
    }) as typeof fs.statSync);
    try {
      await expect(createFoundationDatabaseAsync(file).then(database => { opened = database; return database; }))
        .rejects.toThrow('MIGRATION_BACKUP_INVALID');
      expect(backupStats).toBe(2);
      const inspection = new Database(file, { readonly: true, fileMustExist: true });
      try {
        expect(inspection.prepare("SELECT 1 FROM sqlite_master WHERE name = 'schema_migrations'").get()).toBeUndefined();
      } finally { inspection.close(); }
    } finally { opened?.close(); fakeStat.mockImplementation(originalStat); }
  });
  test('rejects a backup changed during hashing when nanosecond timestamps round to the same millisecond number', async () => {
    const file = pathFor('timestamp-precision.backup');
    fs.writeFileSync(file, 'backup content');
    const originalFstat = (await vi.importActual<typeof import('node:fs')>('node:fs')).fstatSync;
    const fakeFstat = vi.mocked(fs.fstatSync);
    let calls = 0;
    fakeFstat.mockImplementation(((descriptor: number, options?: fs.StatOptions) => {
      const actual = originalFstat(descriptor, options as never);
      calls += 1;
      if ('mtimeNs' in actual && typeof actual.mtimeNs === 'bigint') {
        return Object.assign(actual, { mtimeNs: 1700000000000000000n + BigInt(calls - 1) });
      }
      return Object.assign(actual, { mtimeMs: 1700000000000 });
    }) as typeof fs.fstatSync);
    try { expect(() => migrationRunner.hashMigrationBackup(file)).toThrow('MIGRATION_BACKUP_CHANGED'); }
    finally { fakeFstat.mockImplementation(originalFstat); }
  });
  test('compares distinct filesystem identities exactly above the safe integer limit', () => {
    const compare = Reflect.get(migrationRunner, 'sameMigrationFileIdentity');
    expect(typeof compare).toBe('function');
    const first = { dev: 42n, ino: 9007199254740992n };
    const second = { dev: 42n, ino: 9007199254740993n };
    expect(Number(first.ino)).toBe(Number(second.ino));
    expect(compare(first, second)).toBe(false);
    expect(compare(first, { ...first })).toBe(true);
    expect(compare(first, { dev: 43n, ino: first.ino })).toBe(false);
  });
  test('migration accepts a distinct backup when numeric file identifiers would round together', async () => {
    const file = pathFor('rounded-identifiers.sqlite');
    const originalStat = (await vi.importActual<typeof import('node:fs')>('node:fs')).statSync;
    let backupPath = '';
    const fakeStat = vi.mocked(fs.statSync);
    fakeStat.mockImplementation(((target: fs.PathLike, options?: fs.StatOptions) => {
      const actual = originalStat(target, options as never);
      if (typeof target !== 'string' || (target !== file && target !== backupPath)) return actual;
      const isBigInt = typeof actual.ino === 'bigint';
      return Object.assign(actual, {
        dev: isBigInt ? 42n : 42,
        ino: isBigInt ? (target === file ? 9007199254740992n : 9007199254740993n) : 9007199254740992
      });
    }) as typeof fs.statSync);
    let opened: Database.Database | undefined;
    try {
      opened = createFoundationDatabase(file, { backup(source, destination) {
        backupPath = destination;
        source.prepare('VACUUM INTO ?').run(destination);
      } });
      expect(opened.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
    } finally { opened?.close(); fakeStat.mockImplementation(originalStat); }
  });
  test('rejects a hard link as a migration backup without changing the source', () => {
    const file = pathFor('source.sqlite');
    const source = new Database(file);
    applyMigrations(source, foundationMigrations.filter(migration => migration.version <= 31));
    source.close();
    const alias = join(dirname(file), 'hard-link.sqlite');
    linkSync(file, alias);
    expect(() => createFoundationDatabase(file, { preparedBackupPath: alias })).toThrow('MIGRATION_BACKUP_INVALID');
    const check = new Database(file, { readonly: true, fileMustExist: true });
    try { expect(check.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 31 }); }
    finally { check.close(); }
  });
  test('migration 030 preserves existing encrypted payload without inventing a reservation', () => {
    const db = new Database(':memory:');
    try {
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 29));
      db.prepare("INSERT INTO workspaces VALUES ('w','local-owner','Local','ACTIVE','2026','2026',1)").run();
      db.prepare("INSERT INTO projects VALUES ('p','w','P','E:/fixture','e:/fixture','ACTIVE',NULL,1,'2026','2026',1)").run();
      db.prepare("INSERT INTO protected_payloads VALUES ('r','w','p','GOAL',1,?,x'000000000000000000000000',x'01',x'00000000000000000000000000000000','2026')").run('pkey-' + 'a'.repeat(64));
      applyMigrations(db);
      expect(db.prepare("SELECT key_ref FROM protected_payloads WHERE record_id='r'").get()).toEqual({ key_ref: 'pkey-' + 'a'.repeat(64) });
      expect(db.prepare('SELECT count(*) AS n FROM protected_key_reservations').get()).toEqual({ n: 0 });
    } finally { db.close(); }
  });
  test('migration 029 adds protected storage without modifying legacy drafts', () => {
    const db = new Database(':memory:');
    try {
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 28));
      db.prepare("INSERT INTO workspaces VALUES ('w','local-owner','Local','ACTIVE','2026','2026',1)").run();
      db.prepare("INSERT INTO projects VALUES ('p','w','Project','E:/fixture','e:/fixture','ACTIVE',NULL,1,'2026','2026',1)").run();
      db.prepare("INSERT INTO proposal_candidate_drafts VALUES ('legacy','w','p','{}','hash')").run();
      applyMigrations(db);
      expect(db.prepare('SELECT count(*) AS n FROM protected_payloads').get()).toEqual({ n: 0 });
      expect(db.prepare("SELECT payload_json FROM proposal_candidate_drafts WHERE draft_id='legacy'").get()).toEqual({ payload_json: '{}' });
    } finally { db.close(); }
  });
  test('migration 028 leaves legacy Proposal drafts without fabricated generations', () => {
    const db = new Database(':memory:');
    try {
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 27));
      db.prepare("INSERT INTO workspaces VALUES ('w','local-owner','Local','ACTIVE','2026','2026',1)").run();
      db.prepare("INSERT INTO projects VALUES ('p','w','Project','E:/fixture','e:/fixture','ACTIVE',NULL,1,'2026','2026',1)").run();
      db.prepare("INSERT INTO proposal_candidate_drafts VALUES ('legacy','w','p','{}','hash')").run();
      applyMigrations(db);
      expect(db.prepare('SELECT count(*) AS n FROM draft_agent_generations').get()).toEqual({ n: 0 });
      expect(db.prepare("SELECT draft_id FROM proposal_candidate_drafts WHERE draft_id='legacy'").get()).toEqual({ draft_id: 'legacy' });
    } finally { db.close(); }
  });

  test('migration 027 preserves legacy receipt without fabricating its owner claim', () => {
    const db = new Database(':memory:');
    try {
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 26));
      db.pragma('foreign_keys = OFF');
      db.prepare(`INSERT INTO codex_start_receipts
        (attempt_id,proposal_digest,executable_path,binary_hash,thread_id,turn_id,worktree_path,principal_hash)
        VALUES (?,?,?,?,?,?,?,?)`).run('old','sha256:legacy','C:/codex.exe','a'.repeat(64),'thread','turn','C:/workspace','b'.repeat(64));
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 31));
      expect(db.prepare('SELECT claim_hash FROM codex_start_receipts WHERE attempt_id=?').get('old')).toEqual({ claim_hash: null });
      expect(() => db.prepare('UPDATE codex_start_receipts SET claim_hash=? WHERE attempt_id=?').run('c'.repeat(64), 'old')).toThrow();
    } finally { db.close(); }
  });

  test('migration preserves existing confirmation keys in the alias table', () => {
    const db = new Database(':memory:');
    try {
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 21));
      db.pragma('foreign_keys = OFF');
      db.prepare("INSERT INTO authorization_grants VALUES ('g', 'proposal', 'sha256:abc', 'actor', 'key', '[]', 'CONSUMED', '2026', '2027')").run();
      applyMigrations(db, foundationMigrations.filter(migration => migration.version <= 31));
      expect(db.prepare('SELECT actor_id, idempotency_key, grant_id FROM authorization_confirmation_keys').all()).toEqual([{ actor_id: 'actor', idempotency_key: 'key', grant_id: 'g' }]);
    } finally { db.close(); }
  });

  test('concurrent connections cannot insert two issued grants for one actor and proposal', async () => {
    const file = pathFor('concurrent-grants.sqlite');
    const db = createFoundationDatabase(file);
    db.prepare("INSERT INTO workspaces VALUES ('w','actor','W','ACTIVE','2026','2026',1)").run();
    db.prepare("INSERT INTO agents VALUES ('a','w','A','1','CONNECTED','AVAILABLE',NULL,1)").run();
    db.prepare("INSERT INTO projects VALUES ('p','w','P','E:/fixture','e:/fixture','ACTIVE','a',1,'2026','2026',1)").run();
    db.prepare("INSERT INTO functions VALUES ('f','a','F','1','ACTIVE')").run();
    db.prepare("INSERT INTO proposal_versions VALUES ('proposal','w','p','a','f','goal','[]','1','1','1','1','base','2027','2026','sha256:abc')").run();
    db.close();
    const gate = new SharedArrayBuffer(4);
    const code = `
      const { parentPort, workerData } = require('node:worker_threads');
      const Database = require('better-sqlite3');
      const db = new Database(workerData.file);
      db.pragma('busy_timeout = 5000');
      db.pragma('foreign_keys = OFF');
      const gate = new Int32Array(workerData.gate);
      if (Atomics.add(gate, 0, 1) === 0) Atomics.wait(gate, 0, 1, 5000);
      else Atomics.notify(gate, 0, 1);
      let result;
      try {
        db.prepare("INSERT INTO authorization_grants VALUES (?, 'proposal', 'sha256:abc', 'actor', ?, '[]', 'ISSUED', '2026', '2027')").run(workerData.id, workerData.id);
        result = 'inserted';
      } catch (error) { result = error.code; }
      finally { db.close(); }
      parentPort.postMessage(result);
    `;
    const run = (id: string) => new Promise<string>((resolve, reject) => {
      const worker = new Worker(code, { eval: true, workerData: { file, id, gate } });
      worker.once('message', resolve);
      worker.once('error', reject);
    });
    const results = await Promise.all([run('g1'), run('g2')]);
    expect(results.sort()).toEqual(['SQLITE_CONSTRAINT_UNIQUE', 'inserted']);
    const check = new Database(file, { readonly: true });
    try { expect(check.prepare('SELECT count(*) AS count FROM authorization_grants').get()).toEqual({ count: 1 }); }
    finally { check.close(); }
  });

  test('duplicate legacy issued grants block migration and preserve both rows and backup', () => {
    const file = pathFor('duplicate-grants.sqlite');
    const legacy = new Database(file);
    applyMigrations(legacy, foundationMigrations.filter(migration => migration.version <= 21));
    legacy.pragma('foreign_keys = OFF');
    const insert = legacy.prepare("INSERT INTO authorization_grants VALUES (?, 'proposal', 'sha256:abc', 'actor', ?, '[]', 'ISSUED', '2026', '2027')");
    insert.run('g1', 'key1');
    insert.run('g2', 'key2');
    legacy.close();
    expect(() => createFoundationDatabase(file)).toThrow();
    const backups = readdirSync(dirname(file)).filter(name => name.startsWith('duplicate-grants.sqlite.pre-migration-') && name.endsWith('.sqlite'));
    expect(backups).toHaveLength(1);
    for (const target of [file, join(dirname(file), backups[0]!)]) {
      const check = new Database(target, { readonly: true, fileMustExist: true });
      try {
        expect(check.prepare('SELECT count(*) AS count FROM authorization_grants').get()).toEqual({ count: 2 });
        expect(check.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 21 });
      } finally { check.close(); }
    }
  });

  test('backs up a newly created disk database before its first migration', () => {
    const file = pathFor('fresh.sqlite');
    const opened = createFoundationDatabase(file);
    try {
      expect(opened.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
      const backups = readdirSync(dirname(file)).filter(name => name.startsWith('fresh.sqlite.pre-migration-') && name.endsWith('.sqlite'));
      expect(backups).toHaveLength(1);
      const backup = new Database(join(dirname(file), backups[0]!), { readonly: true, fileMustExist: true });
      try {
        expect(backup.prepare("SELECT name FROM sqlite_master WHERE name = 'schema_migrations'").get()).toBeUndefined();
        expect(backup.pragma('integrity_check', { simple: true })).toBe('ok');
      } finally { backup.close(); }
    } finally { opened.close(); }
  });

  test('an existing WAL database migrates with a consistent backup', () => {
    const startedAt = Date.now();
    const phases: { phase: string; elapsedMs: number }[] = [];
    const timed = <T>(phase: string, operation: () => T): T => {
      const started = Date.now();
      try { return operation(); }
      finally { phases.push({ phase, elapsedMs: Date.now() - started }); }
    };
    try {
      const file = timed('temporary path', () => pathFor('wal.sqlite'));
      const original = timed('open source', () => new Database(file));
      timed('enable source WAL', () => original.pragma('journal_mode = WAL'));
      timed('seed versions 1-18', () => applyMigrations(original, foundationMigrations.filter(migration => migration.version <= 18)));
      timed('seed original row', () => original.prepare("INSERT INTO workspaces VALUES ('w', 'owner', 'WAL', 'ACTIVE', '2026', '2026', 1)").run());
      timed('close original', () => original.close());
      const upgraded = timed('backup and upgrade', () => createFoundationDatabase(file));
      try {
        timed('verify upgraded version and row', () => {
          expect(upgraded.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
          expect(upgraded.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'WAL' });
        });
        const backups = timed('find backup', () => readdirSync(dirname(file)).filter(name => name.startsWith('wal.sqlite.pre-migration-') && name.endsWith('.sqlite')));
        expect(backups).toHaveLength(1);
        const backup = timed('open backup', () => new Database(join(dirname(file), backups[0]!), { readonly: true, fileMustExist: true }));
        try { timed('verify backup row', () => expect(backup.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'WAL' })); }
        finally { timed('close backup', () => backup.close()); }
      } finally { timed('close upgraded', () => upgraded.close()); }
    } finally {
      info('WAL_MIGRATION_PHASES ' + JSON.stringify({ totalMs: Date.now() - startedAt, phases }));
    }
  });

  test('an intervening commit after backup prevents migration and preserves newer data', () => {
    const file = pathFor('concurrent.sqlite');
    const original = new Database(file);
    applyMigrations(original, foundationMigrations.filter(migration => migration.version <= 18));
    original.prepare("INSERT INTO workspaces VALUES ('w', 'owner', 'Before', 'ACTIVE', '2026', '2026', 1)").run();
    original.close();
    let opened: Database.Database | undefined;
    try {
      expect(() => {
        opened = createFoundationDatabase(file, { backup(source, destination) {
          source.prepare('VACUUM INTO ?').run(destination);
          const other = new Database(file);
          try { other.prepare("UPDATE workspaces SET name = 'After' WHERE workspace_id = 'w'").run(); }
          finally { other.close(); }
        } });
      }).toThrow('MIGRATION_DATABASE_CHANGED');
    } finally { opened?.close(); }
    const current = new Database(file, { readonly: true, fileMustExist: true });
    try {
      expect(current.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'After' });
      expect(current.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 18 });
    } finally { current.close(); }
    const backups = readdirSync(dirname(file)).filter(name => name.startsWith('concurrent.sqlite.pre-migration-') && name.endsWith('.sqlite'));
    expect(backups).toHaveLength(1);
    const backup = new Database(join(dirname(file), backups[0]!), { readonly: true, fileMustExist: true });
    try { expect(backup.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'Before' }); }
    finally { backup.close(); }
  });

  test('backs up an existing database before applying migration 019', () => {
    const file = pathFor('existing.sqlite');
    const original = new Database(file);
    applyMigrations(original, foundationMigrations.filter(migration => migration.version <= 18));
    original.prepare("INSERT INTO workspaces VALUES ('w', 'owner', 'Before', 'ACTIVE', '2026', '2026', 1)").run();
    original.close();
    const upgraded = createFoundationDatabase(file);
    try {
      const backups = readdirSync(dirname(file)).filter(name => name.startsWith('existing.sqlite.pre-migration-') && name.endsWith('.sqlite'));
      expect(backups).toHaveLength(1);
      const backup = new Database(join(dirname(file), backups[0]!), { readonly: true, fileMustExist: true });
      try {
        expect(backup.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'Before' });
        expect(backup.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 18 });
      } finally { backup.close(); }
      expect(upgraded.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
      expect(upgraded.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'Before' });
    } finally { upgraded.close(); }
    const reopened = createFoundationDatabase(file);
    try {
      const backups = readdirSync(dirname(file)).filter(name => name.startsWith('existing.sqlite.pre-migration-') && name.endsWith('.sqlite'));
      expect(backups).toHaveLength(1);
      expect(reopened.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 36 });
    } finally { reopened.close(); }
  });

  test('backup failure leaves the existing database unmigrated', () => {
    const file = pathFor('blocked.sqlite');
    const original = new Database(file);
    applyMigrations(original, foundationMigrations.filter(migration => migration.version <= 18));
    original.close();
    // eslint-disable-next-line no-unused-vars -- parameter names document the test-only injection.
    const open = createFoundationDatabase as unknown as (path: string, options: { backup: () => never }) => Database.Database;
    let unexpectedlyOpened: Database.Database | undefined;
    try { expect(() => { unexpectedlyOpened = open(file, { backup: () => { throw new Error('backup failure'); } }); }).toThrow('backup failure'); }
    finally { unexpectedlyOpened?.close(); }
    const check = new Database(file, { readonly: true, fileMustExist: true });
    try { expect(check.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 18 }); }
    finally { check.close(); }
  });

  test('a failed migration preserves the original and a restorable backup', () => {
    const file = pathFor('failed-upgrade.sqlite');
    const original = new Database(file);
    applyMigrations(original, foundationMigrations.filter(migration => migration.version <= 18));
    original.prepare("INSERT INTO workspaces VALUES ('w', 'owner', 'Before', 'ACTIVE', '2026', '2026', 1)").run();
    original.exec('ALTER TABLE outbox ADD COLUMN claim_token TEXT');
    original.close();
    expect(() => createFoundationDatabase(file)).toThrow();
    const backups = readdirSync(dirname(file)).filter(name => name.startsWith('failed-upgrade.sqlite.pre-migration-') && name.endsWith('.sqlite'));
    expect(backups).toHaveLength(1);
    const check = new Database(file, { readonly: true, fileMustExist: true });
    try { expect(check.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 18 }); }
    finally { check.close(); }
    const restoredFile = join(dirname(file), 'restored.sqlite');
    copyFileSync(join(dirname(file), backups[0]!), restoredFile);
    const restored = new Database(restoredFile, { readonly: true, fileMustExist: true });
    try {
      expect(restored.prepare("SELECT name FROM workspaces WHERE workspace_id = 'w'").get()).toEqual({ name: 'Before' });
      expect(restored.prepare('SELECT max(version) AS version FROM schema_migrations').get()).toEqual({ version: 18 });
    } finally { restored.close(); }
  });
  test('creates and repeats foundation migration without changing its version', () => {
    const db = createFoundationDatabase(pathFor('foundation.sqlite')); applyMigrations(db);
    expect(db.prepare('select version from schema_migrations').all()).toEqual(Array.from({ length: 36 }, (_, index) => ({ version: index + 1 })));
    expect(db.prepare("select name from sqlite_master where type = 'table' and name = 'workspaces'").get()).toBeTruthy(); db.close();
  });
  test('rolls back a failed migration and leaves the prior schema usable', () => {
    const db = new Database(':memory:'); applyMigrations(db);
    const nextVersion = (foundationMigrations.at(-1)?.version ?? 0) + 1;
    expect(() => applyMigrations(db, [{ version: nextVersion, name: 'bad', sql: 'create table impossible (;' }])).toThrow();
    expect(db.prepare('select version from schema_migrations').all()).toEqual(Array.from({ length: 36 }, (_, index) => ({ version: index + 1 })));
    expect(db.prepare('select count(*) as count from workspaces').get()).toEqual({ count: 0 }); db.close();
  });
});
