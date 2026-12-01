/* eslint-disable no-unused-vars -- constructor parameter property is used at runtime. */
import type Database from 'better-sqlite3';
import { createMonitoringStatus, type MonitoringStatus } from '@super-assistant/domain';

export class SqliteMonitoringStatusRepository {
  public constructor(private readonly database: Database.Database) {}

  public get(projectId: string): Readonly<MonitoringStatus> {
    const rawEventCount = Number((this.database.prepare('SELECT COUNT(*) AS count FROM raw_monitoring_events WHERE project_id = ?').get(projectId) as { count: number }).count);
    const aggregateCount = Number((this.database.prepare('SELECT COUNT(*) AS count FROM event_aggregation_groups WHERE project_id = ?').get(projectId) as { count: number }).count);
    const blockedFollowUpCount = Number((this.database.prepare("SELECT COUNT(*) AS count FROM follow_up_budget_decisions WHERE correlation_key LIKE ?").get(`${projectId}:%`) as { count: number }).count);
    return createMonitoringStatus({ rawEventCount, aggregateCount, blockedFollowUpCount, collector: 'UNAVAILABLE' });
  }

  public readScoped(projectId: string, workspaceId: string): Readonly<MonitoringStatus> {
    return this.database.transaction(() => {
    const unavailable = () => { throw new Error('MONITORING_STATUS_UNAVAILABLE'); };
    if (!workspaceId || !this.database.prepare('SELECT 1 FROM projects WHERE project_id=? AND workspace_id=?').get(projectId,workspaceId)) unavailable();
    const prefix = `${projectId}:`;
    if (this.database.prepare('SELECT 1 FROM raw_monitoring_events WHERE project_id=? AND workspace_id<>? LIMIT 1').get(projectId,workspaceId)) unavailable();
    if (this.database.prepare(`SELECT 1 FROM event_aggregation_groups g WHERE g.project_id=? AND (
      substr(g.correlation_key,1,length(?))<>? OR EXISTS (
        SELECT 1 FROM event_aggregation_lineage l LEFT JOIN raw_monitoring_events r ON r.event_id=l.raw_event_id
        WHERE l.group_id=g.group_id AND (r.event_id IS NULL OR r.project_id<>? OR r.workspace_id<>?)
      )) LIMIT 1`).get(projectId,prefix,prefix,projectId,workspaceId)) unavailable();
    const rawEventCount = Number((this.database.prepare('SELECT COUNT(*) AS count FROM raw_monitoring_events WHERE project_id = ? AND workspace_id=?').get(projectId,workspaceId) as { count: number }).count);
    const aggregateCount = Number((this.database.prepare('SELECT COUNT(*) AS count FROM event_aggregation_groups WHERE project_id = ?').get(projectId) as { count: number }).count);
    const blockedFollowUpCount = Number((this.database.prepare('SELECT COUNT(*) AS count FROM follow_up_budget_decisions WHERE substr(correlation_key,1,length(?))=?').get(prefix,prefix) as { count: number }).count);
    return createMonitoringStatus({ rawEventCount, aggregateCount, blockedFollowUpCount, collector: 'UNAVAILABLE' });
    })();
  }
}
