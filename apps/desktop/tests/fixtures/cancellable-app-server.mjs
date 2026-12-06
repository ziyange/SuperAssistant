import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import process from 'node:process';
const trace=process.argv[2];
appendFileSync(trace,JSON.stringify({event:'root',pid:process.pid})+'\n');
const child=spawn(process.execPath,['-e',"require('node:fs').appendFileSync(process.argv[1],JSON.stringify({event:'descendant',pid:process.pid})+'\\n');setInterval(()=>{},1000)",trace],{stdio:'ignore',windowsHide:true});
child.on('error',()=>process.exit(7));
let cwd='';
for await(const line of createInterface({input:process.stdin})) {
 const {id,method,params}=JSON.parse(line),reply=result=>process.stdout.write(JSON.stringify({id,result})+'\n');
 if(method==='initialize')reply({userAgent:'fixture/0.121.0'});
 else if(method==='initialized') { /* notification */ }
 else if(method==='account/read')reply({requiresOpenaiAuth:true,account:{type:'chatgpt',email:'fixture@example.invalid',planType:'plus'}});
 else if(method==='thread/start') {cwd=params.cwd;reply({thread:{id:'thread-1',cwd,cliVersion:'0.121.0',turns:[]},cwd,approvalPolicy:'on-request',approvalsReviewer:'user',sandbox:{type:'workspaceWrite',writableRoots:[cwd],readOnlyAccess:{type:'fullAccess'},networkAccess:false,excludeTmpdirEnvVar:true,excludeSlashTmp:true}});}
 else if(method==='turn/start')reply({turn:{id:'turn-1',status:'inProgress'}});
 else if(method==='turn/interrupt') {
  if(params.threadId!=='thread-1'||params.turnId!=='turn-1')process.exit(8);
  appendFileSync(trace,JSON.stringify({event:'interrupt',thread:params.threadId,turn:params.turnId})+'\n');reply({});
 } else process.exit(9);
}
