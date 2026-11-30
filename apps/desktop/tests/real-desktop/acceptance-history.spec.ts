/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';
// eslint-disable-next-line no-empty-pattern
test('real acceptance history preserves original records, scope and Task status across restart',async({},info)=>{
 const profile=info.outputPath('profile'),project=info.outputPath('project');for(const path of [profile,project])mkdirSync(path,{recursive:true});
 const bootstrap=info.outputPath('bootstrap.cjs');writeFileSync(bootstrap,`const {app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));`);
 const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
 let application:ElectronApplication|undefined;
 const launch=async()=>{application=await electron.launch({args:[bootstrap],env,timeout:30_000});return {app:application,page:await application.firstWindow({timeout:30_000})};};
 try{
  const first=await launch();await first.app.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]});},project);await first.page.getByRole('button',{name:'Project Center'}).click();await first.page.getByRole('region',{name:'Project Center'}).getByRole('button',{name:'Add Project'}).click();await expect(first.page.getByText('Project registered.',{exact:true})).toBeVisible();await first.app.close();application=undefined;
  const db=new Database(resolve(profile,'super-assistant.sqlite'));
  try{
   const own=db.prepare('SELECT project_id,workspace_id FROM projects').get() as {project_id:string;workspace_id:string};const stamp='2026-11-30T00:00:00.000Z';
   db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('foreign','other','Other','ACTIVE',stamp,stamp,1);db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('foreign','foreign','Other','E:/foreign','e:/foreign','ACTIVE',null,1,stamp,stamp,1);
   for(const [id,workspace,projectId]of [['own',own.workspace_id,own.project_id],['foreign','foreign','foreign']] as const){
    const digest='sha256:'+(id==='own'?'a':'b').repeat(64);
    db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(id,workspace,'Fixture','1','UNAVAILABLE','PAUSED',null,1);db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
    db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,id==='own'?'Acceptance fixture':'Other fixture','["COMMAND"]','1','1','1','1','a'.repeat(40),'2027',stamp,digest);
    db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,digest,'local-owner',id,'["COMMAND"]','CONSUMED',stamp,'2027');db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,'QUEUED',stamp);db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,id,id,id,'WAITING');db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,id,id,id,'SUCCEEDED',1,stamp);
   }
   for(const [id,outcome]of [['accepted','ACCEPTED'],['rejected','REJECTED']] as const){db.prepare('INSERT INTO artifact_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,'logical','own','own','own',own.project_id,'a'.repeat(40),'own','output','text/plain',1,'sha256:'+'c'.repeat(64),'private://'+id,stamp);db.prepare('INSERT INTO acceptance_evidence VALUES(?,?,?,?,?,?,?,?)').run(id,'own','own','own',id,'inspector',outcome,stamp);}
   db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('original','worktree:'+own.project_id,'own',1,'ACTIVE',stamp);
  }finally{db.close();}
  const second=await launch();await second.page.getByRole('button',{name:'Task Center'}).click();const card=second.page.locator('article').filter({has:second.page.getByRole('heading',{name:'Acceptance fixture',exact:true})});const records=card.getByRole('region',{name:'验收记录'});await expect(records.getByRole('button',{name:'加载验收记录'})).toBeVisible();
  const snapshot=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});try{
   const before=snapshot.serialize();await records.getByRole('button',{name:'加载验收记录'}).click();await expect(records.getByText('记录结果：通过',{exact:true})).toBeVisible();await expect(records.getByText('记录结果：未通过',{exact:true})).toBeVisible();await expect(card.getByText('ACCEPTANCE_PENDING',{exact:true})).toBeVisible();await expect(card.getByText('Required work accepted.',{exact:true})).toHaveCount(0);await expect(records.getByRole('button',{name:/接受|重派|执行/})).toHaveCount(0);
   const denied=await second.page.evaluate(async()=>{try{await window.superAssistant?.listAcceptance?.('foreign');return false;}catch{return true;}});expect(denied).toBe(true);expect(JSON.stringify(await second.page.evaluate(()=>window.superAssistant?.listAcceptance?.('own')))).not.toContain('private://');
   expect(snapshot.serialize().equals(before)).toBe(true);
   const producer=new Database(resolve(profile,'super-assistant.sqlite'));try{const own=producer.prepare('SELECT project_id FROM tasks WHERE task_id=?').get('own') as {project_id:string};const stamp='2026-11-30T00:00:00.000Z';producer.prepare('INSERT INTO artifact_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('new-review','logical','own','own','own',own.project_id,'a'.repeat(40),'own','output','text/plain',1,'sha256:'+'c'.repeat(64),'private://new-review',stamp);producer.prepare('INSERT INTO acceptance_evidence VALUES(?,?,?,?,?,?,?,?)').run('new-review','own','own','own','new-review','inspector','REJECTED',stamp);}finally{producer.close();}
   const afterAppend=snapshot.serialize();await expect(records.getByText('记录：new-review',{exact:true})).toHaveCount(0);await records.getByRole('button',{name:'刷新验收记录'}).click();await expect(records.getByText('记录：new-review',{exact:true})).toBeVisible();expect(snapshot.serialize().equals(afterAppend)).toBe(true);expect(snapshot.prepare('SELECT state,released_at FROM resource_leases').get()).toEqual({state:'ACTIVE',released_at:null});await second.page.screenshot({path:info.outputPath('acceptance-history.png')});
  }finally{snapshot.close();}
  await second.app.close();application=undefined;const third=await launch();await third.page.getByRole('button',{name:'Task Center'}).click();const restored=third.page.locator('article').filter({has:third.page.getByRole('heading',{name:'Acceptance fixture',exact:true})});await restored.getByRole('button',{name:'加载验收记录'}).click();await expect(restored.getByText('记录：new-review',{exact:true})).toBeVisible();
 }finally{await application?.close();}
});
