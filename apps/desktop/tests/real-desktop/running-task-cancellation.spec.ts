import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import process from 'node:process';
import Database from 'better-sqlite3';
import { createH1ReviewedProposal } from '@super-assistant/domain';
import { SqliteProposalRepository, SqliteExecutionRepository } from '@super-assistant/persistence';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
// eslint-disable-next-line no-empty-pattern
test('formal native running stop isolates the original Attempt and survives restart without Lease release',async({},info)=>{
 const profile=info.outputPath('profile'),project=info.outputPath('project'),trace=info.outputPath('tree.jsonl');
 for(const path of [profile,project])mkdirSync(path,{recursive:true});
 const bootstrap=info.outputPath('bootstrap.cjs');
 writeFileSync(bootstrap,`const {app}=require('electron');const {pathToFileURL}=require('node:url');
 app.setPath('userData',process.env.SA_TEST_PROFILE);const load=p=>import(pathToFileURL(p).href);let stop;
 Reflect.set(app,'runningStopStart',async()=>{
  if(stop)throw Error('already started');const root=process.env.SA_TEST_ROOT;
  const {createFoundationDatabase,SqliteOutboxRepository}=await load(root+'/packages/persistence/dist/index.js');
  const {CodexAttemptRecovery}=await load(root+'/apps/desktop/dist/main/codex-attempt-recovery.js');
  const {getDesktopDecisionResume}=await load(root+'/apps/desktop/dist/main/decision-resume.js');
  const {InProcessOwnerTransport}=await load(root+'/apps/desktop/dist/main/inprocess-owner-transport.js');
  const {AppServerExecutionClient}=await load(root+'/packages/codex-adapter/dist/app-server-execution-client.js');
  const db=createFoundationDatabase(process.env.SA_TEST_PROFILE+'/super-assistant.sqlite');
  const original=new SqliteOutboxRepository(db).claimNext();if(!original||original.kind!=='start'||original.attemptId!=='original')throw Error('wrong claim');
  const addon=require(root+'/apps/desktop/native/build/Release/process_owner.node');
  const owner=addon.start(process.env.SA_TEST_NODE,[root+'/apps/desktop/tests/fixtures/cancellable-app-server.mjs',process.env.SA_TEST_TRACE],process.env.SA_TEST_PROJECT);
  const transport=new InProcessOwnerTransport(owner),runtime=JSON.parse(process.env.SA_TEST_RUNTIME),recovery=new CodexAttemptRecovery(db);
  const client=new AppServerExecutionClient(transport,runtime.version,runtime.principalHash,async actual=>actual===transport,
   ()=>recovery.markUnknown(runtime,{attemptId:original.attemptId,claim:original.claimToken}),
   actual=>{try{recovery.recordStart(runtime,{...actual,attemptId:original.attemptId,claim:original.claimToken});return true;}catch{return false;}});
  getDesktopDecisionResume().connect({attemptId:original.attemptId,claim:original.claimToken,runtime,client,verify:async()=>true,stopOwned:()=>transport.stop()});
  let stopped=false;stop=async()=>{if(stopped)return;stopped=true;client.dispose();await transport.stop();db.close();};
  Reflect.set(app,'runningStopCleanup',stop);await client.initialize();await client.start(process.env.SA_TEST_PROJECT,'Internal reviewed fixture');return true;
 });
 app.on('before-quit',()=>{if(stop){const finish=stop;stop=undefined;void finish();}});
 load(process.env.SA_TEST_MAIN).catch(()=>app.exit(1));`);
 const runtime={executable:process.execPath,binaryHash:'a'.repeat(64),version:'0.121.0',principalHash:createHash('sha256').update('codex-personal-v1:fixture@example.invalid:plus').digest('hex')};
 const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((item):item is [string,string]=>typeof item[1]==='string'));
 Object.assign(env,{SA_TEST_PROFILE:profile,SA_TEST_ROOT:process.cwd(),SA_TEST_MAIN:resolve('apps/desktop/dist/main/main.js'),SA_TEST_NODE:process.execPath,SA_TEST_PROJECT:project,SA_TEST_TRACE:trace,SA_TEST_RUNTIME:JSON.stringify(runtime)});delete env.ELECTRON_RUN_AS_NODE;
 let application:ElectronApplication|undefined;const databasePath=resolve(profile,'super-assistant.sqlite');
 const launch=async()=>{application=await electron.launch({args:[bootstrap],env,timeout:30000});return {app:application,page:await application.firstWindow({timeout:30000})};};
 try {
  const current=await launch();await current.app.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]});},project);
  await current.page.getByRole('button',{name:'Project Center',exact:true}).click();await current.page.getByRole('button',{name:'Add Project',exact:true}).click();await expect(current.page.getByText('Project registered.',{exact:true})).toBeVisible();
  const db=new Database(databasePath);db.pragma('foreign_keys=ON');let invariant:unknown;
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

  expect(await current.app.evaluate(async({app})=>await Reflect.get(app,'runningStopStart')())).toBe(true);
  await current.page.reload();await current.page.getByRole('button',{name:'Task Center',exact:true}).click();
  const stopButton=current.page.getByRole('button',{name:'请求停止运行',exact:true});await expect(stopButton).toBeVisible();
  const rows=()=>readFileSync(trace,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  await expect.poll(()=>rows().filter(row=>row.event==='descendant').length).toBe(1);
  const tree=rows().filter(row=>['root','descendant'].includes(row.event));for(const row of tree)expect(()=>process.kill(row.pid,0)).not.toThrow();
  await current.app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1,checkboxChecked:false});});
  await stopButton.click();await expect(stopButton).toBeEnabled();
  expect(rows().filter(row=>row.event==='interrupt')).toEqual([]);for(const row of tree)expect(()=>process.kill(row.pid,0)).not.toThrow();
  await current.app.evaluate(({app,dialog})=>{Reflect.set(app,'stopPrompts',0);dialog.showMessageBox=async()=>{Reflect.set(app,'stopPrompts',Number(Reflect.get(app,'stopPrompts'))+1);return {response:0,checkboxChecked:false};};});
  await stopButton.click();await expect(current.page.getByText('RUNNING / RECONCILING',{exact:true})).toBeVisible();
  await expect(current.page.getByText('运行结果待对账；终止与资源释放尚未确认。',{exact:true})).toBeVisible();
  await expect(stopButton).toHaveCount(0);for(const row of tree)expect(()=>process.kill(row.pid,0)).toThrow();
  expect(rows().filter(row=>row.event==='interrupt')).toEqual([{event:'interrupt',thread:'thread-1',turn:'turn-1'}]);
  expect(await current.app.evaluate(({app})=>Reflect.get(app,'stopPrompts'))).toBe(1);
  const inspect=()=>{const read=new Database(databasePath,{readonly:true});try{
   expect(read.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{attempt_id:'original',state:'UNKNOWN'}]);
   expect({grants:read.prepare('SELECT * FROM authorization_grants').all(),leases:read.prepare('SELECT lease_id,resource_key,attempt_id,fencing_token,state,renewed_at,expires_at,released_at FROM resource_leases').all()}).toEqual(invariant);
   expect(read.prepare("SELECT count(*) FROM activity_history WHERE event_type='LOCAL_OWNER_CANCEL_REQUESTED'").pluck().get()).toBe(1);expect(read.prepare('SELECT count(*) FROM codex_start_receipts').pluck().get()).toBe(1);expect(read.pragma('foreign_key_check')).toEqual([]);
  }finally{read.close();}};
  inspect();await current.page.screenshot({path:info.outputPath('running-stop.png'),fullPage:true});
  await current.app.evaluate(async({app})=>await Reflect.get(app,'runningStopCleanup')());await current.app.close();application=undefined;
  const restarted=await launch();await restarted.page.getByRole('button',{name:'Task Center',exact:true}).click();await expect(restarted.page.getByText('RUNNING / RECONCILING',{exact:true})).toBeVisible();await expect(restarted.page.getByRole('button',{name:'请求停止运行'})).toHaveCount(0);inspect();
 }finally{await application?.close();}
});
