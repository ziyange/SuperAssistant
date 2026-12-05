/* global window */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import { createDecision, createProposalVersion } from '@super-assistant/domain';
import { SqliteDecisionRepository, SqliteExecutionRepository } from '@super-assistant/persistence';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

for (const entry of ['Super Assistant', 'Task Center'] as const) {
  // eslint-disable-next-line no-empty-pattern
  test('formal native Decision review persists one original Attempt answer from ' + entry, async ({}, info) => {
    const profile = info.outputPath('profile'), project = info.outputPath('project');
    for (const path of [profile, project]) mkdirSync(path, { recursive: true });
    const bootstrap = info.outputPath('bootstrap.cjs');
    writeFileSync(bootstrap, "const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));");
    const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((item): item is [string, string] => typeof item[1] === 'string'));
    env.SA_TEST_PROFILE = profile; env.SA_TEST_MAIN = resolve('apps/desktop/dist/main/main.js'); delete env.ELECTRON_RUN_AS_NODE;
    let application: ElectronApplication | undefined;
    const launch = async () => { application = await electron.launch({ args: [bootstrap], env, timeout: 30_000 }); return { app: application, page: await application.firstWindow({ timeout: 30_000 }) }; };
    const databasePath = resolve(profile, 'super-assistant.sqlite');
    try {
      const current = await launch();
      await current.app.evaluate(({ dialog }, path) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] }); }, project);
      await current.page.getByRole('button', { name: 'Project Center', exact: true }).click();
      await current.page.getByRole('button', { name: 'Add Project', exact: true }).click();
      await expect(current.page.getByText('Project registered.', { exact: true })).toBeVisible();
      const db = new Database(databasePath); db.pragma('foreign_keys = ON');
      let lease: unknown;
      try {
        const own = db.prepare('SELECT project_id,workspace_id FROM projects').get() as { project_id: string; workspace_id: string };
        const at = new Date().toISOString(), expires = new Date(Date.now() + 60 * 60_000).toISOString();
        db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('agent', own.workspace_id, 'Fixture', '1', 'CONNECTED', 'AVAILABLE', null, 1);
        db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('fn', 'agent', 'Fixture', '1', 'ACTIVE');
        const p = createProposalVersion({ proposalVersionId: 'proposal', workspaceId: own.workspace_id, projectId: own.project_id, agentId: 'agent', functionId: 'fn', objective: 'Internal Decision task', actions: ['COMMAND'], projectSnapshotVersion: '1', agentVersion: '1', functionVersion: '1', capabilityVersion: '1', baselineCommit: 'base', expiresAt: expires, createdAt: at });
        db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId, p.workspaceId, p.projectId, p.agentId, p.functionId, p.objective, JSON.stringify(p.actions), p.projectSnapshotVersion, p.agentVersion, p.functionVersion, p.capabilityVersion, p.baselineCommit, p.expiresAt, p.createdAt, p.digest);
        db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('grant', p.proposalVersionId, p.digest, 'local-owner', 'grant-key', JSON.stringify(p.actions), 'ISSUED', at, expires);
        new SqliteExecutionRepository(db, () => at, () => 'local-owner').createAuthorizedExecution({ taskId: 'task', workItemId: 'work', attemptId: 'attempt', leaseId: 'lease', requestId: 'request', idempotencyKey: 'start-key', workspaceId: own.workspace_id, projectId: own.project_id, agentId: 'agent', functionId: 'fn', proposalVersionId: 'proposal', authorizationGrantId: 'grant', resourceKey: 'project:' + own.project_id, fencingToken: 1, createdAt: at });
        db.prepare("UPDATE outbox SET state='ACKNOWLEDGED' WHERE message_id='outbox:attempt'").run();
        db.prepare("UPDATE execution_attempts SET state='WAITING_USER' WHERE attempt_id='attempt'").run();
        new SqliteDecisionRepository(db).create(createDecision({ decisionId: 'decision', workspaceId: own.workspace_id, projectId: own.project_id, taskId: 'task', workItemId: 'work', question: 'Continue the internal fixture?', level: 'L3', createdAt: at }));
        lease = db.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,released_at,renewed_at,expires_at FROM resource_leases').get();
      } finally { db.close(); }
      await current.app.evaluate(({ app, dialog }, response) => {
        Reflect.set(app, 'decisionSurfacePrompts', 0);
        dialog.showMessageBox = async () => { Reflect.set(app, 'decisionSurfacePrompts', Number(Reflect.get(app, 'decisionSurfacePrompts')) + 1); return { response, checkboxChecked: false }; };
      }, entry === 'Super Assistant' ? 0 : 1);
      await current.page.reload();
      await current.page.getByRole('button', { name: entry, exact: true }).click();
      const region = current.page.getByRole('region', { name: 'Decision', exact: true });
      await expect(region.getByText('Continue the internal fixture?', { exact: true })).toBeVisible();
      const reviewed = current.app.waitForEvent('window', { timeout: 20_000 });
      await region.getByRole('button', { name: 'Review decision', exact: true }).click();
      const native = await reviewed;
      await expect(native.locator('pre')).toContainText('"decisionId": "decision"');
      await expect(native.locator('pre')).toContainText('Continue the internal fixture?');
      await native.getByRole('link', { name: 'I reviewed these fields' }).click();
      await expect(region.getByText('Answer recorded; execution has not resumed.', { exact: true })).toBeVisible();
      await expect(region.getByText(/Waiting for your decision/)).toHaveCount(0);
      await expect(region.getByRole('button', { name: 'Review decision', exact: true })).toHaveCount(0);
      await current.page.getByRole('button', { name: entry === 'Super Assistant' ? 'Task Center' : 'Super Assistant', exact: true }).click();
      await expect(current.page.getByRole('region', { name: 'Decision', exact: true }).getByText(/Decision recorded;/)).toBeVisible();
      expect(await current.app.evaluate(({ app }) => Reflect.get(app, 'decisionSurfacePrompts'))).toBe(1);
      const inspect = () => {
        const saved = new Database(databasePath, { readonly: true });
        try {
          expect(saved.prepare('SELECT decision_id,status,resolution_option,resolution_actor_id FROM decisions').get()).toEqual({ decision_id: 'decision', status: 'RESOLVED', resolution_option: entry === 'Super Assistant' ? 'ALLOW' : 'DENY', resolution_actor_id: 'local-owner' });
          const rows = saved.prepare("SELECT attempt_id,request_id,state,payload_json FROM outbox WHERE message_type='resume'").all() as Array<{ attempt_id: string; request_id: string; state: string; payload_json: string }>;
          expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ attempt_id: 'attempt', request_id: 'request', state: 'PENDING' });
          expect(JSON.parse(rows[0]!.payload_json)).toMatchObject({ attempt_id: 'attempt', decision_id: 'decision' });
          expect(saved.prepare('SELECT count(*) AS n FROM execution_attempts').get()).toEqual({ n: 1 });
          expect(saved.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,released_at,renewed_at,expires_at FROM resource_leases').get()).toEqual(lease);
        } finally { saved.close(); }
      };
      inspect();
      await current.page.screenshot({ path: info.outputPath('decision-surfaces.png'), fullPage: true });
      await current.app.close(); application = undefined;
      const restarted = await launch();
      for (const destination of ['Super Assistant', 'Task Center'] as const) {
        await restarted.page.getByRole('button', { name: destination, exact: true }).click();
        const decision = restarted.page.getByRole('region', { name: 'Decision', exact: true });
        await expect(decision.getByText('Continue the internal fixture?', { exact: true })).toBeVisible();
        await expect(decision.getByText(/Decision recorded;/)).toBeVisible();
        await expect(decision.getByRole('button', { name: 'Review decision', exact: true })).toHaveCount(0);
      }
      expect(await restarted.page.evaluate(() => window.superAssistant?.getDecision('decision'))).toMatchObject({ decision: { decisionId: 'decision', taskId: 'task', status: 'RESOLVED' } });
      inspect();
    } finally { await application?.close(); }
  });
}
