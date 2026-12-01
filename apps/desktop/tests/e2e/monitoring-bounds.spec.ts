/* global window */
import { expect, test } from '@playwright/test';

test('Project Center exposes bounded monitoring state without a follow-up action', async ({ page }) => {
  await page.addInitScript(() => {
    const reads: string[] = [];
    Reflect.set(window, 'monitoringReads', reads);
    Object.defineProperty(window, 'superAssistant', { configurable: true, value: Object.freeze({
      getOnboarding: async () => ({ onboarding: { completed: false } }),
      setOnboarding: async () => ({ onboarding: { completed: false } }),
      listProjects: async () => ({ projects: [{ id: 'registered-monitoring-project', name: 'Monitoring fixture', status: 'ACTIVE', repository: null, branch: null, provenance: 'USER' }] }),
      getMonitoringStatus: async (projectId: string) => {
        reads.push(projectId);
        if (projectId !== 'registered-monitoring-project') throw Error('Unexpected Project identity');
        return { monitoring: { rawEventCount: 100, aggregateCount: 1, blockedFollowUpCount: 99, collector: 'BACKPRESSURE' } };
      }
    }) });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Project Center' }).click();
  await expect(page.getByRole('heading', { name: 'Monitoring fixture', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Monitoring status' })).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, 'monitoringReads'))).toEqual([]);
  await page.getByRole('region', { name: 'Project Center' }).getByRole('button', { name: '加载监测概况' }).click();
  await expect(page.getByRole('region', { name: 'Monitoring status' })).toBeVisible();
  await expect(page.getByText('Collector backpressure')).toBeVisible();
  await expect(page.getByText('Raw evidence: 100')).toBeVisible();
  await expect(page.getByText('Aggregates: 1')).toBeVisible();
  await expect(page.getByText('Blocked follow-ups: 99')).toBeVisible();
  await expect(page.getByRole('button', { name: /create follow-up/i })).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, 'monitoringReads'))).toEqual(['registered-monitoring-project']);
});
