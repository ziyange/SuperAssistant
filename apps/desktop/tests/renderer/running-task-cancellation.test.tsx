// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TaskCenter } from '../../src/renderer/task-center.js';
afterEach(cleanup);
const task={taskId:'task',goal:'Original task',state:'RUNNING',projectName:'Project',agentName:'Agent',activity:[],artifacts:[],updatedAt:'2026-12-06T00:00:00.000Z'};

test('running stop requests refresh authoritative state and never claim cancellation completed',async()=>{
 const cancelRunningTask=vi.fn(async()=>({runningCancellation:'RECONCILING' as const})),onReload=vi.fn();
 render(createElement(TaskCenter,{tasks:[task],cancelRunningTask,onReload}));
 fireEvent.click(screen.getByRole('button',{name:'请求停止运行'}));
 expect(await screen.findByText('已请求停止；终止结果待对账，资源尚未释放。')).toBeTruthy();
 expect(cancelRunningTask.mock.calls).toEqual([['task']]);expect(onReload).toHaveBeenCalledOnce();
 expect(screen.queryByText('CANCELLED',{exact:true})).toBeNull();
});
test.each(['UNKNOWN','RECONCILING','CANCELLED','SUCCEEDED'])('uncertain or terminal %s has no running stop action',state=>{
 render(createElement(TaskCenter,{tasks:[{...task,state}],cancelRunningTask:async()=>({runningCancellation:'RECONCILING' as const})}));
 expect(screen.queryByRole('button',{name:'请求停止运行'})).toBeNull();
});
test('Protected metadata never offers running stop',()=>{
 render(createElement(TaskCenter,{tasks:[{...task,protectedMetadataOnly:true}],cancelRunningTask:async()=>({runningCancellation:'RECONCILING' as const})}));
 expect(screen.queryByRole('button',{name:'请求停止运行'})).toBeNull();
});
test('formal RUNNING / RECONCILING projection keeps the unreleased-resource warning after reload',()=>{
 render(createElement(TaskCenter,{tasks:[{...task,state:'RUNNING / RECONCILING'}],cancelRunningTask:async()=>({runningCancellation:'RECONCILING' as const})}));
 expect(screen.getByText('运行结果待对账；终止与资源释放尚未确认。')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'请求停止运行'})).toBeNull();
});
test.each(['DISMISSED','UNAVAILABLE','ERROR'])('result %s reloads authoritative state without claiming the process remains running',async status=>{
 const onReload=vi.fn();render(createElement(TaskCenter,{tasks:[task],onReload,cancelRunningTask:async()=>{if(status==='ERROR')throw Error('lost');return {runningCancellation:status as 'DISMISSED'|'UNAVAILABLE'};}}));
 fireEvent.click(screen.getByRole('button',{name:'请求停止运行'}));await vi.waitFor(()=>expect(onReload).toHaveBeenCalledOnce());expect(screen.queryByText('已保留运行。')).toBeNull();
});
test('late cancellation result cannot refresh or overwrite a replacement Task scope',async()=>{
 // eslint-disable-next-line no-unused-vars -- type-only completion parameter describes the deferred IPC reply.
 let finish!:(value:{runningCancellation:'RECONCILING'})=>void;
 const cancelRunningTask=()=>new Promise<{runningCancellation:'RECONCILING'}>(resolve=>{finish=resolve;}),onReload=vi.fn();
 const view=render(createElement(TaskCenter,{tasks:[task],cancelRunningTask,onReload}));fireEvent.click(screen.getByRole('button',{name:'请求停止运行'}));
 view.rerender(createElement(TaskCenter,{tasks:[{...task,taskId:'replacement',goal:'Replacement task'}],cancelRunningTask,onReload}));
 await import('@testing-library/react').then(({act})=>act(async()=>finish({runningCancellation:'RECONCILING'})));
 expect(onReload).not.toHaveBeenCalled();expect(screen.queryByText('已请求停止；终止结果待对账，资源尚未释放。')).toBeNull();
});
