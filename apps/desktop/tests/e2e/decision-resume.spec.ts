/* eslint-disable no-unused-vars -- listener parameter names describe the preload event port. */
/* global window */
import { expect, test } from '@playwright/test';

for (const delivery of ['DELIVERED', 'RECONCILING'] as const) {
  test('actual App shows authoritative original-request delivery ' + delivery, async ({ page }, info) => {
    await page.addInitScript(delivery => {
      let status = 'OPEN'; let currentDelivery: string | undefined;
      let notify: ((id: string) => void) | undefined;
      const trace = { reviews: 0, reads: 0 };
      const decision = () => ({ decisionId: 'decision', taskId: 'task', question: '原请求需要答复，请原生审阅。', level: 'L3', status, ...(currentDelivery ? { resumeDelivery: currentDelivery } : {}) });
      Reflect.set(window, '__resumeTrace', trace);
      Reflect.set(window, '__resumeChanged', () => { currentDelivery = delivery; notify?.('decision'); });
      Object.defineProperty(window, 'superAssistant', { configurable: true, value: {
        getOnboarding: async () => ({ onboarding: { completed: true } }), listProjects: async () => ({ projects: [] }),
        listTasks: async () => ({ tasks: [{ taskId: 'task', goal: 'Internal original task', projectName: 'Project', agentName: 'Agent', state: 'WAITING_USER', updatedAt: '2026-12-05T00:00:00.000Z', activity: [] }] }),
        listDecisions: async () => ({ decisions: [decision()] }),
        reviewDecision: async () => { trace.reviews++; status = 'RESOLVED'; currentDelivery = 'QUEUED'; return { decisionReview: 'RECORDED' }; },
        getDecision: async () => { trace.reads++; return { decision: decision() }; },
        onDecisionChanged: (listener: (id: string) => void) => { notify = listener; return () => { notify = undefined; }; }
      } });
    }, delivery);
    await page.goto('/');
    await page.getByRole('button', { name: 'Review decision', exact: true }).click();
    await expect(page.getByText('答案已记录并排队；尚未确认投递。', { exact: true })).toBeVisible();
    await page.evaluate(() => Reflect.get(window, '__resumeChanged')());
    const message = delivery === 'DELIVERED' ? '答案已投递至原请求；正在等待经验证的执行进度。' : '答案已记录；投递结果待对账，不会自动重发。';
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Task Center', exact: true }).click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Review decision', exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, '__resumeTrace'))).toEqual({ reviews: 1, reads: 2 });
    await page.screenshot({ path: info.outputPath('decision-delivery.png'), fullPage: true });
  });
}
