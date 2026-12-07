/* global window */
import { expect, test } from '@playwright/test';

test('formal App authorizes once and withdraws the same protected queue without claiming a run', async ({ page }, info) => {
  await page.addInitScript(() => {
    const trace = { drafts: 0, authorizations: 0, withdrawals: 0 };
    let queued = false, cancelled = false;
    Reflect.set(window, '__authorizationTrace', trace);
    Object.defineProperty(window, 'superAssistant', { configurable: true, value: {
      getOnboarding: async () => ({ onboarding: { completed: true } }),
      listProjects: async () => ({ projects: [{ id: 'p', name: 'Project', status: 'ACTIVE', provenance: 'DISCOVERED' }] }),
      listTasks: async () => ({ tasks: queued ? [{ taskId: 'original', goal: 'Protected task', projectName: 'Project', agentName: 'Codex', state: cancelled ? 'RUNNING / RECONCILING' : 'QUEUED', protectedMetadataOnly: true, recordedAttemptState: cancelled ? 'CANCELLED' : 'DISPATCH_PENDING', updatedAt: '2026-12-07T00:00:00.000Z', activity: [] }] : [] }),
      listDecisions: async () => ({ decisions: [] }),
      createProposalDraft: async () => { trace.drafts++; return { proposalDraft: { status: 'CREATED', draftId: 'goal-original' } }; },
      authorizeProposal: async (id: string) => { if (id !== 'goal-original') throw Error('foreign'); trace.authorizations++; queued = true; return { proposalAuthorization: { status: 'QUEUED', taskId: 'original', attemptId: 'original-attempt' } }; },
      cancelQueuedTask: async (id: string) => { if (id !== 'original') throw Error('foreign'); trace.withdrawals++; cancelled = true; return { queuedCancellation: 'CANCELLED' }; }
    } });
  });
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Project for proposal' }).selectOption('p');
  await page.getByLabel('Goal', { exact: true }).fill('Original goal');
  await page.getByLabel('Acceptance criterion').fill('Original evidence');
  const authorize = page.getByRole('button', { name: '创建并原生授权' });
  await authorize.focus(); await page.keyboard.press('Enter');
  await expect(page.getByText(/已授权排队.*original-attempt/)).toBeVisible();
  await expect(authorize).toBeDisabled();
  await expect(page.getByText(/尚未启动/)).toBeVisible();
  await page.getByRole('button', { name: 'Task Center', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel queued task' }).click();
  await expect(page.getByText('记录状态：CANCELLED', { exact: true })).toBeVisible();
  await expect(page.getByText('RUNNING / RECONCILING', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel queued task' })).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, '__authorizationTrace'))).toEqual({ drafts: 1, authorizations: 1, withdrawals: 1 });
  await page.screenshot({ path: info.outputPath('protected-withdrawal.png'), fullPage: true });
});
