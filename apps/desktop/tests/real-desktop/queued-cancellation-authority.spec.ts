/* global window */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import Database from 'better-sqlite3';
import {createProposalVersion} from '@super-assistant/domain';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

for(const conflict of ['identity','lease']as const){
for(const timing of ['initial','during-dialog']as const){
 // eslint-disable-next-line no-empty-pattern
 test('formal queued cancellation rejects Protected '+conflict+' conflict: '+timing,async({},info)=>{
  const profile=info.outputPath('profile'),projectPath=info.outputPath('project');
  for(const path of[profile,projectPath])mkdirSync(path,{recursive:true});
  const bootstrap=info.outputPath('bootstrap.cjs');
  writeFileSync(bootstrap,"const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));");
  const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is[string,string]=>typeof entry[1]==='string'));
  env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
  let application:ElectronApplication|undefined;
  try{
   application=await electron.launch({args:[bootstrap],env,timeout:30_000});const page=await application.firstWindow({timeout:30_000});
   await application.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]});},projectPath);
   await page.getByRole('button',{name:'Project Center'}).click();await page.getByRole('button',{name:'Add Project'}).click();await expect(page.getByText('Project registered.',{exact:true})).toBeVisible();
   const db=new Database(resolve(profile,'super-assistant.sqlite'));db.pragma('foreign_keys = ON');
   try{
    expect(db.pragma('foreign_keys',{simple:true})).toBe(1);
    const own=db.prepare('SELECT workspace_id,project_id FROM projects').get() as{workspace_id:string;project_id:string};
    const currentKey=conflict==='identity'?'protected':'legacy';
    const at='2026-11-30T00:00:00.000Z',expiry='2027-01-01T00:00:00.000Z',envelope='sha256:'+'a'.repeat(64);
    const protectedBinding=()=>{
     db.prepare('INSERT INTO protected_key_reservations VALUES(?,?,?,?,?,?,?,?)').run('protected',own.workspace_id,own.project_id,'fake-key','a'.repeat(64),'LINKED',at,at);
     db.prepare('INSERT INTO protected_payloads VALUES(?,?,?,?,?,?,?,?,?,?)').run('protected',own.workspace_id,own.project_id,'PROPOSAL',1,'fake-key',Buffer.alloc(12),Buffer.from('opaque goal'),Buffer.alloc(16),at);
     db.prepare('INSERT INTO proposal_authority_refs VALUES(?,?,?,?,?,?)').run('protected',own.workspace_id,own.project_id,'PROTECTED',1,at);
     db.prepare('INSERT INTO protected_proposal_bindings VALUES(?,?,?,?,?,?,?,?,?)').run('protected','PROTECTED',own.workspace_id,own.project_id,'protected','fake-key','PROPOSAL',1,'SAI_PROPOSAL_SHA256_V1');
     db.prepare('INSERT INTO protected_execution_bindings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('protected',own.workspace_id,own.project_id,'agent','fn',envelope,'protected-grant',conflict==='identity'?'task':'original',conflict==='identity'?'work':'original-work',conflict==='identity'?'attempt':'original-attempt','lease',conflict==='identity'?'request':'original-request',at);
     db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('protected-grant','protected',envelope,'local-owner','protected','["COMMAND"]','CONSUMED',at,expiry);
     if(conflict==='lease'){
      db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('original',own.workspace_id,own.project_id,'protected','protected-grant','QUEUED',at);
      db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('original-work','original','agent','fn','WAITING');
      db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('original-attempt','original-work','original-request','protected','DISPATCH_PENDING',0,at);
      db.prepare('INSERT INTO outbox(message_id,attempt_id,request_id,idempotency_key,message_type,payload_json,state,created_at) VALUES(?,?,?,?,?,?,?,?)').run('outbox:original-attempt','original-attempt','original-request','protected','start','{"attempt_id":"original-attempt"}','PENDING',at);
     }
    };
    const receipt=()=>db.prepare('INSERT INTO protected_start_receipts VALUES(?,?,?,?)').run(conflict==='identity'?'attempt':'original-attempt',Buffer.alloc(12),Buffer.from('opaque receipt'),Buffer.alloc(16));
    db.transaction(()=>{
     db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)').run('agent',own.workspace_id,'Fixture','1','CONNECTED','AVAILABLE',null,1);
     db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)').run('fn','agent','Fixture','1','ACTIVE');
     const p=createProposalVersion({proposalVersionId:'legacy',workspaceId:own.workspace_id,projectId:own.project_id,agentId:'agent',functionId:'fn',objective:'Legacy successor',actions:['COMMAND'],projectSnapshotVersion:'1',agentVersion:'1',functionVersion:'1',capabilityVersion:'1',baselineCommit:'a'.repeat(40),expiresAt:expiry,createdAt:at});
     db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p.proposalVersionId,p.workspaceId,p.projectId,p.agentId,p.functionId,p.objective,JSON.stringify(p.actions),p.projectSnapshotVersion,p.agentVersion,p.functionVersion,p.capabilityVersion,p.baselineCommit,p.expiresAt,p.createdAt,p.digest);
     db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('legacy-grant','legacy',p.digest,'local-owner','legacy','["COMMAND"]','CONSUMED',at,expiry);
     if(timing==='initial'&&conflict==='identity')protectedBinding();
     db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)').run('task',own.workspace_id,own.project_id,timing==='initial'&&conflict==='identity'?'protected':'legacy',timing==='initial'&&conflict==='identity'?'protected-grant':'legacy-grant','QUEUED',at);
     db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)').run('work','task','agent','fn','WAITING');
     db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)').run('attempt','work','request',currentKey,'DISPATCH_PENDING',0,at);
     db.prepare('INSERT INTO outbox(message_id,attempt_id,request_id,idempotency_key,message_type,payload_json,state,created_at) VALUES(?,?,?,?,?,?,?,?)') .run('outbox:attempt','attempt','request',currentKey,'start','{"attempt_id":"attempt"}','PENDING',at);
     db.prepare('INSERT INTO resource_leases(lease_id,resource_key,attempt_id,fencing_token,state,created_at) VALUES(?,?,?,?,?,?)').run('lease','project:'+own.project_id,'attempt',1,'ACTIVE',at);
     if(timing==='initial'){
      if(conflict==='lease')protectedBinding();receipt();
      if(conflict==='identity')db.exec("UPDATE tasks SET proposal_version_id='legacy',authorization_grant_id='legacy-grant' WHERE task_id='task'");
     }
    })();
    await application.evaluate(({dialog,app},mode)=>{
     Reflect.set(app,'queuedAuthorityPrompts',0);
     dialog.showMessageBox=()=>{
      Reflect.set(app,'queuedAuthorityPrompts',Number(Reflect.get(app,'queuedAuthorityPrompts'))+1);
      if(mode==='initial')return Promise.resolve({response:0,checkboxChecked:false});
      return new Promise(resolve=>Reflect.set(app,'queuedAuthorityAnswer',resolve));
     };
    },timing);
    const request=page.evaluate(async()=>{const api=window.superAssistant;if(!api?.cancelQueuedTask)throw Error('formal cancellation preload missing');return api.cancelQueuedTask('task');});
    if(timing==='during-dialog'){
     await expect.poll(()=>application!.evaluate(({app})=>Reflect.get(app,'queuedAuthorityPrompts'))).toBe(1);
     db.transaction(()=>{protectedBinding();receipt();})();
    }
    const before=db.serialize();
    if(timing==='during-dialog')await application.evaluate(({app})=>{
     const answer=Reflect.get(app,'queuedAuthorityAnswer');if(typeof answer!=='function')throw Error('native dialog was not pending');answer({response:0,checkboxChecked:false});
    });
    expect.soft(await request).toEqual({queuedCancellation:'NOT_CANCELLABLE'});
    expect.soft(await application.evaluate(({app})=>Reflect.get(app,'queuedAuthorityPrompts'))).toBe(timing==='initial'?0:1);
    expect.soft(db.serialize().equals(before)).toBe(true);
    expect.soft([['tasks','task_id','task'],['work_items','work_item_id','work'],['execution_attempts','attempt_id','attempt'],['outbox','message_id','outbox:attempt'],['resource_leases','lease_id','lease']].map(([table,key,id])=>db.prepare('SELECT state FROM '+table+' WHERE '+key+'=?').pluck().get(id))).toEqual(['QUEUED','WAITING','DISPATCH_PENDING','PENDING','ACTIVE']);
    expect(db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(1);
   }finally{db.close();}
  }finally{
   if(application)await application.evaluate(({app})=>{const answer=Reflect.get(app,'queuedAuthorityAnswer');if(typeof answer==='function')answer({response:1,checkboxChecked:false});}).catch(()=>{});
   await application?.close();
  }
 });
}
}
