import type Database from 'better-sqlite3';
import type { DisplaySettingsInput, DisplaySettingsProjection, DisplaySettingsResult } from '../shared/ipc-contract.js';

type Row = { revision: number; previous_revision: number; before_time_zone: string; time_zone: string; actor: 'local-owner'; changed_at: string };
export function canonicalTimeZone(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_+/-]{0,63}$/.test(value)) throw Error('Invalid display time zone');
  try { return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone; }
  catch { throw Error('Invalid display time zone'); }
}
export function validDisplayRevision(value: unknown): value is number { return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 2147483647; }
function validStamp(value: string) { return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value; }

export class LocalDisplaySettings {
  // eslint-disable-next-line no-unused-vars -- TypeScript constructor parameter properties are used below.
  constructor(private readonly db: Database.Database, private readonly clock: () => string = () => new Date().toISOString()) {}
  private read(): DisplaySettingsProjection {
    const current = this.db.prepare('SELECT * FROM desktop_display_settings WHERE singleton=1').get() as { revision: number; time_zone: string; modified_by: string; modified_at: string } | undefined;
    const history = this.db.prepare('SELECT * FROM desktop_display_setting_changes ORDER BY revision DESC LIMIT 21').all() as Row[];
    const aggregate = this.db.prepare('SELECT COUNT(*) AS count, MAX(revision) AS maximum FROM desktop_display_setting_changes').get() as { count: number; maximum: number | null };
    try {
      if (!current) { if (aggregate.count) throw Error(); }
      else {
        const latest = history[0];
        if (!validDisplayRevision(current.revision) || current.revision < 1 || current.modified_by !== 'local-owner' || !validStamp(current.modified_at)
          || !latest || aggregate.count !== current.revision || aggregate.maximum !== current.revision
          || latest.revision !== current.revision || latest.time_zone !== current.time_zone || latest.changed_at !== current.modified_at) throw Error();
        canonicalTimeZone(current.time_zone);
      }
      for (let i = 0; i < history.length; i++) {
        const row = history[i]!;
        canonicalTimeZone(row.time_zone); canonicalTimeZone(row.before_time_zone);
        if (row.actor !== 'local-owner' || !validStamp(row.changed_at) || row.previous_revision !== row.revision - 1 || row.revision !== current!.revision - i
          || (history[i+1] && row.before_time_zone !== history[i+1]!.time_zone) || (row.revision === 1 && row.before_time_zone !== 'UTC')) throw Error();
      }
    } catch { throw Error('DISPLAY_SETTINGS_UNAVAILABLE'); }
    const timeZone = current?.time_zone ?? 'UTC';
    return { timeZone, revision: current?.revision ?? 0, source: current ? 'SAVED' : 'DEFAULT',
      availableTimeZones: [...new Set(['UTC', timeZone, ...Intl.supportedValuesOf('timeZone')])].sort(),
      history: history.slice(0,20).map(row => ({ revision: row.revision, previousRevision: row.previous_revision, beforeTimeZone: row.before_time_zone, timeZone: row.time_zone, actor: row.actor, changedAt: row.changed_at })), truncated: history.length > 20 };
  }
  get(): DisplaySettingsProjection { return this.db.transaction(() => this.read())(); }
  set(input: DisplaySettingsInput): DisplaySettingsResult {
    const timeZone = canonicalTimeZone(input.timeZone);
    if (!validDisplayRevision(input.expectedRevision)) throw Error('Invalid display revision');
    return this.db.transaction((): DisplaySettingsResult => {
      const current = this.read();
      if (input.expectedRevision > current.revision) return { status: 'CONFLICT', settings: current };
      if (canonicalTimeZone(current.timeZone) === timeZone) return { status: 'UNCHANGED', settings: current };
      if (input.expectedRevision !== current.revision || current.revision === 2147483647) return { status: 'CONFLICT', settings: current };
      const changedAt = this.clock(); if (!validStamp(changedAt)) throw Error('DISPLAY_SETTINGS_UNAVAILABLE');
      const revision = current.revision + 1;
      this.db.prepare(`INSERT INTO desktop_display_settings VALUES(1,?,?,?,?) ON CONFLICT(singleton) DO UPDATE SET revision=excluded.revision,time_zone=excluded.time_zone,modified_by=excluded.modified_by,modified_at=excluded.modified_at`).run(revision,timeZone,'local-owner',changedAt);
      this.db.prepare('INSERT INTO desktop_display_setting_changes VALUES(?,?,?,?,?,?)').run(revision,current.revision,current.timeZone,timeZone,'local-owner',changedAt);
      return { status: 'SAVED', settings: this.read() };
    }).immediate();
  }
}
