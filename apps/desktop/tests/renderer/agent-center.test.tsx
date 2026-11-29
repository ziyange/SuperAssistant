// @vitest-environment jsdom
/* global window */
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { AgentCenter } from '../../src/renderer/agent-center.js';
import { App } from '../../src/renderer/App.js';

test('shows a connection error before availability and has no execute control', () => {
  render(<AgentCenter connection="AUTH_REQUIRED" availability="AVAILABLE" version="0.121.0" functions={['develop']} />);
  expect(screen.getByText('AUTH_REQUIRED')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Repair authentication' })).toBeNull();
  expect(screen.queryByText(/execute/i)).not.toBeInTheDocument();
});

test.each(['LOADING', 'UNAVAILABLE', 'READY'] as const)('registered catalog renders its %s state truthfully', catalogState => {
  const view = render(<AgentCenter connection="UNAVAILABLE" availability="PAUSED" version="unknown" functions={[]} catalogState={catalogState} />);
  try {
    expect(within(view.container).getByText(catalogState === 'LOADING' ? '正在加载已登记功能…' : catalogState === 'UNAVAILABLE' ? '已登记功能暂时无法加载，请重新检查 Codex。' : '暂无已登记功能。')).toBeInTheDocument();
    expect(within(view.container).getByText('目录信息不能授权执行。')).toBeInTheDocument();
  } finally { view.unmount(); }
});

test.each(['stale response', 'refresh error'])('discovery refreshes the Function catalog and handles %s without stale entries', async mode => {
  const previous = Object.getOwnPropertyDescriptor(window, 'superAssistant');
  const registered = { codexRegistration: { state: 'RECHECK_REQUIRED', version: '0.121.0', functions: [{ name: 'Codex built-in development', version: '1' }] } };
  // eslint-disable-next-line no-unused-vars -- callback parameter documents the deferred fixture response.
  let finishOld: (value: typeof registered) => void = () => {};
  const pending = new Promise<typeof registered>(resolve => { finishOld = resolve; });
  let reads = 0;
  Object.defineProperty(window, 'superAssistant', { configurable: true, value: {
    async getOnboarding() { return { onboarding: { completed: false } }; },
    async listTasks() { return { tasks: [] }; },
    async getCodexRegistration() {
      reads += 1;
      if (mode === 'stale response' && reads === 1) return pending;
      if (mode === 'refresh error' && reads > 1) throw new Error('fixture unavailable');
      return registered;
    },
    async checkCodex() { return { codex: { state: 'CHECKED', version: '0.121.0', connection: 'CONNECTED', availability: 'AVAILABLE', observedAt: '2026-11-29T00:00:00.000Z' } }; }
  } });
  const view = render(<App />);
  try {
    const content = within(view.container);
    fireEvent.click(content.getByRole('button', { name: 'Agent Center' }));
    if (mode === 'stale response') expect(content.getByText('正在加载已登记功能…')).toBeInTheDocument();
    else await waitFor(() => expect(content.getByText('Codex built-in development · v1')).toBeInTheDocument());
    fireEvent.click(content.getByRole('button', { name: 'Check Codex' }));
    if (mode === 'refresh error') {
      await waitFor(() => expect(content.getByText('已登记功能暂时无法加载，请重新检查 Codex。')).toBeInTheDocument());
      expect(content.queryByText('Codex built-in development · v1')).not.toBeInTheDocument();
    } else {
      await waitFor(() => expect(content.getByText('Codex built-in development · v1')).toBeInTheDocument());
      await act(async () => { finishOld({ codexRegistration: { ...registered.codexRegistration, functions: [] } }); });
      expect(content.getByText('Codex built-in development · v1')).toBeInTheDocument();
    }
    expect(reads).toBe(2);
    expect(content.queryByRole('button', { name: /execute/i })).toBeNull();
  } finally {
    view.unmount();
    if (previous) Object.defineProperty(window, 'superAssistant', previous);
    else Reflect.deleteProperty(window, 'superAssistant');
  }
});

test('after restart shows the saved version as unavailable and requiring recheck', async () => {
  const previous = Object.getOwnPropertyDescriptor(window, 'superAssistant');
  Object.defineProperty(window, 'superAssistant', { configurable: true, value: {
    async getOnboarding() { return { onboarding: { completed: false } }; },
    async listTasks() { return { tasks: [] }; },
    async getCodexRegistration() { return { codexRegistration: { state: 'RECHECK_REQUIRED', version: '0.121.0', functions: [{ name: 'Codex built-in development', version: '1' }] } }; }
  } });
  const view = render(<App />);
  try {
    const content = within(view.container);
    fireEvent.click(content.getByRole('button', { name: 'Agent Center' }));
    await waitFor(() => expect(content.getByText('Codex 0.121.0')).toBeInTheDocument());
    expect(content.getByText('UNAVAILABLE')).toBeInTheDocument();
    expect(content.getByText('Codex registration requires a new check.')).toBeInTheDocument();
    expect(content.getByText('Codex built-in development · v1')).toBeInTheDocument();
    expect(content.queryByText('CONNECTED')).not.toBeInTheDocument();
  } finally {
    view.unmount();
    if (previous) Object.defineProperty(window, 'superAssistant', previous);
    else Reflect.deleteProperty(window, 'superAssistant');
  }
});
