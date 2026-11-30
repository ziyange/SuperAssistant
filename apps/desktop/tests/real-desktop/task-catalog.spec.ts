/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

// eslint-disable-next-line no-empty-pattern
test('formal desktop Task IPC scopes the catalog and restores truthful Protected metadata',async({},info)=>{
 const profile=info.outputPath('profile'),project=info.outputPath('project');for(const path of [profile,project])mkdirSync(path,{recursive:true});
 const bootstrap=info.outputPath('bootstrap.cjs');writeFileSync(bootstrap,`const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));`);
 const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
 let application:ElectronApplication|undefined;
 const launch=async()=>{application=await electron.launch({args:[bootstrap],env,timeout:30_000});return{app:application,page:await application.firstWindow({timeout:30_000})};};
 try {
  const first=await launch();await first.app.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]});},project);await first.page.getByRole('button',{name:'Project Center'}).click();await first.page.getByRole('region',{name:'Project Center'}).getByRole('button',{name:'Add Project'}).click();await expect(first.page.getByText('Project registered.',{exact:true})).toBeVisible();await first.app.close();application=undefined;
  const db=new Database(resolve(profile,'super-assistant.sqlite'));
  db.pragma('foreign_keys=ON');
  try {
   db.transaction(()=>{
   const own=db.prepare('SELECT workspace_id,project_id FROM projects').get() as {workspace_id:string;project_id:string};const stamp='2026-11-30T00:00:00.000Z';
   db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('foreign','other','Other','ACTIVE',stamp,stamp,1);db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('foreign','foreign','Other','E:/foreign','e:/foreign','ACTIVE',null,1,stamp,stamp,1);
   for(const [id,workspace,projectId]of [['own',own.workspace_id,own.project_id],['foreign','foreign','foreign'],...Array.from({length:101},(_,n)=>['t'+String(n).padStart(3,'0'),own.workspace_id,own.project_id] as const)] as const){
    const digest='sha256:'+createHash('sha256').update(id).digest('hex');db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(id,workspace,'Fixture','1','UNAVAILABLE','PAUSED',null,1);db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
    db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,id==='own'?'Owned legacy task':id==='foreign'?'Foreign private objective':'Paging task '+id,'[]','1','1','1','1','base','2027',stamp,digest);
    db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,digest,'local-owner',id,'[]','CONSUMED',stamp,'2027');db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,'QUEUED',stamp);db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,id,id,id,'WAITING');db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,id,id,id,'SUCCEEDED',1,stamp);
   }
   db.prepare('INSERT INTO activity_history VALUES(?,?,?,?,?,?,?,?)').run('event',''+own.workspace_id,own.project_id,'own','own',1,'EXECUTION_STARTED',stamp);
   for(const [id,state]of [['protected-success','SUCCEEDED'],['protected-cancel','CANCELLED']] as const){
    const key='private-key-'+id,digest='sha256:'+'c'.repeat(64);db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run(id,own.workspace_id,own.project_id,key,'a'.repeat(64),'LINKED',stamp,stamp);db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,own.workspace_id,own.project_id,'PROPOSAL',1,key,Buffer.alloc(12),Buffer.from('private objective'),Buffer.alloc(16),stamp);
    db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run(id,own.workspace_id,own.project_id,'PROTECTED',1,stamp);db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run(id,'PROTECTED',own.workspace_id,own.project_id,id,key,'PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
    db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,own.workspace_id,own.project_id,'own','own',digest,id,id,id,id,'lease-'+id,'request-'+id,stamp);db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,digest,'local-owner',id,'[]','CONSUMED',stamp,'2027');db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,own.workspace_id,own.project_id,id,id,'QUEUED',stamp);db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,id,'own','own','WAITING');db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,id,'request-'+id,id,state,1,stamp);
    db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease-'+id,'project:'+own.project_id,id,state==='SUCCEEDED'?1:2,'ACTIVE',stamp);db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run(id,Buffer.alloc(12),Buffer.from('private receipt'),Buffer.alloc(16));
   }
   })();
  }finally{db.close();}
  for(let restart=0;restart<2;restart++){
   const current=await launch();await current.page.getByRole('button',{name:'Task Center'}).click();await expect(current.page.getByRole('heading',{name:'Owned legacy task',exact:true})).toBeVisible();await expect(current.page.getByText('Foreign private objective')).toHaveCount(0);
   const card=(id:string)=>current.page.locator('article').filter({has:current.page.getByRole('heading',{name:`受保护任务 ${id}（目标内容未读取）`,exact:true})});
   await expect(card('protected-cancel').getByText('RUNNING / RECONCILING',{exact:true})).toBeVisible();await expect(card('protected-cancel').getByText('记录状态：CANCELLED',{exact:true})).toBeVisible();await expect(card('protected-success').getByText('ACCEPTANCE_PENDING',{exact:true})).toBeVisible();await expect(current.page.getByText('COMPLETED',{exact:true})).toHaveCount(0);await expect(current.page.getByRole('button',{name:'Cancel queued task'})).toHaveCount(0);
   const snapshot=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});try{
    const before=snapshot.serialize();const list=await current.page.evaluate(()=>window.superAssistant!.listTasks());
    if(!('tasks'in list)||!list.taskPage?.nextTaskId)throw Error('Missing catalog page');
    expect(list.tasks).toHaveLength(100);expect(list.taskPage.total).toBe(104);expect(list.tasks.every(t=>t.activitiesLoaded===false)).toBe(true);
    await expect(current.page.getByText('已显示 100 / 104 个任务',{exact:true})).toBeVisible();
    const next=await current.page.evaluate(cursor=>window.superAssistant!.listTasks(cursor),list.taskPage.nextTaskId);
    if(!('tasks'in next))throw Error('Missing last page');expect(next.tasks).toHaveLength(4);expect(next.taskPage).toEqual({total:104,decisionTaskIds:[]});
    expect([...list.tasks,...next.tasks].map(t=>t.taskId).sort()).toEqual(['own','protected-cancel','protected-success',...Array.from({length:101},(_,n)=>'t'+String(n).padStart(3,'0'))].sort());
    const ownCard=current.page.locator('article').filter({has:current.page.getByRole('heading',{name:'Owned legacy task',exact:true})});
    await ownCard.getByRole('button',{name:'加载任务进度'}).click();await expect(ownCard.getByText('Execution started',{exact:true})).toBeVisible();
    await current.page.getByRole('button',{name:'加载更多任务'}).click();await expect(current.page.getByText('已显示 104 / 104 个任务',{exact:true})).toBeVisible();await expect(current.page.getByRole('heading',{name:'Paging task t100',exact:true})).toBeVisible();
    expect(await current.page.evaluate(async()=>{try{await window.superAssistant!.getTask('foreign');return false;}catch{return true;}})).toBe(true);expect(await current.page.evaluate(async()=>{try{await window.superAssistant!.getTask('../own');return false;}catch{return true;}})).toBe(true);
    const detail=await current.page.evaluate(()=>window.superAssistant!.getTask('protected-cancel'));expect(detail).toMatchObject({task:{protectedMetadataOnly:true,recordedAttemptState:'CANCELLED',state:'RUNNING / RECONCILING'}});for(const secret of ['private-key','private objective','private receipt','request-protected'])expect(JSON.stringify([list,detail])).not.toContain(secret);
    expect(snapshot.serialize().equals(before)).toBe(true);expect(snapshot.prepare("SELECT count(*) AS count FROM resource_leases WHERE state='ACTIVE' AND released_at IS NULL").get()).toEqual({count:2});
   }finally{snapshot.close();}
   await card('protected-cancel').screenshot({path:info.outputPath(`task-catalog-${restart}.png`)});await current.app.close();application=undefined;
  }
 }finally{await application?.close();}
});
