import { contextBridge, ipcRenderer } from 'electron';
import type { OnboardingProjection, SuperAssistantDesktopApi } from '../shared/ipc-contract.js';
import { DECISION_CHANGED_EVENT } from '../shared/ipc-contract.js';
import { teamApi } from './team-api.js';

const api: SuperAssistantDesktopApi = {
  onDecisionChanged: listener => {
    if (typeof listener !== 'function') throw Error('INVALID_LISTENER');
    const changed = (_event: unknown, id: unknown) => {
      if (typeof id === 'string' && /^[a-z0-9_-]{1,128}$/i.test(id)) listener(id);
    };
    ipcRenderer.on(DECISION_CHANGED_EVENT, changed);
    return () => { ipcRenderer.removeListener(DECISION_CHANGED_EVENT, changed); };
  },
  getDisplaySettings: () => ipcRenderer.invoke('settings:display:get', {}),
  setDisplaySettings: input => ipcRenderer.invoke('settings:display:set', input),
  getOnboarding: () => ipcRenderer.invoke('onboarding:get', {}),
  setOnboarding: (projection: OnboardingProjection) => ipcRenderer.invoke('onboarding:set', projection),
  listProjects: () => ipcRenderer.invoke('project:list', {}),
  chooseProject: () => ipcRenderer.invoke('project:choose', {}),
  assignProjectCodex: (projectId) => ipcRenderer.invoke('project:assign-codex', { projectId }),
  checkCodex: () => ipcRenderer.invoke('codex:check', {}),
  getCodexRegistration: () => ipcRenderer.invoke('codex:registration', {}),
  getProposalContext: projectId => ipcRenderer.invoke('proposal:context', { projectId }),
  createProposalDraft: input => ipcRenderer.invoke('proposal:draft', input),
  reviewProposal: draftId => ipcRenderer.invoke('proposal:review', { draftId }),
  authorizeProposal: draftId => ipcRenderer.invoke('proposal:authorize', { draftId }),
  getTask: (taskId) => ipcRenderer.invoke('task:get', { taskId }),
  listTasks: (afterTaskId) => ipcRenderer.invoke('task:list', afterTaskId === undefined ? {} : { afterTaskId }),
  cancelQueuedTask: (taskId) => ipcRenderer.invoke('task:cancel-queued', { taskId }),
  cancelRunningTask: (taskId) => ipcRenderer.invoke('task:cancel-running', { taskId }),
  listArtifacts: input => ipcRenderer.invoke('artifact:list', input),
  getArtifact: (input) => ipcRenderer.invoke('artifact:get', input)
  ,getDecision: (decisionId) => ipcRenderer.invoke('decision:get', { decisionId })
  ,listDecisions: (taskId) => ipcRenderer.invoke('decision:list', { taskId })
  ,reviewDecision: (decisionId) => ipcRenderer.invoke('decision:review', { decisionId })
  ,listHistory: (input) => ipcRenderer.invoke('history:list', input)
  ,listProjectChanges: (input) => ipcRenderer.invoke('project-change:list', input)
  ,listAcceptance: (taskId) => ipcRenderer.invoke('acceptance:list', { taskId })
  ,listAuditExports: input => ipcRenderer.invoke('audit-export:list', input)
  ,createAuditExport: (input) => ipcRenderer.invoke('audit-export:create', input)
  ,getMonitoringStatus: (projectId) => ipcRenderer.invoke('monitoring:status', { projectId })
  ,getTeamWorkspace: teamApi.getWorkspace
};

contextBridge.exposeInMainWorld('superAssistant', Object.freeze(api));
