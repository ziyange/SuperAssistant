/** @vitest-environment jsdom */
/* global window, HTMLElement */
/* eslint-disable no-unused-vars -- callback parameter names describe deferred IPC responses. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { MonitoringStatus } from '../../src/renderer/monitoring-status.js';
import * as monitoringModule from '../../src/renderer/monitoring-status.js';
import { App } from '../../src/renderer/App.js';
import type { IpcResponse } from '../../src/shared/ipc-contract.js';

const projection={rawEventCount:3,aggregateCount:1,blockedFollowUpCount:2,collector:'UNAVAILABLE' as const};
function reader(){const Reader=Reflect.get(monitoringModule,'ProjectMonitoringReader');expect(typeof Reader).toBe('function');return Reader;}

test('returning to a Project cannot replay its abandoned monitoring command',async()=>{
  const Reader=reader();let calls=0;
  const read=()=>{calls++;return new Promise<IpcResponse>(()=>{});};
  const view=render(<Reader projectId="first" readMonitoring={read}/>);
  try{
    fireEvent.click(within(view.container).getByRole('button',{name:'加载监测概况'}));
    view.rerender(<Reader projectId="second" readMonitoring={read}/>);
    await waitFor(()=>expect(within(view.container).getByRole('button',{name:'加载监测概况'})).toBeTruthy());
    view.rerender(<Reader projectId="first" readMonitoring={read}/>);
    expect(calls).toBe(1);
    expect(within(view.container).getByRole('button',{name:'加载监测概况'})).toBeTruthy();
  }finally{view.unmount();}
});

test('Project monitoring is on demand and distinguishes failure retry and empty registration',async()=>{
  const Reader=reader();let calls=0;
  const read=async(id:string):Promise<IpcResponse>=>{calls++;expect(id).toBe('actual-project');if(calls===1)throw Error('private database detail');return {monitoring:{...projection,rawEventCount:0,aggregateCount:0,blockedFollowUpCount:0}};};
  const view=render(<Reader projectId="actual-project" readMonitoring={read}/>);
  try{const ui=within(view.container);expect(calls).toBe(0);expect(ui.queryByText('Raw evidence: 0')).toBeNull();fireEvent.click(ui.getByRole('button',{name:'加载监测概况'}));await waitFor(()=>expect(ui.getByRole('alert').textContent).toContain('暂时无法加载'));expect(ui.queryByText('private database detail')).toBeNull();fireEvent.click(ui.getByRole('button',{name:'重试加载监测概况'}));await waitFor(()=>expect(ui.getByText('Raw evidence: 0')).toBeTruthy());expect(ui.getByText('Collector unavailable')).toBeTruthy();expect(calls).toBe(2);}finally{view.unmount();}
});

test('late monitoring cannot cross Project and callback identity cannot replay the query',async()=>{
  const Reader=reader();let complete:(v:IpcResponse)=>void=()=>{};let first=0,second=0;
  const oldRead=()=>{first++;return new Promise<IpcResponse>(resolve=>{complete=resolve;});};
  const newRead=async():Promise<IpcResponse>=>{second++;return {monitoring:{...projection,rawEventCount:7}};};
  const view=render(<Reader projectId="first" readMonitoring={oldRead}/>);
  try{
    const ui=within(view.container);fireEvent.click(ui.getByRole('button',{name:'加载监测概况'}));
    view.rerender(<Reader projectId="second" readMonitoring={newRead}/>);
    complete({monitoring:projection});
    await waitFor(()=>expect(ui.getByRole('button',{name:'加载监测概况'})).toBeTruthy());
    expect(ui.queryByText('Raw evidence: 3')).toBeNull();expect(second).toBe(0);
    fireEvent.click(ui.getByRole('button',{name:'加载监测概况'}));
    await waitFor(()=>expect(ui.getByText('Raw evidence: 7')).toBeTruthy());
    view.rerender(<Reader projectId="second" readMonitoring={async()=>({monitoring:projection})}/>);
    expect(first).toBe(1);expect(second).toBe(1);expect(ui.getByText('Raw evidence: 7')).toBeTruthy();
  }finally{view.unmount();}
});

test('formal App queries actual Project cards independently and never default-project',async()=>{
  const calls:string[]=[];
  Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:true}}),listTasks:async()=>({tasks:[]}),listProjects:async()=>({projects:['actual-a','actual-b'].map(id=>({id,name:id,status:'ACTIVE',repository:null,branch:null,provenance:'USER'}))}),getMonitoringStatus:async(id:string)=>{calls.push(id);return {monitoring:{...projection,rawEventCount:id==='actual-a'?3:7}};}}});
  const view=render(<App/>);
  try{const ui=within(view.container);fireEvent.click(ui.getByRole('button',{name:'Project Center'}));await waitFor(()=>expect(ui.getByRole('heading',{name:'actual-a'})).toBeTruthy());expect(calls).toEqual([]);const cards=view.container.querySelectorAll('article');fireEvent.click(within(cards[0] as HTMLElement).getByRole('button',{name:'加载监测概况'}));await waitFor(()=>expect(within(cards[0] as HTMLElement).getByText('Raw evidence: 3')).toBeTruthy());expect(within(cards[1] as HTMLElement).queryByText(/Raw evidence/)).toBeNull();fireEvent.click(within(cards[1] as HTMLElement).getByRole('button',{name:'加载监测概况'}));await waitFor(()=>expect(within(cards[1] as HTMLElement).getByText('Raw evidence: 7')).toBeTruthy());expect(calls).toEqual(['actual-a','actual-b']);}finally{view.unmount();}
});

test('renders redacted monitoring counters and an unavailable collector honestly', () => {
  render(<MonitoringStatus status={{ rawEventCount: 3, aggregateCount: 1, blockedFollowUpCount: 2, collector: 'UNAVAILABLE' }} />);
  expect(screen.getByRole('region', { name: 'Monitoring status' })).toBeTruthy();
  expect(screen.getByText('Collector unavailable')).toBeTruthy();
  expect(screen.getByText('Raw evidence: 3')).toBeTruthy();
  expect(screen.queryByText('{}')).toBeNull();
});
