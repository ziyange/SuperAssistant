/* global window */
import { createAuditExport } from '@super-assistant/domain';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

// The fixtures below use their own profile and only register test-owned directories.
// eslint-disable-next-line no-empty-pattern
test('loads monitoring for two registered Projects through real IPC without crossing Workspace',async({},info)=>{
  const profile=info.outputPath('monitoring-profile');
  const directories=[info.outputPath('monitoring-a'),info.outputPath('monitoring-b')];
  for(const directory of [profile,...directories])mkdirSync(directory,{recursive:true});
  const bootstrap=info.outputPath('monitoring-bootstrap.cjs');
  writeFileSync(bootstrap,`const {app}=require('electron');const {pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));`);
  const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));
  env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
  let application:ElectronApplication|undefined;
  const launch=async()=>{application=await electron.launch({args:[bootstrap],env,timeout:30_000});return {app:application,window:await application.firstWindow({timeout:30_000})};};
  try{
    const first=await launch();
    await first.window.getByRole('button',{name:'Project Center'}).click();
    for(const directory of directories){
      await first.app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},directory);
      await first.window.getByRole('region',{name:'Project Center'}).getByRole('button',{name:'Add Project'}).click();
      await expect(first.window.getByText('Project registered.',{exact:true})).toBeVisible();
    }
    await expect(first.window.getByRole('heading',{name:'monitoring-b',exact:true})).toBeVisible();
    await first.app.close();application=undefined;
    const fixture=new Database(resolve(profile,'super-assistant.sqlite'));
    let foreignId='';
    try{
      const projects=fixture.prepare('SELECT project_id,workspace_id,name FROM projects ORDER BY name').all() as {project_id:string;workspace_id:string;name:string}[];
      expect(projects).toHaveLength(2);
      const stamp='2026-11-30T00:00:00.000Z';
      for(const [index,project] of projects.entries()){
        for(let n=0;n<(index===0?3:1);n++)fixture.prepare('INSERT INTO raw_monitoring_events VALUES(?,?,?,?,?,?,?,?,?,?)').run(`raw-${index}-${n}`,project.workspace_id,project.project_id,'test-source',`key-${index}-${n}`,'BUILD_FAILED',stamp,'private-monitoring-payload','sha256:'+'a'.repeat(64),stamp);
        fixture.prepare('INSERT INTO event_aggregation_groups VALUES(?,?,?,?)').run('group-'+index,project.project_id,project.project_id+':BUILD_FAILED',stamp);
        fixture.prepare('INSERT INTO event_aggregation_lineage VALUES(?,?)').run('group-'+index,`raw-${index}-0`);
        fixture.prepare('INSERT INTO follow_up_budget_decisions VALUES(?,?,?,?)').run('budget-'+index,project.project_id+':BUILD_FAILED','BUDGET',stamp);
      }
      fixture.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('foreign-monitoring','other-owner','Foreign','ACTIVE',stamp,stamp,1);
      foreignId='foreign-monitoring';fixture.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(foreignId,'foreign-monitoring','Foreign','E:/foreign-monitoring','e:/foreign-monitoring','ACTIVE',null,1,stamp,stamp,1);
    }finally{fixture.close();}
    const second=await launch();
    await second.window.getByRole('button',{name:'Project Center'}).click();
    const snapshot=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
    try{
      const before=snapshot.serialize();
      for(const [name,count] of [['monitoring-a',3],['monitoring-b',1]] as const){
        const card=second.window.locator('article').filter({has:second.window.getByRole('heading',{name,exact:true})});
        await expect(card.getByText(/Raw evidence:/)).toHaveCount(0);
        await card.getByRole('button',{name:'加载监测概况'}).click();
        await expect(card.getByText('Raw evidence: '+count,{exact:true})).toBeVisible();
        await expect(card.getByText('Aggregates: 1',{exact:true})).toBeVisible();
        await expect(card.getByText('Collector unavailable',{exact:true})).toBeVisible();
      }
      const rejected=await second.window.evaluate(async id=>{try{await window.superAssistant?.getMonitoringStatus?.(id);return false;}catch{return true;}},foreignId);
      expect(rejected).toBe(true);
      await expect(second.window.getByText('private-monitoring-payload',{exact:true})).toHaveCount(0);
      expect(snapshot.serialize().equals(before)).toBe(true);
    }finally{snapshot.close();}
    await second.app.close();application=undefined;
    const third=await launch();await third.window.getByRole('button',{name:'Project Center'}).click();
    const restored=third.window.locator('article').filter({has:third.window.getByRole('heading',{name:'monitoring-a',exact:true})});
    await restored.getByRole('button',{name:'加载监测概况'}).click();await expect(restored.getByText('Raw evidence: 3',{exact:true})).toBeVisible();
  }finally{await application?.close();}
});

// Playwright requires object destructuring even when no built-in fixture is used.
// eslint-disable-next-line no-empty-pattern
test('registers a disposable Project through real IPC and reloads it after restart', async ({}, info) => {
  const profile = info.outputPath('isolated-appdata');
  const project = info.outputPath('disposable-project');
  mkdirSync(profile, { recursive: true });
  mkdirSync(project, { recursive: true });
  const gitEnv: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !/^GIT_/i.test(entry[0])));
  gitEnv.GIT_CONFIG_NOSYSTEM = '1';
  gitEnv.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
  execFileSync('git', ['init', '--quiet', project], { windowsHide: true, env: gitEnv });
  const bootstrap = info.outputPath('test-bootstrap.cjs');
  writeFileSync(bootstrap, `const { app } = require('electron');
const { pathToFileURL } = require('node:url');
app.setPath('userData', process.env.SA_TEST_PROFILE);
import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(() => app.exit(1));\n`);
  const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  env.SA_TEST_PROFILE = profile;
  env.SA_TEST_MAIN = resolve('apps/desktop/dist/main/main.js');
  delete env.ELECTRON_RUN_AS_NODE;
  let application: ElectronApplication | undefined;
  async function launch() {
    const app = await electron.launch({ args: [bootstrap], env, timeout: 30_000 });
    application = app;
    const window = await app.firstWindow({ timeout: 30_000 });
    const actualData = await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'));
    expect(actualData.toLowerCase()).toBe(profile.toLowerCase());
    return { app, window };
  }
  try {
    const first = await launch();
    await expect(first.window.getByRole('heading', { name: 'Super Assistant' })).toBeVisible();
    await first.window.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(first.window.getByRole('combobox', { name: '显示时区' })).toHaveValue('UTC');
    const beforeSettings = new Database(resolve(profile, 'super-assistant.sqlite'), { readonly: true });
    try { expect(beforeSettings.prepare('SELECT count(*) AS n FROM workspaces').get()).toEqual({n:0}); expect(beforeSettings.prepare('SELECT count(*) AS n FROM desktop_display_setting_changes').get()).toEqual({n:0}); } finally { beforeSettings.close(); }
    await first.window.getByRole('combobox', { name: '显示时区' }).selectOption('Asia/Shanghai');
    await first.window.getByRole('button', { name: '保存显示时区' }).click();
    await expect(first.window.getByText('显示时区已保存。')).toBeVisible();
    await first.window.getByRole('button', { name: '保存显示时区' }).click();
    await expect(first.window.getByText('显示时区未改变。')).toBeVisible();
    const savedSettings = new Database(resolve(profile, 'super-assistant.sqlite'), { readonly: true });
    try { expect(savedSettings.prepare('SELECT revision,time_zone FROM desktop_display_settings').get()).toEqual({revision:1,time_zone:'Asia/Shanghai'}); expect(savedSettings.prepare('SELECT count(*) AS n FROM desktop_display_setting_changes').get()).toEqual({n:1}); expect(savedSettings.prepare('SELECT count(*) AS n FROM execution_attempts').get()).toEqual({n:0}); expect(savedSettings.prepare('SELECT count(*) AS n FROM authorization_grants').get()).toEqual({n:0}); } finally { savedSettings.close(); }
    await first.app.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] });
    }, project);
    await first.window.getByRole('button', { name: 'Project Center' }).click();
    await first.window.getByRole('region', { name: 'Project Center' }).getByRole('button', { name: 'Add Project' }).click();
    await expect(first.window.getByRole('heading', { name: 'disposable-project' })).toBeVisible();
    await expect(first.window.getByText('Project registered.')).toBeVisible();
    await first.app.close();
    application = undefined;
    const fixture = new Database(resolve(profile, 'super-assistant.sqlite'));
    try {
      const projectRow = fixture.prepare('SELECT project_id,workspace_id FROM projects').get() as { project_id: string; workspace_id: string };
      const stamp='2026-11-29T00:00:00.000Z';
      fixture.prepare('INSERT INTO agents VALUES (?,?,?,?,?,?,?,?)').run('history-agent',projectRow.workspace_id,'History fixture','1','UNAVAILABLE','PAUSED',null,1);
      fixture.prepare('INSERT INTO functions VALUES (?,?,?,?,?)').run('history-function','history-agent','Fixture','1','ACTIVE');
      fixture.prepare('INSERT INTO proposal_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('history-proposal',projectRow.workspace_id,projectRow.project_id,'history-agent','history-function','History fixture task','["COMMAND"]','1','1','1','1','a'.repeat(40),'2027-01-01T00:00:00.000Z',stamp,'sha256:'+'c'.repeat(64));
      fixture.prepare('INSERT INTO authorization_grants VALUES (?,?,?,?,?,?,?,?,?)').run('history-grant','history-proposal','sha256:'+'c'.repeat(64),'local-owner','history-grant','["COMMAND"]','CONSUMED',stamp,'2027-01-01T00:00:00.000Z');
      fixture.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?)').run('history-task',projectRow.workspace_id,projectRow.project_id,'history-proposal','history-grant','QUEUED',stamp);
      fixture.prepare('INSERT INTO work_items VALUES (?,?,?,?,?)').run('history-work','history-task','history-agent','history-function','WAITING');
      fixture.prepare('INSERT INTO execution_attempts VALUES (?,?,?,?,?,?,?)').run('history-attempt','history-work','history-request','history-key','UNKNOWN',1,stamp);
      fixture.prepare('INSERT INTO activity_history VALUES (?,?,?,?,?,?,?,?)').run('history-activity',projectRow.workspace_id,projectRow.project_id,'history-task','history-attempt',1,'EXECUTION_STARTED',stamp);
      fixture.prepare('INSERT INTO human_history VALUES (?,?,?,?,?,?,?,?,?)').run('history-human',projectRow.workspace_id,projectRow.project_id,'history-task',null,'local-owner','PROPOSAL_CONFIRMED','history-proposal',stamp);
      for(const version of ['artifact-one','artifact-two']) fixture.prepare('INSERT INTO artifact_versions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(version,'history-output','history-task','history-work','history-attempt',projectRow.project_id,'a'.repeat(40),'history-grant','<script>fixture-output</script>','text/html',7,'sha256:'+'d'.repeat(64),'private://'+version,stamp);
      fixture.prepare('INSERT INTO project_changes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('change-original',projectRow.workspace_id,projectRow.project_id,'history-task','history-work','history-attempt','history-agent','history-grant','worktree:'+projectRow.project_id,'base','result','APPLIED',null,stamp);
      fixture.prepare('INSERT INTO project_changes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('change-compensation',projectRow.workspace_id,projectRow.project_id,'history-task','history-work','history-attempt','history-agent','history-grant','worktree:'+projectRow.project_id,'result','restored','UNKNOWN','change-original',stamp);
      const audit=createAuditExport({scope:{workspaceId:projectRow.workspace_id,projectId:projectRow.project_id},generatedAt:stamp,records:[{kind:'ACTIVITY',activityId:'history-activity',taskId:'history-task',attemptId:'history-attempt',sequence:1,eventType:'EXECUTION_STARTED',occurredAt:stamp}]});
      fixture.prepare('INSERT INTO audit_exports VALUES (?,?,?,?,?,?,?)').run('audit:'+audit.manifest.checksum,projectRow.workspace_id,projectRow.project_id,stamp,audit.manifest.checksum,1,JSON.stringify(audit.records));
    } finally { fixture.close(); }
    const second = await launch();
    await second.window.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(second.window.getByRole('combobox', { name: '显示时区' })).toHaveValue('Asia/Shanghai');
    await expect(second.window.getByText('已保存版本 1，显示时区 Asia/Shanghai。')).toBeVisible();
    const businessTables = new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
    const businessSnapshot = () => Object.fromEntries((businessTables.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('desktop_display_settings','desktop_display_setting_changes') ORDER BY name").all() as {name:string}[]).map(({name}) => [name,businessTables.prepare('SELECT * FROM "'+name.replaceAll('"','""')+'"').all()]));
    try {
      const before = businessSnapshot();
      await second.window.getByRole('combobox',{name:'显示时区'}).selectOption('America/New_York');
      await second.window.getByRole('button',{name:'保存显示时区'}).click();
      await expect(second.window.getByText('已保存版本 2，显示时区 America/New_York。')).toBeVisible();
      expect(businessSnapshot()).toEqual(before);
      await second.window.getByRole('combobox',{name:'显示时区'}).selectOption('Asia/Shanghai');
      await second.window.getByRole('button',{name:'保存显示时区'}).click();
      await expect(second.window.getByText('已保存版本 3，显示时区 Asia/Shanghai。')).toBeVisible();
      expect(businessSnapshot()).toEqual(before);
    } finally { businessTables.close(); }

    await second.window.getByRole('button', { name: 'Project Center' }).click();
    await expect(second.window.getByRole('heading', { name: 'disposable-project' })).toBeVisible();
    await expect(second.window.getByRole('heading', { name: 'disposable-project' })).toHaveCount(1);
    await expect(second.window.getByRole('button',{name:'加载最近变更'})).toBeVisible();
    await expect(second.window.getByText('No Project changes.')).toHaveCount(0);
    await second.window.getByRole('button',{name:'加载最近变更'}).click();
    const changes=second.window.getByRole('region',{name:'Recent Project changes'});
    await expect(changes.getByText('Compensates change-original')).toBeVisible();
    await expect(changes.getByText('Change：change-original')).toBeVisible();
    await expect(changes.getByText('Change：change-compensation')).toBeVisible();
    await expect(changes.locator('time').first()).toHaveText('2026-11-29 08:00:00.000 (Asia/Shanghai)');
    await expect(changes.locator('time').first()).toHaveAttribute('datetime','2026-11-29T00:00:00.000Z');
    await expect(changes.getByText('APPLIED',{exact:true})).toBeVisible();
    await expect(changes.getByText('UNKNOWN',{exact:true})).toBeVisible();
    await expect(changes.getByText('这里只显示已登记变更；当前工作区未重新验证。')).toBeVisible();
    await expect(changes.locator('a,button,iframe,img')).toHaveCount(0);
    await second.window.getByRole('button',{name:'加载活动快照'}).click();
    let snapshots=second.window.getByRole('region',{name:'Saved activity snapshots'});
    await expect(snapshots.getByText('旧格式：未记录原生确认信息。')).toBeVisible();
    await second.app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1,checkboxChecked:false});});
    await snapshots.getByRole('button',{name:'保存活动快照'}).click();
    await expect(snapshots.getByText('已取消，未保存快照。')).toBeVisible();
    const cancelled=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
    try {expect(cancelled.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:1});}finally{cancelled.close();}
    // A real same-URL reload invalidates the native approval even when the window object survives.
    await second.app.evaluate(({dialog})=>{dialog.showMessageBox=async(...args:unknown[])=>{
      const parent=args[0];if(!parent || typeof parent!=='object' || !('webContents' in parent))throw Error('Owned native parent required');
      const contents=parent.webContents as import('electron').WebContents;
      await new Promise<void>(resolve=>{contents.once('did-finish-load',()=>resolve());contents.reload();});
      return {response:0,checkboxChecked:false};
    };});
    await snapshots.getByRole('button',{name:'保存活动快照'}).click();
    await expect(second.window.getByRole('heading',{name:'Super Assistant',exact:true})).toBeVisible();
    await second.app.evaluate(async()=>{await new Promise<void>(resolve=>globalThis.setImmediate(resolve));});
    const reloaded=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
    try {expect(reloaded.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:1});}finally{reloaded.close();}
    await second.window.getByRole('button',{name:'Project Center'}).click();
    await second.window.getByRole('button',{name:'加载活动快照'}).click();
    snapshots=second.window.getByRole('region',{name:'Saved activity snapshots'});
    await second.app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:0,checkboxChecked:false});});
    await snapshots.getByRole('button',{name:'保存活动快照'}).click();
    await expect(snapshots.getByText('活动快照已保存。')).toBeVisible();
    await expect(snapshots.getByText('已附本地 Owner 原生确认记录。')).toBeVisible();
    await snapshots.getByRole('button',{name:'保存活动快照'}).click();
    await expect(snapshots.getByText('相同内容的活动快照已存在。')).toBeVisible();
    await expect(snapshots.locator('a,iframe,script')).toHaveCount(0);
    await second.window.getByRole('button', { name: 'Task Center' }).click();
    await expect(second.window.getByRole('heading', { name: 'History fixture task' })).toBeVisible();
    await second.window.getByRole('button', { name: '\u52a0\u8f7d\u6700\u8fd1\u5386\u53f2' }).click();
    await expect(second.window.getByRole('region', { name: 'Agent activity' })).toContainText('Execution started');
    await expect(second.window.getByRole('region', { name: 'Human history' })).toContainText('PROPOSAL_CONFIRMED');
    await expect(second.window.getByRole('button',{name:'加载最近产物'})).toBeVisible();
    await expect(second.window.getByText('暂无已登记产物。')).toHaveCount(0);
    await second.window.getByRole('button',{name:'加载最近产物'}).click();
    const artifacts=second.window.getByRole('region',{name:'Recent Task artifacts'});
    await expect(artifacts.getByRole('heading',{name:'<script>fixture-output</script>'})).toHaveCount(2);
    await expect(artifacts.getByText('仅显示元数据，内容完整性未验证。')).toHaveCount(2);
    await expect(artifacts.getByText('版本：artifact-one')).toBeVisible();
    await expect(artifacts.getByText('版本：artifact-two')).toBeVisible();
    await expect(artifacts.locator('script,iframe,a,img,button')).toHaveCount(0);
    const check = new Database(resolve(profile, 'super-assistant.sqlite'), { readonly: true });
    try {
      expect(check.prepare('SELECT count(*) AS n FROM desktop_display_setting_changes').get()).toEqual({n:3});
      expect(check.prepare('SELECT created_at FROM execution_attempts').get()).toEqual({created_at:'2026-11-29T00:00:00.000Z'});
      expect(check.prepare('SELECT count(*) AS n FROM execution_attempts').get()).toEqual({ n: 1 });
      expect(check.prepare('SELECT state FROM execution_attempts').get()).toEqual({ state: 'UNKNOWN' });
      expect(check.prepare('SELECT count(*) AS n FROM artifact_versions').get()).toEqual({ n: 2 });
      expect(check.prepare('SELECT count(*) AS n FROM project_changes').get()).toEqual({ n: 2 });
      expect(check.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:2});
      expect(check.prepare('SELECT count(*) AS n FROM authorization_grants').get()).toEqual({ n: 1 });
    } finally { check.close(); }
    await second.app.close();application=undefined;
    const third=await launch();
    await third.window.getByRole('button',{name:'Project Center'}).click();
    await third.window.getByRole('button',{name:'加载活动快照'}).click();
    await expect(third.window.getByText('已附本地 Owner 原生确认记录。')).toBeVisible();
    const finalCheck=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
    try {expect(finalCheck.prepare('SELECT count(*) AS n FROM audit_exports').get()).toEqual({n:2});expect(finalCheck.prepare('SELECT state FROM execution_attempts').get()).toEqual({state:'UNKNOWN'});}finally{finalCheck.close();}
  } finally {
    await application?.close();
  }
});

// Playwright requires an object-pattern first parameter.
// eslint-disable-next-line no-empty-pattern
test('discovers a fake App Server and reviews the exact Proposal without authorization', async ({}, info) => {
  if (process.platform !== 'win32') throw new Error('The fake executable fixture requires Windows.');
  const profile = info.outputPath('isolated-appdata');
  const project = info.outputPath('disposable-project');
  mkdirSync(profile, { recursive: true });
  mkdirSync(project, { recursive: true });
  const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const gitEnv = Object.fromEntries(Object.entries(env).filter(([key]) => !/^GIT_/i.test(key)));
  gitEnv.GIT_CONFIG_NOSYSTEM = '1';
  gitEnv.GIT_CONFIG_GLOBAL = 'NUL';
  execFileSync('git', ['init', '--quiet', project], { windowsHide: true, env: gitEnv });
  execFileSync('git', ['-C', project, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-m', 'fixture'], { windowsHide: true, env: gitEnv });
  const executable = info.outputPath('fake-codex.exe');
  const compiler = resolve(process.env.SystemRoot ?? 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  execFileSync(compiler, ['/nologo', '/target:exe', '/reference:System.Web.Extensions.dll', '/out:' + executable, resolve('apps/desktop/tests/real-desktop/fake-codex.cs')], { windowsHide: true });
  const bootstrap = info.outputPath('test-bootstrap.cjs');
  writeFileSync(bootstrap, `const { app } = require('electron');
const { pathToFileURL } = require('node:url');
app.setPath('userData', process.env.SA_TEST_PROFILE);
import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(() => app.exit(1));\n`);
  env.SA_TEST_PROFILE = profile;
  env.SA_TEST_MAIN = resolve('apps/desktop/dist/main/main.js');
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ args: [bootstrap], env, timeout: 30_000 });
  try {
    const window = await app.firstWindow({ timeout: 30_000 });
    expect((await app.evaluate(({ app: instance }) => instance.getPath('userData'))).toLowerCase()).toBe(profile.toLowerCase());
    await app.evaluate(({ dialog }, selected) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] }); }, project);
    await window.getByRole('button', { name: 'Project Center' }).click();
    await window.getByRole('region', { name: 'Project Center' }).getByRole('button', { name: 'Add Project' }).click();
    await expect(window.getByRole('heading', { name: 'disposable-project' })).toBeVisible();
    await app.evaluate(({ dialog }, selected) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] }); }, executable);
    await window.getByRole('button', { name: 'Agent Center' }).click();
    await window.getByRole('button', { name: 'Check Codex' }).click();
    await expect(window.getByRole('region', { name: 'Agent Center' }).getByText('AVAILABLE', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(window.getByRole('region', { name: 'Agent Center' }).getByText('Codex built-in development · v1', { exact: true })).toBeVisible();
    await window.getByRole('button', { name: 'Project Center' }).click();
    await window.getByRole('button', { name: 'Assign Codex to disposable-project' }).click();
    await expect(window.getByText('Codex configured for Project.')).toBeVisible();
    await window.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', { name: 'Super Assistant' }).click();
    await window.getByLabel('Project for proposal').selectOption({ label: 'disposable-project' });
    await window.getByLabel('Goal', { exact: true }).fill('Update the disposable documentation');
    await window.getByLabel('Acceptance criterion').fill('The documentation includes a concise summary');
    const reviewPromise = app.waitForEvent('window', { timeout: 20_000 });
    await window.getByRole('button', { name: 'Create and review draft' }).click();
    const review = await reviewPromise;
    await expect(review.locator('pre')).toContainText('Update the disposable documentation');
    await expect(review.locator('pre')).toContainText('The documentation includes a concise summary');
    await review.getByRole('link', { name: 'I reviewed these fields' }).click();
    await expect(window.getByText('Reviewed only: no execution has been authorized or started.')).toBeVisible();
  } finally { await app.close(); }
  const restarted = await electron.launch({ args: [bootstrap], env, timeout: 30_000 });
  try {
    const window = await restarted.firstWindow({ timeout: 30_000 });
    await window.getByRole('button', { name: 'Agent Center' }).click();
    const agent = window.getByRole('region', { name: 'Agent Center' });
    await expect(agent.getByText('Codex built-in development · v1', { exact: true })).toBeVisible();
    await expect(agent.getByText('UNAVAILABLE', { exact: true })).toBeVisible();
    await expect(agent.getByText('Codex registration requires a new check.', { exact: true })).toBeVisible();
  } finally { await restarted.close(); }
  const database = new Database(resolve(profile, 'super-assistant.sqlite'), { readonly: true, fileMustExist: true });
  try {
    expect(database.prepare('SELECT COUNT(*) AS count FROM authorization_grants').get()).toEqual({ count: 0 });
    expect(database.prepare('SELECT COUNT(*) AS count FROM execution_attempts').get()).toEqual({ count: 0 });
  } finally { database.close(); }
  expect(execFileSync('git', ['-C', project, 'status', '--porcelain'], { encoding: 'utf8', windowsHide: true, env: gitEnv })).toBe('');
  const checkProcess = '$p = Get-Process -Name fake-codex -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:SA_FAKE_PATH }; if ($p) { exit 1 }; exit 0';
  execFileSync('powershell.exe', ['-NoProfile', '-Command', checkProcess], { windowsHide: true, env: { ...env, SA_FAKE_PATH: executable } });
});
