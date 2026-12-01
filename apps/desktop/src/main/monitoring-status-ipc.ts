/* eslint-disable no-unused-vars -- port parameter names are part of the public contract. */
import type { MonitoringStatus } from '@super-assistant/domain';
import type Database from 'better-sqlite3';
import { SqliteMonitoringStatusRepository } from '@super-assistant/persistence';
import { findLocalWorkspace } from './local-workspace.js';

export interface MonitoringStatusReadPort {
  get(projectId: string): Readonly<MonitoringStatus>;
}

export class LocalProjectMonitoring implements MonitoringStatusReadPort {
  constructor(private readonly database: Database.Database) {}
  get(projectId: string): Readonly<MonitoringStatus> {
    try {
      if (typeof projectId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(projectId)) throw Error();
      return this.database.transaction(() => {
        const workspace = findLocalWorkspace(this.database);
        if (!workspace) throw Error();
        return new SqliteMonitoringStatusRepository(this.database).readScoped(projectId, workspace);
      })();
    } catch { throw new Error('MONITORING_STATUS_UNAVAILABLE'); }
  }
}

export function projectMonitoringStatusForRenderer(port: MonitoringStatusReadPort, input: Readonly<{ projectId: string }>): Readonly<MonitoringStatus> {
  return port.get(input.projectId);
}
