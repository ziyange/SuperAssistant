import { expect, test } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFoundationDatabase } from '../../../../packages/persistence/src/sqlite/database.js';
import { SqliteFoundationRepository } from '../../../../packages/persistence/src/repositories/foundation-repository.js';
import { LocalCodexRegistration } from '../../src/main/local-codex-registration.js';

test('checked observation records actual local readiness and restart invalidation never revives a disabled Agent', () => {
  const root = mkdtempSync(join(tmpdir(), 'sa-checked-registration-')), db = createFoundationDatabase(':memory:');
  try {
    const path = join(root, 'synthetic.exe'); writeFileSync(path, 'never executed');
    const registry = new LocalCodexRegistration(db);
    registry.saveObservation(path, { state: 'CHECKED', version: '0.121.0', connection: 'CONNECTED', availability: 'AVAILABLE', observedAt: new Date().toISOString() });
    expect(db.prepare('SELECT connection,availability FROM agents').get()).toEqual({ connection: 'CONNECTED', availability: 'AVAILABLE' });
    registry.invalidateObservation();
    expect(db.prepare('SELECT connection,availability FROM agents').get()).toEqual({ connection: 'UNAVAILABLE', availability: 'PAUSED' });
    registry.saveObservation(path, { state: 'CHECKED', version: '0.121.0', connection: 'AUTH_REQUIRED', availability: 'PAUSED', observedAt: new Date().toISOString() });
    expect(db.prepare('SELECT connection,availability FROM agents').get()).toEqual({ connection: 'AUTH_REQUIRED', availability: 'PAUSED' });
    db.exec("UPDATE agents SET connection='DISABLED'");
    const before = db.serialize();
    expect(() => registry.saveObservation(path, { state: 'CHECKED', version: '0.121.0', connection: 'CONNECTED', availability: 'AVAILABLE', observedAt: new Date().toISOString() })).toThrow();
    registry.invalidateObservation();
    expect(db.serialize().equals(before)).toBe(true);
  } finally { db.close(); rmSync(root, { recursive: true, force: true }); }
});

test('checked observation rejects an inconsistent or noncanonical provider result before registering', () => {
  const root = mkdtempSync(join(tmpdir(), 'sa-checked-reject-')), db = createFoundationDatabase(':memory:');
  try {
    const path = join(root, 'synthetic.exe'); writeFileSync(path, 'never executed');
    const registry = new LocalCodexRegistration(db), before = db.serialize();
    for (const input of [{ state: 'CHECKED', version: '0.121.0', connection: 'AUTH_REQUIRED', availability: 'AVAILABLE', observedAt: new Date().toISOString() },
      { state: 'CHECKED', version: '0.121.0', connection: 'CONNECTED', availability: 'AVAILABLE', observedAt: '2026-08-01' }]) {
      expect(() => registry.saveObservation(path, input as never)).toThrow();
      expect(db.serialize().equals(before)).toBe(true);
    }
  } finally { db.close(); rmSync(root, { recursive: true, force: true }); }
});

test('Codex registration keeps one stable non-live Agent and a path-free projection across restart', async () => {
  const module = await import('../../src/main/local-codex-registration.js').catch(() => ({}));
  const Constructor = Reflect.get(module, 'LocalCodexRegistration');
  expect(typeof Constructor).toBe('function');
  const root = mkdtempSync(join(tmpdir(), 'sa-codex-register-'));
  const executable = join(root, 'codex.exe');
  const databasePath = join(root, 'platform.sqlite');
  let db = createFoundationDatabase(databasePath);
  try {
    writeFileSync(executable, 'fake executable; never launched');
    const registry = new Constructor(db);
    expect(registry.get()).toEqual({ state: 'NOT_REGISTERED' });
    registry.save(executable, '0.121.0');
    const first = db.prepare('SELECT agent_id FROM local_codex_registrations').get() as { agent_id: string };
    registry.save(executable, '0.122.0');
    expect(db.prepare('SELECT agent_id FROM local_codex_registrations').get()).toEqual(first);
    expect(db.prepare('SELECT COUNT(*) AS count FROM agents').get()).toEqual({ count: 1 });
    expect(db.prepare('SELECT connection, availability, agent_version FROM agents').get()).toEqual({ connection: 'UNAVAILABLE', availability: 'PAUSED', agent_version: '0.122.0' });
    expect(db.prepare('SELECT COUNT(*) AS count FROM functions').get()).toEqual({ count: 1 });
    db.close(); db = createFoundationDatabase(databasePath);
    const projection = new Constructor(db).get();
    expect(projection).toEqual({ state: 'RECHECK_REQUIRED', version: '0.122.0', functions: [] });
    expect(JSON.stringify(projection)).not.toContain(root);
    expect(JSON.stringify(projection)).not.toContain('CONNECTED');
    new SqliteFoundationRepository(db).createWorkspace({ ownerId: 'local-owner', name: 'Ambiguous' });
    expect(() => new Constructor(db).save(executable, '0.123.0')).toThrow();
    expect(db.prepare('SELECT agent_version FROM agents').get()).toEqual({ agent_version: '0.122.0' });
  } finally { if (db.open) db.close(); rmSync(root, { recursive: true, force: true }); }
}, 30_000);

test.each(['valid', 'disabled Agent', 'disabled Function', 'changed name', 'changed version', 'foreign Workspace'])(
  'registered Function projection is read-only and rejects %s catalog substitutions', kind => {
    const db = createFoundationDatabase(':memory:');
    const root = mkdtempSync(join(tmpdir(), 'sa-function-catalog-'));
    try {
      const executable = join(root, 'codex.exe');
      writeFileSync(executable, 'fixture; never launched');
      const registry = new LocalCodexRegistration(db);
      registry.save(executable, '0.121.0');
      if (kind === 'disabled Agent') db.exec("UPDATE agents SET connection='DISABLED'");
      if (kind === 'disabled Function') db.exec("UPDATE functions SET lifecycle='DISABLED'");
      if (kind === 'changed name') db.exec("UPDATE functions SET name='untrusted catalog name'");
      if (kind === 'changed version') db.exec("UPDATE functions SET function_version='2'");
      if (kind === 'foreign Workspace') {
        const other = new SqliteFoundationRepository(db).createWorkspace({ ownerId: 'other-owner', name: 'Foreign' });
        db.prepare('UPDATE agents SET workspace_id=?').run(other.workspaceId);
      }
      const before = db.serialize();
      const projection = registry.get();
      expect(projection).toEqual(kind === 'foreign Workspace' ? { state: 'NOT_REGISTERED' } : {
        state: 'RECHECK_REQUIRED', version: '0.121.0',
        functions: kind === 'valid' ? [{ name: 'Codex built-in development', version: '1' }] : []
      });
      expect(db.serialize()).toEqual(before);
      expect(JSON.stringify(projection)).not.toContain(root);
      expect(db.prepare('SELECT COUNT(*) AS n FROM authorization_grants').get()).toEqual({ n: 0 });
      expect(db.prepare('SELECT COUNT(*) AS n FROM execution_attempts').get()).toEqual({ n: 0 });
    } finally { db.close(); rmSync(root, { recursive: true, force: true }); }
  }
);

test('an unlinked legacy Codex Agent is never silently duplicated or repurposed', async () => {
  const module = await import('../../src/main/local-codex-registration.js');
  const root = mkdtempSync(join(tmpdir(), 'sa-codex-existing-'));
  const executable = join(root, 'codex.exe');
  const db = createFoundationDatabase(':memory:');
  try {
    writeFileSync(executable, 'fake executable; never launched');
    const foundation = new SqliteFoundationRepository(db);
    const workspace = foundation.createWorkspace({ ownerId: 'local-owner', name: 'Local' });
    foundation.createAgent({ workspaceId: workspace.workspaceId, name: 'Codex', connection: 'UNAVAILABLE', availability: 'PAUSED', agentVersion: '1.0.0' });
    expect(() => new module.LocalCodexRegistration(db).save(executable, '0.121.0')).toThrow();
    expect(db.prepare('SELECT COUNT(*) AS count FROM agents').get()).toEqual({ count: 1 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM local_codex_registrations').get()).toEqual({ count: 0 });
  } finally { db.close(); rmSync(root, { recursive: true, force: true }); }
});

test('locked local Workspace blocks registration without creating a replacement', async () => {
  const module = await import('../../src/main/local-codex-registration.js');
  const root = mkdtempSync(join(tmpdir(), 'sa-codex-locked-'));
  const executable = join(root, 'codex.exe');
  const db = createFoundationDatabase(':memory:');
  try {
    writeFileSync(executable, 'fake executable; never launched');
    const workspace = new SqliteFoundationRepository(db).createWorkspace({ ownerId: 'local-owner', name: 'Locked' });
    db.prepare("UPDATE workspaces SET status = 'LOCKED' WHERE workspace_id = ?").run(workspace.workspaceId);
    const registry = new module.LocalCodexRegistration(db);
    expect(() => registry.save(executable, '0.121.0')).toThrow();
    expect(db.prepare('SELECT COUNT(*) AS count FROM workspaces').get()).toEqual({ count: 1 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM agents').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM local_codex_registrations').get()).toEqual({ count: 0 });
  } finally { db.close(); rmSync(root, { recursive: true, force: true }); }
});
