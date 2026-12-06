## TASK-884 保存与投递分别呈现

原生审阅可显示当前受绑定请求的完整问题及两项描述，renderer不接收私有请求正文。保存后的Decision额外显示排队、投递中、已回传或待对账；已回传仍等待经验证进度，不称执行恢复成功。主进程通知仅携带Decision ID，页面重读权威记录；无连接、断线和重启不自动重发，不新增执行权限按钮。

# Super Assistant UX contract

### TASK-883 Decision 双入口与同步

首页及Task Detail使用同一原生审阅入口，只传Decision ID；跨导航共享待处理锁。收到RECORDED后按原ID重新读取主进程记录，必须匹配原Task、question及level且为RESOLVED，才同步两个投影；不重置已加载任务页。记录成功而同步失败时明确提示并提供只读刷新，不再提交答案。取消或不可用可由用户显式再审阅，迟到／错配记录不覆盖当前对象。答案记录不表示执行恢复或Lease释放；现有Protected身份拒绝和原生完整审阅保持。集中UI/UX样式阶段尚未开始。

TASK-866 在 Task 卡片提供“加载最近历史”，按需读取正式主进程数据。Activity 与人工历史分开显示，未加载、加载中、空记录和错误重试分别呈现；每流最多 100 条，截断时明确提示，完整分页／审计导出不由本视图替代。离开页面后到达的旧响应不得覆盖新 Task，读取不触发执行或恢复。
# TASK-819 local Decision review

An OPEN local Decision can be reviewed in a native main-process dialog. The renderer requests review by identifier but cannot supply the answer or identity. A recorded answer is queued on the original Attempt and is not shown as resumed; dispatch remains disabled pending structured request binding and a per-action enforcement boundary.

### TASK-798 review-only goal entry

An active local Project can be selected and a bounded goal and acceptance
criterion entered for native review. The main process derives the fixed
file-write-only proposed scope, five-minute execution budget and fifteen-minute
review eligibility. It warns against credentials. This entry point keeps text
in bounded main-process memory, not SQLite; it is discarded after review or
eventual expiry and is lost on restart. Expiry is not a memory-zeroing
guarantee and does not close an already open window. A successful acknowledgement
says REVIEWED_ONLY and does not authorize, start or complete any execution.
Executable identity, permission enforcement and durable authorization remain
future requirements.

The currently selected executable is also checked for review-time byte and
metadata consistency through a bounded asynchronous worker. If it changes or
cannot be read, the review is unavailable. This check is not an assertion that
the executable is trusted or that a future process will run those bytes.
Review-only goal baseline queries run in bounded workers using the existing
Git policy. A timeout is fail-closed, but worker termination does not prove
that an obstructed Git subprocess has exited; packaged Electron behavior
remains to be verified.

The interface hides adapter, protocol, state-machine, and event complexity while keeping every material plan, authorization, decision, failure, and result inspectable. The user supplies goals and key decisions; the product explains who will act, where, with what authority, what changed, and why work is waiting.

## Navigation and persistent assistant

H1 top-level navigation is fixed:

- Super Assistant
- Agent Center
- Task Center
- Project Center
- Settings

Super Assistant is the default home and remains available as a global panel from detail/settings pages. The panel receives only the current product object context—Agent, Project, Task, Decision—not raw renderer state or Codex Thread/Turn identifiers.

## First-run experience

TASK-750 integration contract: Agent Center includes a Check Codex button.
It opens a native executable-selection dialog and reports the sanitized last
check, including busy, cancelled, unavailable, authentication-required and
unsupported-version states. It does not claim a live connection after the
discovery process exits, expose executable paths, or enable task execution.
The selected program is explicitly trusted by the user for that check.

Before TASK-750, TASK-736 interim integration behavior was: Add Project opens Project Center;
Connect Codex opens Agent Center with an explicit unavailable status until
real discovery is wired. Start Task remains visible but disabled with a reason
until the execution workflow exists. None of these actions marks onboarding
complete. This temporary honesty does not meet the H1 acceptance gate.

The PHASE-001 shell offers three bounded actions: connect Codex, add a Project,
or start a Task. These controls are onboarding guidance until the corresponding
Project and Codex capabilities arrive in later approved Task Packs. H1 fully
supports adding a local Git Project, connecting the local Codex runtime, and
starting a development Task. Agent templates—including any create-with-
assistance route—are absent until their H2 contract and code exist; unavailable
controls are not interactive promises.

Connection onboarding shows detected Runtime version, compatibility, authentication state, Project path, repository identity, default branch, and a test result. Credential fields write directly through the secure broker; existing secrets are displayed only as present/absent labels.

## Super Assistant home

The default page contains:

1. A goal input with 3–5 examples grounded in installed capabilities.
2. At most three key summaries, initially running Tasks, waiting Decisions, and abnormal Tasks/Projects.
3. A waiting-Decisions region that takes no space when empty.

Conversation responses may embed Agent cards, Project cards, Task boards, Decision cards, tables, metrics, or charts. Each embedded object links to its canonical detail view and displays the same authoritative status.

### H1 Proposal preparation during integration

The home screen keeps the existing proposal region, replacing its placeholder
with a labeled selector for registered active Projects and a prerequisite
message below it. The selection is local to the screen and never auto-selects
another Project. Empty lists point to Project Center. A stale in-flight
response cannot update a newly selected Project.

| Component | Binding | Input | Response | Feedback |
|---|---|---|---|---|
| Proposal preparation | `getProposalContext` → `proposal:context` | Selected Project ID | Prerequisite state only | Loading; Project unavailable; assign registered Codex; active Function missing; live verification required |

The check accepts no goal text and cannot create a draft or start execution.
Confirm remains disabled without an action until the separate immutable
review and current-authority flow is connected.

TASK-794 adds a main-process review-only path for an already persisted local
draft. It opens a sandboxed, script-disabled, scrollable desktop window and
rechecks the full immutable review after it closes. Its result is only
`REVIEWED_ONLY`, never an AuthorizationGrant or execution approval. The home
screen does not yet create drafts or expose this path; trusted Function
discovery, authorization and execution integration remain incomplete. Native
window behavior still requires the deferred Electron sandbox verification.

## ProposalVersion and authorization

Any side-effecting route presents an immutable ProposalVersion, labeled “Execution Proposal” in the UI, before execution. The review surface shows:

- goal and acceptance criteria;
- Projects, Agents, Functions, and pinned versions;
- WorkItems, dependencies, parallel branches, and verifier relationships;
- files/resources expected to be read or written;
- commands, process, network, credential, external-write, and Git permissions;
- budgets, deadline, worktree strategy, and evidence to retain;
- actions covered now and triggers requiring a new confirmation;
- risk level and a plain-language explanation.

Confirm submits an idempotency key. Double-click, refresh, or retry cannot create a second AuthorizationGrant or ExecutionAttempt. A stale preflight never silently updates the approved plan; the UI compares the invalidated and successor ProposalVersions and asks again.

Read-only questions skip ProposalVersion creation while clearly indicating that no side effect occurred.

## Agent UX

On restart, Agent Center may display a saved Codex version with an
UNAVAILABLE state and a recheck-required notice. The existing Check Codex
button performs the native picker and read-only probe; cached registration
never silently reconnects or enables execution. Loading, cancellation and
error states retain the existing interaction design.

Agent cards show name, role, Availability as primary state, WorkItem count, Project count, and recent Activity. Connection warnings override the ordinary Availability presentation. Illegal combinations such as Disabled plus Available never render.

Agent Detail contains overview, Functions, supporting Capabilities, Projects, Tasks/WorkItems, and settings. Skill/MCP/Tool/Plugin/API details are collapsed by default. Function eligibility is Project- and version-specific. Product copy never exposes App Server Thread or Turn.

## Project UX

The existing Project card consumes the Project catalog's sanitized repository
basename and evidenced origin default branch. Unknown metadata retains the
existing unavailable labels; no remote URL, credential, or local path is shown.
Folder-picker loading, cancel, success, and error interactions stay unchanged.

When a local Codex registration exists, each active unassigned Project card
offers an explicit “Assign Codex” action. A successful assignment shows
“Codex configured; recheck required” rather than an available/executable
claim. The action disables while the catalog is busy; errors are generic.
An existing different default Agent is shown as configured and is not offered
implicit replacement. No navigation
or card layout outside this additional action and status changes.

TASK-733 integration contract: Project Center presents an “Add Project”
button before the existing card list. While the system folder picker or
registration is active the button is disabled; a cancelled picker leaves the
list unchanged, success refreshes it, and failure shows a generic error without
raw paths. Loading and empty states remain explicit. The user navigates through
the existing Project Center destination; no new destination is introduced.

| Component | API module | Parameters | Response fields | Feedback states |
|---|---|---|---|---|
| Project Center | desktop preload Project client | none for list or chooser | scoped card fields; REGISTERED, CANCELLED, or ERROR | loading, empty, success, cancel, generic error |

Project cards show name, lifecycle status, current Tasks, active Agents, latest Change, anomaly, and last activity; abnormal Projects may rank ahead of recent activity. Project Detail contains overview, Tasks, Agents, append-only Change history, resources/capabilities, and settings.

Archive is unavailable while active Tasks exist. The confirmation surface offers wait, pause/cancel then archive, or return. Archived Projects remain readable and cannot receive new Tasks.

## Task and WorkItem UX

Task Detail shows goal/status, phase/progress, Agent assignment, Projects/resources, Decisions, Activity/Raw Log, and ArtifactVersions. A one-Agent/one-WorkItem Task hides the WorkItem layer by default; the durable model remains identical.

Complex Tasks show a compact dependency graph and a list fallback. Every WorkItem shows objective, Agent, Project, dependencies, current ExecutionAttempt, inputs, expected outputs, acceptance, and reason when waiting.

Status uses stable product labels plus precise reasons:

- `RUNNING / RECONCILING` explicitly says the previous execution outcome is being determined and that no duplicate execution will start.
- `WAITING_USER` links to the single blocking Decision.
- `BLOCKED` names the unavailable Agent, capability, dependency, resource, or policy cause.
- `CANCELLING` remains visible until the process stops and leases release.

Acceptance failure remains in the same Task and shows the failed evidence, new ExecutionAttempt or remediation WorkItem, and re-verification route.

The TASK-303 Acceptance panel uses explicit `ACCEPTED`, `PENDING`, and
`REJECTED` labels. A rejected state names the repair WorkItem; it never
substitutes a completed label or hides missing evidence/open Decisions.

## Decision UX

A Decision card always includes title, context, source Task/Agent, risk, current facts, options, impacts, recommendation, and rationale. Deadline, attachments, custom response, and Project are displayed when present.

L3/L4 cards state that the AI recommendation is not authorization. Important Decisions receive configured reminders. Emergency timeout keeps the Task paused/blocked and never preselects or auto-submits an option. Resolving a Decision from Super Assistant or Task Detail updates the same canonical record immediately and disables duplicate submission.

The PHASE-003 initial projection exposes a safe, read-only Decision summary:
question, L3/L4 risk, state, and the explicit non-authorization notice. It
occupies no home-page space when no Decision is waiting and intentionally does
not render a resolution control until a durable authorized-human identity and
the complete Decision content contract are present.

## Activity, Human History, ArtifactVersion, and ProjectChange

TASK-869 在每张正式 Project 卡片显示“本地活动快照”，按需加载真实已保存记录，区分未加载、加载中、空、错误／重试及最近 20 份截断。保存按钮须经过原生确认，取消、门禁忙、来源／窗口变化、超限、未知结果、保存与已存在分别反馈；同一用户命令仅执行一次，回调引用变化不会重放创建意图，离开 Project 后旧响应失效。仅显示 ID、时间、数量、摘要与格式；旧记录注明未记录原生确认，新记录显示本地 Owner 确认，始终说明只覆盖活动元数据、不代表完整企业审计导出。保存后刷新失败仍保留已保存提示，要求重新加载核对；没有下载或打开路径入口。

TASK-868 的正式 Project 卡片提供“加载最近变更”，分别显示未加载、加载中、空、失败／重试和截断。通过已有 preload 读取主进程校验的记录，独立保留 Task／WorkItem／Attempt、资源、基线／结果、时间、登记状态与补偿引用；FAILED／UNKNOWN 不因补偿关联而隐藏。明确显示“这里只显示已登记变更；当前工作区未重新验证。”，没有回滚／路径打开入口。离开卡片后旧响应失效，多个 Project 的读取互不混合；最近 100 条不冒充完整过滤／回滚验收。

TASK-867 在正式 Task 卡片提供“加载最近产物”，经 preload／主进程读取 SQLite。未加载、加载中、空、失败／重试与截断分别显示；离开页面使旧响应失效。列表保留每份版本 ID、生产 WorkItem／Attempt、类型、大小、时间和记录摘要，明确“仅显示元数据，内容完整性未验证。”；没有内容预览或下载入口，不把未加载显示成无产物，不把最近 100 条冒充完整列表。

Activity answers “what the Agent/system did”; Human History answers “what the user approved or decided.” The UI may cross-link them but never merges their evidence stores.

TASK-302 renders Agent Activity and Human History as distinct semantic regions.
Project changes expose revision lineage and label a compensation with its
original Change identifier; empty projections state that no evidence is
available rather than inferring success.

ArtifactVersions show logical name, version, producer WorkItem/ExecutionAttempt, type, digest, time, status, and preview/download policy. Retries never replace earlier versions. Unknown or active content is download-only or quarantined. Project rollback displays the original and compensating ProjectChanges together; history is never visually erased.

## Data visualization

Use the smallest view that answers the question:

- metric card for one current value;
- line chart for adequate continuous time data;
- bar chart for category comparison/ranking;
- donut only for a small, explicit composition;
- funnel only for genuine ordered stages;
- table for detail, sorting, and filtering.

Insufficient comparison data produces an explicit “insufficient data” state rather than inference. Correlation is never labeled causation. Refresh cadence and observation time are visible for dynamic data.

PHASE-006 Operations analysis shows its dataset version and observation time
beside every metric. It uses a read-only projection and never offers an action
control in the analysis view.

PHASE-006 Artifact viewers render untrusted output as metadata only. HTML and
unknown content remain download-only or quarantined; no active content runs in
the renderer.

## Degraded and recovery states

When the Super Assistant model or network is unavailable, the UI remains usable for read-only Agent, Project, Task, Decision, Activity, and ArtifactVersion views. Already authorized independent work may continue. New AI planning, Agent creation, and replanning are disabled with a reason and recovery action.

Connection loss during execution displays `UNKNOWN` then `RECONCILING`; Retry is disabled until reconciliation reaches a terminal result or proves `NOT_STARTED`. Dirty/quarantined worktrees offer inspect, preserve, and explicitly authorized cleanup actions.

## Accessibility and privacy

Every state uses text and iconography, not color alone. Focus order, keyboard activation, semantic headings, chart table alternatives, reduced motion, and screen-reader announcements are required. Destructive/high-risk confirmation names the exact target and consequence. Secrets, raw Authorization headers, private App Server identifiers, and unrestricted local paths never render.

## H1-H3 evolution

- H1 optimizes a single-user Codex development loop and exposes the complete safe ProposalVersion/Task/Decision/evidence model.
- H2 adds Agent templates, parallel multi-Agent graphs, monitoring, event aggregation, cooldown and budget surfaces without adding top-level navigation.
- PHASE-005 exposes monitoring health inside Project Center. It shows only raw-evidence, aggregate, and blocked-follow-up counts plus a truthful collector state; raw payloads, credentials, and an automatic follow-up action are never rendered.
- H3 adds Workspace switcher, membership, RBAC, multi-party approvals, audit export, and retention controls inside the existing five destinations. Existing Task/Decision/ArtifactVersion URLs and product labels remain stable; adapter-specific concepts remain hidden.
- H3 notification preferences are scoped to one Workspace and principal. Delivery is suppressed during configured quiet hours unless Emergency bypass is explicitly enabled; such a bypass is visibly marked for audit. Notification aggregation is bounded to an authorized aggregate key. A Task or Decision deep link reauthorizes its target before any content is displayed; uncertainty suppresses delivery and resolves no link.

### PHASE-007 Team Workspace projection

Team Workspace is rendered inside Project Center, never as a new primary
destination. The desktop receives only a server projection through typed
preload IPC. `EXPIRED`, `DENIED` and `DEGRADED` states display a text reason
and no protected Workspace, membership, approval, audit or retention control.
Membership and approval panels are read projections; retention stays preserve
by default and cannot be initiated by the renderer.

Related facts: [architecture](architecture.md), [security](security.md), [orchestration](orchestration.md), and [operations](operations.md).
## 已登记 Function 目录

Agent Center 的“已登记功能”读取正式主进程目录，显示名称和版本，并明确目录信息不能授权执行。加载中、暂无登记与读取失败分别呈现；Codex 发现完成后刷新，旧请求不能覆盖新结果。重启后可以展示缓存目录，但 Connection 仍为不可用并要求重新检查，不把 Function 列表作为实时能力或审批凭据。

# Agent Template provenance

Agent Template views show the immutable Template version and every pinned
Function version. They do not imply that a newer Template version changed an
active or historical Work Item.

## Quality evidence

For the desktop list and detail, a successful Attempt displays
`ACCEPTANCE_PENDING` until the Task is finalized, no Decision is open, and
accepted Work Items have current Attempt-linked Artifact evidence. A
terminal observation from recovery is not acceptance. Where optional
membership is not persisted, do not guess that an unverified item is optional.

After an explicit runtime check settles, the desktop rereads the Task list
and its Decisions from main. An older pending read cannot overwrite the
reloaded state. A connection check never fabricates an Attempt result.
List and detail aggregate the latest executions of every Work Item into one
Task. An unresolved execution or ambiguous latest Attempt takes precedence
over a newer successful sibling. History not loaded is unavailable, not empty.
Task progress reads up to 100 matching Activity records within the same
SQLite snapshot as the Task. Unknown event types display only “Activity
recorded”; raw provider event content never appears in this projection.

The desktop can show a Project's prepared goal and acceptance criterion in a
main-owned review window after read-only Agent discovery. Acknowledging this
review is explicitly review-only: it issues no Grant or Attempt and does not
enable the disabled Confirm proposal control. Fake App Server integration
evidence is not evidence of real Codex execution.

Quality views identify the Testing or Inspector role, evaluator, outcome, and
the original Work Item needing repair. Rejection never presents a new top-level
Task or a completion state.

TASK-870 为固定五导航中的 Settings 提供真实显示设置页，读取／保存当前桌面用户显示时区并展示最近 20 条不可变变更记录。区分默认 UTC、加载／失败回落 UTC、保存中、同值、版本冲突和未知保存结果；未知结果要求重新读取核对，不能显示虚假成功。保存后的主进程值作用于 Agent 检查、Task、Activity／Human History、Artifact、Project Change 和活动快照的时间显示，保留毫秒及原始 UTC datetime。首次使用引导位于首页，只在实际读取为未完成时显示，读取失败单独提供重试。运行时状态来自现有 Codex 观察／登记，可跳转 Agent／Project 正式管理入口；语言、主题、通知配置及集中 U1–U4 设计仍待后续完成。

TASK-873 正式Task卡片按需加载、刷新及重试验收记录；未加载、加载失败与合法空记录分开显示，最近100条之外明确提示不完整。每条呈现原WorkItem／Attempt／Artifact版本、登记结果、评价者及显示时区时间；历史通过不会显示Required work accepted或改变Task状态。切换Task清除读取意图与迟到响应，回调引用变化不重放请求；不提供接受、执行重试、重派或自动修复入口。

TASK-875 Task Center 对合法 Protected Task 显示含 Task ID 的“目标内容未读取”标题、登记 Attempt 状态及只读边界提示。登记 CANCELLED 仍显示 RUNNING / RECONCILING，直到其他正式机制证明整树终止和 Lease 释放；登记 SUCCEEDED 保持 ACCEPTANCE_PENDING，不能凭未认证元数据呈现 COMPLETED。Legacy 卡片的状态聚合、排队撤回与布局保持原有契约。

TASK-875 第3轮目录首屏100项，显示已加载／总数，提供加载更多、失败重试与重新读取；全部完成后按钮保留为禁用状态，避免删除当前焦点控件。进度初始明确“尚未加载”，用户主动读取后才显示活动或无活动；失败可重试，不将失败映成空数据。刷新／卸载后的迟到响应不覆盖新页面或已确认取消状态；本项是功能接线，不启动集中视觉改版。

首页的Legacy待决发现使用全目录归属ID，不要求用户先加载后续Task页。目录首读／刷新失败时仍保留重试入口；各页目录请求用独立令牌释放加载状态，前页Decision的迟到完成不得解锁后页。进度刷新失败会撤下上次“无活动”结果并显示错误与重试，避免把旧空结果当作当前事实。

## 当前只读概况与分页范围

TASK-878将监测按需读取绑定每张Project卡片实际ID；未加载、失败重试与迟到响应相互隔离，不自动查询default-project。首页复用登记、历史连接观察和Task页状态；显示已加载／总数及未完整目录的整体恢复未知，不能从首屏推断全部Attempt。只读刷新及返回首页重读目录与登记，检查中隐藏旧观察，不触发连接检查或派发；正式执行、运行中取消和完整监测闭环仍未验收。

TASK-884通知只是重读提示：提示的请求起点必须晚于相应目录读取，较早提示不能覆盖更新的正式投影；晚到读取还须匹配目录代次及同一Decision身份。窗口卸载取消订阅，不以缓存重放答复。

## TASK-885：运行中请求停止

Task Center对非Protected的RUNNING／WAITING_USER／WAITING_INPUT任务提供“请求停止运行”，正式主进程是否存在可认证原连接另行判定。原生对话框默认“继续运行”，任何返回或IPC错误后均重读权威任务投影，关闭确认只说明关闭请求，不断言仍在运行；目录代次、任务身份和卸载隔离旧回执。UNKNOWN／RECONCILING及正式RUNNING / RECONCILING没有重复停止按钮，并提示终止及资源释放尚未确认；只有本次停止回执及确定请求历史说明该操作保留Lease。返回RECONCILING不显示CANCELLED。该行为是功能接线，不属于后续集中UI/UX方案或完整取消验收。
