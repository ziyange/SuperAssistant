/** @vitest-environment jsdom */
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ProjectCenter } from '../../src/renderer/project-center.js';
import * as auditModule from '../../src/renderer/audit-export.js';
import type { AuditSnapshotSummary, IpcResponse } from '../../src/shared/ipc-contract.js';

const summary:AuditSnapshotSummary={exportId:'snapshot',generatedAt:'2026-11-29T00:00:00.000Z',recordCount:2,activityCount:1,checksum:'sha256:'+'a'.repeat(64),coverage:'ACTIVITY_ONLY',format:'LOCAL_ACTIVITY_V1'};
const project={id:'p',name:'Fixture',status:'ACTIVE' as const,repository:null,branch:null,provenance:'USER' as const};

test('Project cards lazily load audit snapshots and distinguish failure, retry and empty',async()=>{
  let calls=0;
  const read=async(input:{projectId:string}):Promise<IpcResponse>=>{expect(input).toEqual({projectId:'p'});calls++;if(calls===1)throw Error('private raw content');return {auditExports:{items:[],truncated:false}};};
  const view=render(<ProjectCenter projects={[project]} readAuditExports={read}/>);
  try {const c=within(view.container);expect(calls).toBe(0);expect(c.queryByText('暂无已保存活动快照。')).toBeNull();fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByRole('alert')).toBeTruthy());expect(c.queryByText('private raw content')).toBeNull();fireEvent.click(c.getByRole('button',{name:'重试加载快照'}));await waitFor(()=>expect(c.getByText('暂无已保存活动快照。')).toBeTruthy());expect(calls).toBe(2);}finally{view.unmount();}
});

test('snapshot creation is explicit, reports cancellation and refreshes saved safe metadata',async()=>{
  let reads=0,creates=0;
  const read=async():Promise<IpcResponse>=>{reads++;return {auditExports:{items:creates>1?[summary]:[],truncated:false}};};
  const create=async(input:{projectId:string}):Promise<IpcResponse>=>{expect(input).toEqual({projectId:'p'});creates++;return {auditExportCreation:creates===1?{status:'DISMISSED'}:{status:'SAVED',snapshot:summary}};};
  const view=render(<ProjectCenter projects={[project]} readAuditExports={read} createAuditExport={create}/>);
  try {const c=within(view.container);expect(creates).toBe(0);fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByRole('button',{name:'保存活动快照'})).toBeTruthy());fireEvent.click(c.getByRole('button',{name:'保存活动快照'}));await waitFor(()=>expect(c.getByText('已取消，未保存快照。')).toBeTruthy());fireEvent.click(c.getByRole('button',{name:'保存活动快照'}));await waitFor(()=>expect(c.getByText('活动快照已保存。')).toBeTruthy());expect(c.getByText(summary.checksum)).toBeTruthy();expect(c.getByText(/仅活动元数据/)).toBeTruthy();expect(c.getByText(/不代表完整企业审计/)).toBeTruthy();expect(reads).toBe(2);expect(creates).toBe(2);}finally{view.unmount();}
});

test.each(['STALE','BUSY','EMPTY','LIMIT_EXCEEDED','UNAVAILABLE'] as const)('snapshot %s feedback never claims a successful save',async status=>{
  const Reader=Reflect.get(auditModule,'AuditSnapshotsReader');
  const view=render(<Reader projectId="p" readAuditExports={async()=>({auditExports:{items:[],truncated:false}})} createAuditExport={async()=>({auditExportCreation:{status}})}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByRole('button',{name:'保存活动快照'})).toBeTruthy());fireEvent.click(c.getByRole('button',{name:'保存活动快照'}));await waitFor(()=>expect(c.queryByText(/正在等待/)).toBeNull());expect(c.queryByText('活动快照已保存。')).toBeNull();expect(c.getByText(/未保存|没有可保存|无法确认/)).toBeTruthy();}finally{view.unmount();}
});

test('legacy and truncated lists disclose their coverage and do not expose raw content',async()=>{
  const Reader=Reflect.get(auditModule,'AuditSnapshotsReader');const legacy:AuditSnapshotSummary={...summary,exportId:'legacy',format:'LEGACY_ACTIVITY',recordCount:1};
  const view=render(<Reader projectId="p" readAuditExports={async()=>({auditExports:{items:[legacy],truncated:true}})}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByText(/旧格式.*未记录原生确认/)).toBeTruthy());expect(c.getByText(/最近 20 份/)).toBeTruthy();expect(view.container.querySelector('a,iframe,script')).toBeNull();}finally{view.unmount();}
});

test('leaving a Project invalidates a late save response without creating intent for another Project',async()=>{
  const Reader=Reflect.get(auditModule,'AuditSnapshotsReader');let finish=()=>{},creates=0;
  const create=()=>{creates++;return new Promise<IpcResponse>(resolve=>{finish=()=>resolve({auditExportCreation:{status:'SAVED',snapshot:summary}});});};
  const view=render(<Reader projectId="first" readAuditExports={async()=>({auditExports:{items:[],truncated:false}})} createAuditExport={create}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByRole('button',{name:'保存活动快照'})).toBeTruthy());fireEvent.click(c.getByRole('button',{name:'保存活动快照'}));view.rerender(<Reader projectId="second" readAuditExports={async()=>({auditExports:{items:[],truncated:false}})} createAuditExport={create}/>);finish();await waitFor(()=>expect(c.getByRole('button',{name:'加载活动快照'})).toBeTruthy());expect(c.queryByText('活动快照已保存。')).toBeNull();expect(creates).toBe(1);}finally{view.unmount();}
});

test('callback identity changes do not replay a previously completed save command',async()=>{
  const Reader=Reflect.get(auditModule,'AuditSnapshotsReader');let creates=0;
  const create=async():Promise<IpcResponse>=>{creates++;return {auditExportCreation:{status:'SAVED',snapshot:summary}};};
  const read=async():Promise<IpcResponse>=>({auditExports:{items:[],truncated:false}});
  const view=render(<Reader projectId="p" readAuditExports={read} createAuditExport={create}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByRole('button',{name:'保存活动快照'})).toBeTruthy());fireEvent.click(c.getByRole('button',{name:'保存活动快照'}));await waitFor(()=>expect(c.getByText('活动快照已保存。')).toBeTruthy());view.rerender(<Reader projectId="p" readAuditExports={()=>read()} createAuditExport={()=>create()}/>);await waitFor(()=>expect(c.getByRole('button',{name:'保存活动快照'})).toBeTruthy());expect(creates).toBe(1);}finally{view.unmount();}
});

test('a successful save followed by a failed refresh remains reported as saved',async()=>{
  const Reader=Reflect.get(auditModule,'AuditSnapshotsReader');let reads=0;
  const read=async():Promise<IpcResponse>=>{reads++;if(reads>1)throw Error('refresh failure');return {auditExports:{items:[],truncated:false}};};
  const view=render(<Reader projectId="p" readAuditExports={read} createAuditExport={async()=>({auditExportCreation:{status:'SAVED',snapshot:summary}})}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载活动快照'}));await waitFor(()=>expect(c.getByRole('button',{name:'保存活动快照'})).toBeTruthy());fireEvent.click(c.getByRole('button',{name:'保存活动快照'}));await waitFor(()=>expect(c.getByText(/活动快照已保存.*列表刷新失败/)).toBeTruthy());expect(c.getByRole('alert')).toBeTruthy();expect(c.getByRole('button',{name:'重试加载快照'})).toBeTruthy();expect(c.queryByText(/未保存/)).toBeNull();}finally{view.unmount();}
});
