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
test('actual App pages Tasks and loads progress without treating unloaded data as empty',async({page},info)=>{
 await page.addInitScript(()=>{
  const task=(id:string)=>({taskId:id,goal:id,state:'RUNNING',projectName:'P',agentName:'A',activity:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false});
  Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listTasks:async(after?:string)=>after?{tasks:[task('second')],taskPage:{total:2}}:{tasks:[task('first')],taskPage:{total:2,nextTaskId:'first'}},listDecisions:async()=>({decisions:[]}),getTask:async(id:string)=>({task:{...task(id),activity:['Execution started'],activitiesLoaded:true}})}});
 });
 await page.goto('/');await page.getByRole('button',{name:'Task Center'}).click();await expect(page.getByText('已显示 1 / 2 个任务',{exact:true})).toBeVisible();await expect(page.getByText('No activity recorded.')).toHaveCount(0);
 await page.getByRole('button',{name:'加载任务进度'}).click();await expect(page.getByText('Execution started',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'加载更多任务'}).click();await expect(page.getByText('已显示 2 / 2 个任务',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'已加载全部任务'})).toBeDisabled();await expect(page.getByRole('heading',{name:'second',exact:true})).toBeVisible();await expect(page.getByText('Execution started',{exact:true})).toBeVisible();
 await page.screenshot({path:info.outputPath('paged-task-catalog.png')});
});
