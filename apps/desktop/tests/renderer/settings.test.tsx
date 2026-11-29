/** @vitest-environment jsdom */
/* global window */
/* eslint-disable no-unused-vars -- names in callback types document deferred IPC responses. */
import { act, fireEvent, render, renderHook, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { useDisplaySettings } from '../../src/renderer/settings.js';
import { App } from '../../src/renderer/App.js';
import { DisplayTimeProvider, DisplayTimestamp, formatDisplayTime } from '../../src/renderer/display-time.js';
import type { DisplaySettingsProjection, IpcResponse } from '../../src/shared/ipc-contract.js';
const defaults:DisplaySettingsProjection={timeZone:'UTC',revision:0,source:'DEFAULT',availableTimeZones:['UTC','Asia/Shanghai','America/New_York'],history:[],truncated:false};
function install(overrides:Record<string,unknown>={}){Object.defineProperty(window,'superAssistant',{configurable:true,value:{getOnboarding:async()=>({onboarding:{completed:false}}),listProjects:async()=>({projects:[]}),listTasks:async()=>({tasks:[]}),getDisplaySettings:async()=>({displaySettings:defaults}),...overrides}});}

test('a delayed reload cannot overwrite a successful save and rerender cannot replay it', async () => {
  let finish: (value: IpcResponse) => void = () => {};
  let reads = 0, saves = 0;
  install({
    getDisplaySettings: () => ++reads === 1 ? Promise.resolve({ displaySettings: defaults }) : new Promise<IpcResponse>(resolve => { finish = resolve; }),
    setDisplaySettings: async () => { saves++; return { displaySettingsResult: { status: 'SAVED', settings: { ...defaults, revision: 1, source: 'SAVED', timeZone: 'Asia/Shanghai' } } }; }
  });
  const hook = renderHook(() => useDisplaySettings());
  try {
    await waitFor(() => expect(hook.result.current.status).toBe('READY'));
    act(() => { void hook.result.current.reload(); });
    await act(async () => { await hook.result.current.save('Asia/Shanghai'); });
    await act(async () => { finish({ displaySettings: defaults }); });
    hook.rerender();
    expect(hook.result.current.settings?.timeZone).toBe('Asia/Shanghai');
    expect(hook.result.current.settings?.revision).toBe(1);
    expect(hook.result.current.status).toBe('READY');
    expect(reads).toBe(2); expect(saves).toBe(1);
  } finally { hook.unmount(); }
});

test('pending save is single-shot and conflict adopts the authoritative value', async () => {
  let finish: (value: IpcResponse) => void = () => {};
  let saves = 0;
  install({ setDisplaySettings: () => { saves++; return new Promise<IpcResponse>(resolve => { finish = resolve; }); } });
  const hook = renderHook(() => useDisplaySettings());
  try {
    await waitFor(() => expect(hook.result.current.status).toBe('READY'));
    act(() => { void hook.result.current.save('Asia/Shanghai'); void hook.result.current.save('Asia/Shanghai'); });
    expect(saves).toBe(1);
    await act(async () => { finish({ displaySettingsResult: { status: 'CONFLICT', settings: { ...defaults, revision: 2, source: 'SAVED', timeZone: 'America/New_York' } } }); });
    expect(hook.result.current.settings?.timeZone).toBe('America/New_York');
    expect(hook.result.current.notice).toContain('其他窗口修改');
    expect(hook.result.current.saving).toBe(false);
  } finally { hook.unmount(); }
});
test('Settings is distinct from onboarding and saves authoritative timezone once',async()=>{let saves=0;install({setDisplaySettings:async(input:{timeZone:string;expectedRevision:number})=>{saves++;expect(input).toEqual({timeZone:'Asia/Shanghai',expectedRevision:0});return {displaySettingsResult:{status:'SAVED',settings:{...defaults,timeZone:'Asia/Shanghai',revision:1,source:'SAVED'}}};}});const view=render(<App/>);try{const ui=within(view.container);await waitFor(()=>expect(ui.getByRole('region',{name:'H1 onboarding'})).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'Settings'}));await waitFor(()=>expect(ui.getByRole('combobox',{name:'显示时区'})).toBeTruthy());expect(ui.queryByRole('region',{name:'H1 onboarding'})).toBeNull();fireEvent.change(ui.getByRole('combobox',{name:'显示时区'}),{target:{value:'Asia/Shanghai'}});fireEvent.click(ui.getByRole('button',{name:'保存显示时区'}));await waitFor(()=>expect(ui.getByText('显示时区已保存。')).toBeTruthy());expect(saves).toBe(1);}finally{view.unmount();}});
test('onboarding read failure does not pretend this is a new profile',async()=>{install({getOnboarding:async()=>{throw Error('offline');}});const view=render(<App/>);try{await waitFor(()=>expect(within(view.container).getByText('首次使用状态无法加载，请重试。')).toBeTruthy());expect(within(view.container).queryByRole('region',{name:'H1 onboarding'})).toBeNull();}finally{view.unmount();}});
test('time display converts UTC cross-day DST and preserves machine timestamp',()=>{const raw='2026-03-08T07:30:00.123Z';expect(formatDisplayTime(raw,'UTC')).toBe('2026-03-08 07:30:00.123 (UTC)');expect(formatDisplayTime('2026-11-29T20:00:00.000Z','Asia/Shanghai')).toBe('2026-11-30 04:00:00.000 (Asia/Shanghai)');expect(formatDisplayTime(raw,'America/New_York')).toBe('2026-03-08 03:30:00.123 (America/New_York)');const view=render(<DisplayTimeProvider timeZone="America/New_York"><DisplayTimestamp value={raw}/></DisplayTimeProvider>);try{const time=view.container.querySelector('time');expect(time?.dateTime).toBe(raw);expect(time?.textContent).toContain('03:30:00.123');}finally{view.unmount();}});
test('settings loading failure can retry without saving and unknown save result is explicit',async()=>{let reads=0,saves=0;install({getDisplaySettings:async()=>{if(++reads===1)throw Error('offline');return {displaySettings:defaults};},setDisplaySettings:async()=>{saves++;throw Error('lost response');}});const view=render(<App/>);try{const ui=within(view.container);fireEvent.click(ui.getByRole('button',{name:'Settings'}));await waitFor(()=>expect(ui.getByRole('button',{name:'重新加载显示设置'})).toBeTruthy());fireEvent.click(ui.getByRole('button',{name:'重新加载显示设置'}));await waitFor(()=>expect(ui.getByRole('combobox',{name:'显示时区'})).toBeTruthy());fireEvent.change(ui.getByRole('combobox',{name:'显示时区'}),{target:{value:'Asia/Shanghai'}});fireEvent.click(ui.getByRole('button',{name:'保存显示时区'}));await waitFor(()=>expect(ui.getByText('暂时无法确认保存结果，请重新加载核对。')).toBeTruthy());expect(saves).toBe(1);}finally{view.unmount();}});
