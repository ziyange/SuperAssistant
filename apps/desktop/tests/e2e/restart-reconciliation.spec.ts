/* global window */
import { expect, test } from '@playwright/test';

test('real home projection presents recovery diagnostics and read-only refresh without redispatch', async ({ page }) => {
  await page.addInitScript(() => {
    let reads = 0;
    Object.defineProperty(window, 'superAssistant', { configurable: true, value: {
      getOnboarding: async () => ({ onboarding: { completed: true } }),
      listProjects: async () => ({ projects: [] }),
      getCodexRegistration: async () => ({ codexRegistration: { state: 'NOT_REGISTERED' } }),
      listDecisions: async () => ({ decisions: [] }),
      listTasks: async () => { reads++; return { tasks: reads === 1 ? [{ taskId: 'recover', goal: 'Recover original', projectName: 'Fixture', agentName: 'Codex', state: 'RUNNING / RECONCILING', updatedAt: '2026-11-30T00:00:00.000Z', activity: [] }] : [] }; }
    } });
  });
  await page.goto('/');
  const status = page.getByRole('region', { name: '能力与恢复概况' });
  await expect(status.getByText('本次任务投影：1 项待对账，0 项取消中。')).toBeVisible();
  await expect(status.getByText(/只读刷新不会授权执行、重试或重派/)).toBeVisible();
  await expect(status.getByRole('button', { name: /retry|redispatch|重派|重试执行/i })).toHaveCount(0);
  await status.getByRole('button', { name: '刷新只读状态' }).click();
  await expect(status.getByText('本次任务投影未显示待对账或取消中的任务。')).toBeVisible();
  await expect(status.getByText(/不代表全部 Attempt 已完成对账/)).toBeVisible();
  await expect(status.getByText(/Execution is paused for reconciliation/)).toHaveCount(0);
});
