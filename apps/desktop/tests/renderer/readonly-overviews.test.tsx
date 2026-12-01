/** @vitest-environment jsdom */
/* global window */
/* eslint-disable no-unused-vars -- type callback names describe the read port. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { ComponentProps } from 'react';
import * as overview from '../../src/renderer/degraded-state.js';
import { ProjectCenter } from '../../src/renderer/project-center.js';
import { App } from '../../src/renderer/App.js';
import type { IpcResponse, SuperAssistantDesktopApi } from '../../src/shared/ipc-contract.js';
const originalApi=Object.getOwnPropertyDescriptor(window,'superAssistant');
afterEach(()=>{cleanup();vi.unstubAllGlobals();if(originalApi)Object.defineProperty(window,'superAssistant',originalApi);else Reflect.deleteProperty(window,'superAssistant');});
const homeProps={checking:false,taskRead:'READY' as const,tasks:[{state:'QUEUED'}],total:205,hasMore:true,onRefresh:vi.fn(),onManageAgent:vi.fn(),onManageTasks:vi.fn()};
const Home=overview.DegradedState;
test('partial task page cannot claim global recovery is clear',()=>{render(<Home {...homeProps}/>);expect(screen.getByText(/已加载 1.*共 205/)).toBeTruthy();expect(screen.getByText(/整体恢复情况未知/)).toBeTruthy();expect(screen.queryByText(/Execution is paused/)).toBeNull();});
test('task read failure cannot display zero recovery counts',()=>{render(<Home {...{...homeProps,taskRead:'TASK_ERROR' as const}}/>);expect(screen.getByText(/任务状态读取失败/)).toBeTruthy();expect(screen.queryByText(/已加载/)).toBeNull();});
const project=(id:string)=>({id,name:id,status:'ACTIVE' as const,repository:null,branch:null,provenance:'USER' as const});
const Project=ProjectCenter;
test('Project cards read only their real ID on demand and retry independently',async()=>{
 const read=vi.fn<(id:string)=>Promise<IpcResponse>>().mockResolvedValueOnce({status:'ERROR'} as IpcResponse).mockResolvedValue({monitoring:{rawEventCount:7,aggregateCount:2,blockedFollowUpCount:1,collector:'UNAVAILABLE'}});
 render(<Project projects={[project('a'),project('b')]} readMonitoring={read}/>);expect(read).not.toHaveBeenCalled();
 const regions=screen.getAllByRole('region',{name:'Project monitoring'});fireEvent.click(within(regions[0]!).getByRole('button',{name:'加载监测概况'}));
 await waitFor(()=>expect(within(regions[0]!).getByRole('alert')).toBeTruthy());expect(read).toHaveBeenLastCalledWith('a');
 fireEvent.click(within(regions[0]!).getByRole('button',{name:'重试监测概况'}));await waitFor(()=>expect(within(regions[0]!).getByText('Raw evidence: 7')).toBeTruthy());expect(within(regions[1]!).queryByText('Raw evidence: 7')).toBeNull();
});
test('App home refresh and navigation preserve partial-page truth without checking or monitoring automatically',async()=>{
 const tasks=vi.fn().mockResolvedValue({tasks:[{taskId:'t',goal:'G',projectName:'P',agentName:'A',updatedAt:'2026-12-01T00:00:00.000Z',state:'QUEUED',activity:[]}],taskPage:{total:205,nextTaskId:'t',decisionTaskIds:[]}});
 const check=vi.fn(),monitor=vi.fn();
 const api={listTasks:tasks,listProjects:vi.fn().mockResolvedValue({projects:[project('real')]}),getOnboarding:vi.fn().mockResolvedValue({onboarding:{completed:true}}),getCodexRegistration:vi.fn().mockResolvedValue({codexRegistration:{state:'NOT_REGISTERED'}}),getMonitoringStatus:monitor,checkCodex:check} as unknown as SuperAssistantDesktopApi;
 Object.defineProperty(window,'superAssistant',{configurable:true,value:api});render(<App/>);
 await waitFor(()=>expect(screen.getByText(/已加载 1.*共 205/)).toBeTruthy());expect(monitor).not.toHaveBeenCalled();expect(check).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'刷新只读状态'}));await waitFor(()=>expect(tasks).toHaveBeenCalledTimes(2));
 fireEvent.click(screen.getByRole('button',{name:'查看任务状态'}));fireEvent.click(screen.getByRole('button',{name:'Super Assistant'}));await waitFor(()=>expect(tasks).toHaveBeenCalledTimes(3));expect(check).not.toHaveBeenCalled();
});

test.each(['CONNECTED','AUTH_REQUIRED','VERSION_UNSUPPORTED','UNAVAILABLE'] as const)('historical %s connection stays separate from authorization',connection=>{
 const props:ComponentProps<typeof Home>={...homeProps,registration:{state:'RECHECK_REQUIRED',version:'1',functions:[]},codex:{state:'CHECKED',connection,availability:'PAUSED',version:'1',observedAt:'2026-12-01T00:00:00.000Z'}};
 const view=render(<Home {...props}/>);expect(screen.getByText(/当时执行可用性：已暂停/)).toBeTruthy();expect(screen.getByText(/历史观察，不代表实时健康或执行授权/)).toBeTruthy();
 view.rerender(<Home {...props} checking/>);expect(screen.queryByText(/当时执行可用性/)).toBeNull();expect(screen.queryByText(/观察时间/)).toBeNull();
});
test.each(['NOT_REGISTERED','UNAVAILABLE'] as const)('registration %s cannot revive stale checked health',state=>{
 render(<Home {...homeProps} registration={{state}} codex={{state:'CHECKED',connection:'CONNECTED',availability:'AVAILABLE',version:'1',observedAt:'2026-12-01T00:00:00.000Z'}}/>);expect(screen.queryByText(/最近检查：连接检查通过/)).toBeNull();expect(screen.getByText(/当前登记未确认/)).toBeTruthy();
});
test('unknown and cancelling states plus Decision failure stay explicit',()=>{render(<Home {...homeProps} taskRead="DECISION_ERROR" tasks={[{state:'UNKNOWN'},{state:'RUNNING / RECONCILING'},{state:'CANCELLING'}]}/>);expect(screen.getByText(/无法识别的任务状态/)).toBeTruthy();expect(screen.getByText(/1 项待对账，1 项取消中/)).toBeTruthy();expect(screen.getByText(/决策状态读取失败/)).toBeTruthy();expect(screen.getByText(/取消中不代表进程树已终止/)).toBeTruthy();});
test('Project replacement ignores late response and callback replacement does not reload',async()=>{
 let finish:(value:IpcResponse)=>void=()=>undefined;const read=vi.fn(()=>new Promise<IpcResponse>(resolve=>{finish=resolve;}));
 const view=render(<Project projects={[project('a')]} readMonitoring={read}/>);fireEvent.click(screen.getByRole('button',{name:'加载监测概况'}));await waitFor(()=>expect(read).toHaveBeenCalledTimes(1));
 const replacement=vi.fn(async()=>({monitoring:{rawEventCount:99,aggregateCount:0,blockedFollowUpCount:0,collector:'UNAVAILABLE' as const}}));
 view.rerender(<Project projects={[project('a')]} readMonitoring={replacement}/>);expect(replacement).not.toHaveBeenCalled();
 view.rerender(<Project projects={[project('b')]} readMonitoring={replacement}/>);finish({monitoring:{rawEventCount:66,aggregateCount:0,blockedFollowUpCount:0,collector:'UNAVAILABLE'}});
 await waitFor(()=>expect(screen.getByRole('button',{name:'加载监测概况'})).toBeTruthy());expect(screen.queryByText('Raw evidence: 66')).toBeNull();expect(replacement).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'加载监测概况'}));expect(await screen.findByText('Raw evidence: 99')).toBeTruthy();expect(replacement).toHaveBeenCalledWith('b');
});
