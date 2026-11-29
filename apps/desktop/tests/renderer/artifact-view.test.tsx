/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ArtifactView } from '../../src/renderer/artifact-view.js';

test('shows quarantined Artifact evidence as non-executable metadata', () => {
  render(<ArtifactView artifact={{ logicalName: 'result.txt', mimeType: 'text/plain', checksum: 'sha256:abc', state: 'QUARANTINED' }} />);
  expect(screen.getByText('Artifact quarantined')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('renders malicious HTML as download-only metadata without active content', () => {
  render(<ArtifactView artifact={{ logicalName: '<script>alert(1)</script>', mimeType: 'text/html', checksum: 'sha256:def', state: 'DOWNLOAD_ONLY' }} />);
  expect(screen.getByText('Download only')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(globalThis.document.querySelector('script')).toBeNull();
});

import { fireEvent, waitFor, within } from '@testing-library/react';
import * as artifactModule from '../../src/renderer/artifact-view.js';
import { TaskCenter } from '../../src/renderer/task-center.js';
import type { IpcResponse } from '../../src/shared/ipc-contract.js';

test('Task cards load Artifact metadata on request and distinguish failure, retry and empty', async () => {
  let calls=0;
  const read=async(input:{taskId:string}):Promise<IpcResponse>=>{expect(input).toEqual({taskId:'task'});calls++;if(calls===1)throw Error('private path');return {artifacts:{items:[],truncated:false}};};
  const view=render(<TaskCenter tasks={[{taskId:'task',goal:'Fixture',state:'UNKNOWN',projectName:'P',agentName:'A',updatedAt:'now',activity:[],artifacts:[]}]} readArtifacts={read} />);
  try {
    const c=within(view.container); expect(calls).toBe(0);expect(c.queryByText('No artifacts available.')).toBeNull();
    fireEvent.click(c.getByRole('button',{name:'加载最近产物'}));
    await waitFor(()=>expect(c.getByRole('alert').textContent).toContain('无法加载'));
    expect(c.queryByText('private path')).toBeNull();
    fireEvent.click(c.getByRole('button',{name:'重试加载产物'}));
    await waitFor(()=>expect(c.getByText('暂无已登记产物。')).toBeTruthy());expect(calls).toBe(2);
  } finally {view.unmount();}
});

test('Artifact metadata keeps versions distinct and never presents active content or verified availability', async()=>{
  const Reader=Reflect.get(artifactModule,'TaskArtifactsReader');
  const read=async():Promise<IpcResponse>=>({artifacts:{items:['v1','v2'].map(id=>({artifactVersionId:id,workItemId:'work',attemptId:id,logicalName:'<script>alert(1)</script>',mimeType:'text/html',byteSize:1,checksum:'sha256:'+'a'.repeat(64),createdAt:'now',state:'METADATA_ONLY'})),truncated:true}});
  const view=render(<Reader taskId="task" readArtifacts={read}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载最近产物'}));await waitFor(()=>expect(c.getAllByText('<script>alert(1)</script>')).toHaveLength(2));expect(c.getByText(/最近 100 条/)).toBeTruthy();expect(c.getAllByText(/内容完整性未验证/)).toHaveLength(2);expect(c.getByText(/版本：v1/)).toBeTruthy();expect(c.getByText(/版本：v2/)).toBeTruthy();expect(view.container.querySelector('script,a,iframe,img')).toBeNull();expect(c.queryByText('Safe preview available')).toBeNull();}
  finally {view.unmount();}
});

test('late Artifact responses cannot replace another Task or escape missing IPC error state',async()=>{
  const Reader=Reflect.get(artifactModule,'TaskArtifactsReader');let finish=()=>{};
  const read=()=>new Promise<IpcResponse>(resolve=>{finish=()=>resolve({artifacts:{items:[],truncated:true}});});
  const view=render(<Reader key="one" taskId="one" readArtifacts={read}/>);
  try {const c=within(view.container);fireEvent.click(c.getByRole('button',{name:'加载最近产物'}));view.rerender(<Reader key="two" taskId="two"/>);finish();expect(c.queryByText(/最近 100 条/)).toBeNull();fireEvent.click(c.getByRole('button',{name:'加载最近产物'}));await waitFor(()=>expect(c.getByRole('alert')).toBeTruthy());}
  finally {view.unmount();}
});
