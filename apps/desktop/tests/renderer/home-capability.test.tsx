/** @vitest-environment jsdom */
/* global window */
/* eslint-disable no-unused-vars -- callback names document deferred IPC replies. */
import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { DisplayTimeProvider } from '../../src/renderer/display-time.js';
import type { ReactNode } from 'react';
import { DegradedState } from '../../src/renderer/degraded-state.js';
import { App } from '../../src/renderer/App.js';
import type { CodexCheckProjection, CodexRegistrationProjection, IpcResponse } from '../../src/shared/ipc-contract.js';
const mount=(ui:ReactNode)=>render(ui,{wrapper:({children})=><DisplayTimeProvider timeZone="UTC">{children}</DisplayTimeProvider>});
const stamp='2026-11-30T00:00:00.000Z';
const checked:CodexCheckProjection={state:'CHECKED',connection:'CONNECTED',availability:'AVAILABLE',version:'0.121.0',observedAt:stamp};
const task=(state:string)=>({taskId:state,goal:'private goal',projectName:'Project',agentName:'Codex',state,activity:[],updatedAt:stamp});
const base={registration:{state:'RECHECK_REQUIRED',version:'0.121.0',functions:[]} as CodexRegistrationProjection,checking:false,taskRead:'READY' as const,tasks:[],onRefresh:()=>{},onManageAgent:()=>{},onManageTasks:()=>{}};

test.each([
  [undefined,'正在读取 Codex 登记。'],
  [{state:'NOT_REGISTERED'},'尚未登记 Codex，请在 Agent Center 连接。'],
  [{state:'UNAVAILABLE'},'Codex 登记读取失败，连接情况未验证。'],
  [{state:'RECHECK_REQUIRED',version:'0.121.0',functions:[]},'已有 Codex 登记；本次启动后仍需重新检查。']
] as const)('registration %j is not a live connection or a recovery incident', (registration,want)=>{
  const view=mount(<DegradedState {...base} registration={registration as CodexRegistrationProjection|undefined}/>);
  try{const ui=within(view.container);expect(ui.getByText(want)).toBeTruthy();expect(ui.queryByText(/Execution is paused for reconciliation/)).toBeNull();expect(ui.queryByText(/连接检查通过/)).toBeNull();expect(ui.getByText(/正式授权执行尚未接通/)).toBeTruthy();}finally{view.unmount();}
});

test.each([
  ['CONNECTED','AVAILABLE','连接检查通过','可用'],
  ['CONNECTED','PAUSED','连接检查通过','已暂停'],
  ['AUTH_REQUIRED','PAUSED','需要认证','已暂停'],
  ['VERSION_UNSUPPORTED','UNAVAILABLE','版本不兼容','不可用'],
  ['UNAVAILABLE','UNAVAILABLE','连接不可用','不可用']
] as const)('last observation separates %s and %s without granting execution', (connection,availability,connectionText,availabilityText)=>{
  const view=mount(<DegradedState {...base} codex={{...checked,connection,availability}}/>);
  try{const ui=within(view.container);expect(ui.getByText('最近检查：'+connectionText+'；当时执行可用性：'+availabilityText+'。')).toBeTruthy();expect(view.container.querySelector('time')?.dateTime).toBe(stamp);expect(ui.getByText(/历史观察，不代表实时健康或执行授权/)).toBeTruthy();expect(ui.queryByRole('button',{name:/执行|重派|重试执行/})).toBeNull();}finally{view.unmount();}
});

test.each([['CANCELLED','Codex 检查已取消，连接情况未验证。'],['UNAVAILABLE','Codex 检查不可用，连接情况未验证。']] as const)('%s check never reports success', (state,want)=>{
  const view=mount(<DegradedState {...base} codex={{state}}/>);try{expect(within(view.container).getByText(want)).toBeTruthy();expect(view.container.querySelector('time')).toBeNull();}finally{view.unmount();}
});

test('in-flight check hides an earlier successful observation',()=>{
 const view=mount(<DegradedState {...base} checking codex={checked}/>);try{const ui=within(view.container);expect(ui.getByText('正在检查 Codex；先前观察不作为当前结果。')).toBeTruthy();expect(ui.queryByText(/最近检查：连接检查通过/)).toBeNull();expect(view.container.querySelector('time')).toBeNull();}finally{view.unmount();}
});

test.each([['LOADING','正在读取任务状态，尚不能判断恢复情况。'],['TASK_ERROR','任务状态读取失败，恢复情况未知。']] as const)('%s task read cannot manufacture empty recovery counts', (taskRead,want)=>{
 const view=mount(<DegradedState {...base} taskRead={taskRead} tasks={[task('RUNNING / RECONCILING')]}/>);try{const ui=within(view.container);expect(ui.getByText(want)).toBeTruthy();expect(ui.queryByText(/本次任务投影：/)).toBeNull();if(taskRead==='LOADING')expect(ui.getByRole('button',{name:'刷新只读状态'})).toHaveProperty('disabled',true);}finally{view.unmount();}
});

test('recovery and cancellation summaries use task projections and never assert process termination',()=>{
 const view=mount(<DegradedState {...base} taskRead="DECISION_ERROR" tasks={[task('RUNNING / RECONCILING'),task('CANCELLING'),task('ACCEPTANCE_PENDING')]}/>);try{const ui=within(view.container);expect(ui.getByText('本次任务投影：1 项待对账，1 项取消中。')).toBeTruthy();expect(ui.getByText(/取消中不代表进程树已终止或租约已释放/)).toBeTruthy();expect(ui.getByText('决策状态读取失败，请到 Task Center 核对。')).toBeTruthy();expect(ui.queryByRole('button',{name:/重派|重试执行/})).toBeNull();expect(ui.queryByText('private goal')).toBeNull();}finally{view.unmount();}
});

test('empty projection and unknown future states do not establish complete reconciliation',()=>{
 const view=mount(<DegradedState {...base}/>);try{const ui=within(view.container);expect(ui.getByText('本次任务投影未显示待对账或取消中的任务。')).toBeTruthy();expect(ui.getByText(/不代表全部 Attempt 已完成对账/)).toBeTruthy();view.rerender(<DegradedState {...base} tasks={[task('FUTURE_STATE')]}/>);expect(ui.getByText('存在无法识别的任务状态，请到 Task Center 核对。')).toBeTruthy();expect(ui.queryByText('本次任务投影未显示待对账或取消中的任务。')).toBeNull();}finally{view.unmount();}
});

function install(overrides:Record<string,unknown>){const previous=Object.getOwnPropertyDescriptor(window,'superAssistant');Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listProjects:async()=>({projects:[]}),getCodexRegistration:async()=>({codexRegistration:{state:'NOT_REGISTERED'}}),getDisplaySettings:async()=>({displaySettings:{timeZone:'UTC',revision:0,source:'DEFAULT',availableTimeZones:['UTC'],history:[],truncated:false}}),listDecisions:async()=>({decisions:[]}),...overrides}});return()=>{if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');};}

test('App refresh is read-only, retries task read failure and ignores old Decisions',async()=>{
 let reads=0,checks=0;let finish:(value:IpcResponse)=>void=()=>{};const old=new Promise<IpcResponse>(resolve=>{finish=resolve;});
 const restore=install({listTasks:async()=>{reads++;if(reads===2)throw Error('private failure');return {tasks:[task(reads===1?'RUNNING / RECONCILING':'ACCEPTANCE_PENDING')]};},listDecisions:()=>reads===1?old:Promise.resolve({decisions:[]}),checkCodex:async()=>{checks++;throw Error('must not check automatically');}});
 const view=render(<App/>);try{const ui=within(view.container);await waitFor(()=>expect(ui.getByText('本次任务投影：1 项待对账，0 项取消中。')).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'刷新只读状态'}));await waitFor(()=>expect(ui.getByText('任务状态读取失败，恢复情况未知。')).toBeTruthy());expect(ui.queryByText('Decision status could not be loaded.')).toBeNull();expect(ui.queryByText('本次任务投影：1 项待对账，0 项取消中。')).toBeNull();fireEvent.click(ui.getByRole('button',{name:'刷新只读状态'}));await waitFor(()=>expect(ui.getByText('本次任务投影未显示待对账或取消中的任务。')).toBeTruthy());await act(async()=>{finish({decisions:[{decisionId:'old',taskId:'old',question:'stale question',level:'L3',status:'OPEN'}]});});expect(ui.queryByText('stale question')).toBeNull();expect(ui.queryByText(/private failure/)).toBeNull();expect(ui.queryByText('Decision status could not be loaded.')).toBeNull();expect(checks).toBe(0);expect(reads).toBe(3);fireEvent.click(ui.getByRole('button',{name:'查看任务状态'}));expect(ui.getByRole('region',{name:'Task Center'})).toBeTruthy();}finally{view.unmount();restore();}
});

test('App returns home with the user-triggered connection observation and fresh recovery projection',async()=>{
 let calls=0;const restore=install({listTasks:async()=>({tasks:[task(calls?'ACCEPTANCE_PENDING':'RUNNING / RECONCILING')]}),getCodexRegistration:async()=>({codexRegistration:calls?{state:'RECHECK_REQUIRED',version:'0.121.0',functions:[]}:{state:'NOT_REGISTERED'}}),checkCodex:async()=>{calls++;return {codex:checked};}});const view=render(<App/>);
 try{const ui=within(view.container);await waitFor(()=>expect(ui.getByText('本次任务投影：1 项待对账，0 项取消中。')).toBeTruthy());expect(calls).toBe(0);fireEvent.click(ui.getByRole('button',{name:'查看 Codex 连接'}));fireEvent.click(ui.getByRole('button',{name:'Check Codex'}));await waitFor(()=>expect(ui.getByText('AVAILABLE')).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'Super Assistant'}));await waitFor(()=>expect(ui.getByText('最近检查：连接检查通过；当时执行可用性：可用。')).toBeTruthy());expect(ui.getByText('本次任务投影未显示待对账或取消中的任务。')).toBeTruthy();expect(calls).toBe(1);expect(ui.getByText(/正式授权执行尚未接通/)).toBeTruthy();}finally{view.unmount();restore();}
});


test.each([undefined,{state:'UNAVAILABLE'},{state:'NOT_REGISTERED'}] as const)('registration %j after a successful observation cannot keep a green connection', registration=>{
 const view=mount(<DegradedState {...base} registration={registration} codex={checked}/>);try{const ui=within(view.container);expect(ui.getByText(registration===undefined?'正在读取 Codex 登记。':registration.state==='UNAVAILABLE'?'Codex 登记读取失败，连接情况未验证。':'尚未登记 Codex，请在 Agent Center 连接。')).toBeTruthy();expect(ui.queryByText(/最近检查：连接检查通过/)).toBeNull();expect(view.container.querySelector('time')).toBeNull();}finally{view.unmount();}
});

test('App exposes a registration refresh failure after a user checked Codex successfully',async()=>{
 let registrations=0;const restore=install({listTasks:async()=>({tasks:[]}),getCodexRegistration:async()=>{registrations++;if(registrations>2)throw Error('private catalog path');return {codexRegistration:{state:'RECHECK_REQUIRED',version:'0.121.0',functions:[]}};},checkCodex:async()=>({codex:checked})});const view=render(<App/>);
 try{const ui=within(view.container);await waitFor(()=>expect(ui.getByText('已有 Codex 登记；本次启动后仍需重新检查。')).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'查看 Codex 连接'}));fireEvent.click(ui.getByRole('button',{name:'Check Codex'}));await waitFor(()=>expect(ui.getByText('AVAILABLE')).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'Super Assistant'}));await waitFor(()=>expect(ui.getByText('最近检查：连接检查通过；当时执行可用性：可用。')).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'刷新只读状态'}));await waitFor(()=>expect(ui.getByText('Codex 登记读取失败，连接情况未验证。')).toBeTruthy());expect(ui.queryByText(/最近检查：连接检查通过/)).toBeNull();expect(ui.queryByText(/private catalog path/)).toBeNull();expect(registrations).toBe(3);}finally{view.unmount();restore();}
});
