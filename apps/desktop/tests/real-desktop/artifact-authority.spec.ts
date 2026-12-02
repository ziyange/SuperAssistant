/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import process from 'node:process';
import {deepStrictEqual} from 'node:assert';
import {execFileSync} from 'node:child_process';
import Database from 'better-sqlite3';
import {createProposalVersion} from '@super-assistant/domain';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

for(const scenario of ['foreign-owner','raw-owner','unavailable-registry','agent-workspace','valid-restart'] as const){
 // eslint-disable-next-line no-empty-pattern
 test('formal Artifact authority: '+scenario,async({},info)=>{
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
  async function launch(){application=await electron.launch({args:[bootstrap],env,timeout:30_000});return{app:application,page:await application.firstWindow({timeout:30_000})};}
  try{
   const first=await launch();
   await first.app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},project);
   await first.page.getByRole('button',{name:'Project Center'}).click();await first.page.getByRole('button',{name:'Add Project'}).click();
   await expect(first.page.getByText('Project registered.',{exact:true})).toBeVisible();
   const db=new Database(resolve(profile,'super-assistant.sqlite'));db.pragma('foreign_keys = ON');
   const checksum='sha256:'+'a'.repeat(64);
   try{
    const owner=db.prepare('SELECT workspace_id,project_id FROM projects').get() as{workspace_id:string;project_id:string};
    const at='2026-12-02T00:00:00.000Z',expires='2027-01-01T00:00:00.000Z';
    db.transaction(()=>{
     const foreignWorkspace=scenario==='raw-owner'?'\ufffd':'foreign';
     db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run(foreignWorkspace,'other-owner','Other','ACTIVE',at,at,1);
     for(const kind of ['local','foreign']){
      const ws=kind==='local'?owner.workspace_id:foreignWorkspace,projectId=kind==='local'?owner.project_id:'foreign';
      const agent=kind==='local'?'agent':'foreign-agent',fn=kind==='local'?'fn':'foreign-fn',task=kind==='local'?'task':'foreign-task',work=kind==='local'?'work':'foreign-work',attempt=kind==='local'?'attempt':'foreign-attempt',grant=kind==='local'?'grant':'foreign-grant';
      db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(agent,ws,kind,'1','UNAVAILABLE','PAUSED',null,1);
      db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(fn,agent,kind,'1','ACTIVE');
      if(kind==='foreign')db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(projectId,ws,'Other','E:/foreign','e:/foreign','ACTIVE',agent,1,at,at,1);
      const p=createProposalVersion({proposalVersionId:kind+'-proposal',workspaceId:ws,projectId,agentId:agent,functionId:fn,objective:kind==='local'?'Artifact live task':'Other owner task',actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expires,createdAt:at});
      db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
      db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(grant,p.proposalVersionId,p.digest,kind==='local'?'local-owner':'other-owner',kind,'["COMMAND"]','CONSUMED',at,expires);
      db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(task,ws,projectId,p.proposalVersionId,grant,'QUEUED',at);
      db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(work,task,agent,fn,'WAITING');
      db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(attempt,work,kind+'-request',p.proposalVersionId,kind==='local'?'UNKNOWN':'SUCCEEDED',1,at);
      db.prepare('INSERT INTO artifact_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(kind+'-version',kind,task,work,attempt,projectId,'a'.repeat(40),grant,kind==='local'?'Owner artifact':'Other owner private metadata','text/plain',1,checksum,'artifact://'+kind,at);
     }
     db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:'+owner.project_id,'attempt',1,'ACTIVE',at);
    })();
    await first.page.getByRole('button',{name:'Super Assistant',exact:true}).click();
    await expect(first.page.getByText('本次任务投影：1 项待对账，0 项取消中。')).toBeVisible();
    await first.page.getByRole('button',{name:'Task Center'}).click();
    await expect(first.page.getByRole('heading',{name:'Artifact live task',exact:true})).toBeVisible();
    expect(await first.page.evaluate(checksum=>window.superAssistant!.getArtifact({artifactVersionId:'local-version',authorizationGrantId:'grant',checksum}),checksum)).toMatchObject({artifact:{logicalName:'Owner artifact',checksum}});
    if(scenario==='unavailable-registry')db.exec('ALTER TABLE proposal_authority_refs RENAME TO unavailable_registry');
    if(scenario==='agent-workspace')db.exec("UPDATE agents SET workspace_id='foreign' WHERE agent_id='agent'");
    if(scenario==='raw-owner'){
     db.prepare('UPDATE workspaces SET owner_id=? WHERE workspace_id=?').run('other-owner',owner.workspace_id);
     db.prepare("INSERT INTO workspaces VALUES(CAST(x'80' AS TEXT),?,?,?,?,?,?)").run('local-owner','Malformed owned key','ACTIVE',at,at,1);
    }
    expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
    const before=db.serialize();
    if(scenario==='raw-owner'){
     const catalog=await first.page.evaluate(async()=>{
      const attempt=async(kind:'get'|'page')=>{try{return{ok:true,value:kind==='get'?await window.superAssistant!.getTask('foreign-task'):await window.superAssistant!.listTasks()};}catch(error){return{ok:false,error:String(error)};}};
      return{get:await attempt('get'),page:await attempt('page')};
     });
     deepStrictEqual(db.serialize(),before,'Shared Owner rejection must precede Task projection writes');
     expect(catalog).toMatchObject({get:{ok:false,error:expect.stringContaining('TASK_CATALOG_UNAVAILABLE')},page:{ok:false,error:expect.stringContaining('TASK_CATALOG_UNAVAILABLE')}});
    }
    if(scenario==='valid-restart'){
     await first.page.getByRole('button',{name:'加载最近产物'}).click();await expect(first.page.getByRole('heading',{name:'Owner artifact',exact:true})).toBeVisible();
     await expect(first.page.getByText('仅显示元数据，内容完整性未验证。')).toBeVisible();
    }else{
     const foreignRequest=scenario==='foreign-owner'||scenario==='raw-owner';
     const input={artifactVersionId:foreignRequest?'foreign-version':'local-version',authorizationGrantId:foreignRequest?'foreign-grant':'grant',checksum};
     const result=await first.page.evaluate(async input=>{try{return{ok:true,value:await window.superAssistant!.getArtifact(input)};}catch(error){return{ok:false,error:String(error)};}},input);
     deepStrictEqual(db.serialize(),before,'Denied direct IPC must leave every database byte unchanged');
     expect(result).toMatchObject({ok:false,error:expect.stringContaining('ARTIFACT_ACCESS_DENIED')});
     if(scenario==='foreign-owner'){
      expect(await first.page.evaluate(async()=>{try{await window.superAssistant!.listArtifacts!({taskId:'foreign-task'});return'unexpected success';}catch(error){return String(error);}})).toContain('ARTIFACT_METADATA_UNAVAILABLE');
      await first.page.getByRole('button',{name:'加载最近产物'}).click();await expect(first.page.getByRole('heading',{name:'Owner artifact',exact:true})).toBeVisible();
     }else{
      await first.page.getByRole('button',{name:'加载最近产物'}).click();await expect(first.page.getByText('产物暂时无法加载，请重试。')).toBeVisible();
      await expect(first.page.getByRole('region',{name:'Artifact evidence'})).toHaveCount(0);
     }
    }
    deepStrictEqual(db.serialize(),before,'Formal Artifact reads and UI must be zero-write');
    await expect(first.page.locator('main').first()).not.toContainText('Other owner private metadata');
    await first.page.screenshot({path:info.outputPath('artifact-'+scenario+'.png'),fullPage:true});
   }finally{db.close();}
   if(scenario==='valid-restart'){
    await first.app.close();application=undefined;
    const second=await launch();await second.page.getByRole('button',{name:'Task Center'}).click();
    await expect(second.page.getByRole('heading',{name:'Artifact live task',exact:true})).toBeVisible();
    await second.page.getByRole('button',{name:'加载最近产物'}).click();await expect(second.page.getByRole('heading',{name:'Owner artifact',exact:true})).toBeVisible();
    expect(await second.page.evaluate(checksum=>window.superAssistant!.getArtifact({artifactVersionId:'local-version',authorizationGrantId:'grant',checksum}),checksum)).toMatchObject({artifact:{logicalName:'Owner artifact'}});
    const check=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});try{
     expect(check.prepare("SELECT attempt_id,state FROM execution_attempts WHERE attempt_id='attempt'").all()).toEqual([{attempt_id:'attempt',state:'UNKNOWN'}]);
     expect(check.prepare('SELECT lease_id,state FROM resource_leases').all()).toEqual([{lease_id:'lease',state:'ACTIVE'}]);
     expect(check.prepare('SELECT count(*) AS n FROM artifact_versions').get()).toEqual({n:2});
    }finally{check.close();}
   }
  }finally{if(application)await application.close();}
 });
}
