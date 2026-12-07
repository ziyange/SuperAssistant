/* eslint-disable no-unused-vars -- projection is a type-only interface parameter. */
export const IPC_CHANNELS = ['settings:display:get', 'settings:display:set', 'onboarding:get', 'onboarding:set', 'project:list', 'project:choose', 'project:assign-codex', 'codex:check', 'codex:registration', 'proposal:context', 'proposal:draft', 'proposal:review', 'proposal:authorize', 'proposal:classify', 'proposal:preflight', 'task:get', 'task:list', 'task:cancel-queued', 'task:cancel-running', 'artifact:get', 'artifact:list', 'decision:get', 'decision:list', 'decision:review', 'history:list', 'project-change:list', 'acceptance:list', 'audit-export:create', 'audit-export:list', 'monitoring:status', 'team:workspace'] as const;

export type IpcChannel = (typeof IPC_CHANNELS)[number];

export type OnboardingProjection = Readonly<{ completed: boolean }>;
export type ProposalContextProjection = Readonly<{ status: 'PROJECT_UNAVAILABLE' | 'CODEX_REQUIRED' | 'FUNCTION_REQUIRED' | 'LIVE_VERIFICATION_REQUIRED' }>;
export type ReadProposalContext = (projectId: string) => Promise<IpcResponse>;
export type GoalDraftInput = Readonly<{ projectId: string; objective: string; criterion: string }>;
export type CodexCheckProjection = Readonly<{ state: 'CANCELLED' | 'UNAVAILABLE' }> | Readonly<{ state: 'CHECKED'; connection: 'CONNECTED' | 'AUTH_REQUIRED' | 'VERSION_UNSUPPORTED' | 'UNAVAILABLE'; availability: 'AVAILABLE' | 'PAUSED' | 'UNAVAILABLE'; version: string; observedAt: string }>;
export type RegisteredFunctionProjection = Readonly<{ name: string; version: string }>;
export type CodexRegistrationProjection = Readonly<{ state: 'NOT_REGISTERED' | 'UNAVAILABLE' }> | Readonly<{ state: 'RECHECK_REQUIRED'; version: string; functions: readonly RegisteredFunctionProjection[] }>;
export type ProjectRendererProjection = Readonly<{ id: string; name: string; status: 'INITIALIZING' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED' | 'ERROR'; repository: string | null; branch: string | null; provenance: 'DISCOVERED' | 'USER'; codexAssigned?: boolean; hasDefaultAgent?: boolean }>;
export type TaskRendererProjection = Readonly<{ activitiesLoaded?: boolean; protectedMetadataOnly?: true; recordedAttemptState?: string; taskId: string; goal: string; projectName: string; agentName: string; updatedAt: string; state: string; activity: readonly string[] }>;
export type TaskPageMetadata = Readonly<{ total: number; nextTaskId?: string; decisionTaskIds?: readonly string[] }>;
export type QueuedCancellationStatus = 'CANCELLED' | 'DISMISSED' | 'NOT_CANCELLABLE';
export type RunningCancellationStatus = 'DISMISSED' | 'UNAVAILABLE' | 'RECONCILING';
export type ArtifactRendererProjection = Readonly<{ logicalName: string; mimeType: string; checksum: string; state: 'AVAILABLE' | 'QUARANTINED' | 'DOWNLOAD_ONLY' }>;
export type ArtifactMetadataProjection = Readonly<{ artifactVersionId: string; workItemId: string; attemptId: string; logicalName: string; mimeType: string; byteSize: number; checksum: string; createdAt: string; state: 'METADATA_ONLY' }>;
export type ArtifactListProjection = Readonly<{ items: readonly ArtifactMetadataProjection[]; truncated: boolean }>;
export const DECISION_CHANGED_EVENT = 'decision:changed';
export type DecisionRendererProjection = Readonly<{ resumeDelivery?: 'QUEUED' | 'DELIVERING' | 'DELIVERED' | 'RECONCILING'; decisionId: string; taskId: string; question: string; level: 'L3' | 'L4'; status: 'OPEN' | 'RESOLVED' }>;
export type HistoryRendererProjection = Readonly<{ truncated?: boolean; activity: readonly Readonly<{ activityId: string; attemptId: string; sequence: number; eventType: string; occurredAt: string }>[]; human: readonly Readonly<{ historyId: string; decisionId?: string; actorId: string; action: string; occurredAt: string }>[] }>;
export type ProjectChangeRendererProjection = Readonly<{ changeId: string; taskId: string; workItemId: string; attemptId: string; resourceKey: string; baselineRevision: string; resultRevision: string; status: string; originalChangeId?: string; createdAt: string }>;
export type AcceptanceRendererProjection = Readonly<{ evidenceId: string; workItemId: string; attemptId: string; artifactVersionId: string; evaluatorId: string; outcome: 'ACCEPTED' | 'REJECTED'; createdAt: string }>;
export type AcceptanceListProjection = Readonly<{ items: readonly AcceptanceRendererProjection[]; truncated: boolean }>;
export type AuditSnapshotSummary = Readonly<{ exportId: string; generatedAt: string; recordCount: number; activityCount: number; checksum: string; coverage: 'ACTIVITY_ONLY'; format: 'LEGACY_ACTIVITY' | 'LOCAL_ACTIVITY_V1' }>;
export type AuditSnapshotCreation = Readonly<{ status: 'SAVED' | 'EXISTING' | 'DISMISSED' | 'STALE' | 'BUSY' | 'EMPTY' | 'LIMIT_EXCEEDED' | 'UNAVAILABLE'; snapshot?: AuditSnapshotSummary }>;
export type AuditExportRendererProjection = Readonly<{ manifest: Readonly<{ generatedAt: string; recordCount: number; checksum: string }>; records: readonly Record<string, unknown>[] }>;
export type MonitoringStatusRendererProjection = Readonly<{ rawEventCount: number; aggregateCount: number; blockedFollowUpCount: number; collector: 'IDLE' | 'BACKPRESSURE' | 'UNAVAILABLE' }>;
export type TeamRendererProjection = Readonly<{ state: 'READY' | 'DENIED' | 'EXPIRED' | 'DEGRADED'; workspace?: Readonly<{ workspaceId: string; name: string }>; members: readonly Readonly<{ subject: string; role: string }>[]; approvals: readonly Readonly<{ proposalDigest: string; state: string }>[] }>;

export type DisplaySettingChange = Readonly<{ revision: number; previousRevision: number; beforeTimeZone: string; timeZone: string; actor: 'local-owner'; changedAt: string }>;
export type DisplaySettingsProjection = Readonly<{ timeZone: string; revision: number; source: 'DEFAULT' | 'SAVED'; availableTimeZones: readonly string[]; history: readonly DisplaySettingChange[]; truncated: boolean }>;
export type DisplaySettingsInput = Readonly<{ timeZone: string; expectedRevision: number }>;
export type DisplaySettingsResult = Readonly<{ status: 'SAVED' | 'UNCHANGED' | 'CONFLICT'; settings: DisplaySettingsProjection }>;
export type IpcRequest =
  | Readonly<{ channel: 'settings:display:get'; payload: Record<string, never> }>
  | Readonly<{ channel: 'settings:display:set'; payload: DisplaySettingsInput }>
  | Readonly<{ channel: 'onboarding:get'; payload: Record<string, never> }>
  | Readonly<{ channel: 'onboarding:set'; payload: OnboardingProjection }>
  | Readonly<{ channel: 'project:list'; payload: Record<string, never> }>
  | Readonly<{ channel: 'project:choose'; payload: Record<string, never> }>
  | Readonly<{ channel: 'project:assign-codex'; payload: Readonly<{ projectId: string }> }>
  | Readonly<{ channel: 'codex:check'; payload: Record<string, never> }>
  | Readonly<{ channel: 'codex:registration'; payload: Record<string, never> }>
  | Readonly<{ channel: 'proposal:context'; payload: Readonly<{ projectId: string }> }>
  | Readonly<{ channel: 'proposal:draft'; payload: GoalDraftInput }>
  | Readonly<{ channel: 'proposal:review'; payload: Readonly<{ draftId: string }> }>
  | Readonly<{ channel: 'proposal:authorize'; payload: Readonly<{ draftId: string }> }>
  | Readonly<{ channel: 'proposal:classify'; payload: Readonly<{ actions: readonly string[] }> }>
  | Readonly<{ channel: 'proposal:preflight'; payload: Readonly<{ approved: Record<string, unknown>; current: Record<string, unknown> }> }>
  | Readonly<{ channel: 'task:get'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'task:list'; payload: Readonly<{ afterTaskId?: string }> }>
  | Readonly<{ channel: 'task:cancel-queued'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'task:cancel-running'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'artifact:list'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'artifact:get'; payload: Readonly<{ artifactVersionId: string; authorizationGrantId: string; checksum: string }> }>
  | Readonly<{ channel: 'decision:get'; payload: Readonly<{ decisionId: string }> }>
  | Readonly<{ channel: 'decision:list'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'decision:review'; payload: Readonly<{ decisionId: string }> }>
  | Readonly<{ channel: 'history:list'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'project-change:list'; payload: Readonly<{ projectId: string }> }>
  | Readonly<{ channel: 'acceptance:list'; payload: Readonly<{ taskId: string }> }>
  | Readonly<{ channel: 'audit-export:list'; payload: Readonly<{ projectId: string }> }>
  | Readonly<{ channel: 'audit-export:create'; payload: Readonly<{ projectId: string }> }>
  | Readonly<{ channel: 'monitoring:status'; payload: Readonly<{ projectId: string }> }>
  | Readonly<{ channel: 'team:workspace'; payload: Readonly<{ workspaceId: string }> }>;

export type IpcResponse =
  | Readonly<{ displaySettings: DisplaySettingsProjection }>
  | Readonly<{ displaySettingsResult: DisplaySettingsResult }>
  | Readonly<{ onboarding: OnboardingProjection; classification?: 'READ_ONLY' | 'SIDE_EFFECTING'; preflight?: 'READY' | 'STALE' }>
  | Readonly<{ projects: readonly ProjectRendererProjection[]; status?: 'REGISTERED' | 'CANCELLED' | 'ASSIGNED' | 'ERROR' }>
  | Readonly<{ codex: CodexCheckProjection }>
  | Readonly<{ codexRegistration: CodexRegistrationProjection }>
  | Readonly<{ proposalContext: ProposalContextProjection }>
  | Readonly<{ proposalDraft: { status: 'CREATED'; draftId: string } | { status: 'UNAVAILABLE' } }>
  | Readonly<{ proposalReview: 'REVIEWED_ONLY' | 'UNAVAILABLE' }>
  | Readonly<{ proposalAuthorization: { status: 'QUEUED'; taskId: string; attemptId: string } | { status: 'UNAVAILABLE' } }>
  | Readonly<{ task: TaskRendererProjection }>
  | Readonly<{ tasks: readonly TaskRendererProjection[]; taskPage?: TaskPageMetadata }>
  | Readonly<{ queuedCancellation: QueuedCancellationStatus }>
  | Readonly<{ runningCancellation: RunningCancellationStatus }>
  | Readonly<{ artifact: ArtifactRendererProjection }>
  | Readonly<{ artifacts: ArtifactListProjection }>
  | Readonly<{ decision: DecisionRendererProjection }>
  | Readonly<{ decisions: readonly DecisionRendererProjection[] }>
  | Readonly<{ decisionReview: 'RECORDED' | 'DISMISSED' | 'UNAVAILABLE' }>
  | Readonly<{ history: HistoryRendererProjection }>
  | Readonly<{ changes: readonly ProjectChangeRendererProjection[]; truncated?: boolean }>
  | Readonly<{ acceptance: readonly AcceptanceRendererProjection[]; acceptanceTruncated?: boolean }>
  | Readonly<{ auditExport: AuditExportRendererProjection }>
  | Readonly<{ auditExports: Readonly<{ items: readonly AuditSnapshotSummary[]; truncated: boolean }> }>
  | Readonly<{ auditExportCreation: AuditSnapshotCreation }>
  | Readonly<{ monitoring: MonitoringStatusRendererProjection }>
  | Readonly<{ team: TeamRendererProjection }>;

export interface SuperAssistantDesktopApi {
  onDecisionChanged?(listener: (decisionId: string) => void): () => void;
  getDisplaySettings?(): Promise<IpcResponse>;
  setDisplaySettings?(input: DisplaySettingsInput): Promise<IpcResponse>;
  getOnboarding(): Promise<IpcResponse>;
  setOnboarding(projection: OnboardingProjection): Promise<IpcResponse>;
  listProjects?(): Promise<IpcResponse>;
  chooseProject?(): Promise<IpcResponse>;
  assignProjectCodex?(projectId: string): Promise<IpcResponse>;
  checkCodex?(): Promise<IpcResponse>;
  getCodexRegistration?(): Promise<IpcResponse>;
  getProposalContext?: ReadProposalContext;
  createProposalDraft?(input: GoalDraftInput): Promise<IpcResponse>;
  reviewProposal?(draftId: string): Promise<IpcResponse>;
  authorizeProposal?(draftId: string): Promise<IpcResponse>;
  getTask(taskId: string): Promise<IpcResponse>;
  listTasks(afterTaskId?: string): Promise<IpcResponse>;
  cancelRunningTask?(taskId: string): Promise<IpcResponse>;
  cancelQueuedTask?(taskId: string): Promise<IpcResponse>;
  listArtifacts?(input: Readonly<{ taskId: string }>): Promise<IpcResponse>;
  getArtifact(input: Readonly<{ artifactVersionId: string; authorizationGrantId: string; checksum: string }>): Promise<IpcResponse>;
  getDecision(decisionId: string): Promise<IpcResponse>;
  listDecisions(taskId: string): Promise<IpcResponse>;
  reviewDecision?(decisionId: string): Promise<IpcResponse>;
  listHistory?(input: Readonly<{ taskId: string }>): Promise<IpcResponse>;
  listProjectChanges?(input: Readonly<{ projectId: string }>): Promise<IpcResponse>;
  listAcceptance?(taskId: string): Promise<IpcResponse>;
  listAuditExports?(input: Readonly<{ projectId: string }>): Promise<IpcResponse>;
  createAuditExport?(input: Readonly<{ projectId: string }>): Promise<IpcResponse>;
  getMonitoringStatus?(projectId: string): Promise<IpcResponse>;
  getTeamWorkspace?(workspaceId: string): Promise<IpcResponse>;
}

declare global {
  interface Window {
    superAssistant?: Readonly<SuperAssistantDesktopApi>;
  }
}
