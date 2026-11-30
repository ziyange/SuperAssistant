/* global window */
import {expect,test} from '@playwright/test';
test('Task Center displays Protected metadata without cancellation or automatic content reads',async({page},info)=>{
 await page.addInitScript(()=>Object.defineProperty(window,'superAssistant',{configurable:true,value:{
  getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),
  listTasks:async()=>({tasks:[{taskId:'protected',goal:'受保护任务 protected（目标内容未读取）',state:'RUNNING / RECONCILING',projectName:'项目',agentName:'Agent',activity:[],updatedAt:'2026-11-30T00:00:00.000Z',protectedMetadataOnly:true,recordedAttemptState:'CANCELLED'}]}),
  listDecisions:async()=>{throw Error('Protected Decision must not be fetched');},cancelQueuedTask:async()=>{throw Error('No cancellation authority');}
 }}));
 await page.goto('/');await page.getByRole('button',{name:'Task Center'}).click();
 await expect(page.getByRole('heading',{name:'受保护任务 protected（目标内容未读取）'})).toBeVisible();
 await expect(page.getByText('记录状态：CANCELLED',{exact:true})).toBeVisible();
 await expect(page.getByText('RUNNING / RECONCILING',{exact:true})).toBeVisible();
 await expect(page.getByText('Decision status could not be loaded.')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Cancel queued task'})).toHaveCount(0);
 await page.screenshot({path:info.outputPath('task-catalog.png')});
});
