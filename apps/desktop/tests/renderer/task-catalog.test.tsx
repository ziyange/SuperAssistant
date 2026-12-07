// @vitest-environment jsdom
/* global window, HTMLButtonElement */
import { expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { App } from '../../src/renderer/App.js';
import { TaskCenter } from '../../src/renderer/task-center.js';

test('formal App keeps Protected contents read-only, offers verified queue withdrawal and never automatically loads their Decisions',async()=>{
 const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');
 const listDecisions=vi.fn(async(taskId:string)=>{if(taskId!=='legacy')throw Error('Protected content read');return {decisions:[]};});
 const task=(taskId:string,state:string)=>({taskId,state,goal:taskId,projectName:'项目',agentName:'Agent',activity:[],updatedAt:'2026-11-30T00:00:00.000Z'});
 Object.defineProperty(window,'superAssistant',{configurable:true,value:{
  getOnboarding:async()=>({onboarding:{completed:false}}),listProjects:async()=>({projects:[]}),
  listTasks:async()=>({tasks:[task('legacy','QUEUED'),{...task('protected','QUEUED'),protectedMetadataOnly:true,recordedAttemptState:'DISPATCH_PENDING'},
    {...task('cancelled','RUNNING / RECONCILING'),protectedMetadataOnly:true,recordedAttemptState:'CANCELLED'}]}),
  listDecisions,cancelQueuedTask:vi.fn(async()=>({queuedCancellation:'CANCELLED'}))
 }});
 try {
  render(createElement(App));fireEvent.click(screen.getByRole('button',{name:'Task Center'}));
  const protectedCard=(await screen.findByRole('heading',{name:'protected'})).closest('article')!;
  expect(within(protectedCard).getByRole('button',{name:'Cancel queued task'})).toBeTruthy();
  expect(within(protectedCard).getByText('记录状态：DISPATCH_PENDING')).toBeTruthy();
  expect(screen.getAllByText('仅显示受保护任务的只读元数据；目标未读取，运行权限、终止与验收尚未验证。')).toHaveLength(2);
  const cancelledCard=screen.getByRole('heading',{name:'cancelled'}).closest('article')!;
  expect(within(cancelledCard).getByText('记录状态：CANCELLED')).toBeTruthy();
  expect(within(cancelledCard).getByText('RUNNING / RECONCILING',{exact:true})).toBeTruthy();
  expect(within(cancelledCard).queryByRole('button',{name:'Cancel queued task'})).toBeNull();
  expect(screen.getAllByRole('button',{name:'Cancel queued task'})).toHaveLength(2);
  expect(listDecisions.mock.calls).toEqual([['legacy']]);
 } finally {cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});

test('progress is explicitly unloaded and uses the existing Task detail read on demand',async()=>{
 const task={taskId:'own',goal:'Own',state:'RUNNING',projectName:'P',agentName:'A',activity:[],artifacts:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false};
 const readTask=vi.fn(async()=>({task:{...task,activitiesLoaded:true,activity:['Execution started']}}));
 try{
  render(createElement(TaskCenter,{tasks:[task],readTask}));
  expect(screen.queryByText('No activity recorded.')).toBeNull();expect(screen.getByText('进度尚未加载。')).toBeTruthy();expect(readTask).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'加载任务进度'}));expect(await screen.findByText('Execution started')).toBeTruthy();expect(readTask.mock.calls).toEqual([['own']]);
 }finally{cleanup();}
});
test('formal App loads another page without late initial Decisions removing it',async()=>{
 const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');let finish:()=>void=()=>undefined;
 const old=new Promise<{decisions:[]}>(resolve=>{finish=()=>resolve({decisions:[]});});
 const task=(id:string)=>({taskId:id,goal:id,state:'RUNNING',projectName:'P',agentName:'A',activity:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false});
 const listTasks=vi.fn(async(after?:string)=>after?{tasks:[task('second')],taskPage:{total:2}}:{tasks:[task('first')],taskPage:{total:2,nextTaskId:'first'}});
 Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listTasks,listDecisions:(id:string)=>id==='first'?old:Promise.resolve({decisions:[]})}});
 try{
  render(createElement(App));fireEvent.click(screen.getByRole('button',{name:'Task Center'}));await screen.findByRole('heading',{name:'first'});
  fireEvent.click(screen.getByRole('button',{name:'加载更多任务'}));expect(await screen.findByRole('heading',{name:'second'})).toBeTruthy();
  await act(async()=>{finish();});expect(await screen.findByText('已显示 2 / 2 个任务')).toBeTruthy();expect(screen.getByRole('heading',{name:'second'})).toBeTruthy();expect(listTasks.mock.calls).toEqual([[],['first']]);
 }finally{cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});

test('mismatched progress read is a failure and retry may truthfully report no activity',async()=>{
 const task={taskId:'own',goal:'Own',state:'RUNNING',projectName:'P',agentName:'A',activity:[],artifacts:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false};
 let calls=0;const readTask=vi.fn(async()=>({task:{...task,taskId:++calls===1?'other':'own',activitiesLoaded:true}}));
 try{
  render(createElement(TaskCenter,{tasks:[task],readTask}));fireEvent.click(screen.getByRole('button',{name:'加载任务进度'}));
  expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByText('No activity recorded.')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'加载任务进度'}));expect(await screen.findByText('No activity recorded.')).toBeTruthy();expect(screen.queryByRole('alert')).toBeNull();expect(calls).toBe(2);
 }finally{cleanup();}
});
test('a stale page cannot overwrite a refreshed catalog',async()=>{
 const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');let finish:()=>void=()=>undefined,firsts=0;
 const task=(id:string)=>({taskId:id,goal:id,state:'RUNNING',projectName:'P',agentName:'A',activity:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false});
 const old=new Promise<{tasks:ReturnType<typeof task>[];taskPage:{total:number}}>(resolve=>{finish=()=>resolve({tasks:[task('late')],taskPage:{total:2}});});
 Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listTasks:async(after?:string)=>after?old:++firsts===1?{tasks:[task('first')],taskPage:{total:2,nextTaskId:'first'}}:{tasks:[task('fresh')],taskPage:{total:1}},listDecisions:async()=>({decisions:[]})}});
 try{
  render(createElement(App));fireEvent.click(screen.getByRole('button',{name:'Task Center'}));await screen.findByRole('heading',{name:'first'});
  fireEvent.click(screen.getByRole('button',{name:'加载更多任务'}));fireEvent.click(screen.getByRole('button',{name:'重新读取任务目录'}));await screen.findByRole('heading',{name:'fresh'});
  await act(async()=>{finish();});expect(screen.queryByRole('heading',{name:'late'})).toBeNull();expect(screen.getByText('已显示 1 / 1 个任务')).toBeTruthy();
 }finally{cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});

test('a successful empty progress read is not presented as current absence after refresh fails',async()=>{
 const task={taskId:'own',goal:'Own',state:'RUNNING',projectName:'P',agentName:'A',activity:[],artifacts:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false};let calls=0;
 const readTask=async()=>{if(++calls>1)throw Error('unavailable');return {task:{...task,activitiesLoaded:true}};};
 try{
  render(createElement(TaskCenter,{tasks:[task],readTask}));fireEvent.click(screen.getByRole('button',{name:'加载任务进度'}));await screen.findByText('No activity recorded.');
  fireEvent.click(screen.getByRole('button',{name:'刷新任务进度'}));await screen.findByRole('alert');expect(screen.queryByText('No activity recorded.')).toBeNull();expect(screen.getByText('进度尚未加载。')).toBeTruthy();
 }finally{cleanup();}
});
test('failed first catalog read offers a working retry',async()=>{
 const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');let calls=0;
 Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listTasks:async()=>{if(++calls===1)throw Error('unavailable');return{tasks:[],taskPage:{total:0,decisionTaskIds:[]}};},listDecisions:async()=>({decisions:[]})}});
 try{render(createElement(App));fireEvent.click(screen.getByRole('button',{name:'Task Center'}));await screen.findByText('Task status could not be loaded.');fireEvent.click(screen.getByRole('button',{name:'重新读取任务目录'}));expect(await screen.findByText('已显示 0 / 0 个任务')).toBeTruthy();expect(calls).toBe(2);}finally{cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});
test('Home discovers pending Decisions from Tasks beyond the first page without loading more cards',async()=>{
 const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');const listDecisions=vi.fn(async(id:string)=>({decisions:[{decisionId:'pending',taskId:id,question:'Needs an answer beyond page one',level:'L3' as const,status:'OPEN' as const}]}));
 Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listTasks:async()=>({tasks:[{taskId:'first',goal:'First',state:'RUNNING',projectName:'P',agentName:'A',activity:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false}],taskPage:{total:101,nextTaskId:'first',decisionTaskIds:['last']}}),listDecisions}});
 try{render(createElement(App));expect(await screen.findByText('Needs an answer beyond page one')).toBeTruthy();expect(listDecisions.mock.calls).toEqual([['last']]);fireEvent.click(screen.getByRole('button',{name:'Task Center'}));expect(screen.getByText('已显示 1 / 101 个任务')).toBeTruthy();}finally{cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});
test('a previous page Decision cannot unlock the current directory request',async()=>{
 const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');let finishDecision:()=>void=()=>undefined,finishPage:()=>void=()=>undefined;
 const task=(id:string)=>({taskId:id,goal:id,state:'RUNNING',projectName:'P',agentName:'A',activity:[],updatedAt:'2026-11-30T00:00:00.000Z',activitiesLoaded:false});
 const oldDecision=new Promise<{decisions:[]}>(resolve=>{finishDecision=()=>resolve({decisions:[]});});
 const last=new Promise<{tasks:ReturnType<typeof task>[];taskPage:{total:number}}>(resolve=>{finishPage=()=>resolve({tasks:[task('third')],taskPage:{total:3}});});
 const listTasks=vi.fn(async(after?:string)=>after==='second'?last:after==='first'?{tasks:[task('second')],taskPage:{total:3,nextTaskId:'second'}}:{tasks:[task('first')],taskPage:{total:3,nextTaskId:'first'}});
 Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),listTasks,listDecisions:(id:string)=>id==='second'?oldDecision:Promise.resolve({decisions:[]})}});
 try{
  render(createElement(App));fireEvent.click(screen.getByRole('button',{name:'Task Center'}));await screen.findByRole('heading',{name:'first'});
  fireEvent.click(screen.getByRole('button',{name:'加载更多任务'}));await screen.findByRole('heading',{name:'second'});fireEvent.click(screen.getByRole('button',{name:'加载更多任务'}));
  await act(async()=>{finishDecision();});expect((screen.getByRole('button',{name:'正在加载任务…'}) as HTMLButtonElement).disabled).toBe(true);expect(listTasks.mock.calls).toHaveLength(3);
  await act(async()=>{finishPage();});expect(screen.getByText('已显示 3 / 3 个任务')).toBeTruthy();
 }finally{cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});
