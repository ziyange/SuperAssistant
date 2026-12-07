/* global window */
import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import { projectGitEnvironment } from '../../src/main/project-git-baseline.js';
import { LocalCodexRegistration } from '../../src/main/local-codex-registration.js';

for (const choice of ['authorize', 'dismiss'] as const) {
  // eslint-disable-next-line no-empty-pattern
  test('formal protected native authorization and original unclaimed withdrawal: ' + choice, async ({}, info) => {
    const profile = info.outputPath('profile'), project = info.outputPath('project'), executable = info.outputPath('synthetic.exe');
    mkdirSync(profile, { recursive: true });
    const gitEnv = projectGitEnvironment();
    execFileSync('git', ['init', '--quiet', project], { env: gitEnv });
    execFileSync('git', ['-C', project, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'baseline'], { env: gitEnv });
    writeFileSync(executable, 'synthetic fixture, never executed');
    const bootstrap = info.outputPath('bootstrap.cjs');
    // Only this isolated test process replaces the native addon with its test
    // namespace. No test hook or credential cleanup capability enters product code.
    writeFileSync(bootstrap, `const {app}=require('electron');const {pathToFileURL}=require('node:url');
app.setPath('userData',process.env.SA_TEST_PROFILE);
const addon=require(process.env.SA_TEST_VAULT),keys=new Map();
require.cache[require.resolve(process.env.SA_TEST_BUNDLED)]={exports:{async create(ref){const key=await addon.create(ref);keys.set(ref,Buffer.from(key));return key;},read:ref=>addon.read(ref)}};
Reflect.set(app,'authorizationKeys',keys);Reflect.set(app,'authorizationCleanup',async()=>{for(const[ref,key]of keys){if(!await addon.cleanup(ref,key))throw Error('synthetic cleanup failed');key.fill(0);if(await addon.read(ref)!==null)throw Error('synthetic target retained');}keys.clear();});
import(pathToFileURL(process.env.SA_TEST_MAIN).href).catch(()=>app.exit(1));`);
    const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    Object.assign(env, { SA_TEST_PROFILE: profile, SA_TEST_MAIN: resolve('apps/desktop/dist/main/main.js'),
      SA_TEST_BUNDLED: resolve('apps/desktop/dist/native/wincred_native.node'), SA_TEST_VAULT: resolve('apps/desktop/native/build/Release/wincred_test.node') });
    delete env.ELECTRON_RUN_AS_NODE;
    let application: ElectronApplication | undefined;
    try {
      application = await electron.launch({ args: [bootstrap], env, timeout: 30_000 });
      const page = await application.firstWindow({ timeout: 30_000 });
      await application.evaluate(({ dialog }, path) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] }); }, project);
      await page.getByRole('button', { name: 'Project Center', exact: true }).click();
      await page.getByRole('button', { name: 'Add Project', exact: true }).click();
      await expect(page.getByText('Project registered.', { exact: true })).toBeVisible();
      const db = new Database(resolve(profile, 'super-assistant.sqlite')); db.pragma('foreign_keys = ON');
      try {
        // Seed the synthetic checked observation from the test process. All
        // authorization, native review, key custody and withdrawal use product IPC.
        new LocalCodexRegistration(db).saveObservation(realpathSync(executable), { state: 'CHECKED', version: '0.121.0', connection: 'CONNECTED', availability: 'AVAILABLE', observedAt: new Date().toISOString() });
        db.exec("UPDATE projects SET status='ACTIVE',default_agent_id=(SELECT agent_id FROM local_codex_registrations)");
        await page.reload();
        const projectId = db.prepare('SELECT project_id FROM projects').pluck().get() as string;
        await page.getByRole('combobox', { name: 'Project for proposal' }).selectOption(projectId);
        await page.getByLabel('Goal', { exact: true }).fill('Original private goal');
        await page.getByLabel('Acceptance criterion').fill('Original evidence');
        await application.evaluate(({ dialog }, dismiss) => { dialog.showMessageBox = async () => ({ response: dismiss ? 1 : 0, checkboxChecked: false }); }, choice === 'dismiss');
        const before = db.serialize();
        const opened = application.waitForEvent('window', { timeout: 20_000 });
        await page.getByRole('button', { name: '创建并原生授权' }).click();
        const native = await opened;
        await expect(native.locator('pre')).toContainText('Original private goal');
        await expect(native.locator('pre')).toContainText('Original evidence');
        await expect(native.locator('pre')).toContainText('executionIdentity');
        expect(db.serialize().equals(before)).toBe(true);
        expect(await application.evaluate(({ app }) => Reflect.get(app, 'authorizationKeys').size)).toBe(0);
        await native.getByRole('link', { name: 'I reviewed these fields' }).click();
        if (choice === 'dismiss') {
          await expect(page.getByText(/授权未完成或结果不可用/)).toBeVisible();
          expect(db.serialize().equals(before)).toBe(true);
          expect(await application.evaluate(({ app }) => Reflect.get(app, 'authorizationKeys').size)).toBe(0);
        } else {
          await expect(page.getByText(/已授权排队/)).toBeVisible();
          const binding = db.prepare('SELECT * FROM protected_execution_bindings').get() as { task_id: string; attempt_id: string };
          const grant = db.prepare('SELECT * FROM authorization_grants').get();
          expect(db.prepare('SELECT count(*) FROM execution_attempts').pluck().get()).toBe(1);
          expect(db.prepare('SELECT state FROM resource_leases').pluck().get()).toBe('ACTIVE');
          expect(db.prepare('SELECT count(*) FROM protected_start_receipts').pluck().get()).toBe(0);
          expect(db.serialize().includes(globalThis.Buffer.from('Original private goal'))).toBe(false);
          await page.getByRole('button', { name: 'Task Center', exact: true }).click();
          const withdrawing = application.waitForEvent('window', { timeout: 20_000 });
          await page.getByRole('button', { name: 'Cancel queued task' }).click();
          const withdrawal = await withdrawing;
          await expect(withdrawal.locator('pre')).toContainText('Original private goal');
          await withdrawal.getByRole('link', { name: 'I reviewed these fields' }).click();
          await expect(page.getByText('记录状态：CANCELLED', { exact: true })).toBeVisible();
          await expect(page.getByText('RUNNING / RECONCILING', { exact: true })).toBeVisible();
          expect(db.prepare('SELECT state FROM resource_leases').pluck().get()).toBe('RELEASED');
          expect(db.prepare('SELECT * FROM authorization_grants').get()).toEqual(grant);
          expect(db.prepare('SELECT attempt_id FROM execution_attempts').pluck().get()).toBe(binding.attempt_id);
          expect(await page.evaluate(async id => window.superAssistant!.cancelQueuedTask!(id), binding.task_id)).toEqual({ queuedCancellation: 'CANCELLED' });
          await page.screenshot({ path: info.outputPath('protected-original-withdrawn.png'), fullPage: true });
        }
      } finally { db.close(); }
    } finally {
      if (application) {
        await application.evaluate(async ({ app, BrowserWindow }) => {
          for (const window of BrowserWindow.getAllWindows()) if (window.getParentWindow()) window.close();
          await Reflect.get(app, 'authorizationCleanup')();
        });
        await application.close();
      }
    }
  });
}
