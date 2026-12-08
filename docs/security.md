## TASK-884 原问题回传边界

请求文本及选项只保留内存并在原生只读窗口完整审阅，renderer和SQLite只见通用提示／ID及会话HMAC。内存会话密钥不持久化，丢失会话不猜测原请求；字符串解除引用不宣称零化。新元数据不是权限源，复用原Owner、明确Legacy来源、不可变回执／启动claim、完整Proposal及Grant／Lease；Protected绑定持续否决通用路径。写流前同步重验，答复不扩展动作、网络或会话权限。生产可信安装和效果约束验证器仍未提供，注入guard及fake子进程只作受控内部证据。

# Super Assistant security model

TASK-866 将正式 history:list 收紧为仅接受 Task ID。主进程在一致读事务中推导唯一活动本地 Workspace 和 Project；外部、缺失、锁定或歧义身份拒绝。Activity 必须关联同一 Task 的原 Attempt，人工记录必须对应同一 Proposal 或已解决 Decision，且归属本地 Owner。未知事件类型只返回通用标签；每流最多投影最近 100 条并明确截断。该读取不授予执行、恢复或修改历史的权限。
# TASK-818 resume safety boundary
# TASK-819 native Decision boundary
# TASK-820 protected Proposal transaction
# TASK-821 protected identity registry
# TASK-822 controlled rebuild boundary

Grant and Task parent tables may be rebuilt only with verified backup context, exclusive ownership, exact row preservation and foreign-key/integrity checks. Protected identities remain fail-closed until native approval, authenticated decryption and transactional issuer checks are implemented.

Migration 033 is registered in the default upgrade plan by TASK-861; its isolated protected issuer records a monotonic Lease observation and rejects a renewal at or after its preceding expiry. Persistent upgrade requires verified backup and exclusive ownership; standalone 033 retains foreign-key enforcement. These records protect against rollback of an observed expiration, not a malicious same-user database writer falsifying an earlier time; SQLite cannot prove a trusted clock or process ownership. UNKNOWN/RECONCILING remains quarantined until a separate evidence-backed recovery transaction exists. Schema installation does not authorize production dispatch or prove trusted installation, key custody, process termination or effect containment.

The generic Outbox claimant checks migration-031 Proposal authority identity at selection and conditional mutation, and will not claim protected or unknown identities. Generic interrupted-message recovery also filters to Legacy identity in its atomic Attempt/Outbox transitions; it leaves protected claims and Leases untouched. A missing registry fails closed until migration. The isolated protected claimant separately verifies its keyed binding and Lease before a single atomic claim; its uncertainty transition retains the Lease. Neither path establishes OS process termination, trusted key custody, or evidence-backed recovery for a running Attempt.

TASK-862 的受保护恢复先验证活动 local-owner Workspace／Project、原加密绑定及审批 HMAC，在认证等待前捕获原状态和 claim，再于同一事务复核完整关系。等待期间新领取或新 ACK 必须拒绝，已由另一个恢复器完成的同一隔离可以幂等接受；上游离线仍先完成本地隔离。操作只能保守地将非终态标为 UNKNOWN，或原子撤销旧 claim；不能授权重派、替换密钥、新建 Attempt、推断终止、写终态或释放 Lease。这是恢复边界，不是运行中轮询或生产进程所有权／效果约束的替代品。

TASK-863 将同样的来源限制补到正式启动的通用 Attempt 更新：只有 Workspace／Project 完整匹配的 LEGACY 身份可以进入该分支，PROTECTED 或未知来源保持不变。旧通用启动不能绕过审批 HMAC 认证；注册表缺失和中途 SQL 故障必须失败并原子回滚，不以重新分类、猜测 Legacy 或加载 vault 兜底。

当前 Task 的 Legacy 关联不能覆盖原 Attempt 的不可变 Protected 绑定。启动在调用通用 Outbox 仓库之前、同一写事务内检查绑定关系；原 Workspace 或当前 Task 的 Workspace 属于本地范围且关系矛盾时，返回无敏感内容的 `RECOVERY_AUTHORITY_CONFLICT`。两段恢复均不得更新，旧 claim、回执、Grant 和 Lease 以及同批合法 Legacy 记录保持不变；该拒绝不读取 vault，也不声明受保护记录已完成认证恢复。

The registry stores identity, source and encrypted-payload linkage only. A protected binding is not proof of an authenticated Proposal or user approval; consumers must decrypt, reconstruct and revalidate it at the eventual authorization boundary. No protected Grant, Task or execution is enabled by the registry.

Protected Proposal decryption is followed by byte-exact envelope and reservation revalidation in a main-owned SQLite transaction. The informational check accepts no callback and provides no authorization for later actions. Its wall-clock check has no persistent anti-rollback watermark. Production key provenance, credential handling, Git baseline and process containment remain separate gates.

Native Decision review derives its actor and ALLOW/DENY selection in the main process, presents complete bounded context, and rechecks the same context after the dialog. The existing transactional authority and lease checks remain mandatory. A recorded Decision is not a structured upstream request binding and cannot by itself enable production dispatch.

Outbox resume validation fails closed when current authority or lease evidence is missing. A decision option is not blanket approval: production execution additionally needs a bound upstream request, authenticated native confirmation, and a live per-action policy boundary. SQLite validation alone cannot enforce an operating-system fence.

> TASK-811 introduces an isolated encrypted full ProposalVersion repository with domain and digest validation. Legacy plaintext Proposal records remain unchanged; user input, Grants and execution are not connected until their independent safety prerequisites are met.

> TASK-810 specifies recovery of an already committed encrypted payload by reading its existing key, authenticating the exact envelope and linking the matching reservation inside an immediate SQLite transaction. It never creates or replaces keys and does not enable the desktop Proposal or execution flow.

> TASK-809 adds explicit ownership-aware cleanup for Windows vault result buffers, including results arriving after a caller timeout. Borrowed buffers must not be cleared; cleanup is best effort and does not establish cancellation, production provenance or execution authorization.

> TASK-808 implements an isolated native Windows protected-key vault. It is not connected to desktop execution. Hashing a helper path is not provenance and cannot prevent replacement; production activation requires verified packaging, identity, crash reconciliation and authorization.

> TASK-807 connects the isolated reservation journal and encrypted payload store only through a test vault port. Vault-returned buffers are treated as borrowed and copied before local zeroization. Each call has a 10-second deadline; at most four underlying calls remain outstanding process-wide, including timed-out calls until settlement. Timeout is not cancellation and uncertain effects are not retried. This is not a production WinCred provider or an enabled Proposal flow.

> TASK-806 investigates Windows Credential Manager using only a uniquely scoped synthetic test entry and exact-match cleanup. The test fixture is not a production credential broker and does not enable Proposal persistence or execution. CredWrite is not atomic create-if-absent against noncooperating writers.

> TASK-805 introduces an isolated, durable key-reservation journal before any future WinCred write. Ambiguous reservations remain unresolved; no automatic key retry or deletion is permitted. The journal is not connected to the Proposal flow or a production vault.

> Protected task content: [ADR-008](decisions/ADR-008-protected-task-content.md) defines an additive AES-GCM envelope and Windows Credential Manager key boundary. The isolated foundation is not yet connected to production Proposal, Grant, recovery or user input. Existing plaintext records and backups are not migrated by this change; actual credentials remain prohibited in SQLite.

Local Codex registration accepts a path only from the trusted native picker
after successful read-only discovery. The Renderer receives no executable
path or credential. Cached registration never authorizes execution or starts
the binary; a future execution boundary must revalidate its identity, version,
permissions, current health and policy before use.
Project assignment accepts only an explicit Project ID from the Renderer;
main resolves the locally registered Agent in the same active Workspace.
Assignment does not permit execution or supersede a different Agent silently.
Discovery observations require a canonical valid UTC timestamp and cannot
combine a non-CONNECTED connection with AVAILABLE status; invalid observations
are rejected before registration and never shown as current health.
Local Workspace selection must not create a replacement Workspace when an
existing local-owner Workspace is locked; locked or ambiguous authority fails
closed before a Project picker or Codex registration can modify state.

SQLite migration must fail closed if another connection commits after the
backup snapshot and before exclusive migration ownership. A backup predating
an intervening write must not be blindly restored over newer data.

Outbox claim tokens fence acknowledgements and uncertain-result transitions.
Only the current message/token pair may mutate a DISPATCHING claim; stale
claimants are rejected. Interrupted delivery is UNKNOWN/RECONCILING, never
an automatic redispatch. A token does not prove a worker has stopped.

Outbox readers must not hand a message to a losing claimant after a
conditional state update. Claim ownership and acknowledgement fencing remain
unproven and block real dispatcher integration.

### Grant action-scope binding

An issued Grant is unique per actor and ProposalVersion even when a caller
changes the idempotency key. Database enforcement is mandatory; existing
duplicate issued grants block migration without deleting evidence. Terminal
Grant history does not prevent a separately authorized retry.

Read-only or malformed action lists cannot issue an execution Grant. Before
creating a new Attempt, the transaction recomputes the persisted Proposal
digest and validates that its nonempty side-effecting actions exactly match
the Grant actions. The Grant expiry must also equal the Proposal expiry.
Scope, expiry or digest mismatch aborts without consuming the
Grant. This database check does not replace executor-level enforcement.

### Atomic execution authority revalidation

Before a new Attempt consumes a Grant, the same database transaction must
compare the approved Proposal against the current active Project snapshot,
Agent version and availability, and Function version and lifecycle. A
mismatch aborts without a partial execution or Grant consumption. Idempotent
receipt replay must not create or dispatch a new Attempt. Capability-version
and Git-baseline authority remain separate, currently unproven gates.

### Fail-closed action and preflight validation

Unknown action names are invalid at both IPC and domain boundaries; they
never represent a read-only operation. Preflight returns STALE for malformed
grant timestamps and for changed grant expiry. Renderer-supplied snapshots
are not authority; production dispatch must derive and validate them from
trusted persisted state and the actual grant.
Empty or sparse action arrays are likewise invalid, not evidence of a
read-only request.
Internal preflight timestamps must be canonical UTC millisecond ISO-8601
values; normalized impossible dates and ambiguous strings fail closed.

### Local Grant/Execution binding correction

For local Workspace mode, Grant issuance, Attempt creation and replay require
the active Workspace owner and Grant actor to equal the principal supplied by
the trusted main/control-plane composition. The default local principal is
`local-owner`; renderer payloads cannot select that provider. This rule is not
Team RBAC and does not by itself authorize a worktree or external action.

Grant issuance and Attempt creation use a trusted control-plane clock, not
timestamps supplied with a request. Legacy time fields are ignored for
authority and persistence; malformed clock/expiry values and elapsed Grants
fail closed. Test-only composition may inject a deterministic clock.

The local authority must reject caller-supplied Proposal content whose canonical
digest differs from the stored immutable Proposal. Grant and execution replay
keys are bound to the original Proposal and execution scope; a key collision
with changed Project, Agent, Function, Grant, resource or fencing identity must
fail closed. Before consuming a Grant, the same transaction verifies the Grant
digest and target identities against the stored Proposal. Rejections cannot
consume a Grant or create Task, Attempt, Lease or Outbox records.

## Preload artifact boundary under integration

TASK-734 changes preload output packaging only. Context isolation and Electron
sandbox stay enabled and renderer Node integration stays disabled. A static
CommonJS syntax check cannot substitute for the deferred real Electron sender,
origin and preload security tests.

## H1 local Project picker integration contract

TASK-733 exposes empty-payload Project list and native chooser operations only
to the trusted application frame. Renderer input cannot supply a path or a
Workspace identity. Main derives the single active local-owner Workspace,
rejects ambiguous ownership, resolves the selected path before registration,
and returns a minimal projection or a generic error. A cancelled chooser or
failed transaction must not create a Workspace or Project. This design is
under integration and is not real-Electron acceptance evidence.
Repository metadata is withheld from the renderer until its provenance and
credential redaction are established; legacy values may contain credentialed
URLs and are never forwarded as display text.

Super Assistant is a local control plane that can execute code, mutate repositories, use credentials, and call external systems. Local-first reduces network exposure but does not make renderer content, Agent output, repositories, plugins, IPC peers, or local processes trusted.

## PHASE-007 recovery constraint

H3 is not accepted from in-memory policy evaluation alone. Every Team command,
query and subscription must derive actor/workspace from a verified OIDC session
and authorize it before protected data access. Credential and Grant references
remain opaque; a durable quorum is atomic with Grant issuance and consumption.
Any failed identity, authorization or Team-authority check fails closed.

TASK-712 uses generic Authorization Code + PKCE facts: issuer, audience, nonce,
state and expiry must all validate before a session reference is created. A
request supplies only an opaque `session:sha256:` bearer reference; the server
derives actor and Workspace from its session store. Unknown, revoked or expired
references receive no protected projection. JWKS material is cached only until
its declared expiry and refreshes/fails closed on unknown key identifiers.

## Security objectives

- Human authority over every material side effect.
- Least privilege across renderer, main process, adapter, App Server, Project, credentials, and network.
- Deterministic authorization tied to immutable facts.
- Isolation and provenance for repository mutation.
- No silent continuation after ambiguous execution or protocol failure.
- Auditability without storing secrets in logs or model context.

### DSH Attempt policy

DSH capability authority is serialized once before process launch as a
nonsecret, content-addressed Attempt policy. It contains opaque Grant identity,
not a credential or bearer value, and binds the Proposal digest, Project
snapshot/baseline, Lease fence, capability-to-tool binding, target/path/host
rules, plugin digest, budget, and DSH runtime-profile digest. The in-process
Guard may only synchronously deny against this frozen object. It cannot reload,
expand, or force-allow authority. Any change creates a successor Attempt policy
and requires normal Proposal/Grant/preflight checks; it never changes a running
process.

The `SECURITY_PERMISSION` pain-point card is active at score `0.600` with `user_confirmed: true`. Concurrency mitigations remain mandatory because protected resources are also security boundaries.

## Trust boundaries and threats

| Boundary | Treat as untrusted | Principal controls |
|---|---|---|
| Renderer ↔ preload/main | UI input, rendered Markdown, web content | Context isolation, sandbox, no Node integration, typed allowlisted IPC, schema and authorization validation |
| Main ↔ Adapter Worker | compromised/stale worker, malformed events | Authenticated instance channel, protocol version, message limits, correlation, restart isolation |
| Adapter ↔ App Server | upstream drift, event injection, process failure | Stable API only, version negotiation, `stdio`, schema validation, supervision |
| Adapter ↔ Project | repository content and scripts | Task worktree, resource lease/fencing, path containment, command policy |
| Application ↔ credentials | credential disclosure or confused deputy | Windows Credential Manager, opaque references, scoped retrieval, redaction |
| Agent ↔ external services | unauthorized writes, data exfiltration | ProposalVersion scope, explicit network action, per-connection policy, budgets |

## Credential Manager

H1 credentials are stored only in Windows Credential Manager under an application-specific service prefix and random credential ID. SQLite stores the opaque ID, provider, account label, allowed Workspace/Project scope, creation/last-used timestamps, and revocation state; it never stores the secret value.

Only the main process credential broker can retrieve a secret. The renderer receives presence and account labels only. An Adapter receives a credential immediately before an authorized operation, through a one-operation scoped handle or private IPC message, and must erase transient buffers after use. Secrets never enter ProposalVersion text, model prompts, Task Log, Raw Log, crash dumps, command-line arguments, environment snapshots, or ArtifactVersion metadata. Redaction is structural by field name and credential ID, with entropy-based defense in depth.

H2 supports additional OS credential backends behind the same broker contract. H3 adds tenant vaults, rotation policy, service identity, and separation of duties without changing opaque references in domain records.

### PHASE-007 OIDC identity and membership

Team identity begins with Authorization Code plus PKCE. Each pending exchange
binds an HTTPS issuer, audience, random state, nonce and SHA-256 PKCE challenge.
The code exchanger receives the verifier only for that exchange; signature/JWKS
verification is a fail-closed injected boundary. Invalid issuer, audience,
nonce, state, expiry or unavailable verification cannot create a session.
Persisted session identity is an opaque SHA-256 reference, never an ID or access
token. Invitations bind one intended principal, Workspace, role and expiry; an
accepted invitation cannot be replayed.

### PHASE-007 Workspace RBAC

Every Team command is deny-by-default and evaluates actor, actor Workspace,
resource Workspace, role, action and requester. Group membership and roles are
Workspace-scoped. `OPERATOR` alone may write, `APPROVER` alone may approve,
`AUDITOR` alone may export audit, and `ADMIN` alone may manage membership;
there is no administrator cross-Workspace bypass. The requester may not approve
their own action even when otherwise qualified. Unknown role, action, group or
policy state returns an explicit authorization denial.

At the Team API boundary, a verified session alone is insufficient. Protected
queries and commands derive their specific action and invoke the asynchronous
authorizer before repository access. In particular audit export requires
`EXPORT_AUDIT`, not generic `READ`. The default authorizer denies. The HTTP
adapter accepts only the session-derived actor and Workspace; it never accepts
a role or approval claim from a request body or header. TASK-721 regression
evidence covers the audit-export route; complete Team API and SSE enforcement
remain subject to G2/G6 integrated acceptance.

### Team HTTP 请求体边界

认证适配器先核验服务端身份，未认证请求返回 401，不解析请求体或调用业务授权端。
POST 同时检查 Content-Length 和逐块实际字节，最多 1,048,576 字节；超限返回
413，非法 JSON 返回 400，均不进入业务 API。合法 JSON 保留原路由和权限行为。
拒绝后不保存剩余内容，最多额外排空 2 MiB（已交付单块可超过阈值），并设置
10 秒关闭期限；先尽力完成拒绝响应再结束连接。恶意或断开的客户端未必接收响应，
这些措施不是完整的 DoS 防护或硬实时保证。生产认证超时、TLS、通用限流和 Team
集成验收仍需各自证据，不由本边界替代。

### PHASE-007 credential namespace isolation

Team credential metadata contains only a `cred:` opaque reference, owner,
Workspace scope and rotation deadline. Lookup requires an exact owner and
Workspace match; a cross-principal or cross-Workspace request returns no
metadata. A Team Grant is immutable and binds the exact requester, Workspace,
Proposal digest and distinct approver evidence. Credential values and
credential references are not copied into the Grant; they remain in their
owning Windows Credential Manager context and never enter PostgreSQL logs or
the UI.

### PHASE-007 multi-party approval

An approval policy is immutable and binds Proposal digest, policy version,
requester, eligible approvers and quorum. The requester is excluded from the
eligible set. Each qualified principal contributes at most once; a quorum can
be satisfied only by distinct eligible principals. Replay and concurrent
approval requests resolve to the same single Grant reference, retaining the
immutable approver evidence rather than issuing another Grant.

The authority records a policy under its immutable Proposal digest, locks that
policy in a single PostgreSQL transaction, inserts approvals with a
`(proposal_digest, approver)` uniqueness boundary, and creates at most one
Grant. Consumption is a compare-and-set update constrained by Grant reference,
Workspace, requester, Proposal digest and an unconsumed state. A failed or
replayed consumption cannot authorize a second effect.

### PHASE-007 retention deletion authority

Retention execution is destructive and therefore never accepts a syntactic
reference as authority. A dedicated immutable retention Grant binds the actor,
Workspace, exact governed record, policy version and expiry. PostgreSQL consumes
that Grant with the delete transaction; a replay, scope mismatch, expiry or
legal hold fails closed. The deletion creates append-only retention audit
evidence and never mutates prior audit history.

## Secure Electron IPC

- `contextIsolation: true`, renderer sandbox enabled, and `nodeIntegration: false` are mandatory.
- Preload exposes named, versioned methods; arbitrary channel send, eval, shell, path, SQL, and generic invoke methods are prohibited.
- Every request is schema-validated in preload and independently in main.
- Main derives the caller/window identity; renderer-supplied actor or Workspace authority is not trusted.
- The packaged desktop IPC handler accepts only its own application window's
  main frame at the exact loaded renderer file URL; missing frames, another
  window and other `file:` URLs fail closed. Development-origin IPC is not
  enabled by this policy. Electron end-to-end negative verification is pending.

For Team notification navigation, the server first reauthorizes the exact
opaque target reference against the current principal and Workspace, and only
then asks an authoritative resolver for the corresponding Task or Decision.
Notification policy, delivery and navigation treat only literal boolean true
as authorization; malformed truthy responses deny before sending or resolving.
Any optional caller-supplied object identity is only a consistency assertion:
if it differs from the resolved identity, no target is returned. Missing,
malformed, unavailable or cross-Workspace references fail closed. The resolver
is a server-owned port, not a renderer-provided identity. TASK-716's separate
WIP still requires integration against this contract and independent G2 proof.
- Mutations include an idempotency key and expected `row_version`.
- Subscriptions return sanitized domain events, never raw worker/App Server frames.
- Navigation, new windows, permissions, external URL opening, and downloads are deny-by-default and allowlisted.
- Rendered Markdown and ArtifactVersion previews use sanitization and a restrictive Content Security Policy; active HTML is never trusted.
- The renderer build uses an explicit domain-only source alias and has no
  persistence or Node runtime alias. Electron main/preload load emitted ESM
  artifacts; missing package assets fail closed before a privileged process can
  start.

Worker IPC uses an application-start nonce delivered through an inherited private handle, protocol major-version negotiation, maximum frame size, strict message schemas, and immediate disconnect on authentication or framing failure. Local TCP listeners are not used for H1 control IPC.

The frozen H1 maximum Worker and renderer IPC frame is 1 MiB. Large content crosses the boundary only as a validated opaque Artifact handle and checksum. The SAI envelope is validated against [the SAI 1.0 schema](api/sai-envelope.schema.json) before it can affect domain state.

### PHASE-001 desktop shell implementation

`TASK-102` implements the first deny-by-default desktop boundary. Its preload
exposes only `superAssistant.getOnboarding()` and
`superAssistant.setOnboarding({ completed: boolean })`; both map to the
allowlisted `onboarding:get` and `onboarding:set` channels. Main independently
rejects unknown channels, extra fields, malformed values, requests over 1 MiB,
path-like extra payload, and missing or untrusted sender frames. The window
uses context isolation, sandboxing, disabled Node integration, an allowlisted
same-origin/file navigation rule, denied popup/webview creation, and a
restrictive `self` CSP. This shell has no credentials, Project write, Codex
startup, arbitrary process, filesystem, or external-navigation capability.

## Authorization and L1-L4 routing

### L1: explicit fact lookup

Questions answered from current code, Project facts, configuration, approved Decisions, or immutable evidence. L1 is read-only and cannot execute commands, reveal secrets, expand resource scope, or infer missing business facts.

### L2: low-risk execution judgment

Deterministic choices within an existing Grant that do not change business rules, data schema, external side effects, credentials, budget, Project scope, or acceptance criteria. L2 may choose among already approved safe methods; it cannot enlarge authorization.

### L3: important confirmation

Product rules, data structure, third-party service selection, cross-Project changes, production environment, budget changes, materially changed objectives, or ambiguous acceptance require a Decision. Execution waits until an authorized user resolves it.

### L4: high risk

Permissions, security controls, sensitive information, irreversible action, regulated behavior, credential scope, destructive filesystem/Git actions, production writes, or real-money behavior require explicit user intervention. AI recommendations are advisory. Timeout never accepts the recommendation.

Every side effect—file write, command execution, process launch, network action, external write, credential use, Git mutation, or ArtifactVersion publication—must match an active AuthorizationGrant bound to the exact ProposalVersion digest. A preflight snapshot mismatch invalidates the execution path and requires a successor ProposalVersion.

### PHASE-002 TASK-201 authorization boundary

`TASK-201` classifies `READ` alone as `READ_ONLY`; it produces no Proposal or
Grant. `FILE_WRITE`, `COMMAND`, `NETWORK`, `EXTERNAL_WRITE`, and `CREDENTIAL`
classify the request as `SIDE_EFFECTING`. The desktop IPC surface is limited to
classification and preflight projection. It has no start, resume, cancel,
command, shell, credential, or filesystem operation. A Grant is represented as
`ISSUED` only until the future atomic Attempt-creation transaction consumes it;
this Task does not create Attempts or external effects.

## Worktree and process security

The internal H1 draft-store baseline check resolves only a canonically
registered local Project root and uses a fixed Git read of the full HEAD
commit. It strips ambient Git overrides, disables optional locks, replace
objects, system/global config, credential prompts and lazy object fetching.
A missing commit, parent-folder discovery, path alias, or commit mismatch
blocks new drafts. Returned and registered roots are compared by their
native canonical filesystem paths so a Windows casing difference alone
does not invalidate the same directory. Git and storage error details are not projected to
the renderer. This check does not modify worktrees or grant authority
and does not replace identity and HEAD revalidation at dispatch.

[ADR-004](decisions/ADR-004-task-worktrees.md) requires one writable worktree per mutating Task. The adapter resolves and normalizes every path, rejects traversal and symlink escapes, verifies repository identity and baseline commit, and uses explicit argument arrays rather than shell-composed strings. It never targets the user's home, workspace root, repository root, or unresolved variables for recursive deletion.

Each mutating ExecutionAttempt presents a current ResourceLease fencing token. Cancellation is complete only after the App Server and descendant processes terminate, terminal evidence is recorded, leases are released, and worktree disposition is known. Dirty or ambiguous worktrees are quarantined; automated destructive cleanup is prohibited.

The local Git worktree port accepts the full approved commit from its
trusted caller and refuses to create against a different source HEAD.
It checks both roots again before returning and never silently retries
with a replacement baseline. Partially created, unowned or dirty areas
are not force-removed. This port is not a substitute for a Grant or Lease.

H2 parallel WorkItems use distinct worktrees and explicit merge dependencies. H3 remote workspaces preserve sandbox ownership, immutable baseline, fencing, egress policy, and quarantine semantics.

## Data, ArtifactVersion, and log protection

TASK-869 的 audit-export:list／create 仅接受 Project ID；主进程在一致读事务推导唯一活动本地 Owner Workspace，核对原 Task 及不可变 Protected 身份、原 Attempt／WorkItem 和 Grant／Proposal 关联，Renderer 不再取得 records。保存操作复用全局原生确认门禁，确认冻结的 Project、活动数量、字段范围和内容摘要；原窗口关闭、重建、开始导航（即使返回相同 URL）或来源变化都拒绝。确认后即时事务重新读取作用域与安全投影，幂等 ID 命中时验证并返回原保存行，确认记录与活动一起写入现有不可变快照；取消及插入故障不产生部分记录。未知事件只保留通用标签，原产品活动日志不改；额外敏感键、重复 JSON 键、错误格式／摘要／计数和跨作用域记录整批拒绝。该原生确认只允许本地活动快照保存，不创建执行 Grant，不产生文件／网络效果，也不是完整企业审计授权。

TASK-868 将正式 project-change:list 收紧为 Project-only。主进程在一致读事务中推导唯一活动 local-owner Workspace，按 Project 取得记录后逐一核对 Workspace、Task、生产 WorkItem／原 Attempt／Agent／Function 和 Grant。Task 来源校验从 Artifact 读取中抽取到既有 local-workspace 模块共同复用，原 Protected 对 Task／WorkItem／Attempt／Grant 的不可变否决保持不变；缓存仅存在于本次读事务。补偿的原记录即使在最近窗口之外也核对完整身份、同项目及资源、APPLIED 和基线／结果关联，循环或超过 100 层拒绝整批。最近最多 100 条并提示截断，错误关联不被过滤为空；只读 SQLite，资源与版本仅作文本，不打开路径／URL 或执行回滚。

TASK-867 的 artifact:list 仅接受 Task 标识，主进程同一只读事务推导唯一活动 local-owner Workspace，核对 Task／Project／Proposal 来源、Grant、生产 WorkItem 与原 Attempt；原不可变 Protected 绑定否决改关联 Legacy 的矛盾身份。每次最多投影最近 100 份元数据并提示截断；矛盾记录报错，不过滤为空。仅返回版本及生产关联、逻辑名、MIME、大小、记录摘要和时间；不返回授权标识、存储位置、基线或内容。所有返回产物的状态均为 METADATA_ONLY；未读取文件，记录摘要不代表内容完整性验证，不提供预览／下载能力。旧 artifact:get 的独立接口不由此页面调用。

- Database files, backups, ArtifactVersion content, and logs are stored under application-managed directories with current-user ACLs.
- ArtifactVersion uploads/previews enforce size, MIME, extension, digest, and active-content rules. Unknown formats are download-only.
- Logs use allowlisted structured fields and redact credentials, tokens, Authorization headers, environment values, personal data, and sensitive file content.
- Raw Log access is an advanced local-user action and remains subject to redaction.
- Backups are integrity-checked and never include retrievable Credential Manager secrets.
- Retention deletion is auditable; active investigations, unknown ExecutionAttempts, and referenced change evidence place records on retention hold.

## Security invariants and verification

1. No secret exists in repository files, SQLite, logs, model prompts, or renderer state.
2. UI and Agent claims cannot grant authority; only Policy evaluation over a valid Grant can.
3. Unsupported protocol versions fail closed.
4. `UNKNOWN` or `RECONCILING` work cannot be redispatched.
5. A stale worker or expired lease cannot write with an old fencing token.
6. L3/L4 Decisions are resolved only by an authorized human identity.
7. Product read models never expose Codex Thread/Turn or secret-bearing raw frames.

The PHASE-003 Decision-resume transaction fails closed for an absent,
`UNKNOWN`, or `RECONCILING` originating Attempt. It does not substitute a new
Attempt or re-run a side effect; the single persisted resume command is the
only permitted continuation after an idempotent resolution.

TASK-302 history and ProjectChange read ports require the caller's Workspace,
Project, and Task scope as query predicates. Renderer projections contain only
safe event, actor, revision, and compensation metadata; they omit credentials,
Grant identifiers, storage references, raw logs, and provider-native fields.

H1 verification includes IPC negative tests, Credential Manager integration tests, path/symlink containment tests, Grant scope tests, fake App Server malformed-frame tests, redaction tests, and worktree cancellation/quarantine tests. H2 adds multi-worker race and event-ingestion abuse tests. H3 adds tenant-isolation, RBAC, quorum approval, audit export, retention, and vault rotation tests.

H1 local audit export is scoped to an authorized local Workspace and Project,
is checksummed, and recursively redacts credential-like fields before storage
or renderer projection. Adapter/model failure changes the application to
truthful read-only diagnostics; it does not grant an alternate write channel.

PHASE-004 resource scheduling treats canonical resource keys and fencing tokens
as security boundaries. Conflicting writers are blocked before Adapter dispatch
and a stale token cannot regain write authority after another owner is granted.

PHASE-004 quality evidence rejects self-verification. Executor identity and
quality evaluator identity are durable provenance fields, so an Agent cannot
forge its own required Inspector acceptance.

PHASE-005 raw monitoring evidence is immutable and idempotent by source
identity. Monitoring payloads are stored with a SHA-256 digest for integrity;
collectors and later viewers must continue to apply the repository redaction,
size, MIME, and access controls before rendering any payload content.

PHASE-005 automated follow-up evaluates cooldown, active-concurrency, and
budget limits before it can create a Proposal. A blocked decision is immutable
audit evidence; an allowed decision remains subject to the ordinary
ProposalVersion and AuthorizationGrant boundary and is never an authorization.

The PHASE-005 monitoring-status IPC channel is read-only and schema-bounded to
a Project identifier. Its renderer projection contains counts and collector
availability only; it cannot disclose raw payloads or create a Proposal, Grant,
Task, or external effect.

Related contracts: [architecture](architecture.md), [SAI](api/sai.md), [Codex Adapter](adapters/codex.md), and [operations](operations.md).

PHASE-006 Adapter manifests contain opaque credential references only. Invalid
or incomplete capability metadata cannot enable an Adapter.

Domain Template classification is mandatory. `ANALYSIS` may create a cited
recommendation; it cannot produce an automatic side effect or bypass a Grant.

HR data is sensitive by default. An unclassified record is rejected, and an
employment action requires an explicit L4 human Decision in addition to any
ordinary authorization boundary.

Internal Agent authorization intersects declared Agent and requested data
domains. Cross-domain access and non-opaque credential material fail closed
before an Adapter can receive a command.

Artifact viewers never execute untrusted content. Malicious HTML is displayed
only as escaped metadata under Download-only or Quarantined policy.

For pending migrations, no disk database is exempted from the pre-migration
backup based on a pre-open existence check. A fresh database also receives a
backup, and a detected intervening SQLite commit blocks migration. This is
not a defense against out-of-band file replacement or concurrent old
application instances.

An outbox message is not authority to execute. A claimed message must be
strictly decoded and bound to its Attempt before any dispatcher can consume
it; malformed or mismatched payloads are quarantined. A production execution
boundary must independently verify the current Grant, snapshot, lease,
fencing token and full Adapter contract before any external effect.

The internal queue must not issue a claim for an already UNKNOWN or
RECONCILING Attempt. That claim-time check is necessary but not sufficient:
the state, authority and resource fences may change before an external call.

Only state-appropriate start and resume messages may be claimed. Resume data
must match a resolved Decision belonging to the same WorkItem and its exact
resolution identifier. This evidence check does not authorize a later
external effect or replace revalidation at the execution boundary.

Lease validity requires a matching owner, fencing token and ACTIVE record
with a canonical, unexpired 30-second renewal window. Null legacy expiry or
clock rollback fails closed; expiry cannot release or reassign resources.
This database check cannot stop a stale process unless the Adapter enforces
the fence before each write.
Rollback detection compares the trusted clock to the last persisted
observation; time jumps with no intervening observation are not detectable.

The legacy local Decision resolution transaction also revalidates the
Proposal digest, consumed Grant scope and expiry, current catalog versions and
the original Attempt's Project Lease before it queues a resume. It records the
trusted transaction clock, not a renderer-supplied resolution time. This is
not a dispatch authorization: Git baseline, OS process ownership and policy,
and all mutable authority must be checked again at the external-effect boundary.
The observed Lease time is committed even when its expiry or a rejected
Decision savepoint blocks the resume; caller-owned outer transactions are
rejected. This protects only observations that actually commit. It cannot
detect a rollback of the database itself or clock changes before observation.

Renewal depends on a trusted ownership check. Loss, a thrown check or failed
renewal stops the supervisor; it cannot establish process termination and
must never release the Lease or permit redispatch on that basis alone.

The production Electron window loads the bundled renderer file and permits
file navigation only to that exact URL. Other local files, hosts, query
strings and fragments are denied. Exact IPC sender and main-frame checks
remain independent; an untrusted environment variable cannot change the
production navigation authority.

The TASK-824 Windows process owner is an isolated development implementation,
not an enabled execution boundary. Its native helper places a suspended test
process into a non-breakaway Job using the process-creation Job-list attribute,
checks Job membership before resuming, and suppresses a terminal response when
Job termination, accounting or handle release is uncertain. Disposable tests
cover owned descendants, owner loss, an unrelated process, a protected
pre-resume crash checkpoint, malformed control, a root-relative path and
injected Job-configuration and handle-release failures. The helper constructs
an allowlisted test environment rather than forwarding all environment
variables. The four allowed values still originate from its parent; this is
not proof of production credential isolation. These tests do not
prove every crash inside `CreateProcessW`, an actual OS API failure, helper
binary provenance, hostile same-user handle duplication, or effects launched
via an external broker. A Windows Job Object is not a filesystem or network
sandbox. No protected Lease may be released and no production route enabled
solely from these observations.

The isolated TASK-824 stream client treats all owner output as untrusted. It
frames child bytes separately from control, rejects malformed or late frames,
and requires the local STOP write to finish before accepting a terminal frame.
Its `UNVERIFIED_TERMINATION` result proves neither owner provenance nor process
exit and cannot authorize a Lease release. Unexpected stream loss remains
UNKNOWN. This client is not wired to production dispatch or cancellation.

The TASK-826 fixture-stage claim context derives the objective, Git baseline
and executable identity from the authenticated protected Proposal and context
at the same transaction that claims the original Attempt. It is an ephemeral
snapshot, not permission for a later launch: files, Lease and authority may
change immediately afterward. Do not expose it to renderer, IPC, logs or
production dispatch; trusted worktree custody, revalidation and process
confinement remain required.

TASK-827 composes the protected claim and worktree with a fake transport only.
Its success requires the same receipt to have been persisted; UNKNOWN before
start prevents dispatch, and a failed UNKNOWN write remains observable as
`PERSISTENCE_FAILED`. This state must be monitored by a fixture caller. The
injected transport is not a trusted owner, and cleanup of a process launched
by a fixture remains the fixture's responsibility. There is no production
startup, Lease release or terminal cancellation from this composition.

The TASK-838 protected registry authenticates the captured encrypted envelope
before atomically linking its identity, and rechecks the envelope, scoped
catalog snapshot and observed time in the transaction. It rejects mismatches,
observed clock rollback and incomplete existing bindings. This staging action
does not authorize a side effect or prove future Agent health, Git state,
trusted key custody, process ownership or continuous effect fencing.

TASK-839 intake obtains a Proposal from the main-owned local draft rather than
caller-supplied content. It compares that draft to the independently
authenticated ciphertext before registration, checks the draft again after
registration, and never treats the comparison as approval. TASK-840 checks
the genuine main-owned draft and its lifetime inside the registration
transaction. Invalidation after the transaction commits can still leave an
encrypted binding even when staging fails; the failed result must remain
unavailable to any production confirmation path. Missing, ambiguous or
uncertain key reservations are never recreated.

TASK-842 requires the identical genuine main-owned draft to remain live inside
the transaction that issues protected authorization. Discard or expiry before
commit rolls back the Grant and original Attempt. Draft validity is only a
negative guard: native consent, authenticated ciphertext, catalog, executable
and baseline checks remain independently required.
Guarded replay additionally requires evidence held by the same authority
instance that issued it, bounded to eight records. Instance replacement or
eviction fails closed instead of accepting an unguarded historical approval;
the existing Grant and Attempt remain intact for separately authorized recovery.

TASK-843's stream bridge treats the Windows owner protocol as untrusted. Its
ready and stop frames are not evidence of executable provenance, sandbox
confinement or Lease-release authority. Channel failures close the adapter
transport; a potentially started Attempt remains subject to UNKNOWN handling.

TASK-844's fixture cancellation retains that boundary: even an observed stop
response cannot independently attest owner identity or whole-tree termination.
The fixture retains the original Lease and reports UNKNOWN, not CANCELLED.
The timeout bounds waiting only; an already-started interrupt or stop may
complete later against that same original session. It is not cancellation of
the underlying operation and is not evidence that process activity ceased.

TASK-845 is developing an in-process Node-API Credential Manager binding.
It avoids sending key material through a separately spawned helper and clears
native working buffers, but it is not yet connected to the production route.
Loading a writable or substituted addon is still a code-execution risk: signed
or otherwise verified packaging and a protected installation remain required.
The cooperative mutex cannot stop a noncooperating same-user writer, and
ambiguous writes still require reconciliation instead of automatic retry.

TASK-846 introduces an in-process Windows Job owner for disposable fixture
execution. Its own child is assigned to a kill-on-close Job at creation, with
bounded asynchronous pipe operations; stop checks that the owned Job has no
active processes and that its handles close. The transport deliberately maps
this observation to unverified termination, so it cannot release a Lease.
Job membership is not filesystem or network confinement, trusted executable or
addon provenance, or proof against broker-launched processes. This fixture is
not registered as a production execution route.

TASK-847 combines the protected Proposal and receipt path with real Windows
Credential Manager through its isolated TestAddon namespace and a disposable
Job-owned fake server. The fixture checks that the goal and test key bytes do
not occur in SQLite, and removes each matching synthetic credential after the
test. Consent and effect-confinement decisions are simulated. Reopening a
database in the same process does not prove application restart, production
credential provenance, OS effect confinement or trusted installation.

TASK-848's protected recovery observation is main-only. It reauthenticates the
original encrypted receipt after the upstream query and checks its snapshot,
the RECONCILING Attempt, ACTIVE Lease record and known client principal at a
synchronous final boundary. This is point-in-time evidence only: the check
does not attest the client installation, prove that its account cannot change
afterward, establish Lease expiry or process death, or authorize production
IPC, terminal state or Lease release. An instance check is not a security
boundary against a hostile or compromised main process.

TASK-832 revalidates the authenticated original claim after worktree creation
and after fixture transport initialization. Receipt persistence rechecks the
authenticated Project snapshot, Grant and current Agent/Function, exact
resource-bound Lease, fencing and claim in one SQLite transaction. A rejected
expired Lease preserves its authenticated observation watermark. These checks
are point-in-time safeguards, not process attestation or a filesystem/OS fence;
an external effect may already have happened before a receipt is rejected.

TASK-849 adds an unsigned, disposable Windows packaging fixture with explicit
runtime inputs and Electron ASAR integrity enabled. Its local test demonstrates
startup and rejection of a changed ASAR in an isolated copy. The executable is
not signed, and unpacked native addons are not protected by ASAR integrity.
The fixture assumes exclusive access to its temporary directories; it does not
attest publisher identity, protected installation, process effect confinement,
production dispatch, or resistance to concurrent same-user path replacement.

TASK-870 显示设置复用可信桌面 IPC，读取仅接受空对象，保存仅接受 IANA 时区与预期版本；调用者不能指定账户、Owner、Workspace 或其他配置。身份由主进程固定为当前本地 Owner，仅更改当前桌面配置文件的显示偏好及追加其审计。即时事务内比较版本并原子写入，旧版本不同值不能覆盖新值；同值重试不生成重复审计，历史禁止修改／删除／替换，保存失败完整回滚。显示转换保留原 UTC machine datetime，不改变授权、任务和资源状态，也不修改操作系统时区；该偏好不构成任何执行权限。

TASK-873 正式acceptance:list主进程派生本地Workspace，不信任Renderer作用域；未知、锁定、歧义、来源冲突、跨Task／Project／Grant或错配生产血缘均拒绝。接口只返回有界、可打印的登记字段，拒绝Unicode控制符、行／段分隔和双向排版控制符，保留正常多语言文本；不返回存储位置、原始输出、凭据或payload；未展示的第101条候选也先校验。历史评价者不是当前Role证明，ACCEPTED记录不是执行授权或当前完整验收；正式验收／修复仍需独立证据门禁。

TASK-875 正式 Task 目录仅返回主进程派生的本地 Owner Workspace，Renderer 不能传 Actor／Workspace／SQL。原不可变 Protected 身份即使改关联合法 Legacy Proposal／Grant 仍否决，另一绑定占用原 Grant／WorkItem／Attempt 亦拒绝。受保护卡片是只读元数据，App 不自动拉取其 Decision，隐藏排队撤回；这些展示规则不构成新的执行权限或全局 Team RBAC 验收。

TASK-876 对正式 decision:get／list 及原生审阅复用本地Owner与不可变Task来源守卫，不能依赖App过滤。先验证Decision的Workspace／Project／Task／WorkItem及Agent／Function归属，再读取问题；坏行使整批拒绝，未知或外部身份不返回内容。Protected及原绑定矛盾不能改关联Legacy后获得内容或原生提示。原生答案仍须经原有对话重读、Grant／Lease及原Attempt事务，不新增上游恢复或执行许可。

TASK-875 第3轮仅放行规范afterTaskId作为目录续读锚点，页长固定100，Renderer不能抬高limit或指定范围。每页仍验证全部本地Task及原不可变身份；坏的未展示记录也整页拒绝。跨范围／未知／失效锚点拒绝，get仍重新验证当前Scope；分页、加载进度均不写Grant／Lease／回执，不提供执行或取消许可。

TASK-877 的通用task:cancel-queued必须由主进程在初读和确认后的即时事务中验证本地Owner与不可变Task来源，仅处理合法Legacy。原Protected合法改关联Legacy仍拒绝；另一原绑定占用Grant／WorkItem／Attempt、缺注册表或跨Workspace Agent／错配Function均不能提示或更新。任何Protected／Codex回执或fixture开始关联否决通用撤回，不以PENDING、零序列或简单Task-ID确认推断未执行。未知终止不能写CANCELLED或释放Lease；合法未发送Legacy的原幂等、栅栏与回滚规则保持。
释放前还须按Lease ID否决任意不可变Protected绑定占用，即使其Task／WorkItem／Attempt及回执与当前Legacy队列完全独立。仅检查当前Attempt回执不足以证明该Lease可释放；不相关Lease的历史证据不构成全局禁用Legacy撤回。

## 当前桌面监测读取边界

TASK-878的monitoring:status只收规范Project ID，主进程事务内推导本地Owner范围；锁定、歧义、跨范围、Raw或lineage矛盾均拒绝且不返回零。三计数不包含payload，不授予采集、follow-up或执行权限。旧TASK-871／872失败与已耗尽第3轮保留，本次仅按用户新批准有界集成。

## 历史直读的来源与生产身份资格

TASK-879正式history:list与目录使用相同本地Owner／不可变来源／生产目录资格。原Protected合法改关联Legacy、另一绑定预留Grant／WorkItem／Attempt、缺注册表、错误Agent／Function或Protected绑定／额外生产身份均在任何历史SQL前拒绝，统一TASK_HISTORY_UNAVAILABLE；旧Renderer卡片不授予资格。合法历史仍只读，保持原过滤及100／101窗口，不解密Protected目标或凭据，不将原Attempt历史当作已对账／终止／验收证明。
共享SQL只压缩身份关系的返回字段，不压缩校验范围。严格text／数值类型与BINARY规则排除SQLite的BLOB、类型转换及NULL比较歧义，JavaScript保留原authority Map及原Attempt精确匹配和状态集合；所有未展示Task仍参与目录资格验证。关系位是同一SQL的临时结果，不是持久状态、授权缓存或新的信任来源。

TASK-880的artifact:get不将调用方给出的Artifact ID／Grant ID／checksum当作权限。正式主进程从本地Owner派生Task范围，先验证原不可变来源与Agent／Function身份，再读取并验证产物描述符血缘；原Protected改关联合法Legacy及其他绑定预留身份仍拒绝。未知／外部身份不返回描述符，读取故障统一ARTIFACT_ACCESS_DENIED；列表同源验证并统一ARTIFACT_METADATA_UNAVAILABLE。缓存卡片或先前成功读取不授权后续读取。合法历史版本保留只读投影，不解密payload、不读取文件、不写原Attempt／回执／Grant／Lease；AVAILABLE／DOWNLOAD_ONLY仍只表示原MIME分类，不能据此声称内容或可信安装已验证。
原始TEXT身份在SQLite内比较，不能只用驱动解码后的字符串判断Owner或Project／Grant相等；不通过禁止正常Unicode来处理坏字节身份。元数据共享状态集合仍沿TASK-879已批准原规则，识别到已知状态不构成执行或恢复许可。
TASK-880第3轮共享Owner解析在返回Workspace前复核解码／重绑后的精确数据库键及活动local-owner，NULL／空串／BLOB身份拒绝而非冒充无Owner；锁定／歧义及正常无Owner／Unicode语义保留。正式Task单条及目录不能因此返回其他Owner目标，拒绝不写原Attempt或Lease。本项不提供可信安装／效果约束或独立终态证明；Daybreak定位的发现执行及恢复证据缺口继续作为未修复阻断。

TASK-863第3轮将同一Owner解析接入正式启动恢复，在原immediate事务内、Outbox和Attempt两段更新之前复核精确Workspace键，拒绝解码／重绑造成的跨Owner更新。无Owner／锁定／歧义仍按原策略零操作，合法Unicode可恢复；坏身份及查询故障不能清除旧claim或留下部分隔离。该修复不更改TASK-880／871／872的阻断或轮次，不证明可信安装、终态或Lease释放。

TASK-881禁止通用Codex发现／重连把同一App Server的COMPLETED／FAILED直接写为原Attempt终态。路径、二进制哈希、账户及原Thread／Turn／cwd全部匹配时，仍只能返回main-only的原Attempt观察；原UNKNOWN／RECONCILING、Lease、Grant、回执和Outbox不因观察改变。等待前捕获runtime身份，等待后复核原授权、状态和序列；全部等待完成后，在最终同步事务内复核整批候选，避免另一条等待让先前观察过期；过期或矛盾观察不返回为当前证据。此修复沿用受保护观察器的原则，不新增权限、缓存或终态状态源，不代表取消完成或安全发现整体关闭；生产可信安装、完整每Attempt效果约束及独立终态／Lease事务仍须验证。TASK-880原WAL失败／BLOCKED及TASK-871／872耗尽上限保留。


## TASK-881受控启动诊断

本轮CI已证实classic与native规范路径表示不同引发合法输入拒绝。兼容辅助器只在native成功而表示不同时使用经典回调版，最终仍精确比较旧规范输入；native权限拒绝／其他错误直接传播，不以换API重试权限、不大小写折叠。Git输出根与项目根仍双方native比较，保留原同步策略。原完整文件身份及关闭／容量、授权、回执、UNKNOWN、取消与Lease断言不改；回归覆盖表示分歧可用、真正非规范输入拒绝、权限拒绝零兼容调用。

2026-12-05用户授权故障模块重做后，只读预检改为宿主异步FileHandle与异步Git调用，不创建临时Worker，也不清空或绕过宿主权限模型；主进程原确认与夹具loader保持。此前空execArgv会移除宿主CLI权限的候选及安全撤回仍保留历史，不重新导入。可执行文件指纹保留规范路径、完整身份／大小／时间复核及128MiB／256KiB界限，在描述符成功关闭后才发布唯一结果；关闭失败不发布且保留容量，超时后的晚到结果无效。每类最多2项，只有底层只读I/O／Git结束才释放槽；原4000／5000／6000ms、授权、回执与数据库事务保持。没有新的Worker消息／exit协议需要信任，但文件／Git错误仍失败关闭。新版本须独立验收，不据此认定历史ACK首因、授予执行或释放Lease；完整环境、安装及每Attempt效果约束仍须独立验证。

获批的受控诊断默认关闭；只有显式自有私有根及标记通过校验才申请写入。主线程核对Windows当前用户／SYSTEM／Administrators的DACL或POSIX当前用户0700，Worker只继承已验证的纯诊断配置。固定事件及有限元数据去敏、编号日志独占创建、文件及记录总量有界；失败不得传播或改变原身份／授权／隔离／Lease结果。此能力不是执行、安全隔离、可信安装、原ack根因或终态证明。TASK-871／872／880及本Pack既有失败、BLOCKED和MAX3保持；本段不授予新增执行权限，具体轮次及单次验证预算以TASK-881现行授权修订为准。


获批单文件夹具修正后，同一42项全部通过、零skip；目录身份变化的拒写、旧记录器停用及拒绝新增记录器由确定性lstat故障注入验证，生产代码及原夹具七份输入SHA未变。原41/42失败与Windows rename前置EPERM原样保留，当前结果不证明真实OS目录替换或竞态。FD清理仍仅在描述符身份匹配时关闭，诊断不授予执行、隔离或终态权限。存在一条既有断言等待提示，尚未取得零警告／完整门禁／CI或原ack根因证据，本Task及旧阻断／MAX3保持。


受控启动诊断在原默认关闭／私有根／去敏／独占与容量边界内新增authority组件，仅在授权复核及回执准备失败时记录有限检查点与既有有限错误码。内部更早的失败先于外层通用异常记录；不包含raw message／stack、路径、payload、账户、密钥或业务身份，不进入IPC／数据库，不作为授权或恢复证据。所有原检查、短路及await顺序、事务、返回／抛错和清理保持；正常TEMP仍不查询文件或ACL。该诊断不证明原ACK根因或可信安装，定向验证与审查结果统一见DEV-881。

TASK-884：Lease观察的拒绝结果在原水位事务提交后报告；原生快照在自有读事务前观察，保存回调的嵌套事务只做身份校验，随后由原Decision事务观察时间，防止回滚抹去到期事实。接入／问题捕获保留到期水位，新Decision及绑定另用原事务savepoint原子写入，失败不产生半条问题。续期可改变窗口，不改变不可变Lease身份／fence／状态。

## TASK-885：停止请求不升级终止权限

原生确认的运行中停止只操作主进程既有连接索引中原Attempt的Owner；连接原Task／WorkItem／Request／Grant／Lease及fence摘要固定作否决，不能以点击前已经替换的新合法身份接纳旧Owner。Protected的Lease／Request预留也独立否决；renderer不能提交PID、命令、路径、授权或终止证明。确认前零interrupt／stop，确认及异步检查后的Scope／Proposal／Grant／Owner／基线／注册／原回执／Lease检查失败仍零外部操作；事务故障回滚停止请求及隔离。stopOwned缺失拒绝，不回落PID-only或根进程kill。现有InProcessOwnerTransport报告仍为TERMINATED_UNVERIFIED／UNKNOWN，Job和进程退出均不单独证明可信安装或效果约束；数据库保持UNKNOWN及原Lease。生产验证器与可信终态／释放仍是独立门禁，未获本项替代。

## TASK-886：首个问题前的原授权连续性

LocalDecisionResume的已启动authority共同核对owners中的同一原对象及connect固化的origin。原Grant、Lease ID或fence在首问题前被另一合法值替换，仍拒绝原会话创建Decision或答复；不能以当前关联合法洗白旧连接。origin沿用同一内存索引，仅作为否决，当前完整Proposal／Grant、Owner、版本、回执、Lease时间及最后写流前检查继续执行。connect入表前的校验不被误拒；正常Lease续期、start ACK和原序列变化不进入origin。协议拒绝仍可将同一原Attempt保守隔离UNKNOWN，不证明终止或释放Lease，不是整库不变承诺，不新增生产权限。

TASK-887接入正式proposal:authorize，renderer只能提交活草稿ID。主进程完整展示规范Proposal及原执行身份，并取得明确原生同意后，才调用既有加密stage与MAC授权事务；拒绝确认及确认时的基线／权限变化不创建密钥或业务记录。内部预先同意上下文不经IPC导出，最终独立重建的完整审阅字符串必须相同，原活草稿、基线、目录、时间及事务守卫保持；重复请求返回原Attempt，不创建第二个Attempt。按需加载本地vault不证明安装可信，授权排队不启用进程或生产效果权限。

主进程只把经既有只读发现接口完整校验的CHECKED结果写入本地登记Agent的connection／availability，保存与版本登记同一事务；不从renderer接受健康结果，DISABLED身份不能恢复。新应用会话先撤销旧登记健康观察，仍须重新探测。预同意提交入口采用ECMAScript私有方法，确认后首次stage前重验完整current资格；撤回每次快照还精确核对注册绑定的payload_record_id和key_ref，不因密文或审批MAC本身合法而忽略另一注册身份。正式Electron的新授权用例预置合成已检查观察，不冒称已完成真实Codex发现或安装信任验收。

Protected的task:cancel-queued独立解密验证原Proposal及审批MAC，重读本地Owner和不可变完整血缘；只对PENDING／无claim／零序列且无任何启动回执、关联、活动、额外生产身份、冲突Lease或更高fence的原队列提示原生撤回。最终即时事务精确重读并原子取消原Task／WorkItem／Attempt／Outbox及释放原Lease，Grant和原密文／绑定不变，故障全回滚；原Lease到期不影响确定未启动撤回，也不授予重派。已领取、UNKNOWN／RECONCILING及运行状态一律拒绝该释放路径。此为受控状态转换下从未启动的取消，不是运行进程的终止证明；目录对Protected CANCELLED原记录仍保持保守待对账投影，不能把原状态或Job字符串提升为可信终态。TASK-871／872／881／882原失败、BLOCKED及MAX3保持，可信安装、每Attempt效果约束、运行终态和释放提供者仍须独立验收。


## TASK-888 原生LPAC与安装验证前置单元

用户第2轮明确批准精确registryRead基础能力及严格系统宿主合同；该能力的系统注册表访问依Windows既有ACL，并不限于两个诊断key，不提供网络／COM／凭据新能力。正式运行IPC仍未接入。生产startConfined拒绝第四参数，测试故障模式仅存在于SA_OWNER_TEST；合成探针不进入产品包装。每次新profile随机唯一，禁止复用既有根；目录原子创建并锁定后核对Owner／受保护DACL、目录及非reparse属性，子项写入前已有custody。仅查询元数据的句柄不提供所需rename阻止效果，因此custody句柄要求目录数据读取访问且不共享delete。源镜像持锁复制，最终只读pin后比较完整源／目标哈希和稳定身份，再检查实际进程镜像；同长内容变化不能以路径／ID／大小一致洗白。

所有原生Owner共享回调先检查VM类型和模块实例，拒绝RuntimeFile及其他加载构建的指针；JS包装器构造另需模块私有token，并在启动前拒绝不匹配LPAC_REGISTRY_READ_CONSOLE_V1版本的addon，此版本检查不替代原实例的OS验证。LPAC创建保持OPT_OUT、实际包SID、低完整性、精确一个registryRead SID（enabled、非deny-only）及非breakaway Job，恢复主线程前验证实际Token和Job。当前Windows的TokenIsLessPrivilegedAppContainer查询返回87，不能使用失败输出；使用实际令牌对内存描述符的成对AccessCheck，要求忽略ALL APPLICATION PACKAGES授权而接受自身SID授权。普通AppContainer作拒绝对照。此为具体访问语义验证，不宣称Windows提供独立全局LPAC attestation；文件、网络、外部broker和可信安装仍分别验收。

第2轮系统宿主只认可GetWindowsDirectory派生的System32/conhost.exe。成员文件及目录只读固定、拒绝重解析／路径替换，先冻结完整SHA和稳定身份；真实SHA256 Catalog成员经WinVerifyTrust正常Authenticode／缓存撤销验证，再经Microsoft根公钥策略（BOOL及dwError都检查），状态／Catalog／管理员上下文和句柄关闭均需成功。没有测试根、忽略撤销、证书Subject或当前观测证书作为信任捷径。核验上下文关闭失败由原Owner保留，不能释放容量或报告已清理。原应用安装PE签名合同不增加Catalog回退。

实际Job全部成员（最多64）逐个核对原Token／包SID／能力／Job及原固定工作负载或严格系统宿主镜像。inspect的同一PID快照报告角色和冻结摘要，元数据本身不是授权；这观察文件映像身份，不认证任意进程内存，也不构成持续效果围控或业务终态证明。第1轮固定2与实际4的失败保留；本轮测试要求两个明确工作负载、全部额外宿主真实身份、完整PID覆盖及全部停止，不以总数2→4替代验证。44项目标已全通过且零skip，独立审查／完整门禁／实际CI仍待进行。

停止字符串依旧不是业务终态证明，包装器保持TERMINATED_UNVERIFIED／UNKNOWN。仅在本机自有树及IO已收束后才清理自身profile。profile删除、句柄关闭和容量释放分别检查；失败保留未关闭句柄及容量，不能因profile已删除而假报全部清理。失败启动若清理不确定，返回主进程私有的原生retainedOwner及原创建名称，只能重试同一实例资源清理，不授予运行、Task终态或Lease释放。缺少可用清理回执的异常仍报告INCOMPLETE及自有名称；这不是对恶意同用户主进程或任意整机回滚的完整保护。

独立Ed25519公钥必须由受信安装配置提供，禁止取自待验包／renderer。认证字节清单完整匹配根内文件，拒绝遗漏、多出、错签名者、重解析点、硬链接及同长篡改；原生文件句柄限制写入／删除并复核实际字节。PE信任要求WinVerifyTrust明确零返回、精确叶签名者、缓存中的链／撤销验证及状态关闭成功，缺缓存证明也拒绝。不修改系统证书或防火墙。main私有来源绑定只证明本验证器创建的同一锁定闭包，当前unsigned主程序的bootstrap信任、安装分发、实时授权、每Attempt效果及可信终态／Lease仍须独立提供。

第1轮历史：当时零能力候选的网络／自有后代正例仍失败，WSAStartup10107及CreateProcess5原样保留。用户一次授权的测试专用registryRead比较中，真实令牌精确单一SID检查通过，固定key访问5→0、WSA初始化成功且直接连接仍拒绝10013，自有后代创建成功；定位本机合成探针的零能力初始化兼容性缺口，不推广为旧ACK首因或这两处key各自的完整依赖证明。首次比较因Job实际4成员而预期2失败，当时额外2个进程的镜像未采集；逐成员实际包SID／低完整性／能力及Job验证不替代镜像分类或外部Broker约束。原数量断言不放宽。源码及构建104文件已按SHA恢复，原生产零capability、原网络断言／45000ms、旧失败及全部MAX3保持；该次诊断预算耗尽，没有生产能力授权。

第1轮后续采集历史：获批一次成员身份采集将额外两个实际成员定位为System32/conhost.exe，句柄下完整SHA一致、实际包SID／能力／低完整性／Job均匹配；只读同SHA文件查询为Valid／Catalog／Microsoft Windows。原生内嵌WinVerifyTrust为TRUST_E_NOSIGNATURE，不能将其误报为已通过Catalog验证，也不能将该系统helper观察升级成应用安装的签名合同。finally确认4个已记录PID退出及profile清理，数量断言依然失败，源码／产物已恢复；业务终态／Lease仍未授权。允许精确基础registryRead及严格冻结／认证OS helper的生产策略当时只是待批提案，未改变当时零能力、原断言或旧阻断。

## TASK-889 文件效果与私有MCP通道（未启用正式运行）

运行期基线按本次用户明确批准固定原审核worktree，源HEAD只作启动条件，源分支移动不授予更换基线的权限。main保留原生审核目录及Git标记／HEAD／commondir／回链／配置／松散任务ref的只读、不共享写入或删除的句柄；先持有再解析有界UTF-8内容，拒绝重解析点、硬链接、短名替代及不支持的配置间接来源。持有原项目公共Git目录身份，逐效果认证同一私有固定实例，不把SQLite事务、重复Git读取或目录监听当成外部文件冻结。最终授权检查后携带原ACK剩余时长进入原生操作，时钟回退、过期、撤销或未知结果拒绝新效果；关闭不确定不得签发排空凭据或释放Lease。后续验收／合并另须核对源项目并重新审阅。

已完成的管道读取在自有关闭前须于原生worker核对实际原进程／Token／Job／镜像；关闭时丢弃待交付字节，仅明确自有取消可分类BROKER_CLOSED，真实peer／IO故障仍保持sticky并否决排空。独立认证运行闭包的桥接EXE必须来自精确构建成员并在物理app.asar.unpacked目录固定；unsigned包不能转化为可信安装证明。

新建管道只为main用户、SYSTEM、管理员及本Attempt包SID设置显式权限；包SID仅有0x00100003读写数据／同步权限，不包含FILE_CREATE_PIPE_INSTANCE，不添加ALL APPLICATION PACKAGES或通用网络能力。实际连接身份由持有原进程句柄、原Token／包SID、Job和镜像联合判断，名称不是认证秘密。受限桥接只转发有界UTF-8 JSONL，不读取DB／WinCred、不执行命令。

真实文件效果还须经过ProtectedProposalAuthority原审批MAC、原加密回执及当前数据库最终即时事务守卫；不能用verifyClaimedContext布尔或renderer快照代替。文件根来自原回执及托管worktree原行，原生句柄保持目录custody，逐级相对打开，拒绝穿越、绝对路径、ADS／设备、.git、重解析点和硬链接；相关边界仍须独立审查。Bridge成员必须来自独立认证的完整安装清单，unsigned打包选择清单不提供bootstrap信任。

排空仅证明本Broker接纳的IO收束。停止后不再接纳新效果，任何断连、失败提交或关闭不确定均不能提供完整排空凭据；已授权文件效果未知时原Attempt隔离、Lease保留，重启不重放。原生Job观察、管道关闭或该凭据均不能单独授权业务终态／Lease释放。TASK-888及所有旧失败／BLOCKED／上限保持，真实Codex／DSH及Electron沙箱安全延期不覆盖真实Electron功能门禁。
