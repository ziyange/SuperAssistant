import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import process from 'node:process';
import Database from 'better-sqlite3';
import { createH1ReviewedProposal } from '@super-assistant/domain';
import { SqliteProposalRepository, SqliteExecutionRepository } from '@super-assistant/persistence';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

for (const scenario of ['home-allow', 'task-deny', 'lost-ack'] as const) {
  // eslint-disable-next-line no-empty-pattern
  test('formal native IPC answers the original fake App Server request: ' + scenario, async ({}, info) => {
    const profile = info.outputPath('profile'), project = info.outputPath('project'), trace = info.outputPath('answers.jsonl');
    for (const path of [profile, project]) mkdirSync(path, { recursive: true });
    const bootstrap = info.outputPath('bootstrap.cjs');
    // Owned test-only integration. The product never creates a child or installs a permissive verifier.
    writeFileSync(bootstrap, `const {app}=require('electron');const {pathToFileURL}=require('node:url');const {spawn}=require('node:child_process');const {once}=require('node:events');
app.setPath('userData',process.env.SA_TEST_PROFILE);
const load=p=>import(pathToFileURL(p).href);let stop;
Reflect.set(app,'decisionResumeStart',async()=>{
 if(stop)throw Error('already started');
 const root=process.env.SA_TEST_ROOT;
 const {createFoundationDatabase,SqliteOutboxRepository}=await load(root+'/packages/persistence/dist/index.js');
 const {CodexAttemptRecovery}=await load(root+'/apps/desktop/dist/main/codex-attempt-recovery.js');
 const {getDesktopDecisionResume}=await load(root+'/apps/desktop/dist/main/decision-resume.js');
 const {AppServerExecutionClient}=await load(root+'/packages/codex-adapter/dist/app-server-execution-client.js');
 const db=createFoundationDatabase(process.env.SA_TEST_PROFILE+'/super-assistant.sqlite');
 const original=new SqliteOutboxRepository(db).claimNext();if(!original||original.kind!=='start'||original.attemptId!=='original')throw Error('wrong claim');
 const runtime=JSON.parse(process.env.SA_TEST_RUNTIME),recovery=new CodexAttemptRecovery(db);
 const child=spawn(process.env.SA_TEST_NODE,[root+'/packages/codex-adapter/tests/fixtures/decision-app-server.mjs',process.env.SA_TEST_MODE,process.env.SA_TEST_TRACE],{stdio:['pipe','pipe','ignore'],windowsHide:true});
 const closed=once(child,'close');
 const client=new AppServerExecutionClient(child,runtime.version,runtime.principalHash,async actual=>actual===child,
  ()=>recovery.markUnknown(runtime,{attemptId:original.attemptId,claim:original.claimToken}),
  actual=>{try{recovery.recordStart(runtime,{...actual,attemptId:original.attemptId,claim:original.claimToken});return true;}catch{return false;}});
 getDesktopDecisionResume().connect({attemptId:original.attemptId,claim:original.claimToken,runtime,client,verify:async()=>true});
 let stopped=false;stop=async()=>{if(stopped)return;stopped=true;client.dispose();if(!child.stdin.destroyed)child.stdin.end();await closed;db.close();};
 Reflect.set(app,'decisionResumeStop',stop);
 await client.initialize();await client.start(process.env.SA_TEST_PROJECT,'Internal reviewed fixture');return true;
});
app.on('before-quit',()=>{if(stop){const finish=stop;stop=undefined;void finish();}});
load(process.env.SA_TEST_MAIN).catch(()=>app.exit(1));`);
    const runtime = { executable: process.execPath, binaryHash: 'a'.repeat(64), version: '0.121.0', principalHash: createHash('sha256').update('codex-personal-v1:fixture@example.invalid:plus').digest('hex') };
    const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((item): item is [string, string] => typeof item[1] === 'string'));
    Object.assign(env, { SA_TEST_PROFILE: profile, SA_TEST_ROOT: process.cwd(), SA_TEST_MAIN: resolve('apps/desktop/dist/main/main.js'), SA_TEST_NODE: process.execPath,
      SA_TEST_PROJECT: project, SA_TEST_TRACE: trace, SA_TEST_RUNTIME: JSON.stringify(runtime), SA_TEST_MODE: scenario === 'lost-ack' ? 'lost-ack' : 'duplicate' });
    delete env.ELECTRON_RUN_AS_NODE;
    let application: ElectronApplication | undefined;
    const databasePath = resolve(profile, 'super-assistant.sqlite');
    const launch = async () => { application = await electron.launch({ args: [bootstrap], env, timeout: 30_000 }); return { app: application, page: await application.firstWindow({ timeout: 30_000 }) }; };
    try {
      const current = await launch();
      await current.app.evaluate(({ dialog }, path) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] }); }, project);
      await current.page.getByRole('button', { name: 'Project Center', exact: true }).click();
      await current.page.getByRole('button', { name: 'Add Project', exact: true }).click();
      await expect(current.page.getByText('Project registered.', { exact: true })).toBeVisible();
      const db = new Database(databasePath); db.pragma('foreign_keys = ON');
      let invariant: unknown;
      try {
        const scope = db.prepare('SELECT project_id,workspace_id,snapshot_version FROM projects').get() as { project_id: string; workspace_id: string; snapshot_version: number };
        const at = new Date().toISOString(), expires = new Date(Date.now() + 3600_000).toISOString();
        db.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('agent', scope.workspace_id, 'Owned fixture', runtime.version, 'CONNECTED', 'AVAILABLE', null, 1);
        db.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('fn', 'agent', 'Fixture', '1', 'ACTIVE');
        db.prepare('INSERT INTO local_codex_registrations VALUES (?,?,?,?,?)').run(scope.workspace_id, 'agent', runtime.executable, runtime.version, at);
        const proposal = createH1ReviewedProposal('approval', { objective: 'Internal reviewed fixture', workspaceId: scope.workspace_id, projectId: scope.project_id, agentId: 'agent', functionId: 'fn', projectSnapshotVersion: String(scope.snapshot_version), agentVersion: runtime.version, functionVersion: '1', capabilityVersion: '1', baselineCommit: 'b'.repeat(40), createdAt: at, expiresAt: expires, deadlineAt: expires,
          budget: { maxDurationMs: 5000, maxTokens: null, maxCost: null }, capabilities: [{ id: 'write', version: '1' }], workItems: [{ id: 'work', projectId: scope.project_id, agentId: 'agent', functionId: 'fn', objective: 'Internal reviewed fixture', required: true, dependencies: [] }], resources: [{ key: 'project:' + scope.project_id, intent: 'WRITE' }], allowedActions: ['FILE_WRITE'], forbiddenActions: ['COMMAND'], reconfirmationTriggers: ['scope'], risk: 'LOW', acceptanceCriteria: [{ criterion: 'report', evidence: 'report' }] });
        new SqliteProposalRepository(db).save(proposal);
        db.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('grant', 'approval', proposal.digest, 'local-owner', 'grant-key', '["FILE_WRITE"]', 'ISSUED', at, expires);
        new SqliteExecutionRepository(db, () => at).createAuthorizedExecution({ taskId: 'task', workItemId: 'work', attemptId: 'original', leaseId: 'lease', requestId: 'request', idempotencyKey: 'approval', workspaceId: scope.workspace_id, projectId: scope.project_id, agentId: 'agent', functionId: 'fn', proposalVersionId: 'approval', authorizationGrantId: 'grant', resourceKey: 'project:' + scope.project_id, fencingToken: 1, createdAt: at });
        invariant = { grants: db.prepare('SELECT * FROM authorization_grants').all(), leases: db.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,renewed_at,expires_at,released_at FROM resource_leases').all() };
      } finally { db.close(); }
      await current.page.reload();
      await current.page.getByRole('button', { name: scenario === 'task-deny' ? 'Task Center' : 'Super Assistant', exact: true }).click();
      await current.app.evaluate(({ app, dialog }, deny) => {
        Reflect.set(app, 'resumePrompts', 0);
        dialog.showMessageBox = async () => { Reflect.set(app, 'resumePrompts', Number(Reflect.get(app, 'resumePrompts')) + 1); return { response: deny ? 1 : 0, checkboxChecked: false }; };
      }, scenario === 'task-deny');
      expect(await current.app.evaluate(async ({ app }) => { const start = Reflect.get(app, 'decisionResumeStart'); return await start(); })).toBe(true);
      const region = current.page.getByRole('region', { name: 'Decision', exact: true });
      await expect(region.getByText('App Server 请求答复；请打开原生窗口审阅完整问题。', { exact: true })).toBeVisible();
      expect(existsSync(trace)).toBe(false);
      const opened = current.app.waitForEvent('window', { timeout: 20_000 });
      await region.getByRole('button', { name: 'Review decision', exact: true }).click();
      const native = await opened;
      await expect(native.locator('pre')).toContainText('Continue within the approved task scope?');
      await expect(native.locator('pre')).toContainText('Continue the existing task');
      expect(existsSync(trace)).toBe(false);
      await native.getByRole('link', { name: 'I reviewed these fields' }).click();
      const message = scenario === 'lost-ack' ? '答案已记录；投递结果待对账，不会自动重发。' : '答案已投递至原请求；正在等待经验证的执行进度。';
      await expect(region.getByText(message, { exact: true })).toBeVisible();
      await expect(region.getByRole('button', { name: 'Review decision', exact: true })).toHaveCount(0);
      const rows = readFileSync(trace, 'utf8').trim().split('\n').map(line => JSON.parse(line));
      expect(rows.filter(row => row.event === 'answer')).toEqual([{ event: 'answer', option: scenario === 'task-deny' ? 'Deny' : 'Allow' }]);
      expect(rows.filter(row => row.event === 'continued')).toHaveLength(scenario === 'lost-ack' ? 0 : 1);
      const inspect = () => {
        const read = new Database(databasePath, { readonly: true });
        try {
          expect(read.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{ attempt_id: 'original', state: scenario === 'lost-ack' ? 'UNKNOWN' : 'WAITING_USER' }]);
          expect(read.prepare("SELECT attempt_id,state FROM outbox WHERE message_type='resume'").all()).toEqual([{ attempt_id: 'original', state: scenario === 'lost-ack' ? 'RECONCILING' : 'ACKNOWLEDGED' }]);
          expect({ grants: read.prepare('SELECT * FROM authorization_grants').all(), leases: read.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,renewed_at,expires_at,released_at FROM resource_leases').all() }).toEqual(invariant);
          expect(read.prepare('SELECT count(*) FROM codex_start_receipts').pluck().get()).toBe(1);
          expect(read.serialize().includes('Continue within the approved task scope?')).toBe(false);
          expect(read.pragma('foreign_key_check')).toEqual([]);
        } finally { read.close(); }
      };
      inspect(); await current.page.screenshot({ path: info.outputPath('decision-resume.png'), fullPage: true });
      expect(await current.app.evaluate(({ app }) => Reflect.get(app, 'resumePrompts'))).toBe(1);
      await current.app.evaluate(async ({ app }) => { const stop = Reflect.get(app, 'decisionResumeStop'); await stop(); });
      await current.app.close(); application = undefined;
      const restarted = await launch();
      await expect(restarted.page.getByRole('region', { name: 'Decision', exact: true }).getByRole('button', { name: 'Review decision', exact: true })).toHaveCount(0);
      expect(readFileSync(trace, 'utf8').trim().split('\n').map(line => JSON.parse(line))).toEqual(rows);
      const reopened = new Database(databasePath, { readonly: true });
      try { expect(reopened.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{ attempt_id: 'original', state: 'UNKNOWN' }]); expect(reopened.prepare('SELECT count(*) FROM codex_start_receipts').pluck().get()).toBe(1); } finally { reopened.close(); }
    } finally { await application?.close(); }
  });
}
