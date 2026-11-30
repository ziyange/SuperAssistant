/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

// eslint-disable-next-line no-empty-pattern
test('formal Decision IPC reads only the same local record across restart',async({},info)=>{
 const question='Question own\n'+'完整背景 '.repeat(220)+'👩‍💻';
 const profile=info.outputPath('profile'),project=info.outputPath('project');
 for(const path of [profile,project])mkdirSync(path,{recursive:true});
 const bootstrap=info.outputPath('bootstrap.cjs');
 writeFileSync(bootstrap,"const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));");
 const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is[string,string]=>typeof entry[1]==='string'));
 env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
 let application:ElectronApplication|undefined;
 const launch=async()=>{application=await electron.launch({args:[bootstrap],env,timeout:30_000});return{app:application,page:await application.firstWindow({timeout:30_000})};};
 try{
  const first=await launch();
  await first.app.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]});},project);
  await first.page.getByRole('button',{name:'Project Center'}).click();await first.page.getByRole('button',{name:'Add Project'}).click();
  await expect(first.page.getByText('Project registered.',{exact:true})).toBeVisible();await first.app.close();application=undefined;
  const db=new Database(resolve(profile,'super-assistant.sqlite'));
  try{
   const own=db.prepare('SELECT project_id,workspace_id FROM projects').get() as{project_id:string;workspace_id:string};
   const stamp='2026-11-30T00:00:00.000Z';
   db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('foreign','other','Other','ACTIVE',stamp,stamp,1);
   db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('foreign','foreign','Other','E:/foreign','e:/foreign','ACTIVE',null,1,stamp,stamp,1);
   db.transaction(()=>{
    for(const[id,workspace,projectId]of[['own',own.workspace_id,own.project_id],['foreign','foreign','foreign']]as const){
     const digest='sha256:'+(id==='own'?'a':'b').repeat(64);
     db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run(id,workspace,'Fixture','1','UNAVAILABLE','PAUSED',null,1);
     db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run(id,id,'Fixture','1','ACTIVE');
     db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,'Goal '+id,'[]','1','1','1','1','base','2027',stamp,digest);
     db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,digest,'local-owner',id,'[]','CONSUMED',stamp,'2027');
     db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,'QUEUED',stamp);
     db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run(id,id,id,id,'WAITING');
     db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run(id,id,id,id,'UNKNOWN',1,stamp);
     db.prepare('INSERT INTO decisions(decision_id,workspace_id,project_id,task_id,work_item_id,question,level,fingerprint,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,workspace,projectId,id,id,id==='own'?question:'Question foreign','L3','private-'+id,'OPEN',stamp);
    }
   })();
  }finally{db.close();}
  for(let restart=0;restart<2;restart++){
   const current=await launch();const region=current.page.getByRole('region',{name:'Decision',exact:true});
   await expect(region.getByText(question,{exact:true})).toBeVisible();await expect(current.page.getByText('Question foreign',{exact:true})).toHaveCount(0);
   const snapshot=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
   try{
    const before=snapshot.serialize();
    const actual=await current.page.evaluate(()=>window.superAssistant?.getDecision('own'));
    expect(actual).toEqual({decision:{decisionId:'own',taskId:'own',question,level:'L3',status:'OPEN'}});
    const denied=await current.page.evaluate(async()=>{
     const api=window.superAssistant;if(!api)throw Error('preload missing');
     const results=[];for(const read of[()=>api.getDecision('foreign'),()=>api.listDecisions('foreign')]){
      try{await read();results.push(false);}catch{results.push(true);}
     }return results;
    });
    expect(denied).toEqual([true,true]);expect(snapshot.serialize().equals(before)).toBe(true);
    expect(snapshot.prepare('SELECT count(*) AS count FROM outbox').get()).toEqual({count:0});
    await region.screenshot({path:info.outputPath('decision-'+restart+'.png')});
   }finally{snapshot.close();}
   await current.app.close();application=undefined;
  }
 }finally{await application?.close();}
});
