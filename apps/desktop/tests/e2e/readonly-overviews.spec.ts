/* global window */
import {expect,test} from '@playwright/test';

test('real App keeps partial recovery unknown and binds monitoring to each Project',async({page})=>{
 await page.addInitScript(()=>{
  const calls:string[]=[];Reflect.set(window,'overviewCalls',calls);
  Reflect.set(window,'superAssistant',{
   getOnboarding:async()=>({onboarding:{completed:true}}),
   getCodexRegistration:async()=>({codexRegistration:{state:'NOT_REGISTERED'}}),
   listProjects:async()=>({projects:['one','two'].map(id=>({id,name:id,status:'ACTIVE',repository:null,branch:null,provenance:'USER'}))}),
   listTasks:async()=>{calls.push('tasks');return {tasks:[{taskId:'t',goal:'Task',state:'QUEUED',projectName:'one',agentName:'A',updatedAt:'2026-12-01T00:00:00.000Z',activity:[]}],taskPage:{total:205,nextTaskId:'t',decisionTaskIds:[]}};},
   getMonitoringStatus:async(id:string)=>{calls.push(id);return {monitoring:{rawEventCount:id==='one'?2:7,aggregateCount:0,blockedFollowUpCount:0,collector:'UNAVAILABLE'}};},
   checkCodex:async()=>{calls.push('forbidden-check');return {codex:{state:'UNAVAILABLE'}};}
  });
 });
 await page.goto('/');
 await expect(page.getByRole('region',{name:'能力与恢复概况'})).toContainText('已加载 1 项任务，共 205 项');
 await expect(page.getByText(/整体恢复情况未知/)).toBeVisible();
 await page.getByRole('button',{name:'刷新只读状态'}).click();
 await expect.poll(()=>page.evaluate(()=>Reflect.get(window,'overviewCalls').filter((value:string)=>value==='tasks').length)).toBe(2);
 await page.getByRole('button',{name:'Project Center'}).click();
 const cards=page.getByRole('region',{name:'Project Center'}).locator('article');
 await cards.nth(0).getByRole('button',{name:'加载监测概况'}).click();
 await expect(cards.nth(0).getByText('Raw evidence: 2')).toBeVisible();
 await expect(cards.nth(1).getByText('Raw evidence: 2')).toHaveCount(0);
 await cards.nth(1).getByRole('button',{name:'加载监测概况'}).click();
 await expect(cards.nth(1).getByText('Raw evidence: 7')).toBeVisible();
 expect(await page.evaluate(()=>Reflect.get(window,'overviewCalls'))).toEqual(['tasks','tasks','one','two']);
 await page.getByRole('button',{name:'Super Assistant',exact:true}).click();
 await expect(page.getByText(/整体恢复情况未知/)).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>Reflect.get(window,'overviewCalls').filter((value:string)=>value==='tasks').length)).toBe(3);
 await expect(page.getByRole('button',{name:/Retry|重派|执行任务/})).toHaveCount(0);
});
