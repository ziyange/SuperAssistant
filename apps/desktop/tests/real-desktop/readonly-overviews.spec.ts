/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import {createProposalVersion} from '@super-assistant/domain';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

// eslint-disable-next-line no-empty-pattern
test('formal readonly overviews use registered Projects and retain original UNKNOWN Attempt across restart',async({},info)=>{
 const profile=info.outputPath('profile'),paths=[info.outputPath('project-one'),info.outputPath('project-two')];
 for(const path of [profile,...paths])mkdirSync(path,{recursive:true});
 const bootstrap=info.outputPath('bootstrap.cjs');
 writeFileSync(bootstrap,"const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));");
 const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is[string,string]=>typeof entry[1]==='string'));
 env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
 let application:ElectronApplication|undefined;
 async function launch(){application=await electron.launch({args:[bootstrap],env,timeout:30_000});return {app:application,page:await application.firstWindow({timeout:30_000})};}
 try{
  const first=await launch();await first.page.getByRole('button',{name:'Project Center'}).click();
  for(const path of paths){await first.app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},path);await first.page.getByRole('button',{name:'Add Project'}).click();await expect(first.page.getByRole('heading',{name:path.endsWith('one')?'project-one':'project-two',exact:true})).toBeVisible();}
  const db=new Database(resolve(profile,'super-assistant.sqlite'));db.pragma('foreign_keys = ON');
  let ids:string[]=[];
  try{
   const rows=db.prepare('SELECT project_id,workspace_id,name FROM projects ORDER BY name').all() as {project_id:string;workspace_id:string;name:string}[];ids=rows.map(row=>row.project_id);const own=rows[0]!;
   const at='2026-12-01T00:00:00.000Z',expires='2027-01-01T00:00:00.000Z';
   db.transaction(()=>{
    for(const [index,row]of rows.entries())for(let n=0;n<index+1;n++)db.prepare('INSERT INTO raw_monitoring_events VALUES(?,?,?,?,?,?,?,?,?,?)').run('raw-'+index+'-'+n,row.workspace_id,row.project_id,'source','key-'+index+'-'+n,'BUILD_FAILED',at,'private-payload','sha256:'+'a'.repeat(64),at);
    db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('agent',own.workspace_id,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
    db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('fn','agent','Fixture','1','ACTIVE');
    const p=createProposalVersion({proposalVersionId:'proposal',workspaceId:own.workspace_id,projectId:own.project_id,agentId:'agent',functionId:'fn',objective:'Original unknown',actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expires,createdAt:at});
    db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
    db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('grant','proposal',p.digest,'local-owner','proposal','["COMMAND"]','CONSUMED',at,expires);
    db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task',own.workspace_id,own.project_id,'proposal','grant','QUEUED',at);
    db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task','agent','fn','WAITING');
    db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request','proposal','UNKNOWN',1,at);
    db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:'+own.project_id,'attempt',1,'ACTIVE',at);
   })();
   const before=db.serialize();
   for(const [index,id]of ids.entries()){
    const card=first.page.getByRole('heading',{name:index===0?'project-one':'project-two',exact:true}).locator('..');
    await card.getByRole('button',{name:'加载监测概况'}).click();await expect(card.getByText('Raw evidence: '+(index+1))).toBeVisible();
    expect(await first.page.evaluate(async projectId=>window.superAssistant!.getMonitoringStatus!(projectId),id)).toEqual({monitoring:{rawEventCount:index+1,aggregateCount:0,blockedFollowUpCount:0,collector:'UNAVAILABLE'}});
   }
   expect(await first.page.evaluate(async()=>{try{await window.superAssistant!.getMonitoringStatus!('missing');return 'unexpected success';}catch(error){return String(error);}})).toContain('MONITORING_STATUS_UNAVAILABLE');
   await first.page.getByRole('button',{name:'Super Assistant',exact:true}).click();
   const home=first.page.getByRole('region',{name:'能力与恢复概况'});await expect(home).toContainText('1 项待对账，0 项取消中');await expect(home).toContainText('共 1 项');
   await home.getByRole('button',{name:'刷新只读状态'}).click();await expect(home).toContainText('1 项待对账，0 项取消中');
   expect(db.serialize().equals(before)).toBe(true);
   await first.page.screenshot({path:info.outputPath('home.png'),fullPage:true});
  }finally{db.close();}
  await first.app.close();application=undefined;
  const second=await launch();await expect(second.page.getByRole('region',{name:'能力与恢复概况'})).toContainText('1 项待对账，0 项取消中');
  const check=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});try{
   expect(check.prepare('SELECT attempt_id,request_id,state,last_sequence FROM execution_attempts').all()).toEqual([{attempt_id:'attempt',request_id:'request',state:'UNKNOWN',last_sequence:1}]);
   expect(check.prepare('SELECT lease_id,state FROM resource_leases').all()).toEqual([{lease_id:'lease',state:'ACTIVE'}]);expect(check.prepare('SELECT count(*) AS n FROM execution_attempts').get()).toEqual({n:1});expect(check.prepare('SELECT count(*) AS n FROM authorization_grants').get()).toEqual({n:1});
   const before=check.serialize();await second.page.getByRole('button',{name:'Project Center'}).click();for(const button of await second.page.getByRole('button',{name:'加载监测概况'}).all())await button.click();await expect(second.page.getByText('Raw evidence: 2')).toBeVisible();expect(check.serialize().equals(before)).toBe(true);
   await second.page.screenshot({path:info.outputPath('projects.png'),fullPage:true});
  }finally{check.close();}
 }finally{if(application)await application.close();}
});
