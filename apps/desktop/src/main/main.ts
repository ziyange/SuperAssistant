import { LocalDecisionResume, installDesktopDecisionResume } from './decision-resume.js';
import type { DECISION_CHANGED_EVENT } from '../shared/ipc-contract.js';
import { LocalProjectMonitoring } from './monitoring-status-ipc.js';
import { LocalTaskCatalog } from './task-ipc.js';
import { LocalDecisionCatalog } from './decision-ipc.js';
import { LocalTaskAcceptance } from './acceptance-ipc.js';
import { LocalDisplaySettings } from './display-settings-ipc.js';
import { LocalAuditExports } from './audit-export-ipc.js';
import { LocalTaskArtifacts } from './artifact-ipc.js';
import { LocalProjectChanges, LocalTaskHistory } from './history-ipc.js';
/* global process */
import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, extname, isAbsolute, join } from 'node:path';
import { realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import type Database from 'better-sqlite3';
import { createFoundationDatabaseAsync, SqliteDecisionRepository,  SqliteOnboardingRepository } from '@super-assistant/persistence';
import { codexDiscoveryEnvironment, createAppServerDiscoverySupervisor, createReadOnlyCodexLaunch, terminateProcessTree } from '@super-assistant/codex-adapter';
import { routeIpc } from './ipc-router.js';
import { createWindowOptions, isAllowedNavigation, isTrustedIpcSender } from './window-policy.js';
import { unavailableTeamPort } from './team-ipc.js';
import { LocalProjectCatalog } from './project-ipc.js';
import { createCodexDiscoveryCheck, createCodexProbe, createVersionProbe, type CodexCheck } from './codex-discovery-ipc.js';
import { LocalCodexRegistration } from './local-codex-registration.js';
import { readLocalProposalContext } from './proposal-catalog-check.js';
import { recoverLocalStartup } from './recovery-service.js';
import { QueuedTaskCancellation } from './queued-task-cancellation.js';
import { CodexAttemptRecovery } from './codex-attempt-recovery.js';
import { LocalProposalReview } from './local-proposal-review.js';
import { LocalGoalDraft } from './local-goal-draft.js';
import { ImmutableProposalConfirmation } from './immutable-proposal-confirmation.js';
import { presentReview } from './review-window.js';
import { NativeDecisionResolution } from './native-decision-resolution.js';
import { sharedPromptGate } from './prompt-gate.js';
import { bindProtectedConsentWindow } from './protected-native-consent.js';
import { ProtectedGoalAuthorization } from './protected-goal-authorization.js';
import { loadBundledWindowsNativeVault, type WindowsNativeVault } from './windows-native-vault.js';
import { findLocalWorkspace, requireLocalTaskAuthority } from './local-workspace.js';

const moduleDirectory = dirname(fileURLToPath(import.meta.url));
let database: Database.Database | undefined;

let applicationWindow: BrowserWindow | undefined;
let pendingCodexCheck: Promise<CodexCheck> | undefined;
const rendererPath = join(moduleDirectory, '../renderer/index.html');
const rendererUrl = pathToFileURL(rendererPath).href;

async function createWindow(): Promise<void> {
  const window = new BrowserWindow(createWindowOptions(join(moduleDirectory, '../preload/index.cjs')));
  applicationWindow = window;
  bindProtectedConsentWindow(window);
  window.webContents.on('will-navigate', (event, target) => { if (!isAllowedNavigation(target, rendererUrl)) event.preventDefault(); });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  await window.loadFile(rendererPath);
}

const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) app.quit();

if (isPrimaryInstance) void app.whenReady().then(async () => {
  database = await createFoundationDatabaseAsync(join(app.getPath('userData'), 'super-assistant.sqlite'));
  const localDatabase = database;
  recoverLocalStartup(localDatabase);
  const onboardingPort = new SqliteOnboardingRepository(database);
  const taskPort = new LocalTaskCatalog(database);
  const artifactPort = new LocalTaskArtifacts(database);
  const decisionResume = new LocalDecisionResume(localDatabase, id => {
    const window = applicationWindow;
    if (window && !window.isDestroyed() && !window.webContents.isDestroyed()
      && isTrustedIpcSender(window.webContents.getURL(), rendererUrl, true, true)) window.webContents.send('decision:changed' satisfies typeof DECISION_CHANGED_EVENT, id);
  });
  installDesktopDecisionResume(decisionResume);
  const decisionPort = new LocalDecisionCatalog(database);
  const decisionReview = new NativeDecisionResolution(database, new SqliteDecisionRepository(database, () => 'local-owner'), async context => {
    const parent = applicationWindow;
    if (!parent || parent.isDestroyed()) return null;
    const reviewed = await presentReview(JSON.stringify(context, null, 2), randomUUID(), () => new BrowserWindow({
      parent, modal: true, show: false, width: 850, height: 700, autoHideMenuBar: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, webviewTag: false }
    }), 'Decision');
    if (!reviewed || parent.isDestroyed()) return null;
    const answer = await dialog.showMessageBox(parent, {
      type: 'question', message: 'Review this Decision',
      detail: [`Task: ${context.taskId}`, `Decision: ${context.decisionId}`, context.input ? 'Choose an answer for this original request. Delivery is revalidated against the original authorization; verified execution progress is separate.' : 'Choose an answer for the Decision you just reviewed. The answer is recorded only; execution will not resume yet.'].join('\n'),
      buttons: ['Allow', 'Deny', 'Cancel'], defaultId: 2, cancelId: 2, noLink: true
    });
    return answer.response === 0 ? 'ALLOW' : answer.response === 1 ? 'DENY' : null;
  }, undefined, decisionResume);
  const historyPort = new LocalTaskHistory(database);
  const changePort = new LocalProjectChanges(database);
  const acceptancePort = new LocalTaskAcceptance(database);
  const displaySettingsPort = new LocalDisplaySettings(database);
  const auditExportPort = new LocalAuditExports(database, async review => {
    const parent=applicationWindow;
    const contents=parent && !parent.isDestroyed()?parent.webContents:undefined;
    const expectedUrl=contents && !contents.isDestroyed()?contents.getURL():'';
    let invalidated=false;
    const invalidate=()=>{invalidated=true;};
    const isCurrent=()=>!invalidated && !!parent && !!contents && applicationWindow===parent && !parent.isDestroyed()
      && !contents.isDestroyed() && contents.getURL()===expectedUrl && isTrustedIpcSender(expectedUrl,rendererUrl,true,true);
    const dispose=()=>{contents?.removeListener('did-start-navigation',invalidate);contents?.removeListener('destroyed',invalidate);};
    if(!isCurrent())return {approved:false,isCurrent};
    contents!.on('did-start-navigation',invalidate);
    contents!.once('destroyed',invalidate);
    try {
      const answer=await dialog.showMessageBox(parent!,{type:'question',message:'保存本地活动快照？',
        detail:[`Project: ${review.projectName} (${review.projectId})`,`活动数：${review.activityCount}`,
          '范围：活动、时间、Task／WorkItem／Attempt 及授权关联元数据；未知事件仅保留通用标签。',
          '本地快照附带本次确认记录，不代表完整企业审计导出。',`内容摘要：${review.contentDigest}`].join('\n'),
        buttons:['保存活动快照','取消'],defaultId:1,cancelId:1,noLink:true});
      return {approved:answer.response===0,isCurrent,dispose};
    }catch(error){dispose();throw error;}
  });
  const monitoringStatusPort = new LocalProjectMonitoring(database);
  const teamPort = unavailableTeamPort();
  const codexRegistration = new LocalCodexRegistration(database);
  codexRegistration.invalidateObservation();
  const readVersion = createVersionProbe(
    executable => spawn(executable, ['--version'], { cwd: app.getPath('userData'), env: codexDiscoveryEnvironment(process.env), windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'ignore'] }),
    async child => {
      if (typeof child.pid !== 'number' || child.pid <= 0) throw new Error('Version process unavailable.');
      await terminateProcessTree(child.pid);
    }
  );
  const inspectVersion = async (candidate: string): Promise<string> => {
    if (!isAbsolute(candidate) || extname(candidate).toLowerCase() !== '.exe') throw new Error('Invalid executable.');
    const executable = await realpath(candidate);
    if (extname(executable).toLowerCase() !== '.exe' || !(await stat(executable)).isFile()) throw new Error('Invalid executable.');
    return readVersion(executable);
  };
  const recovery = new CodexAttemptRecovery(localDatabase);
  const executableHash = async (path: string) => {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex');
  };
  const probe = async (selected: string) => {
    const pending = localDatabase.prepare(`SELECT 1 FROM codex_start_receipts r JOIN execution_attempts a USING(attempt_id)
      WHERE r.executable_path=? AND a.state IN ('UNKNOWN','RECONCILING') LIMIT 1`).get(selected);
    const before = pending ? await executableHash(selected) : undefined;
    return createCodexProbe(inspectVersion, (executable, version) =>
      createAppServerDiscoverySupervisor(createReadOnlyCodexLaunch(executable, app.getPath('userData')), version),
    async (executable, version, observe, principalHash) => {
      if (before && await executableHash(executable) === before) {
        await recovery.reconcile({ executable, version, binaryHash: before, principalHash }, observe);
      }
    })(selected);
  };
  const checkCodex = createCodexDiscoveryCheck(async () => {
    if (process.platform !== 'win32') throw new Error('Codex discovery is available on Windows only.');
    if (!applicationWindow) throw new Error('Application window unavailable.');
    const result = await dialog.showOpenDialog(applicationWindow, { properties: ['openFile'], filters: [{ name: 'Executable', extensions: ['exe'] }] });
    const selected = result.canceled ? null : result.filePaths[0] ?? null;
    if (selected === null) return null;
    if (!isAbsolute(selected) || extname(selected).toLowerCase() !== '.exe') throw new Error('Invalid executable.');
    const canonical = await realpath(selected);
    if (extname(canonical).toLowerCase() !== '.exe' || !(await stat(canonical)).isFile()) throw new Error('Invalid executable.');
    return canonical;
  }, probe, async (path, observation) => { codexRegistration.saveObservation(path, observation); });
  const runCodexCheck = (): Promise<CodexCheck> => {
    if (!pendingCodexCheck) {
      const current = checkCodex();
      pendingCodexCheck = current;
      void current.finally(() => { if (pendingCodexCheck === current) pendingCodexCheck = undefined; });
    }
    return pendingCodexCheck;
  };
  const projectPort = new LocalProjectCatalog(database, async () => {
    if (!applicationWindow) throw new Error('Application window unavailable.');
    const result = await dialog.showOpenDialog(applicationWindow, { properties: ['openDirectory'] });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  const queuedCancellation = new QueuedTaskCancellation(localDatabase, async taskId => {
    if (!applicationWindow || applicationWindow.isDestroyed()) return false;
    const task = taskPort.get(taskId);
    if (!task) return false;
    const project = (task.projectName.replace(/[\u202a-\u202e\u2066-\u2069]/g, '').trim() || 'Unnamed Project').slice(0, 80);
    const goal = (task.goal.replace(/[\u202a-\u202e\u2066-\u2069]/g, '').trim() || 'Unnamed goal').slice(0, 200);
    const answer = await dialog.showMessageBox(applicationWindow, {
      type: 'question', message: 'Cancel this queued task?',
      detail: [`Project: ${project}`, `Goal: ${goal}`, `Task: ${taskId}`, 'Cancellation succeeds only while its start has not been claimed.'].join('\n'),
      buttons: ['Cancel queued task', 'Keep task'], defaultId: 1, cancelId: 1, noLink: true
    });
    return answer.response === 0;
  });
  const localReview = new LocalProposalReview(localDatabase);
  const goalDraft = new LocalGoalDraft(localDatabase);
  let protectedVault: WindowsNativeVault | undefined;
  const vault = () => protectedVault ??= loadBundledWindowsNativeVault();
  const goalAuthorization = new ProtectedGoalAuthorization(localDatabase, {
    create: ref => vault().create(ref), read: ref => vault().read(ref), release: value => protectedVault?.release(value)
  }, goalDraft);
  const authorizeDraft = async (draftId: string) => {
    const original = await goalAuthorization.confirm(draftId);
    const row = localDatabase.prepare(`SELECT b.task_id AS taskId,b.attempt_id AS attemptId FROM protected_execution_bindings b
      JOIN tasks t ON t.task_id=b.task_id AND t.state='QUEUED'
      JOIN execution_attempts a ON a.attempt_id=b.attempt_id AND a.state='DISPATCH_PENDING'
      JOIN outbox o ON o.attempt_id=b.attempt_id AND o.state='PENDING' AND o.claim_token IS NULL
      WHERE b.attempt_id=? AND b.proposal_version_id=?`).get(original.attemptId, 'goal-review-' + draftId.slice(5)) as { taskId: string; attemptId: string } | undefined;
    if (!row) throw Error('GOAL_AUTHORIZATION_UNAVAILABLE');
    return row;
  };
  const confirmation = new ImmutableProposalConfirmation(id => id.startsWith('goal-review-') ? goalDraft.read(id) : localReview.read(id), async review => {
    const parent = applicationWindow;
    if (!parent || parent.isDestroyed()) return false;
    const token = randomUUID();
    return presentReview(review, token, () => new BrowserWindow({
      parent, modal: true, show: false, width: 850, height: 700, autoHideMenuBar: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, webviewTag: false }
    }));
  });
  const reviewDraft = async (draftId: string): Promise<boolean> => {
    try {
      if (draftId.startsWith('goal-')) return await goalDraft.review(draftId, review => confirmation.confirm(review.proposalVersionId, review.digest));
      const review = localReview.prepare(draftId);
      return await confirmation.confirm(review.proposalVersionId, review.digest);
    } catch { return false; }
  };
  const promptGate = sharedPromptGate;
  const guardedCancellation = { cancel: async (taskId: string) => {
    try {
      const source = localDatabase.transaction(() => requireLocalTaskAuthority(localDatabase, findLocalWorkspace(localDatabase), taskId, 'unavailable').source_kind)();
      if (source === 'PROTECTED') return goalAuthorization.cancelQueued(taskId);
      return promptGate.run(() => queuedCancellation.cancel(taskId), 'NOT_CANCELLABLE' as const);
    } catch { return 'NOT_CANCELLABLE' as const; }
  } };
  const guardedRunningCancellation = { cancel: (taskId: string) => promptGate.run(() => decisionResume.requestCancellation(taskId, async () => {
    const parent = applicationWindow;
    if (!parent || parent.isDestroyed()) return false;
    const answer = await dialog.showMessageBox(parent, {
      type: 'question', message: '请求停止原任务的运行？',
      detail: `Task: ${taskId}\n只操作已登记的原会话及其自有进程树。停止结果仍需对账，资源不会据此释放。`,
      buttons: ['请求停止运行', '继续运行'], defaultId: 1, cancelId: 1, noLink: true
    });
    return answer.response === 0 && applicationWindow === parent && !parent.isDestroyed();
  }), 'UNAVAILABLE' as const) };
  const guardedDecision = { review: (decisionId: string) => promptGate.run(() => decisionReview.review(decisionId), 'UNAVAILABLE' as const) };
  const guardedReview = (draftId: string) => promptGate.run(() => reviewDraft(draftId), false);
  const routeTrustedIpc = (event: IpcMainInvokeEvent, channel: string, payload: unknown) => {
    if (!isTrustedIpcSender(event.senderFrame?.url ?? '', rendererUrl, event.sender === applicationWindow?.webContents, event.senderFrame === event.sender.mainFrame)) throw new Error('Untrusted IPC sender.');
    return routeIpc({ channel, payload }, onboardingPort, undefined, taskPort, artifactPort, decisionPort, historyPort, changePort, acceptancePort, auditExportPort, monitoringStatusPort, teamPort, projectPort, runCodexCheck, () => codexRegistration.get(), projectId => readLocalProposalContext(localDatabase, projectId), guardedCancellation, guardedReview, input => goalDraft.create(input), guardedDecision, displaySettingsPort, guardedRunningCancellation, authorizeDraft);
  };
  ipcMain.handle('settings:display:get', (event, payload) => routeTrustedIpc(event, 'settings:display:get', payload));
  ipcMain.handle('settings:display:set', (event, payload) => routeTrustedIpc(event, 'settings:display:set', payload));
  ipcMain.handle('onboarding:get', (event, payload) => {
    return routeTrustedIpc(event, 'onboarding:get', payload);
  });
  ipcMain.handle('onboarding:set', (event, payload) => {
    return routeTrustedIpc(event, 'onboarding:set', payload);
  });
  ipcMain.handle('project:list', (event, payload) => routeTrustedIpc(event, 'project:list', payload));
  ipcMain.handle('project:choose', (event, payload) => routeTrustedIpc(event, 'project:choose', payload));
  ipcMain.handle('project:assign-codex', (event, payload) => routeTrustedIpc(event, 'project:assign-codex', payload));
  ipcMain.handle('codex:check', (event, payload) => routeTrustedIpc(event, 'codex:check', payload));
  ipcMain.handle('codex:registration', (event, payload) => routeTrustedIpc(event, 'codex:registration', payload));
  ipcMain.handle('proposal:context', (event, payload) => routeTrustedIpc(event, 'proposal:context', payload));
  ipcMain.handle('proposal:draft', (event, payload) => routeTrustedIpc(event, 'proposal:draft', payload));
  ipcMain.handle('proposal:review', (event, payload) => routeTrustedIpc(event, 'proposal:review', payload));
  ipcMain.handle('proposal:authorize', (event, payload) => routeTrustedIpc(event, 'proposal:authorize', payload));
  ipcMain.handle('task:get', (event, payload) => routeTrustedIpc(event, 'task:get', payload));
  ipcMain.handle('task:list', (event, payload) => routeTrustedIpc(event, 'task:list', payload));
  ipcMain.handle('task:cancel-running', (event, payload) => routeTrustedIpc(event, 'task:cancel-running', payload));
  ipcMain.handle('task:cancel-queued', (event, payload) => routeTrustedIpc(event, 'task:cancel-queued', payload));
  ipcMain.handle('artifact:list', (event, payload) => routeTrustedIpc(event, 'artifact:list', payload));
  ipcMain.handle('artifact:get', (event, payload) => routeTrustedIpc(event, 'artifact:get', payload));
  ipcMain.handle('decision:get', (event, payload) => routeTrustedIpc(event, 'decision:get', payload));
  ipcMain.handle('decision:list', (event, payload) => routeTrustedIpc(event, 'decision:list', payload));
  ipcMain.handle('decision:review', (event, payload) => routeTrustedIpc(event, 'decision:review', payload));
  ipcMain.handle('history:list', (event, payload) => routeTrustedIpc(event, 'history:list', payload));
  ipcMain.handle('project-change:list', (event, payload) => routeTrustedIpc(event, 'project-change:list', payload));
  ipcMain.handle('acceptance:list', (event, payload) => routeTrustedIpc(event, 'acceptance:list', payload));
  ipcMain.handle('audit-export:list', (event, payload) => routeTrustedIpc(event, 'audit-export:list', payload));
  ipcMain.handle('audit-export:create', (event, payload) => routeTrustedIpc(event, 'audit-export:create', payload));
  ipcMain.handle('monitoring:status', (event, payload) => routeTrustedIpc(event, 'monitoring:status', payload));
  ipcMain.handle('team:workspace', (event, payload) => routeTrustedIpc(event, 'team:workspace', payload));
  await createWindow();
}).catch(() => app.quit());

app.on('before-quit', (event) => {
  if (pendingCodexCheck) {
    event.preventDefault();
    void pendingCodexCheck.finally(() => app.quit());
    return;
  }
  database?.close();
});

app.on('web-contents-created', (_event, contents) => contents.setWindowOpenHandler(() => ({ action: 'deny' })));
app.on('browser-window-created', (_event, window) => window.webContents.on('will-navigate', (event, target) => { if (!isAllowedNavigation(target, rendererUrl)) event.preventDefault(); }));
