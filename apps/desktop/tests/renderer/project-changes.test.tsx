/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ProjectChanges } from '../../src/renderer/project-changes.js';
test('labels a compensating change without deleting the original reference', () => { render(<ProjectChanges changes={[{ changeId: 'c2', resourceKey: 'worktree:p', baselineRevision: 'result', resultRevision: 'rollback', status: 'APPLIED', originalChangeId: 'c1', createdAt: 'now' }]} />); expect(screen.getByText('Compensates c1')).toBeTruthy(); });

import { fireEvent, waitFor, within } from '@testing-library/react';
import { ProjectCenter } from '../../src/renderer/project-center.js';
import * as changeModule from '../../src/renderer/project-changes.js';
import type { IpcResponse } from '../../src/shared/ipc-contract.js';

test('Project cards request scoped Changes lazily and distinguish error, loading, retry and empty',async()=>{
  let calls=0,finish=()=>{};
  const read=(input:{projectId:string}):Promise<IpcResponse>=>{expect(input).toEqual({projectId:'p'});calls++;if(calls===1)return Promise.reject(Error('private raw error'));return new Promise(resolve=>{finish=()=>resolve({changes:[],truncated:false});});};
  const view=render(<ProjectCenter projects={[{id:'p',name:'Fixture',status:'ACTIVE',repository:null,branch:null,provenance:'USER'}]} readChanges={read}/>);
  try {const c=within(view.container);expect(calls).toBe(0);expect(c.queryByText('No Project changes.')).toBeNull();fireEvent.click(c.getByRole('button',{name:'加载最近变更'}));await waitFor(()=>expect(c.getByRole('alert')).toBeTruthy());expect(c.queryByText('private raw error')).toBeNull();fireEvent.click(c.getByRole('button',{name:'重试加载变更'}));expect(c.getByRole('status').textContent).toContain('正在加载');finish();await waitFor(()=>expect(c.getByText('No Project changes.')).toBeTruthy());expect(calls).toBe(2);}finally{view.unmount();}
});

test('Change metadata remains text and displays source, compensation, recorded-state and truncation',async()=>{
  const Reader=Reflect.get(changeModule,'ProjectChangesReader');
  const read=async():Promise<IpcResponse>=>({changes:[{changeId:'c',taskId:'task',workItemId:'work',attemptId:'attempt',resourceKey:'<script>alert(1)</script>',baselineRevision:'base',resultRevision:'result',status:'APPLIED',originalChangeId:'original',createdAt:'now'}],truncated:true});
  const view=render(<Reader projectId="p" readChanges={read}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载最近变更'}));await waitFor(()=>expect(c.getByText('Compensates original')).toBeTruthy());expect(c.getByText('<script>alert(1)</script>')).toBeTruthy();expect(c.getByText(/最近 100 条/)).toBeTruthy();expect(c.getByText(/当前工作区未重新验证/)).toBeTruthy();expect(c.getByText(/Attempt：attempt/)).toBeTruthy();expect(c.getByText('Change：c')).toBeTruthy();expect(view.container.querySelector('script,a,iframe,img')).toBeNull();expect(c.queryByRole('button')).toBeNull();}finally{view.unmount();}
});

test('late responses cannot replace another Project and absent IPC is an error',async()=>{
  const Reader=Reflect.get(changeModule,'ProjectChangesReader');let finish=()=>{};
  const read=()=>new Promise<IpcResponse>(resolve=>{finish=()=>resolve({changes:[],truncated:true});});
  const view=render(<Reader key="first" projectId="first" readChanges={read}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载最近变更'}));view.rerender(<Reader key="next" projectId="next"/>);finish();expect(c.queryByText(/最近 100 条/)).toBeNull();fireEvent.click(c.getByRole('button',{name:'加载最近变更'}));await waitFor(()=>expect(c.getByRole('alert')).toBeTruthy());}finally{view.unmount();}
});

test.each(['FAILED','UNKNOWN'])('compensation metadata retains its own %s status',status=>{
  const view=render(<ProjectChanges changes={[{changeId:'comp',resourceKey:'project:p',baselineRevision:'result',resultRevision:'later',status,originalChangeId:'original',createdAt:'now'}]}/>);
  try {expect(within(view.container).getByText(status)).toBeTruthy();expect(within(view.container).getByText('Compensates original')).toBeTruthy();}finally{view.unmount();}
});

test('each Project card keeps its own requested Change history',async()=>{
  const calls:string[]=[];
  const read=async({projectId}:{projectId:string}):Promise<IpcResponse>=>{calls.push(projectId);return {changes:[{changeId:'c-'+projectId,taskId:'t-'+projectId,workItemId:'w',attemptId:'a',resourceKey:'resource-'+projectId,baselineRevision:'base',resultRevision:'result',status:'FAILED',createdAt:'now'}]};};
  const view=render(<ProjectCenter projects={['one','two'].map(id=>({id,name:id,status:'ACTIVE',repository:null,branch:null,provenance:'USER'}))} readChanges={read}/>);
  try {const c=within(view.container);const first=within(c.getByRole('heading',{name:'one'}).closest('article')!);const second=within(c.getByRole('heading',{name:'two'}).closest('article')!);fireEvent.click(first.getByRole('button',{name:'加载最近变更'}));await waitFor(()=>expect(first.getByText('resource-one')).toBeTruthy());expect(second.queryByText('resource-one')).toBeNull();expect(second.getByRole('button',{name:'加载最近变更'})).toBeTruthy();fireEvent.click(second.getByRole('button',{name:'加载最近变更'}));await waitFor(()=>expect(second.getByText('resource-two')).toBeTruthy());expect(first.queryByText('resource-two')).toBeNull();expect(calls).toEqual(['one','two']);}finally{view.unmount();}
});
