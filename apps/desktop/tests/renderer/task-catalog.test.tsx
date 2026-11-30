// @vitest-environment jsdom
/* global window */
import { expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { App } from '../../src/renderer/App.js';

test('formal App keeps Protected cards read-only and never automatically loads their Decisions',async()=>{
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
  expect(within(protectedCard).queryByRole('button',{name:'Cancel queued task'})).toBeNull();
  expect(within(protectedCard).getByText('记录状态：DISPATCH_PENDING')).toBeTruthy();
  expect(screen.getAllByText('仅显示受保护任务的只读元数据；目标未读取，运行权限、终止与验收尚未验证。')).toHaveLength(2);
  const cancelledCard=screen.getByRole('heading',{name:'cancelled'}).closest('article')!;
  expect(within(cancelledCard).getByText('记录状态：CANCELLED')).toBeTruthy();
  expect(within(cancelledCard).getByText('RUNNING / RECONCILING',{exact:true})).toBeTruthy();
  expect(screen.getAllByRole('button',{name:'Cancel queued task'})).toHaveLength(1);
  expect(listDecisions.mock.calls).toEqual([['legacy']]);
 } finally {cleanup();if(previous)Object.defineProperty(window,'superAssistant',previous);else Reflect.deleteProperty(window,'superAssistant');}
});
