import assert from 'node:assert/strict';
import {log} from 'node:console';
import {createHash} from 'node:crypto';
import os from 'node:os';
import {performance} from 'node:perf_hooks';
import process from 'node:process';
import {createFoundationDatabase} from '../../../packages/persistence/dist/index.js';
import {LocalTaskCatalog} from '../dist/main/task-ipc.js';

const db=createFoundationDatabase(':memory:');
const stamp='2026-11-30T00:00:00.000Z';
try {
  db.prepare('INSERT INTO workspaces VALUES(?,?,?,?,?,?,?)').run('local','local-owner','Local','ACTIVE',stamp,stamp,1);
  const agent=db.prepare('INSERT INTO agents VALUES(?,?,?,?,?,?,?,?)');
  const fn=db.prepare('INSERT INTO functions VALUES(?,?,?,?,?)');
  const project=db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const proposal=db.prepare('INSERT INTO proposal_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const grant=db.prepare('INSERT INTO authorization_grants VALUES(?,?,?,?,?,?,?,?,?)');
  const task=db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)');
  const work=db.prepare('INSERT INTO work_items VALUES(?,?,?,?,?)');
  const attempt=db.prepare('INSERT INTO execution_attempts VALUES(?,?,?,?,?,?,?)');
  const activity=db.prepare('INSERT INTO activity_history VALUES(?,?,?,?,?,?,?,?)');
  const id=n=>'task-'+String(n).padStart(5,'0');
  db.transaction(()=>{
    for(let n=0;n<100;n++){
      const p='project-'+n;
      agent.run(p,'local',p,'1','UNAVAILABLE','PAUSED',null,1);
      fn.run(p,p,p,'1','ACTIVE');project.run(p,'local',p,'E:/'+p,'e:/'+p,'ACTIVE',p,1,stamp,stamp,1);
    }
    for(let n=0;n<10000;n++){
      const t=id(n),p='project-'+n%100,digest='sha256:'+n.toString(16).padStart(64,'0');
      proposal.run(t,'local',p,p,p,'Task '+n,'[]','1','1','1','1','base','2027',stamp,digest);
      grant.run(t,t,digest,'local-owner',t,'[]','CONSUMED',stamp,'2027');
      task.run(t,'local',p,t,t,'QUEUED',stamp);work.run(t,t,p,p,'WAITING');attempt.run(t,t,t,t,'SUCCEEDED',1,stamp);
      for(let k=1;k<=10;k++)activity.run(t+'-'+k,'local',p,t,t,k,k%2?'EXECUTION_STARTED':'EXECUTION_COMPLETED',stamp);
    }
  })();
  const fingerprint=()=>createHash('sha256').update(db.serialize()).digest('hex');
  const before=fingerprint(),reader=new LocalTaskCatalog(db),catalogMs=[],detailMs=[],seen=[];
  // Warm the same production paths; no bypass port or substituted SQL.
  reader.page();reader.get(id(0));
  let cursor;
  do {
    const start=performance.now(),page=reader.page(cursor);catalogMs.push(performance.now()-start);
    assert.equal(page.total,10000);assert.equal(page.tasks.length,100);
    for(const item of page.tasks){assert.equal(item.activitiesLoaded,false);assert.deepEqual(item.activity,[]);seen.push(item.taskId);}
    if(page.nextTaskId!==undefined)assert.equal(page.nextTaskId,page.tasks.at(-1).taskId);
    cursor=page.nextTaskId;
  }while(cursor!==undefined);
  assert.deepEqual(seen,Array.from({length:10000},(_,n)=>id(n)));
  const expected=Array.from({length:10},(_,n)=>n%2?'Execution completed':'Execution started');
  for(let n=0;n<20;n++){
    const taskId=id(n*499),start=performance.now(),detail=reader.get(taskId);detailMs.push(performance.now()-start);
    assert.equal(detail.taskId,taskId);assert.equal(detail.activitiesLoaded,true);assert.deepEqual(detail.activity,expected);
    assert.equal(detail.state,'ACCEPTANCE_PENDING');
  }
  assert.equal(fingerprint(),before);
  const stats=values=>{const sorted=[...values].sort((a,b)=>a-b);return{samples:values.length,p50Ms:sorted[Math.ceil(sorted.length*.5)-1],p95Ms:sorted[Math.ceil(sorted.length*.95)-1],maxMs:sorted.at(-1)};};
  const catalog=stats(catalogMs),detail=stats(detailMs),pass=catalog.p95Ms<=200&&detail.p95Ms<=200;
  log(JSON.stringify({benchmarkVersion:1,workload:{projects:100,agents:100,tasks:10000,activities:100000,pageSize:100,taskState:'QUEUED',attemptState:'SUCCEEDED'},machine:{platform:process.platform,arch:process.arch,node:process.version,os:os.release(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,memoryBytes:os.totalmem(),sqlite:db.prepare('SELECT sqlite_version()').pluck().get()},catalog,detail,budgetMs:200,pass,all10000TasksReached:true,databaseUnchanged:true,scope:'approved paged catalog and on-demand detail; not full REQ-091 acceptance or COMPLETED evidence distribution'},null,2));
  if(!pass)process.exitCode=1;
}finally{db.close();}
