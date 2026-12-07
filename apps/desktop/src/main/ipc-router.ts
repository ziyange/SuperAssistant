import type { LocalDisplaySettings } from './display-settings-ipc.js';
/* eslint-disable no-unused-vars -- type-only port parameter names are part of the public contract. */
import type { CodexRegistrationProjection, GoalDraftInput, IpcRequest, IpcResponse, OnboardingProjection, ProposalContextProjection } from '../shared/ipc-contract.js';
import { validateRequest } from './ipc-schemas.js';
import { projectArtifactForRenderer, type ArtifactReadPort } from './artifact-ipc.js';
import { listDecisionsForRenderer, projectDecisionForRenderer, type DecisionReadPort } from './decision-ipc.js';
import type { NativeDecisionResolution } from './native-decision-resolution.js';
import { type LocalTaskHistory, type LocalProjectChanges } from './history-ipc.js';
import { projectAcceptanceForRenderer, type AcceptanceReadPort } from './acceptance-ipc.js';
import { type LocalAuditExports } from './audit-export-ipc.js';
import type { ProposalIpcPort } from './proposal-ipc.js';
import { listTasksForRenderer, projectTaskForRenderer, type TaskReadPort } from './task-ipc.js';
import { projectMonitoringStatusForRenderer, type MonitoringStatusReadPort } from './monitoring-status-ipc.js';
import { projectTeamWorkspace, type TeamWorkspacePort } from './team-ipc.js';
import type { LocalProjectCatalog } from './project-ipc.js';
import type { CodexCheck } from './codex-discovery-ipc.js';
import type { QueuedTaskCancellation } from './queued-task-cancellation.js';
import { builtinCodexFunctionDisplay } from './local-codex-function.js';

export interface OnboardingPort {
  get(): Promise<OnboardingProjection>;
  set(projection: OnboardingProjection): Promise<OnboardingProjection>;
}

export async function routeIpc(request: unknown, onboarding: OnboardingPort, proposal?: ProposalIpcPort, task?: TaskReadPort, artifact?: ArtifactReadPort, decision?: DecisionReadPort, history?: Pick<LocalTaskHistory, 'read'>, changes?: Pick<LocalProjectChanges, 'read'>, acceptance?: AcceptanceReadPort, auditExport?: Pick<LocalAuditExports, 'list' | 'create'>, monitoring?: MonitoringStatusReadPort, team?: TeamWorkspacePort, projects?: Pick<LocalProjectCatalog, 'list' | 'choose'> & Partial<Pick<LocalProjectCatalog, 'assignCodex'>>, codex?: () => Promise<CodexCheck>, codexRegistration?: () => CodexRegistrationProjection, proposalContext?: (projectId: string) => ProposalContextProjection, queuedCancellation?: Pick<QueuedTaskCancellation, 'cancel'>, reviewProposal?: (draftId: string) => Promise<boolean>, createDraft?: (input: GoalDraftInput) => string | Promise<string>, reviewDecision?: Pick<NativeDecisionResolution, 'review'>, displaySettings?: Pick<LocalDisplaySettings, 'get' | 'set'>, runningCancellation?: { cancel(taskId: string): Promise<import('../shared/ipc-contract.js').RunningCancellationStatus> }, authorizeProposal?: (draftId: string) => Promise<{ taskId: string; attemptId: string }>): Promise<IpcResponse> {
  const valid: IpcRequest = validateRequest(request);
  if (valid.channel === 'settings:display:get' || valid.channel === 'settings:display:set') {
    if (!displaySettings) throw Error('DISPLAY_SETTINGS_UNAVAILABLE');
    return valid.channel === 'settings:display:get' ? { displaySettings: displaySettings.get() } : { displaySettingsResult: displaySettings.set(valid.payload) };
  }
  if (valid.channel === 'onboarding:get') return { onboarding: await onboarding.get() };
  if (valid.channel === 'onboarding:set') return { onboarding: await onboarding.set(valid.payload) };
  if (valid.channel === 'project:list') {
    try { return projects ? { projects: projects.list() } : { projects: [], status: 'ERROR' }; }
    catch { return { projects: [], status: 'ERROR' }; }
  }
  if (valid.channel === 'project:choose') return projects ? await projects.choose() : { projects: [], status: 'ERROR' };
  if (valid.channel === 'project:assign-codex') {
    try { return projects?.assignCodex ? await projects.assignCodex(valid.payload.projectId) : { projects: [], status: 'ERROR' }; }
    catch { return { projects: [], status: 'ERROR' }; }
  }
  if (valid.channel === 'codex:check') return { codex: codex ? await codex() : { state: 'UNAVAILABLE' } };
  if (valid.channel === 'codex:registration') {
    try {
      const saved = codexRegistration?.();
      if (saved?.state === 'NOT_REGISTERED') return { codexRegistration: { state: 'NOT_REGISTERED' } };
      if (saved?.state === 'RECHECK_REQUIRED' && saved.version.length <= 64 && /^\d+\.\d+\.\d+$/.test(saved.version)
        && Array.isArray(saved.functions) && (saved.functions.length === 0 || (saved.functions.length === 1
          && saved.functions[0]?.name === builtinCodexFunctionDisplay.name && saved.functions[0].version === builtinCodexFunctionDisplay.version))) {
        return { codexRegistration: { state: 'RECHECK_REQUIRED', version: saved.version,
          functions: saved.functions.map(() => ({ ...builtinCodexFunctionDisplay })) } };
      }
    } catch { /* return a safe unavailable projection */ }
    return { codexRegistration: { state: 'UNAVAILABLE' } };
  }
  if (valid.channel === 'task:get') {
    if (!task) throw new Error('Task IPC port is unavailable.');
    return { task: projectTaskForRenderer(task, valid.payload) };
  }
  if (valid.channel === 'task:list') {
    if (!task) throw new Error('Task IPC port is unavailable.');
    if (task.page) {
      const { tasks, ...taskPage } = task.page(valid.payload.afterTaskId);
      return { tasks, taskPage };
    }
    if (valid.payload.afterTaskId !== undefined) throw new Error('TASK_LIST_UNAVAILABLE');
    return { tasks: listTasksForRenderer(task) };
  }
  if (valid.channel === 'task:cancel-running') {
    return { runningCancellation: await runningCancellation?.cancel(valid.payload.taskId) ?? 'UNAVAILABLE' };
  }
  if (valid.channel === 'task:cancel-queued') {
    return { queuedCancellation: await queuedCancellation?.cancel(valid.payload.taskId) ?? 'NOT_CANCELLABLE' };
  }
  if (valid.channel === 'artifact:list') {
    if (!artifact?.listMetadata) throw new Error('Artifact metadata IPC port is unavailable.');
    return { artifacts: artifact.listMetadata(valid.payload.taskId) };
  }
  if (valid.channel === 'artifact:get') {
    if (!artifact) throw new Error('Artifact IPC port is unavailable.');
    return { artifact: projectArtifactForRenderer(artifact, valid.payload) };
  }
  if (valid.channel === 'decision:get') {
    if (!decision) throw new Error('Decision IPC port is unavailable.');
    return { decision: projectDecisionForRenderer(decision, valid.payload) };
  }
  if (valid.channel === 'decision:list') {
    if (!decision) throw new Error('Decision IPC port is unavailable.');
    return { decisions: listDecisionsForRenderer(decision, valid.payload) };
  }
  if (valid.channel === 'decision:review') {
    if (!reviewDecision) return { decisionReview: 'UNAVAILABLE' };
    return { decisionReview: await reviewDecision.review(valid.payload.decisionId) };
  }
  if (valid.channel === 'history:list') {
    if (!history) throw new Error('History IPC port is unavailable.');
    return { history: history.read(valid.payload.taskId) };
  }
  if (valid.channel === 'project-change:list') {
    if (!changes) throw new Error('Project Change IPC port is unavailable.');
    return changes.read(valid.payload.projectId);
  }
  if (valid.channel === 'acceptance:list') {
    if (!acceptance) throw new Error('Acceptance IPC port is unavailable.');
    const result = projectAcceptanceForRenderer(acceptance, valid.payload);
    return { acceptance: result.items, ...(result.truncated ? { acceptanceTruncated: true } : {}) };
  }
  if (valid.channel === 'audit-export:list') {
    if (!auditExport) throw new Error('Audit snapshot port is unavailable.');
    return { auditExports: auditExport.list(valid.payload.projectId) };
  }
  if (valid.channel === 'audit-export:create') {
    if (!auditExport) throw new Error('Audit export IPC port is unavailable.');
    return { auditExportCreation: await auditExport.create(valid.payload.projectId) };
  }
  if (valid.channel === 'monitoring:status') {
    if (!monitoring) throw new Error('Monitoring status IPC port is unavailable.');
    return { monitoring: projectMonitoringStatusForRenderer(monitoring, valid.payload) };
  }
  if (valid.channel === 'team:workspace') return { team: await projectTeamWorkspace(team ?? { async workspace() { return { state: 'DEGRADED', members: [], approvals: [] }; } }, valid.payload.workspaceId) };
  if (valid.channel === 'proposal:context') {
    const status = proposalContext?.(valid.payload.projectId).status;
    if (status === 'CODEX_REQUIRED' || status === 'FUNCTION_REQUIRED' || status === 'LIVE_VERIFICATION_REQUIRED') return { proposalContext: { status } };
    return { proposalContext: { status: 'PROJECT_UNAVAILABLE' } };
  }
  if (valid.channel === 'proposal:draft') {
    try {
      const draftId = await createDraft?.(valid.payload);
      if (typeof draftId === 'string' && /^[a-z0-9_-]{1,128}$/i.test(draftId)) return { proposalDraft: { status: 'CREATED', draftId } };
    } catch { /* return only a sanitized unavailable result */ }
    return { proposalDraft: { status: 'UNAVAILABLE' } };
  }
  if (valid.channel === 'proposal:review') {
    try { return { proposalReview: await reviewProposal?.(valid.payload.draftId) === true ? 'REVIEWED_ONLY' : 'UNAVAILABLE' }; }
    catch { return { proposalReview: 'UNAVAILABLE' }; }
  }
  if (valid.channel === 'proposal:authorize') {
    try {
      const original = await authorizeProposal?.(valid.payload.draftId);
      if (original && [original.taskId, original.attemptId].every(id => typeof id === 'string' && /^[a-z0-9_-]{1,128}$/i.test(id)))
        return { proposalAuthorization: { status: 'QUEUED', taskId: original.taskId, attemptId: original.attemptId } };
    } catch { /* No private authority or payload details cross IPC. */ }
    return { proposalAuthorization: { status: 'UNAVAILABLE' } };
  }
  if (!proposal) throw new Error('Proposal IPC port is unavailable.');
  const onboardingProjection = await onboarding.get();
  if (valid.channel === 'proposal:classify') return { onboarding: onboardingProjection, classification: proposal.classify(valid.payload.actions as Parameters<ProposalIpcPort['classify']>[0]).kind };
  return { onboarding: onboardingProjection, preflight: proposal.preflight(valid.payload.approved as unknown as Parameters<ProposalIpcPort['preflight']>[0], valid.payload.current as unknown as Parameters<ProposalIpcPort['preflight']>[1]).status };
}
