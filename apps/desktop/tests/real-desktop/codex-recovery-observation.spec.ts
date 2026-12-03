/* global window */
import {mkdirSync,writeFileSync,readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {deepStrictEqual} from 'node:assert';
import {execFileSync} from 'node:child_process';
import process from 'node:process';
import Database from 'better-sqlite3';
import {createH1ReviewedProposal} from '@super-assistant/domain';
import {SqliteProposalRepository,SqliteExecutionRepository} from '@super-assistant/persistence';
import {LocalCodexRegistration} from '../../dist/main/local-codex-registration.js';
import {CodexAttemptRecovery} from '../../dist/main/codex-attempt-recovery.js';
import {_electron as electron,expect,test,type ElectronApplication} from '@playwright/test';

const csLiteral=(value:string)=>'@"'+value.replaceAll('"','""')+'"';
for(const outcome of ['completed','failed'] as const){
 // eslint-disable-next-line no-empty-pattern
 test('formal Codex reconnect keeps upstream '+outcome+' as an observation',async({},info)=>{
  const profile=info.outputPath('profile'),project=info.outputPath('project'),fixture=info.outputPath('fake-app-server');
  for(const path of [profile,project,fixture])mkdirSync(path,{recursive:true});
  const env:Record<string,string>=Object.fromEntries(Object.entries(process.env).filter((entry):entry is[string,string]=>typeof entry[1]==='string'));
  const gitEnv={...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL'};
  for(const key of Object.keys(gitEnv))if(/^GIT_/i.test(key)&&key!=='GIT_CONFIG_NOSYSTEM'&&key!=='GIT_CONFIG_GLOBAL')Reflect.deleteProperty(gitEnv,key);
  execFileSync('git',['init','--quiet',project],{windowsHide:true,env:gitEnv});
  execFileSync('git',['-C',project,'-c','user.name=Super Assistant Test','-c','user.email=fixture@example.invalid','commit','--allow-empty','--quiet','-m','Owned recovery fixture'],{windowsHide:true,env:gitEnv});
  const baseline=execFileSync('git',['-C',project,'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true,env:gitEnv}).trim();
  const cwd=realpathSync(project),source=resolve(fixture,'FakeCodex.cs'),executable=resolve(fixture,'FakeCodex.exe');
  writeFileSync(source,`using System;using System.IO;using System.Collections.Generic;using System.Web.Script.Serialization;
public static class FakeCodex {
 public static int Main(string[] args){
  if(args.Length==1&&args[0]=="--version"){Console.WriteLine("codex-cli 0.121.0");return 0;}
  if(args.Length!=1||args[0]!="app-server")return 2;
  var json=new JavaScriptSerializer();bool initialized=false;string line;
  while((line=Console.ReadLine())!=null){
   var frame=json.Deserialize<Dictionary<string,object>>(line);var method=(string)frame["method"];
   File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"methods.log"),method+"\\n");
   if(!frame.ContainsKey("id")){if(method=="initialized")initialized=true;continue;}
   var response=new Dictionary<string,object>();response["id"]=frame["id"];
   if(method=="initialize")response["result"]=new{userAgent="owned-fixture/0.121.0"};
   else if(method=="account/read"&&initialized)response["result"]=new{requiresOpenaiAuth=true,account=new{type="chatgpt",email="fixture@example.invalid",planType="plus"}};
   else if(method=="thread/read"&&initialized){
    var p=(Dictionary<string,object>)frame["params"];
    if((string)p["threadId"]!="thread"||!(bool)p["includeTurns"])return 3;
    response["result"]=new{thread=new{id="thread",cwd=${csLiteral(cwd)},turns=new[]{new{id="turn",status=${csLiteral(outcome)}}}}};
   }else response["error"]=new{code=-32601,message="Owned fixture permits discovery reads only"};
   Console.WriteLine(json.Serialize(response));
  }return 0;
 }
}`);
  const compiler=resolve(process.env.SystemRoot??'C:/Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  execFileSync(compiler,['/nologo','/warn:4','/warnaserror','/target:exe','/r:System.Web.Extensions.dll','/out:'+executable,source],{windowsHide:true});
  const binary=realpathSync(executable),binaryHash=createHash('sha256').update(readFileSync(binary)).digest('hex');
  const runtime={executable:binary,binaryHash,version:'0.121.0',principalHash:createHash('sha256').update('codex-personal-v1:fixture@example.invalid:plus').digest('hex')};
  const bootstrap=info.outputPath('bootstrap.cjs');
  writeFileSync(bootstrap,"const{app}=require('electron');const{pathToFileURL}=require('node:url');app.setPath('userData',process.env.SA_TEST_PROFILE);import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));");
  env.SA_TEST_PROFILE=profile;env.SA_TEST_MAIN=resolve('apps/desktop/dist/main/main.js');delete env.ELECTRON_RUN_AS_NODE;
  let application:ElectronApplication|undefined;
  const launch=async()=>{application=await electron.launch({args:[bootstrap],env,timeout:30_000});return{app:application,page:await application.firstWindow({timeout:30_000})};};
  try{
   const first=await launch();
   await first.app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},project);
   await first.page.getByRole('button',{name:'Project Center'}).click();await first.page.getByRole('button',{name:'Add Project'}).click();
   await expect(first.page.getByText('Project registered.',{exact:true})).toBeVisible();
   const db=new Database(resolve(profile,'super-assistant.sqlite'));db.pragma('foreign_keys = ON');
   try{
    new LocalCodexRegistration(db).save(binary,runtime.version);
    const owner=db.prepare('SELECT workspace_id,project_id,snapshot_version FROM projects').get() as{workspace_id:string;project_id:string;snapshot_version:number};
    const agent=db.prepare('SELECT agent_id FROM local_codex_registrations WHERE workspace_id=?').pluck().get(owner.workspace_id) as string;
    db.prepare("UPDATE agents SET connection='CONNECTED',availability='AVAILABLE' WHERE agent_id=?").run(agent);
    const fn=db.prepare('SELECT function_id,function_version FROM functions WHERE agent_id=?').get(agent) as{function_id:string;function_version:string};
    const at='2026-12-03T00:00:00.000Z',expires='2027-01-01T00:00:00.000Z';
    const proposal=createH1ReviewedProposal('approval',{objective:'Original recovery fixture',workspaceId:owner.workspace_id,projectId:owner.project_id,agentId:agent,functionId:fn.function_id,projectSnapshotVersion:String(owner.snapshot_version),agentVersion:runtime.version,functionVersion:fn.function_version,capabilityVersion:'1',baselineCommit:baseline,createdAt:at,expiresAt:expires,deadlineAt:expires,
     budget:{maxDurationMs:5000,maxTokens:null,maxCost:null},capabilities:[{id:'write',version:'1'}],workItems:[{id:'work',projectId:owner.project_id,agentId:agent,functionId:fn.function_id,objective:'Original recovery fixture',required:true,dependencies:[]}],resources:[{key:'project:'+owner.project_id,intent:'WRITE'}],allowedActions:['FILE_WRITE'],forbiddenActions:['COMMAND'],reconfirmationTriggers:['scope'],risk:'LOW',acceptanceCriteria:[{criterion:'Report exists',evidence:'report'}]});
    new SqliteProposalRepository(db).save(proposal);
    db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)').run('grant','approval',proposal.digest,'local-owner','confirm','["FILE_WRITE"]','ISSUED',at,expires);
    new SqliteExecutionRepository(db,()=>at).createAuthorizedExecution({taskId:'task',workItemId:'work',attemptId:'original',leaseId:'lease',requestId:'req',idempotencyKey:'approval',workspaceId:owner.workspace_id,projectId:owner.project_id,agentId:agent,functionId:fn.function_id,proposalVersionId:'approval',authorizationGrantId:'grant',resourceKey:'project:'+owner.project_id,fencingToken:1,createdAt:at});
    db.exec("UPDATE outbox SET state='DISPATCHING',claim_token='owned-claim' WHERE attempt_id='original'");
    const recovery=new CodexAttemptRecovery(db);recovery.recordStart(runtime,{attemptId:'original',claim:'owned-claim',threadId:'thread',turnId:'turn',cwd});
    expect(recovery.markUnknown(runtime,{attemptId:'original',claim:'owned-claim'})).toBe(true);
    expect(db.pragma('foreign_keys',{simple:true})).toBe(1);expect(db.pragma('foreign_key_check')).toEqual([]);
    const protectedRows=()=>Object.fromEntries(['tasks','work_items','execution_attempts','codex_start_receipts','authorization_grants','resource_leases','outbox','proposal_versions'].map(table=>[table,db.prepare('SELECT * FROM '+table).all()]));
    const before=protectedRows();
    await first.app.evaluate(({dialog},selected)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});},binary);
    for(let repetition=1;repetition<=2;repetition++){
     const result=await first.page.evaluate(()=>window.superAssistant!.checkCodex!());
     expect(result).toMatchObject({codex:{state:'CHECKED',connection:'CONNECTED',version:'0.121.0'}});
     const methods=readFileSync(resolve(fixture,'methods.log'),'utf8').trim().split('\n');
     expect(methods.filter(method=>method==='thread/read')).toHaveLength(repetition);
     expect(methods.every(method=>['initialize','initialized','account/read','thread/read'].includes(method))).toBe(true);
     expect(db.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{attempt_id:'original',state:'UNKNOWN'}]);
     deepStrictEqual(protectedRows(),before,'Formal reconnect must preserve the original Attempt, receipt, Grant, Lease and Outbox');
    }
    await first.page.screenshot({path:info.outputPath('upstream-'+outcome+'-observation.png'),fullPage:true});
   }finally{db.close();}
   await first.app.close();application=undefined;
   await launch();
   const reopened=new Database(resolve(profile,'super-assistant.sqlite'),{readonly:true});
   try{
    expect(reopened.prepare('SELECT attempt_id,state FROM execution_attempts').all()).toEqual([{attempt_id:'original',state:'UNKNOWN'}]);
    expect(reopened.prepare('SELECT state FROM resource_leases').pluck().get()).toBe('ACTIVE');
    expect(reopened.prepare('SELECT count(*) FROM codex_start_receipts').pluck().get()).toBe(1);
   }finally{reopened.close();}
  }finally{if(application)await application.close();}
 });
}
