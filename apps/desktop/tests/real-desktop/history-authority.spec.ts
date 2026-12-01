/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import process from 'node:process';
import {Buffer} from 'node:buffer';
import {deepStrictEqual} from 'node:assert';
import {execFileSync} from 'node:child_process';
import Database from 'better-sqlite3';
import {createProposalVersion} from '@super-assistant/domain';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

for(const scenario of ['protected-reservation','unavailable-registry','valid-restart'] as const){
 // eslint-disable-next-line no-empty-pattern
 test('formal history authority protects cached Task: '+scenario,async({},info)=>{
  const profile=info.outputPath('profile'),project=info.outputPath('project');
  for(const path of [profile,project])mkdirSync(path,{recursive:true});
  const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is[string,string]=>typeof entry[1]==='string'));
  const gitEnv={...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL'};
  for(const key of Object.keys(gitEnv))if(/^GIT_/i.test(key)&&key!=='GIT_CONFIG_NOSYSTEM'&&key!=='GIT_CONFIG_GLOBAL')Reflect.deleteProperty(gitEnv,key);
  execFileSync('git',['init','--quiet',project],{windowsHide:true,env:gitEnv});
  const bootstrap=info.outputPath('bootstrap.cjs');
  writeFileSync(bootstrap,"const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));");
  env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
  let application:ElectronApplication|undefined;
  async function launch(){application=await electron.launch({args:[bootstrap],env,timeout:30_000});return {app:application,page:await application.firstWindow({timeout:30_000})};}
  try{
   const first=await launch();
   await first.app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},project);
   await first.page.getByRole('button',{name:'Project Center'}).click();await first.page.getByRole('button',{name:'Add Project'}).click();await expect(first.page.getByText('Project registered.',{exact:true})).toBeVisible();
   const db=new Database(resolve(profile,'super-assistant.sqlite'));db.pragma('foreign_keys = ON');
   try{
    const owner=db.prepare('SELECT workspace_id,project_id FROM projects').get() as {workspace_id:string;project_id:string};
    const at='2026-12-01T00:00:00.000Z',expires='2027-01-01T00:00:00.000Z';
    db.transaction(()=>{
     db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('agent',owner.workspace_id,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
     db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('fn','agent','Fixture','1','ACTIVE');
     const p=createProposalVersion({proposalVersionId:'legacy',workspaceId:owner.workspace_id,projectId:owner.project_id,agentId:'agent',functionId:'fn',objective:'History live task',actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expires,createdAt:at});
     db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
     db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('grant','legacy',p.digest,'local-owner','legacy','["COMMAND"]','CONSUMED',at,expires);
     db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task',owner.workspace_id,owner.project_id,'legacy','grant','QUEUED',at);
     db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task','agent','fn','WAITING');
     db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request','legacy','UNKNOWN',1,at);
     db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:'+owner.project_id,'attempt',1,'ACTIVE',at);
     db.prepare('INSERT INTO activity_history VALUES(?,?,?,?,?,?,?,?)').run('activity',owner.workspace_id,owner.project_id,'task','attempt',1,'EXECUTION_STARTED',at);
     db.prepare('INSERT INTO human_history VALUES(?,?,?,?,?,?,?,?,?)').run('human',owner.workspace_id,owner.project_id,'task',null,'local-owner','PROPOSAL_CONFIRMED','legacy',at);
    })();
    await first.page.getByRole('button',{name:'Super Assistant',exact:true}).click();
    await expect(first.page.getByText('本次任务投影：1 项待对账，0 项取消中。')).toBeVisible();
    await first.page.getByRole('button',{name:'Task Center'}).click();await expect(first.page.getByRole('heading',{name:'History live task',exact:true})).toBeVisible();
    expect(await first.page.evaluate(()=>window.superAssistant!.listHistory!({taskId:'task'}))).toMatchObject({history:{activity:[{activityId:'activity',attemptId:'attempt',eventType:'Execution started'}],human:[{historyId:'human',action:'PROPOSAL_CONFIRMED'}]}});
    if(scenario==='protected-reservation'){
     db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected',owner.workspace_id,owner.project_id,'fake-key','a'.repeat(64),'LINKED',at,at);
     db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected',owner.workspace_id,owner.project_id,'PROPOSAL',1,'fake-key',Buffer.alloc(12),Buffer.from('opaque-private-goal'),Buffer.alloc(16),at);
     db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected',owner.workspace_id,owner.project_id,'PROTECTED',1,at);
     db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED',owner.workspace_id,owner.project_id,'protected','fake-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
     db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected',owner.workspace_id,owner.project_id,'agent','fn','sha256:'+'b'.repeat(64),'reserved-grant','original','work','reserved-attempt','reserved-lease','reserved-request',at);
    }
    if(scenario==='unavailable-registry')db.exec('ALTER TABLE proposal_authority_refs RENAME TO unavailable_registry');
    expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
    const before=db.serialize();
    if(scenario==='valid-restart'){
     await first.page.getByRole('button',{name:'加载最近历史'}).click();await expect(first.page.getByRole('region',{name:'Agent activity'})).toContainText('Execution started');await expect(first.page.getByRole('region',{name:'Human history'})).toContainText('PROPOSAL_CONFIRMED');
    }else{
     const result=await first.page.evaluate(async()=>{try{return {ok:true,value:await window.superAssistant!.listHistory!({taskId:'task'})};}catch(error){return {ok:false,error:String(error)};}});
     expect(result).toMatchObject({ok:false,error:expect.stringContaining('TASK_HISTORY_UNAVAILABLE')});
     expect(await first.page.evaluate(async()=>{try{await window.superAssistant!.listTasks();return 'unexpected success';}catch(error){return String(error);}})).toContain('TASK_CATALOG_UNAVAILABLE');
     await first.page.getByRole('button',{name:'加载最近历史'}).click();await expect(first.page.getByText('历史暂时无法加载，请重试。')).toBeVisible();
     await expect(first.page.getByRole('heading',{name:'History live task',exact:true})).toBeVisible();await expect(first.page.getByRole('region',{name:'Agent activity'})).toHaveCount(0);
    }
    deepStrictEqual(db.serialize(),before,'Formal history and UI must not write any database byte');
    await expect(first.page.locator('main').first()).not.toContainText('opaque-private-goal');
    await first.page.screenshot({path:info.outputPath('history-'+scenario+'.png'),fullPage:true});
   }finally{db.close();}
   if(scenario==='valid-restart'){
    await first.app.close();application=undefined;
    const second=await launch();await second.page.getByRole('button',{name:'Task Center'}).click();await expect(second.page.getByRole('heading',{name:'History live task',exact:true})).toBeVisible();await second.page.getByRole('button',{name:'加载最近历史'}).click();await expect(second.page.getByRole('region',{name:'Agent activity'})).toContainText('Execution started');
    const check=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});try{
     expect(check.prepare('SELECT attempt_id,request_id,state,last_sequence FROM execution_attempts').all()).toEqual([{attempt_id:'attempt',request_id:'request',state:'UNKNOWN',last_sequence:1}]);expect(check.prepare('SELECT lease_id,state FROM resource_leases').all()).toEqual([{lease_id:'lease',state:'ACTIVE'}]);expect(check.prepare('SELECT count(*) AS n FROM execution_attempts').get()).toEqual({n:1});
    }finally{check.close();}
   }
  }finally{if(application)await application.close();}
 });
}
