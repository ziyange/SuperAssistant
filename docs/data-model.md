## TASK-884 请求绑定实现契约

迁移036增加decision_request_bindings不可变身份元数据，不含业务状态或请求正文。它绑定Decision、原Attempt、会话摘要、请求／载荷会话HMAC及原授权摘要，禁止更新、删除和REPLACE；同一会话请求唯一。旧Decision不补造来源。原生保存仍由原Decision事务及Outbox负责，客户端不确定后保持UNKNOWN／RECONCILING，重启不重新绑定或重派。

# Super Assistant data model
# TASK-820 protected Proposal authority boundary
# TASK-821 Proposal authority identity
# TASK-822 controlled Proposal-parent transition

TASK-823 established the isolated design: protected authorization must bind the exact authenticated encrypted Proposal, main-owned native consent, current catalog and baseline to an atomic Grant/Task/Attempt/Lease/Outbox transaction. A ciphertext-envelope fingerprint, if used for persistent identity, is a versioned local verifier and must never be substituted for the Proposal SHA-256 on SAI. This is a design constraint, not a claim that protected execution is available.

The protected-execution prototype maps the single H1 reviewed WorkItem to an independently generated opaque control-plane WorkItem ID; the original reviewed ID remains inside the encrypted Proposal. Any future dispatch or evidence reader must authenticate that encrypted Proposal and bind its sole required item to the opaque ID rather than assuming the two IDs match. The prototype remains unavailable to the production execution route.

## 033 正式迁移边界

TASK-861 将原有 `033-protected-execution` 纳入默认迁移链；不修改历史 SQL。033 仅建立受保护绑定、上下文、加密回执和状态约束，不读取凭据、不审批、不派发。持久升级沿用验证备份、并发提交检测、独占事务和完整性检查；仅 032 的受控重建可以临时关闭外键，033 单独升级保持外键开启。失败保留原库和备份，不自动覆盖恢复；没有历史登记的手动安装实验库拒绝重复安装而不是猜测补登记。同号迁移不得替换其规范名称或 SQL，重开已迁移库不得生成新的 Attempt 或外部执行。本任务只验证迁移前置条件，不构成正式桌面接线、独立进程恢复或 H1 验收。

## 受保护 Attempt 中断隔离

TASK-862 的 main-only 恢复契约先验证活动 local-owner Workspace、原加密封装、审批 HMAC 和完整关系，再在一个 SQLite 事务内隔离已领取或已回执的非终态。领取无回执时，原 Outbox 变为 RECONCILING 并清除旧 claim，原 Attempt 变为 UNKNOWN；已确认的 Outbox 不重排。已有 UNKNOWN／RECONCILING 幂等保留，未领取 PENDING 和终态不被覆盖。此操作不需要重新授权，不使用原进程内存中的 claim token，不创建密钥、Grant 或 Attempt，不更改／释放 Lease，也不证明进程已终止。随后只读观察仍认证原回执及主体；缺回执或不能证明结果时继续隔离。该契约不启用正式桌面执行，也不把观察结果直接写为终态。

认证等待前捕获原 Attempt／Outbox 状态和 claim；事务内复核活动 Project 与原状态，不能把等待期间新领取或新 ACK 当作旧中断。另一个恢复器已对同一投递完成隔离可以幂等接受。上游尚未连接或客户端已关闭时，本地认证隔离仍先执行，随后返回无观察结果；上游健康不成为本地 UNKNOWN 的前置条件。

TASK-863 限定正式启动的通用恢复：Outbox 与运行中 Attempt 都必须关联同一 Workspace／Project 下明确 LEGACY 的 Proposal 身份。PROTECTED、缺失或错配来源不能由通用路径改写；无注册表直接失败，后半段更新出错则回滚前半段隔离。该来源分流不加载凭据、不派发，也不替代受保护路径的认证恢复。

第3轮在同一启动写事务、两段通用更新之前复用共享Owner解析器，验证精确Workspace键仍属于活动local-owner。驱动解码后的身份不能重绑到其他Owner；NULL／空串／BLOB及坏字节重绑失败时整库不变，不能清旧claim或更新外部Attempt。原无Owner／锁定／歧义零计数策略、合法Unicode及Legacy幂等恢复保留；这不提供上游终态或进程终止证明。

不可变 `protected_execution_bindings` 优先于 Task 当前关联的来源。启动在同一 immediate 事务内、两段通用更新之前核对原绑定的 Attempt／WorkItem／Task／Proposal／Grant 身份及 Workspace／Project；原绑定或当前 Task 属于本地作用域且身份冲突时抛出 `RECOVERY_AUTHORITY_CONFLICT`，包含合法 Legacy 记录的整批保持不变，不能通过改挂合法 Legacy Proposal／Grant 将原受保护 Attempt 降级。

The draft protected execution context records a SHA-256 fingerprint of the displayed Project and executable identity (including path, generation, file fingerprint and Git baseline), separately from the encrypted Proposal envelope fingerprint. These hashes are consistency markers, not keyed approval proofs or SAI Proposal digests. A future dispatcher must independently authenticate the Proposal, validate native approval provenance and recheck the current executable, Git baseline and Lease; a database binding alone never authorizes dispatch.

The isolated protected issuer uses a domain-separated keyed authentication tag over the immutable protected approval record. Only the tag, not the vault key or raw Proposal content, is stored. The tag must be verified against freshly authenticated ciphertext and exact persisted fields before replay or dispatch. It is not a defense against a compromised main process, a malicious same-user principal with access to the key, or rollback to an earlier valid database snapshot.

TASK-838 adds a main-process protected Proposal registry: after authenticating
the exact encrypted envelope, it inserts `proposal_authority_refs` and
`protected_proposal_bindings` together or accepts the exact existing pair.
Partial or conflicting pairs fail closed and are not silently repaired. This
operation persists identity metadata only; it creates no Grant, Task or Attempt
and does not yet connect the production review or execution route.

TASK-839 stages a current local goal draft into encrypted Proposal storage and
the protected registry. The registry independently authenticates the envelope
and rejects it unless it matches the captured draft. TASK-840 additionally
checks the main-owned draft's identity and lifetime in the registration
transaction. Discard after commit can still leave an encrypted identity even
though staging returns failure; it is not consent or authorization and must not
by itself make a production confirmation action available.

TASK-842 composes protected staging and native confirmation as one main-only
goal command. The same exact live draft is an additional transaction guard for
Grant and initial Attempt creation and guarded replay; it is not authorization.
This remains unavailable through production IPC until key custody and process
ownership are proven.

Migration 032 rebuilds the Grant and Task Proposal foreign keys to the shared authority identity while retaining legacy rows, rowids and dependent references. Unknown or altered target-table schema blocks migration. At schema 032 protected identities cannot create or update Grants or Tasks. Migration 033 adds the scoped protected execution binding required by the isolated issuer; the production execution route remains disabled pending its independent trust and containment gates.

Migration 031 adds a common identity registry and protected encrypted-payload binding; migration 032 performs the later foreign-key rebuild with exclusive ownership, backup and integrity checks. Legacy Proposal rows are backfilled and future legacy inserts create a same-scope identity atomically. Protected bindings contain neither Proposal text nor raw digest and are not authorization.

The informational protected Proposal check captures the linked reservation and exact envelope before asynchronous decryption, then rechecks them with current Project/Agent/Function facts in an immediate SQLite transaction. Its result is not a Grant, executable Attempt, live Git baseline lock or native approval and cannot authorize a later write.

> TASK-811 introduces an isolated encrypted full ProposalVersion repository with domain and digest validation. A recovery result of UNRESOLVED may follow a successful cryptographic reservation link when the decrypted Proposal fails semantic validation; LINKED alone never proves Proposal validity or authorization. Legacy plaintext Proposal records remain unchanged; user input, Grants and execution are not connected until their independent safety prerequisites are met.

> TASK-810 specifies recovery of an already committed encrypted payload by reading its existing key, authenticating the exact envelope and linking the matching reservation inside an immediate SQLite transaction. It never creates or replaces keys and does not enable the desktop Proposal or execution flow.

> TASK-807 connects the isolated reservation journal and encrypted payload store only through a test vault port. Uncertain effects are not retried; this is not a production WinCred provider or an enabled Proposal flow.

> TASK-805 introduces an isolated, durable key-reservation journal before any future WinCred write. Ambiguous reservations remain unresolved; no automatic key retry or deletion is permitted. The journal is not connected to the Proposal flow or a production vault.

> Protected task content: [ADR-008](decisions/ADR-008-protected-task-content.md) defines an additive AES-GCM envelope and Windows Credential Manager key boundary. The isolated foundation is not yet connected to production Proposal, Grant, recovery or user input. Existing plaintext records and backups are not migrated by this change; actual credentials remain prohibited in SQLite.

### TASK-797: immutable draft Agent generation

Migration 028 adds `draft_agent_generations`, an append-only one-to-one
binding from a new local Proposal draft to its Agent and positive row version.
The draft and binding are inserted atomically; existing drafts are not
backfilled and cannot be reviewed until recreated. The main process validates
the binding again inside the final immediate review transaction. This local
version check is not proof against database rollback or a privileged database
writer and is not executable provenance.

Migration 021 adds a Workspace-scoped local Codex registration with one
stable Agent reference, selected canonical executable path and observed
version. It is additive. The linked durable Agent remains UNAVAILABLE/PAUSED:
cached registration is not live health or a Function capability.
An unlinked legacy Agent named Codex is not silently adopted or duplicated:
registration fails closed until its identity can be reconciled explicitly.

Explicit Project-to-Codex assignment updates `default_agent_id` inside one
Workspace-scoped transaction and increments Project snapshot and row versions
only when the assignment changes. Repetition is idempotent; an existing
different Agent is not overwritten by this action.

### Outbox claim fencing

Migration 019 adds a nullable, unique claim token to each Outbox row. Only
the holder of the current token may acknowledge or mark an active claim
uncertain. Interrupted claims move to RECONCILING and their nonterminal
Attempts to UNKNOWN; they are not automatically requeued.

Migration 027 adds a nullable SHA-256 claim fingerprint to immutable Codex
start receipts. New receipts bind the original Attempt and claim before the
start call returns; historic receipts remain null and are never backfilled.
The private owner can mark the matching nonterminal Attempt UNKNOWN before
or after acknowledgement. That transition also moves pending or in-flight
subsequent Outbox messages to RECONCILING and clears their claim tokens in the
same transaction. It never changes a terminal Attempt or releases the lease.
This supports original-Attempt recovery but is not proof of process termination
or authorization to redispatch.

TASK-881的通用Codex重连只返回原Attempt的main-only观察数组，每项为attemptId及OBSERVED_COMPLETED／OBSERVED_FAILED；该数组不持久化，也不是状态或授权来源。原回执、注册身份、Proposal／Grant关系及等待后的状态／序列仍需复核；全部等待结束、返回整批之前，再于同一同步事务统一复核候选，后续回执等待期间失效的先前观察也必须排除。仅上游终态声明不能更新execution_attempts，合法UNKNOWN／RECONCILING观察前后整库字节保持，Outbox／Grant／Lease／回执不变；重复读取不重派。独立进程树终止、效果及产物验收证据齐备后的终态／Lease事务仍是后续交付，不能以本只读修复声称完成。

## H1 Project catalog persistence contract

TASK-731 makes the Project catalog list Workspace-scoped and makes registration
idempotent for the existing Workspace/canonical-key uniqueness constraint.
Re-registering an equivalent key returns the unchanged existing Project, not a
new Project or metadata overwrite. Cross-Workspace rows remain isolated. The
caller is still responsible for validating and resolving filesystem paths before
passing them to the repository; this contract does not claim UI integration.

## H1 onboarding persistence

TASK-729 adds SQLite migration 018 with a singleton onboarding state. An absent
row means onboarding is incomplete; a present row contains a constrained 0/1
completion flag. The desktop main process owns reads and writes through the
existing onboarding IPC port. No secrets or user-entered content are stored.
This is an implementation contract under development, not an acceptance claim.

## PHASE-007 Team authority foundation

`team_workspace_records` is the PostgreSQL authority record for a Team
Workspace. `team_workspace_events` is append-oriented and scoped by Workspace
with a unique monotonically assigned sequence per Workspace. The Task-711
repository does not use Team-mode SQLite as a write fallback; authority loss
returns an unavailable state for both protected reads and writes.

`team_sessions` stores an opaque session reference, actor, Workspace, expiry
and optional revocation time; it never stores an OIDC token or PKCE verifier.
`team_memberships` is keyed by Workspace and subject, with a constrained role
projection. Invitations remain short-lived server-side facts and acceptance
creates a scoped membership record exactly once.

TASK-713 adds `team_role_assignments(workspace_id, actor, role)`,
`team_credential_references(credential_ref, owner_actor, workspace_id,
rotation_due_at, revoked_at)`, `team_approval_policies(proposal_digest,
workspace_id, policy_version, requester, eligible_approvers, quorum)`,
`team_approval_records(proposal_digest, approver, approved_at)`, and
`team_grants(grant_ref, workspace_id, requester, proposal_digest, approvers,
issued_at, consumed_at)`. The role and approval records are Workspace-scoped;
the approval-record primary key makes each approver distinct and the Grant's
Proposal-digest uniqueness makes quorum issuance single-shot. No table accepts
a credential value or bearer token.

TASK-870 增加正向迁移 034：`desktop_display_settings` 是当前桌面用户配置文件的显示时区唯一来源，单例包含版本、IANA 时区、本地 Owner 与 UTC 修改时间；未保存时只读返回 UTC／版本 0，不创建记录。`desktop_display_setting_changes` 按版本追加前后时区、前后版本、Owner 与 UTC 时间，禁止更新、删除和替换；最近 20 条投影不删除完整历史。即时事务执行版本比较、当前值保存和审计追加，同值重试零写入，过期不同值返回冲突；读取发现当前记录与最近审计不一致时拒绝。显示偏好不属于 Workspace 执行授权，不修改业务 UTC 时间、Proposal、Grant、Lease 或回执。

`team_governed_records` supplies a Workspace-scoped retention/export inventory;
`team_legal_holds` always dominates expiry. `team_retention_dry_runs` preserves
policy evidence, `team_retention_grants` binds one destructive action to an
actor, record, policy and expiry, and `team_retention_audit` appends its result.
The Grant's `consumed_at` compare-and-set prevents a second deletion.

SQLite is the H1 authoritative store. External identifiers are UUIDv7 strings; timestamps are UTC ISO-8601 with millisecond precision; mutable records use an integer `row_version` for optimistic concurrency. Enumerations are stored as uppercase stable codes. JSON payloads carry a schema version and are validated before persistence.

### PHASE-001 migration 001 foundation slice

`TASK-103` introduces transactional migration `001-foundation` with
`schema_migrations`, `workspaces`, `agents`, `projects`, `functions`, and
`version_references`. Foreign keys are enabled on every SQLite connection. The
Project presentation path is retained as normalized slash-separated text while
a separate lower-cased `canonical_key` enforces one Project identity per
Workspace. `version_references` reserves immutable Agent, Function, Template,
protocol, and snapshot version vocabulary; this phase records Function version
references without implementing Template behavior. Agent rows carry only an
opaque nullable `credential_ref`, never credential material.

### PHASE-001 migration 002 Project slice

`TASK-104` adds forward-only migration `002-project-metadata`: metadata and
its `DISCOVERED | USER` provenance are stored separately from the Project
identity, while managed-worktree records bind Project, Task, canonical path,
branch, baseline commit, resource key, and safe disposition. The migration
does not rewrite migration 001 or introduce execution-attempt records.

## Required core records

The approved model contains twelve named persistent records. Their names are stable engineering vocabulary and must not be replaced with adapter-specific terms:

| Record | Aggregate role |
|---|---|
| `Workspace` | Ownership and future tenant boundary |
| `Project` | Long-lived project context and resource identity |
| `Agent` | Registered executable worker identity and status |
| `ProposalVersion` | Immutable proposed execution and approval subject |
| `AuthorizationGrant` | Immutable authority bound to one ProposalVersion |
| `Task` | User-visible goal aggregate |
| `WorkItem` | Schedulable responsibility inside a Task |
| `ExecutionAttempt` | One immutable execution try for a WorkItem |
| `Decision` | Single authoritative human-decision record |
| `ArtifactVersion` | Immutable version of produced content |
| `ProjectChange` | Append-only record of a Project effect or compensation |
| `ResourceLease` | Fenced ownership of a protected resource |

`Function` is an additional core entity because Agent capability, input/output compatibility, side-effect classification, and version pinning cannot be represented safely as unversioned Agent metadata. `Capability`, dependency, Activity/Human History, Inbox/Outbox, and adapter correlation are supporting records.

### PHASE-005 migration 014 monitoring events

`TASK-501` adds forward-only migration `014-monitoring-events`. A
`RawMonitoringEvent` retains Workspace, Project, source identity, source
idempotency key, occurrence time, type, raw payload, and a lower-case SHA-256
payload digest. `(source_id, source_key)` is unique, so repeated delivery
returns the original immutable raw record. A `NormalizedMonitoringEvent` is
bound to one RawEvent and a positive schema version; a raw event has at most
one normalized record per schema version. Both tables reject updates and
deletes through immutable triggers.

### Workspace

Fields: `workspace_id`, `owner_id`, `name`, `status`, locale, timezone, creation/update timestamps, and `row_version`.

Status is `ACTIVE | LOCKED | ARCHIVED`. H1 has one active local Workspace. `LOCKED` permits recovery/read-only access but no new side effect; `ARCHIVED` is historical. H2 retains the same scope for more Agents. H3 adds memberships and roles without changing existing ownership or identifiers.

### Team authority migration

For a Team Workspace, PostgreSQL records `team_workspaces(workspace_id,
payload)` and append-only `team_audit(audit_id, payload)` under one Team
authority. A local export is backed up, imported with idempotent primary-key
upserts, then validated by record count and deterministic SHA-256 digest before
the authority state may change from `LOCAL` to `TEAM`. A validation failure
retains or restores `LOCAL`; no SQLite/PostgreSQL dual write is permitted. The
service does not expose writable Team commands before `TEAM` cutover proof.

### Agent

Fields: `agent_id`, `workspace_id`, runtime/adapter reference, name, category, labels, `agent_version`, Connection, Availability, health expiry, enabled flag, and `row_version`.

Connection is `CONNECTED | AUTH_REQUIRED | UNAVAILABLE | DISABLED`. Availability is `AVAILABLE | SATURATED | PAUSED | ERROR`. `DISABLED` or nonconnected Agents cannot be `AVAILABLE`; connection problems have UI precedence.

### Function

Fields: `function_id`, `agent_id`, stable name, description, input/output schema digests, side-effect class, required authorization actions, `function_version`, compatibility range, and enabled flag.

Lifecycle is `ACTIVE | DEPRECATED | DISABLED | INCOMPATIBLE`. An active ExecutionAttempt pins the Function and schema versions. An incompatible Function change blocks affected WorkItems; it never mutates their snapshot.

### Capability

Fields: `capability_id`, type (`SKILL | MCP | TOOL | PLUGIN | API`), provider, version, Project scope, availability, configuration reference, and metadata schema version.

Function-to-Capability is many-to-many and versioned. Capability availability alone never grants permission.

### Project

Fields: `project_id`, `workspace_id`, name, description, normalized workspace/repository identity, default branch, technology metadata, status, default Agent references, snapshot version, and `row_version`.

Status is `INITIALIZING | ACTIVE | PAUSED | ARCHIVED | ERROR`. Only `ACTIVE` permits a new mutating Task. A Project with an active Task cannot be archived; archive preserves all historical relationships.

### ProposalVersion

Fields: `proposal_id`, monotonically increasing `proposal_version`, goal, referenced Project/Agent/Function snapshots, WorkItem graph, resource intents, authorization scope, reconfirmation triggers, acceptance criteria, risk level, status, digest, creator, and timestamps.

Status is `DRAFT | AWAITING_CONFIRMATION | APPROVED | PREFLIGHTING | READY | INVALIDATED | REJECTED | EXPIRED`. Each version is immutable after presentation. Approval applies to one digest only.

### H1 candidate structural boundary

TASK-780 adds a separate, unpersisted H1 candidate shape. Its fields are
`objective`, `workspaceId`, `projectId`, `agentId`, `functionId`,
`projectSnapshotVersion`, `agentVersion`, `functionVersion`,
`capabilityVersion`, `baselineCommit`, `capabilities`, `workItems`,
`resources`, `allowedActions`, `forbiddenActions`,
`reconfirmationTriggers`, `risk` and `acceptanceCriteria`. Capabilities
carry nonempty `id` and `version`. Exactly one required WorkItem carries
`id`, the same Project/Agent/Function IDs, `objective`, `required: true`,
and empty `dependencies`. Resources carry `key` and `intent: READ | WRITE`;
acceptance entries carry `criterion` and `evidence`. Risk is
`LOW | MEDIUM | HIGH | CRITICAL`. Arrays other than forbidden actions must
be nonempty; action values are the existing GoalAction enum and at least one
allowed action must be side-effecting. Allowed and forbidden sets cannot
overlap. Unknown fields and whitespace-only strings fail.

TASK-781 additionally requires `createdAt`, `expiresAt` and `deadlineAt`
as valid canonical UTC timestamps with millisecond precision. Expiry and
deadline must each be later than creation. A required strict `budget` object
contains positive safe-integer `maxDurationMs`, nullable nonnegative
safe-integer `maxTokens`, and nullable `maxCost` with nonnegative safe-integer
`minorUnits` and a three-uppercase-letter `currency` code. Null means no
limit was supplied; it does not authorize unlimited consumption. Currency
syntax alone does not establish a real currency or an enforceable budget.

This shape is not a persisted ProposalVersion, digest, Grant or approval.
Parsing does not establish entity existence, capability availability, resource
containment or a measurable outcome. The existing persisted ProposalVersion
and historical digests remain unchanged. Later integration must perform those
checks using trusted facts before any review, authorization or dispatch.

### PHASE-002 migration 003 Proposal and authorization slice

TASK-783 adds a separate immutable local candidate-draft table. A generated
draft ID, local Workspace/Project references, JSON payload, and SHA-256 checksum
of its exact stored bytes are persisted after the local catalog check in one
transaction. This checksum is not an RFC 8785 authorization digest. Retrieval
requires the active unique local Workspace and validates checksum and schema.
No draft is an approved ProposalVersion, Grant, Task or Attempt. The draft
store is not exposed through IPC or UI; callers must not put secrets in it.

TASK-785 requires the candidate's exact full commit ID to match Git HEAD
at the canonically registered local Project root before creating a new draft.
The scoped path is read with catalog facts, Git runs outside the SQLite
writer transaction, and those facts and the path are checked again before
insert. Existing drafts are read as immutable history, not as evidence of
current HEAD. Approval and dispatch must obtain their own current evidence.

Migration 024 adds optional immutable full H1 review payloads to versioned
Proposals without rewriting legacy digests. The full parsed candidate is a
field in the canonical digest input, not a separate unbound checksum. The
fixture authorizes only such full versions. The migration also records one
private immutable Thread/Turn binding per fixture Attempt; missing binding
does not imply a turn was never started.

`TASK-201` adds forward-only migration `003-proposal-authorization`.
`proposal_versions` persists the Workspace, Project, Agent, Function, snapshot,
capability, baseline, action scope, UTC lifetime and canonical
`sha256:<lowercase-hex>` digest. SQLite rejects updates and deletes through
immutable-record triggers. `authorization_grants` binds one actor plus
idempotency key to one Grant; duplicate confirmation returns that existing
Grant. No Task, WorkItem, Attempt, command, lease, or execution record is
created in this migration.

### Task

Fields: `task_id`, `workspace_id`, approved ProposalVersion, AuthorizationGrant, goal, explicit control state, derived status, status reason, creation/completion timestamps, and `row_version`.

Status is `PENDING_CONFIRMATION | QUEUED | RUNNING | WAITING_USER | PAUSED | BLOCKED | COMPLETED | FAILED | CANCELLED`. Derived status is rebuildable from child records and explicit pause/cancel flags.

### WorkItem

Fields: `work_item_id`, `task_id`, Project, assigned Agent, pinned Function/version, objective, required flag, inputs, expected outputs, acceptance criteria, dependency edges, status, current ExecutionAttempt, and `row_version`.

Status is `WAITING | RUNNING | WAITING_INPUT | WAITING_USER | COMPLETED | ACCEPTANCE_FAILED | BLOCKED | FAILED | CANCELLED`. A retry creates a new ExecutionAttempt. A materially changed objective creates a remediation WorkItem in the same Task.

### Decision

Fields: `decision_id`, `task_id`, source WorkItem/Agent, risk level, facts, options, impact, recommendation and rationale, deadline policy, status, resolution, resolver, resolved time, and `row_version`.

Status is `OPEN | RESOLVED | CANCELLED`. Timeout produces reminders/escalation metadata and does not auto-resolve. Super Assistant and Task Detail read the same row.

PHASE-003 `TASK-301` establishes the first durable slice: Workspace, Project,
Task, WorkItem, question, L3/L4 level, stable fingerprint, immutable first
resolution, resolver, and timestamps. Its resolution transaction reads the
originating Attempt and creates one durable `resume` Outbox command only when
the Attempt is not `UNKNOWN` or `RECONCILING`. The later Decision content and
Human History work adds the remaining presentation and audit fields without
creating a second Decision authority.

### ArtifactVersion

Fields: `artifact_version_id`, `logical_artifact_id`, `task_id`, WorkItem, ExecutionAttempt, logical name, immutable ordinal, type, MIME/format, display mode, storage locator, byte size, SHA-256 digest, inherited policy scope, status, and timestamps.

Status is `AVAILABLE | QUARANTINED | ROLLED_BACK | RETENTION_HOLD | DELETED_BY_POLICY`. New execution output creates a new version. Policy deletion removes content only after retention rules allow it and retains audit metadata.

PHASE-003 `TASK-303` adds immutable acceptance evidence keyed to one Task,
WorkItem, Attempt, ArtifactVersion, evaluator, outcome, and timestamp. An
ArtifactVersion cannot be reused for acceptance under another WorkItem. A
Task reaches completion only when each required WorkItem is accepted with its
own evidence and no Decision remains open; a rejection identifies repair work
under that same Task rather than creating another top-level Task.

### ProjectChange

Fields: `change_id`, Project, Task, WorkItem, ExecutionAttempt, Agent, type, affected resource keys, baseline/result revisions, Commit/PR/config references, AuthorizationGrant, status, original ProjectChange reference, and timestamps.

Status is `APPLIED | ROLLED_BACK | FAILED | UNKNOWN`. Rollback inserts a new compensating Change and marks the original `ROLLED_BACK`; neither record is erased.

## Remaining required execution records

### AuthorizationGrant

Stores `grant_id`, actor, ProposalVersion digest/identity, allowed actions and resource patterns, credential references, budget, validity window, revocation state, and decision evidence. It is immutable; revocation is a separate event. Confirmation uses `(actor_id, proposal_id, proposal_version)` as an idempotency boundary and creates at most one active AuthorizationGrant.

Effective state is `ACTIVE | EXPIRED | REVOKED | CONSUMED`. Expiry and revocation prevent new dispatch but do not erase authority evidence for an already recorded side effect. A single-use Grant becomes `CONSUMED` when its first covered ExecutionAttempt is atomically created.

TASK-779 enforces at most one `ISSUED` Grant for each actor and immutable
ProposalVersion with a SQLite partial unique index. Distinct confirmation
keys for that same authority resolve to the existing issued Grant; conflicting
reuse of a key remains rejected. The transaction persists every accepted key
in `authorization_confirmation_keys`, including alternate keys, and the
migration backfills original keys. Consumed, revoked and explicitly expired
records remain immutable history and permit a separately authorized new Grant.
An expired but still ISSUED record blocks replacement until a lifecycle
operation changes its state. Migration fails without modifying duplicate
historic grants and the existing pre-migration backup remains available.

### ExecutionAttempt

Stores `attempt_id`, WorkItem, ordinal, `request_id`, `idempotency_key`, adapter correlation reference, pinned snapshots, state, last contiguous event sequence, result/error, start/end times, and reconciliation evidence.

State is:

```text
CREATED → DISPATCH_PENDING → DISPATCHED → RUNNING
RUNNING → WAITING_INPUT | WAITING_USER | SUCCEEDED | FAILED | CANCELLING
DISPATCHED | RUNNING | CANCELLING → UNKNOWN → RECONCILING
RECONCILING → RUNNING | SUCCEEDED | FAILED | CANCELLED | NOT_STARTED
CANCELLING → CANCELLED
```

`SUCCEEDED`, `FAILED`, `CANCELLED`, and `NOT_STARTED` are terminal. `UNKNOWN` and `RECONCILING` are never dispatchable. A successor ExecutionAttempt is allowed only after the prior ExecutionAttempt is terminal; `NOT_STARTED` proves that the prior dispatch had no side effect.

### ResourceLease

Stores normalized resource key, owner ExecutionAttempt, fencing token, mode, acquisition/expiry/renewal time, and release reason. An adapter must present the current fencing token before any write. Expiry initiates reconciliation; it is not permission to redispatch.

The SQLite H1 lease uses nullable renewed_at and expires_at: new leases
persist canonical UTC timestamps and a 30-second window. Migrated legacy
leases retain null expiry, fail write authorization and remain blocking.
Renewal checks owner, fencing token, ACTIVE state and a non-rollback trusted
clock strictly before expiry. Expiry never automatically releases a lease.
The persisted last_observed_at high-water mark advances on checks, including
an expired observation, so an observed clock rollback after restart fails
closed. Unobserved clock jumps cannot be detected from wall-clock data alone.

State is `PROVISIONAL | ACTIVE | RELEASING | RELEASED | EXPIRED | QUARANTINED`. Only `ACTIVE` authorizes a write. A monotonically newer fencing token invalidates all older holders even if a stale process survives.

PHASE-001 and PHASE-002 implement the H1 foundation slice only: one Task-owned worktree lease, a monotonic token, durable owner/baseline/branch facts, and write-time token verification. PHASE-004 alone accepts hierarchical resource normalization, cross-WorkItem conflict detection, fairness, canonical multi-lease ordering, and deadlock prevention.

## Supporting records

### Connection and Availability

`ConnectionObservation` stores Agent, Adapter/Runtime identity, state (`CONNECTED | AUTH_REQUIRED | UNAVAILABLE | DISABLED`), reason, observed time, expiry, and evidence source. `AvailabilityObservation` stores state (`AVAILABLE | SATURATED | PAUSED | ERROR`), capacity, active count, observed time, expiry, and reason. The Agent row holds their current projections; observations remain append-only for diagnosis.

A stale Connection is treated as `UNAVAILABLE`, never optimistically connected. `DISABLED`, `AUTH_REQUIRED`, and `UNAVAILABLE` cannot combine with effective `AVAILABLE`. Connection failure has presentation and scheduling precedence over Availability.

### Activity and Human History

Activity stores normalized Agent and system events keyed by ExecutionAttempt and sequence. Human History stores ProposalVersion confirmations and Decision resolutions keyed by actor and source version. They remain distinct, append-only, and cross-referenceable by Task/Decision IDs.

PHASE-003 `TASK-302` persists both streams separately with append-only SQLite
triggers. Activity ordering is unique by `(attempt_id, sequence)`; Human
History preserves actor, action, source version, and timestamp. ProjectChange
uses the same append-only rule: compensation inserts a linked successor that
references the original Change and never rewrites historical revision lineage.

### WorkItemDependency

Stores `predecessor_id`, `successor_id`, type (`SEQUENCE | ACCEPTANCE | DATA`), required outcome, and graph version. A transaction validates acyclicity before activating a ProposalVersion.

### Inbox and Outbox

Outbox stores durable commands in the same transaction as domain intent. Inbox stores consumer, message ID, payload digest, processing result, and applied time. Uniqueness on `(consumer_id, message_id)` enforces deduplication. ExecutionAttempt events additionally enforce uniqueness on `(attempt_id, sequence)`.

### AdapterCorrelation

Stores private upstream identifiers, protocol version, worker instance, and reconciliation cursor. It is inaccessible to UI/product modules and never changes product identity.

## H1 recovery and local audit export

TASK-869 复用现有 audit_exports，不增加表。旧 audit:sha256 ID 对应紧凑 JSON 的 Activity-only 快照，保留原值并标注缺少原生确认信息。新 local-activity-v1:sha256 ID 来自版本、Workspace、Project 和有序安全活动投影的内容摘要，不含生成／确认时间，用于幂等。records_json 第一项为 LOCAL_AUDIT_APPROVAL（本地 Owner、ACTIVITY_SNAPSHOT 目的、确认时间、内容摘要），其余为规范事件标签及原 Task／WorkItem／Attempt／Grant／Proposal 关联的活动元数据；整体仍由 createAuditExport 计算保存摘要。生成时间等于确认时间，记录数包括确认记录，活动数单列；没有凭据、原始日志、问题／答案或任务目标。读取先核对 BLOB 字节大小、紧凑 JSON 无歧义形状、摘要及原关联；不根据一个哈希声称数据库受信任。新建及 V1 格式最多 1000 条活动；旧格式不套用此数量上限，仍须逐条验证；每份最多 1 MiB，列表读取 21 份检测截断、返回最近 20 份且窗口总量不超过 8 MiB。完整企业审计覆盖、外部文件包及保留策略不在此本地格式中。

`audit_exports` is an immutable local record containing the Workspace and
Project scope, generation time, governed-record count, SHA-256 checksum, and
redacted serialized records. It contains no credential value, token, password,
or secret. Recovery observations are not permissions: a missing durable result
keeps an ExecutionAttempt in `RECONCILING` and never creates a replacement
Attempt or dispatch authorization.

## Agent Template version

An Agent Template version is an immutable `(template_id, version)` record with
its name and pinned Function-version references. Active Work Items retain the
versions already approved for them; a later Template version is additive and
cannot rewrite H1 history.

## Work Item graph

A Task may own one immutable DAG snapshot of Work Item node identifiers and
directed dependency edges. Graph persistence rejects unknown nodes and cycles;
only nodes whose incoming dependencies are accepted are schedulable. A restart
reloads the same snapshot rather than inferring a new execution order.

## PHASE-004 resource scheduler

The scheduler records one active canonical resource owner and fencing token per
resource. It grants resources in canonical lexical order, blocks overlapping
writes before Adapter dispatch, permits disjoint claims concurrently, and
rejects writes carrying an old token.

## Quality evidence

Quality evidence is immutable and records Task, Work Item, executor Agent,
evaluator Agent, quality role and outcome. A database constraint and domain
validation require evaluator and executor to differ. Rejection references a
remediation Work Item under the original Task.

## Relationships

```text
Workspace ─┬─ Project ── ProjectChange
           ├─ Task ─┬─ WorkItem ─┬─ ExecutionAttempt
           │        │            ├─ ArtifactVersion
           │        │            └─ Activity
           │        ├─ Decision
           │        └─ AuthorizationGrant → ProposalVersion
           └─ Agent ── Function ── Capability

WorkItem ── Project
```

A Task may span Projects through WorkItems. Every WorkItem belongs to exactly one Task and one Project. Every ExecutionAttempt belongs to exactly one WorkItem. Every mutating ExecutionAttempt references exactly one valid AuthorizationGrant and ResourceLease set.

## State and consistency invariants

1. Task completion requires every required WorkItem accepted, required evidence present, and no open Decision.
2. Dependency graphs are acyclic and immutable per approved ProposalVersion.
3. A WorkItem has at most one nonterminal ExecutionAttempt.
4. `UNKNOWN` and `RECONCILING` ExecutionAttempts cannot be redispatched or replaced.
5. Inbox application, ExecutionAttempt reduction, Activity insertion, and derived child transition occur in one SQLite transaction.
6. Task status precedence is explicit cancel, explicit pause, unrecoverable failure, running, waiting user, blocked, complete, queued/pending.
7. Completed evidence is immutable; corrections append successor records.
8. Project archive requires no active Task and rejects new Tasks afterward.
9. Agent/Function/Project snapshot changes after approval invalidate preflight; they do not edit the approved ProposalVersion.
10. Authorization and Capability are independent: both must permit execution.
11. ArtifactVersion content must match its recorded digest before it becomes `AVAILABLE`.
12. Resource fencing protects writes even after a stale process survives lease expiry.

## Schema evolution and H1-H3 compatibility

- H1 migrations are transactional, numbered, forward-only in production data, and backed up before application. Rollback uses restore or a compensating migration, never ad hoc column deletion.
- Additive fields are nullable or have deterministic backfill defaults. Readers ignore unknown JSON fields and reject unsupported major versions.
- Renames use add, dual-write, backfill, dual-read, then deprecate. A field is removed only after all supported readers stop using it.
- H2 adds adapter types, monitoring records, and parallel scheduling without changing H1 public IDs or ExecutionAttempt semantics.
- H3 adds Workspace membership, RBAC, tenant keys, approval quorum, and retention policy tables. Every H1 row already carries Workspace scope or inherits it through a mandatory parent.
- SQLite-specific row IDs, paths, and SQL expressions are not present in SAI or renderer contracts, preserving a future service database migration.

See [architecture](architecture.md), [security](security.md), and [orchestration](orchestration.md) for ownership and enforcement.

PHASE-006 DomainTemplate versions are immutable records of Template identifier,
Function version and data classification. They do not grant execution authority.

OperationsAnalysis projections retain the metric, numeric result, dataset
version and observed timestamp needed to trace every displayed conclusion.

Internal Agent access records bind an Agent data domain to its requested domain
and an opaque credential reference; the reference is not a secret value.
TASK-713 adds `team_role_assignments(workspace_id, actor, role)`,
`team_credential_references(credential_ref, owner_actor, workspace_id,
rotation_due_at, revoked_at)`, `team_approval_policies(proposal_digest,
workspace_id, requester, eligible_approvers, quorum)`,
`team_approval_records(proposal_digest, approver, approved_at)`, and
`team_grants(grant_ref, workspace_id, requester, proposal_digest, approvers,
issued_at, consumed_at)`. The role and approval records are Workspace-scoped;
the approval-record primary key makes each approver distinct and the Grant's
Proposal-digest uniqueness makes quorum issuance single-shot. No table accepts
a credential value or bearer token.

TASK-873 验收历史通过本地Owner一致读范围及既有不可变来源守卫，只返回最近100条登记元数据与截断标志；先验证101条候选的Evidence／WorkItem／Attempt／Artifact、Project／Grant及生产Agent／Function关联，Legacy另与不可变Proposal固定的原Agent／Function逐项核对，矛盾或缺失关联整份拒绝。Protected原绑定否决合法Legacy重关联；不读凭据、不认证Protected envelope或产物内容／当前基线，不生成当前Task验收状态或任何写入。

TASK-875 Task 目录沿用 tasks、proposal_authority_refs、protected_proposal_bindings 与 protected_execution_bindings；不存在新增授权缓存或并行状态表。批量守卫保留原 Task／Grant／WorkItem／Attempt 绑定否决，Workspace WHERE 与 LEFT JOIN 保证坏本地身份不会被筛掉。Protected 元数据只接受原 WorkItem／Attempt 和注册头，既不读取 protected_payloads 内容，也不认证 envelope、回执或终止。

TASK-875 第3轮分页锚点仅为当前本地Workspace中真实Task的ID；按created_at降序、task_id二进制升序续读最多100项。游标不是授权，不存入数据库；所有未展示Task的原身份也在同一事务校验。活动仅在详情请求读取，未加载不代表数据库无记录；无表／索引／迁移变化。

## 当前本地 Project 监测一致读

TASK-878保留内部get兼容入口，正式桌面仅用readScoped：主进程唯一未锁定local-owner Workspace内的登记Project、Raw归属及聚合已登记lineage须一致，关联键及预算用字面Project冒号前缀；无lineage旧组仅表示登记元数据。未知或矛盾整份拒绝，采集器仍UNAVAILABLE，读取不写入。

TASK-879新增035迁移的两条非唯一覆盖索引：work_items(task_id,work_item_id,agent_id,function_id)、execution_attempts(work_item_id,attempt_id,state)。它们替代身份一致读反复构建的临时连接索引，不改变业务行、表、约束、触发器或001–034迁移。沿现有启动备份与迁移事务安装，任一索引失败整份035回滚；读取入口没有DDL。035为向前升级，回退旧程序须恢复保留的034备份，不能让旧程序直接忽略035历史。
