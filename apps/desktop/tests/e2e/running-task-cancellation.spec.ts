/* global window */
import { expect, test } from '@playwright/test';
test('formal App requests a running stop by keyboard, reloads DB projection and retains uncertainty',async({page},info)=>{
 await page.addInitScript(()=>{
  let state='RUNNING';const trace={requests:0,reads:0};Reflect.set(window,'__stopTrace',trace);
  Object.defineProperty(window,'superAssistant',{configurable:true,value:{
   getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listDecisions:async()=>({decisions:[]}),
   listTasks:async()=>{trace.reads++;return {tasks:[{taskId:'task',goal:'Original task',projectName:'Project',agentName:'Agent',state,updatedAt:'2026-12-06T00:00:00.000Z',activity:[]}]};},
   cancelRunningTask:async(taskId:string)=>{if(taskId!=='task')throw Error('foreign');trace.requests++;state='RUNNING / RECONCILING';return {runningCancellation:'RECONCILING'};}
  }});
 });
 await page.goto('/');await page.getByRole('button',{name:'Task Center',exact:true}).click();
 const stop=page.getByRole('button',{name:'请求停止运行',exact:true});await stop.focus();await page.keyboard.press('Enter');
 await expect(page.getByText('RUNNING / RECONCILING',{exact:true})).toBeVisible();
 await expect(page.getByText('运行结果待对账；终止与资源释放尚未确认。',{exact:true})).toBeVisible();
 await expect(stop).toHaveCount(0);await expect(page.getByText('CANCELLED',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>Reflect.get(window,'__stopTrace'))).toEqual({requests:1,reads:2});
 await page.screenshot({path:info.outputPath('running-stop.png'),fullPage:true});
});
