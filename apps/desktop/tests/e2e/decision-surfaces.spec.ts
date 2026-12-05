/* global window */
import { expect, test } from '@playwright/test';

for (const entry of ['Super Assistant', 'Task Center'] as const) {
  test('actual App shares one recorded Decision across both surfaces from ' + entry, async ({ page }, info) => {
    await page.addInitScript(() => {
      let resolved = false;
      const trace = { reviews: [] as string[], reads: [] as string[] };
      const decision = () => ({ decisionId: 'decision', taskId: 'task', question: 'Continue the local review?', level: 'L3', status: resolved ? 'RESOLVED' : 'OPEN' });
      Object.defineProperty(window, '__decisionSurfaceTrace', { value: trace });
      Object.defineProperty(window, 'superAssistant', { configurable: true, value: Object.freeze({
        getOnboarding: async () => ({ onboarding: { completed: true } }), listProjects: async () => ({ projects: [] }),
        listTasks: async () => ({ tasks: [{ taskId: 'task', goal: 'Internal task', projectName: 'Project', agentName: 'Agent', state: 'RUNNING', updatedAt: '2026-12-05T00:00:00.000Z', activity: [] }] }),
        listDecisions: async () => ({ decisions: [decision()] }),
        reviewDecision: async (id: string) => { trace.reviews.push(id); resolved = true; return { decisionReview: 'RECORDED' }; },
        getDecision: async (id: string) => { trace.reads.push(id); return { decision: decision() }; }
      }) });
    });
    await page.goto('/');
    await expect(page.getByText('Continue the local review?', { exact: true })).toBeVisible();
    if (entry === 'Task Center') await page.getByRole('button', { name: entry, exact: true }).click();
    await page.getByRole('button', { name: 'Review decision', exact: true }).click();
    await expect(page.getByText('Answer recorded; execution has not resumed.', { exact: true })).toBeVisible();
    await expect(page.getByText(/Waiting for your decision/)).toHaveCount(0);
    await page.getByRole('button', { name: entry === 'Task Center' ? 'Super Assistant' : 'Task Center', exact: true }).click();
    await expect(page.getByText('Continue the local review?', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Review decision', exact: true })).toHaveCount(0);
    await expect(page.getByText(/Waiting for your decision/)).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, '__decisionSurfaceTrace'))).toEqual({ reviews: ['decision'], reads: ['decision'] });
    await page.screenshot({ path: info.outputPath('decision-surfaces.png'), fullPage: true });
  });
}
