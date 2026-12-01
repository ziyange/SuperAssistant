import { expect, test } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFoundationDatabase, createFoundationDatabaseAsync, applyMigrations, foundationMigrations } from '@super-assistant/persistence';
import { LocalDisplaySettings } from '../../src/main/display-settings-ipc.js';
import { validateRequest } from '../../src/main/ipc-schemas.js';
const stamp='2026-11-29T00:00:00.000Z';

test('failed 34 migration leaves version 33 and every byte intact', () => {
  const db = new Database(':memory:');
  try {
    applyMigrations(db, foundationMigrations.filter(item => item.version <= 33));
    db.exec('INSERT INTO onboarding_state VALUES(1,1)');
    const before = db.serialize();
    const broken = foundationMigrations.map(item => item.version === 34 ? { ...item, sql: item.sql + '; SELECT * FROM injected_missing_table;' } : item);
    expect(() => applyMigrations(db, broken)).toThrow('injected_missing_table');
    expect(db.serialize().equals(before)).toBe(true);
    expect(db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get()).toEqual({version:33});
    expect(db.pragma('foreign_keys', {simple:true})).toBe(1);
  } finally { db.close(); }
});

test('production async 33 upgrade has a restorable online backup and separate connections use CAS', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'sa-display-settings-'));
  const file = join(directory, 'profile.sqlite');
  let db: Database.Database | undefined, second: Database.Database | undefined;
  try {
    // Construct a pre-34 database in memory; the pre-existing business schema is unchanged.
    const original = new Database(':memory:');
    try {
      applyMigrations(original, foundationMigrations.filter(item => item.version <= 33));
      original.exec('INSERT INTO onboarding_state VALUES(1,1)');
      original.prepare('VACUUM INTO ?').run(file);
    } finally { original.close(); }
    db = await createFoundationDatabaseAsync(file);
    expect(db.prepare('SELECT * FROM onboarding_state').all()).toEqual([{singleton:1,completed:1}]);
    const backups = readdirSync(directory).filter(name => name.startsWith('profile.sqlite.pre-migration-'));
    expect(backups).toHaveLength(1);
    const backup = new Database(join(directory,backups[0]!,'backup.sqlite'),{readonly:true});
    try {
      expect(backup.prepare('SELECT MAX(version) AS version FROM schema_migrations').get()).toEqual({version:33});
      expect(backup.prepare('SELECT * FROM onboarding_state').all()).toEqual([{singleton:1,completed:1}]);
      expect(backup.pragma('integrity_check',{simple:true})).toBe('ok');
      expect(backup.pragma('foreign_key_check')).toEqual([]);
    } finally { backup.close(); }
    second = createFoundationDatabase(file);
    const firstPort = new LocalDisplaySettings(db), secondPort = new LocalDisplaySettings(second);
    expect(secondPort.get().revision).toBe(0);
    expect(firstPort.set({timeZone:'Asia/Shanghai',expectedRevision:0}).status).toBe('SAVED');
    expect(secondPort.set({timeZone:'America/New_York',expectedRevision:0}).status).toBe('CONFLICT');
    expect(secondPort.get().history).toHaveLength(1);
  } finally { second?.close(); db?.close(); rmSync(directory,{recursive:true,force:true}); }
});
function fixture(){const db=createFoundationDatabase(':memory:');return {db,port:new LocalDisplaySettings(db,()=>stamp)};}
test('display IPC restricts payload to timezone and CAS revision',()=>{
 expect(validateRequest({channel:'settings:display:get',payload:{}})).toEqual({channel:'settings:display:get',payload:{}});
 expect(validateRequest({channel:'settings:display:set',payload:{timeZone:'Asia/Shanghai',expectedRevision:0}})).toHaveProperty('payload.timeZone','Asia/Shanghai');
 for(const payload of [{timeZone:'invalid',expectedRevision:0},{timeZone:'+08:00',expectedRevision:0},{timeZone:'UTC',expectedRevision:-1},{timeZone:'UTC',expectedRevision:0.1},{timeZone:'UTC',expectedRevision:0,actor:'other'},{timeZone:'UTC',expectedRevision:0,workspaceId:'other'}])expect(()=>validateRequest({channel:'settings:display:set',payload})).toThrow();
 expect(()=>validateRequest({channel:'settings:display:get',payload:{workspaceId:'other'}})).toThrow();
});
test('default read is UTC revision zero and makes no writes before any workspace exists',()=>{const f=fixture();try{const before=f.db.serialize();expect(f.port.get()).toMatchObject({timeZone:'UTC',revision:0,source:'DEFAULT',history:[],truncated:false});expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test('save audit retry conflict and reopened port share one authoritative version',()=>{const f=fixture();try{
 expect(f.port.set({timeZone:'Asia/Shanghai',expectedRevision:0})).toMatchObject({status:'SAVED',settings:{timeZone:'Asia/Shanghai',revision:1,source:'SAVED',history:[{revision:1,previousRevision:0,beforeTimeZone:'UTC',timeZone:'Asia/Shanghai',actor:'local-owner',changedAt:stamp}]}});
 const before=f.db.serialize();expect(f.port.set({timeZone:'Asia/Shanghai',expectedRevision:0}).status).toBe('UNCHANGED');expect(f.port.set({timeZone:'America/New_York',expectedRevision:0}).status).toBe('CONFLICT');expect(f.db.serialize().equals(before)).toBe(true);
 expect(new LocalDisplaySettings(f.db).get()).toMatchObject({timeZone:'Asia/Shanghai',revision:1});
 expect(f.port.set({timeZone:'America/New_York',expectedRevision:1}).settings.revision).toBe(2);
 expect(f.port.get().history.map(item=>item.revision)).toEqual([2,1]);
 for(const sql of ["UPDATE desktop_display_setting_changes SET actor='forged'",'DELETE FROM desktop_display_setting_changes',"INSERT OR REPLACE INTO desktop_display_setting_changes SELECT * FROM desktop_display_setting_changes WHERE revision=1"])expect(()=>f.db.exec(sql)).toThrow();
 }finally{f.db.close();}});
test('audit insertion failure rolls back current settings and all unrelated bytes',()=>{const f=fixture();try{f.db.exec("CREATE TRIGGER fail_display BEFORE INSERT ON desktop_display_setting_changes BEGIN SELECT RAISE(ABORT,'injected'); END");const before=f.db.serialize();expect(()=>f.port.set({timeZone:'Asia/Shanghai',expectedRevision:0})).toThrow();expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test('tampered current value is refused with zero writes',()=>{const f=fixture();try{f.port.set({timeZone:'Asia/Shanghai',expectedRevision:0});f.db.exec("UPDATE desktop_display_settings SET time_zone='UTC'");const before=f.db.serialize();expect(()=>f.port.get()).toThrow('DISPLAY_SETTINGS_UNAVAILABLE');expect(()=>f.port.set({timeZone:'UTC',expectedRevision:1})).toThrow();expect(f.db.serialize().equals(before)).toBe(true);}finally{f.db.close();}});
test('history is bounded without deleting immutable records',()=>{const f=fixture();try{for(let i=0;i<22;i++)f.port.set({timeZone:i%2?'UTC':'Asia/Shanghai',expectedRevision:i});expect(f.port.get()).toMatchObject({revision:22,truncated:true});expect(f.port.get().history).toHaveLength(20);expect(f.db.prepare('SELECT COUNT(*) AS n FROM desktop_display_setting_changes').get()).toEqual({n:22});}finally{f.db.close();}});
test('forward 33 to 35 migration preserves old table rows and is reentrant',()=>{const db=new Database(':memory:');try{const old=foundationMigrations.filter(item=>item.version<=33);applyMigrations(db,old);db.exec("INSERT INTO onboarding_state VALUES(1,1)");const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as {name:string}[];const capture=()=>Object.fromEntries(tables.map(({name})=>[name,db.prepare('SELECT * FROM "'+name+'"').all()]));const before=capture();applyMigrations(db);const after=capture();delete before.schema_migrations;delete after.schema_migrations;expect(after).toEqual(before);const bytes=db.serialize();applyMigrations(db);expect(db.serialize().equals(bytes)).toBe(true);expect(db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get()).toEqual({version:35});}finally{db.close();}});
