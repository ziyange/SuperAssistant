# Super Assistant architecture

> Protected task content: [ADR-008](decisions/ADR-008-protected-task-content.md) defines an additive AES-GCM envelope and Windows Credential Manager key boundary. The isolated foundation is not yet connected to production Proposal, Grant, recovery or user input. Existing plaintext records and backups are not migrated by this change; actual credentials remain prohibited in SQLite.

## Local Codex registration boundary

A completed native-picker discovery may atomically persist one local Codex
runtime and stable Agent identity in the local-owner Workspace. The executable
path remains in the main process and SQLite, never the Renderer. A reopened
registration is displayed as unavailable and requiring recheck; it does not
start the executable, claim current health, invent Functions or authorize work.

## Desktop preload build contract under integration

TASK-734 specifies a single CommonJS preload bundle at
`dist/preload/index.cjs`, produced using the existing pinned Vite toolchain.
The bundle externalizes only Electron and main points to the bundle. This
build contract does not prove Electron sandbox startup or IPC authorization;
those tests remain deferred to pre-release acceptance.

## H1 Project registration boundary under integration

TASK-733 binds this service to an application-window-owned native directory
chooser and a Workspace-scoped controller. List is read-only; the first
successful registration transactionally creates the local-owner Workspace if
absent. More than one active local-owner Workspace fails closed rather than
choosing silently. Renderer receives Project card projections, never a raw path.

TASK-732 defines a main-process registration service: resolve the candidate
directory with filesystem realpath, reject roots and inaccessible/non-directory
paths, then call the Workspace-scoped catalog exactly once. Aliases resolve to
one identity; undiscovered metadata remains null. The service does not itself
expose IPC or select a folder. Filesystem identity must be checked again at
execution preflight because paths can change after registration.

TASK-776 extends registration with bounded read-only Git discovery. The
platform sanitizes the Git environment and never invokes a shell or network.
It stores only a sanitized repository basename and, when the local origin HEAD
symbolic reference proves it, a default branch. Unknown or failed discovery
leaves both values unavailable and does not prevent non-Git registration.
These display facts are not a current baseline or execution authorization.

Project cards may explicitly assign the locally registered Codex identity.
Main resolves that identity within the local-owner Workspace; the Renderer
does not select an arbitrary Agent. This is configuration, not execution.

This document is the engineering source of truth for system shape, ownership, boundaries, and H1-H3 evolution. Product behavior is implemented only through the contracts linked below; accepted decisions are indexed in [architecture decisions](decisions/README.md).

## PHASE-007 recovery constraint

The first PHASE-007 implementation supplied rules but not a complete Team
control plane. The reopened architecture requires PostgreSQL-backed Team
authority behind typed HTTPS JSON and SSE ports, with server-side identity and
authorization before data access. Team-mode SQLite is cache-only; it cannot
accept commands or become authority while PostgreSQL is unavailable. See
[PHASE-007 integration recovery](delivery/phase-007-integration-recovery.md).

TASK-711 supplies the first integrated slice: a PostgreSQL Team workspace
repository, forward-only Team tables, a transactional wrapper and an HTTP/SSE
adapter that receives identity from an authentication boundary rather than from
caller headers. It intentionally does not implement OIDC, role evaluation or
production PostgreSQL 17 deployment; TASK-712, TASK-713 and TASK-717 own those
respective acceptance gates.

## Architecture principles

1. The control-plane database, never a model conversation, owns durable state.
2. AI proposes, classifies, and summarizes; deterministic code validates authorization, state transitions, dependency readiness, completion, and resource conflicts.
3. Every side effect is bound to an immutable ProposalVersion and AuthorizationGrant.
4. Delivery is at-least-once, so commands, events, approvals, and reducers are idempotent.
5. An ExecutionAttempt in `UNKNOWN` or `RECONCILING` is never redispatched.
6. Codex is isolated behind a product-neutral [SAI contract](api/sai.md); Thread and Turn do not enter the product domain.
7. Histories and ArtifactVersions are append-only. Rollback adds compensating evidence rather than erasing history.

## Approved stack and deployment

H1 is local-first under [ADR-001](decisions/ADR-001-local-first.md):

| Layer | Approved technology | Boundary |
|---|---|---|
| Desktop shell | Electron | Process lifecycle, packaging, secure IPC |
| Renderer | React + TypeScript | Presentation and local projections only |
| Control plane | Node.js `22.x` + TypeScript | Domain services, policy, orchestration, persistence |
| Database | SQLite | Authoritative structured state and transactional Inbox/Outbox |
| Adapter | Independent Node worker | Codex App Server translation and supervised execution |
| Codex transport | Stable App Server JSON-RPC over `stdio` | Local process boundary defined by [ADR-002](decisions/ADR-002-codex-app-server-stdio.md) |
| ArtifactVersion content | Local managed filesystem | Immutable content addressed by metadata and digest |
| Governance tools | Python `3.9+` | Documentation and repository verification only |

The renderer is sandboxed, uses context isolation, has no Node integration, and communicates only through a versioned preload API. The main process owns SQLite and policy. The adapter worker receives scoped commands over authenticated local IPC and never shares renderer privileges.

## Repository foundation

TASK-101 establishes npm workspaces `@super-assistant/desktop`, `@super-assistant/domain`, `@super-assistant/persistence`, and `@super-assistant/codex-adapter`. Desktop may depend on domain and persistence ports; persistence implements domain ports; codex-adapter depends only on product-neutral domain/SAI contracts. Renderer code must never import a main-process, credential, or direct database module.

The root uses Node `22.19.x`, npm `10.7.x`, strict TypeScript, ESLint, Vitest, Playwright, Vite, and a committed npm lockfile. Dependency lifecycle scripts are disabled for the initial lockfile installation. Electron and SQLite native dependencies are declared for later approved packs, but TASK-101 does not execute their lifecycle scripts, create a database, or expose application behavior.

TASK-205 establishes the desktop runtime boundary: domain and persistence emit
ESM plus declarations to `dist`; Electron main, preload, and renderer emit to
separate desktop artifact directories. Production main-process imports resolve
only the emitted package entries. Development transforms use explicit source
aliases, while renderer bundles remain unable to import persistence or Node
runtime modules. Persistence migration SQL is copied with its emitted module;
missing assets fail the runtime import smoke closed.

## Modules and ownership

The H1 control plane is a modular monolith. Module boundaries are logical and testable even when deployed in one main process.

### Workspace and onboarding

Owns local owner identity, Workspace configuration, first-run state, language, timezone, and connection onboarding. It does not own credentials; it stores only Credential Manager references.

### Project catalog

Owns Project identity, repository/workspace locations, normalized paths, baseline metadata, lifecycle state, Agent assignments, and resource discovery. It delegates writable workspace creation to the execution sandbox service.

### Agent and capability catalog

Owns Agent identity, Agent/Function versions, Connection, Availability, Function schemas, and Capability bindings. Runtime observations are time-bounded evidence; the catalog decides whether an Agent is eligible at preflight.

### ProposalVersion and policy

Turns an AI-produced candidate into a deterministic ProposalVersion after schema, DAG, resource, risk, and capability validation. It creates AuthorizationGrants after idempotent user confirmation and invalidates stale approvals when referenced facts change.

### Orchestration

Owns Task, WorkItem, ExecutionAttempt, dependency readiness, ResourceLease, Inbox, Outbox, retries, reconciliation, cancellation, and Task status projection. Its complete rules are in [orchestration](orchestration.md).

### Question and decision routing

Classifies Agent questions using the L1-L4 policy in [security](security.md). It resolves L1/L2 through facts and bounded policy; L3/L4 create one durable Decision. Resolution creates Human History and an idempotent resume command.

### Evidence and change

Owns Activity, Raw Log references, immutable ArtifactVersions, ProjectChange, compensating ProjectChange records, digests, retention metadata, and read projections. It never treats raw model text as proof of a filesystem or Git change.

### Monitoring and notification

H1 emits task and decision notifications. H2 adds normalized signals, aggregation windows, cooldowns, concurrency limits, budgets, and policy-bound follow-up Tasks. Aggregation changes delivery volume, not the underlying event evidence.

### Codex Adapter Worker

Implements SAI through the [Codex Adapter](adapters/codex.md). It supervises App Server, creates Task worktrees, translates events, performs reconciliation, enforces cancellation, and publishes normalized evidence. Codex-specific identifiers remain private adapter correlation data.

PHASE-004 Adapter onboarding begins with deterministic SAI conformance: the
eight baseline operations and compatible major version are verified before an
Adapter becomes available to the control plane.

### PHASE-006 DeepSeek Harness Adapter

The DSH Adapter is a separately owned Super Assistant package that invokes the
local DSH public SDK/protocol over `stdio`; it never modifies the DSH workspace.
One supervised DSH process, session root, and task worktree belong to one
ExecutionAttempt. DSH observations are untrusted adapter evidence: the platform
journal and SQLite remain authoritative for lifecycle state, sequences, results,
and reconciliation. DSH Shell, filesystem, network, and plugin functions are
available only through the Super Assistant Tool Broker, which verifies the
Proposal, Grant, snapshot, Lease fence, capability rule, and budget before
recording a redacted effect.

### PHASE-007 Team Service authority

`@super-assistant/team-service` is a self-hosted Node service that owns Team
Workspace state through PostgreSQL. Its public boundary is HTTPS JSON
commands/queries plus SSE authority events; it refuses Team mutations until the
one-way migration has completed backup, idempotent import, count/hash
validation and explicit cutover. Local SQLite remains authoritative for Local
Workspaces and may be a Team client cache only; it never dual-writes, elects
authority or becomes writable when Team Service is unavailable.

## Ports and trust boundaries

- Renderer IPC: typed request/response and subscription methods; main process revalidates identity, schema, state version, and authorization.
- H1 preparation uses the bounded read-only `proposal:context` channel. The
  main process derives the unique active local Workspace; it accepts only a
  Project ID and reads Project, registered default Codex and active Function
  facts in one SQLite transaction. The response is a prerequisite enum only,
  not a ready signal, an executable path, a candidate or a Grant. No runtime
  is launched. Live checks and authorization are separate gates.
- `AgentCatalogPort`: describe, synchronize Functions, read health, and negotiate versions.
- `ExecutionPort`: exactly eight mandatory operations—`describe`, `health`, `start`, `resume`, `cancel`, `status`, `events`, and `result`—defined in [SAI](api/sai.md).
- `ProjectResourcePort`: resolve immutable Project snapshots and normalized resource keys.
- `PolicyPort`: evaluate actor, action, resource, risk level, grant, and current snapshot.
- `ArtifactPort`: stage, digest, commit, authorize, and retrieve immutable content.
- `EventPort`: transactional Outbox publication and Inbox deduplication.
- Worker IPC: authenticated per application instance, schema-versioned, length-limited, redacted, and closed on protocol mismatch.

## Authoritative data flow

### Goal to approved Task

```text
User goal
→ read Project, Agent, Function and policy facts
→ AI proposes a candidate graph
→ deterministic schema/DAG/risk/resource validation
→ persist immutable ProposalVersion
→ user confirms exact version
→ persist AuthorizationGrant idempotently
→ preflight current snapshots and acquire leases
→ atomically create Task, WorkItems, initial ExecutionAttempt intents and Outbox
```

Preflight failure does not mutate the approved ProposalVersion. It creates an invalidation reason and a successor ProposalVersion for review.

### ExecutionAttempt execution

```text
Outbox command
→ adapter Inbox deduplication
→ App Server operation
→ normalized ExecutionAttempt events with monotonic sequence
→ control-plane Inbox deduplication
→ ExecutionAttempt reducer + Activity/ArtifactVersion metadata transaction
→ WorkItem reducer
→ dependency readiness and Task projection
```

Timeout or transport loss produces `UNKNOWN`, followed by `RECONCILING`; it never creates a replacement ExecutionAttempt by itself. The exact delivery contract is locked by [ADR-003](decisions/ADR-003-authoritative-state-and-delivery.md).

### Question and decision

```text
Agent question
→ L1-L4 router
→ L1/L2 bounded answer or L3/L4 Decision
→ idempotent human resolution
→ Human History + resume Outbox transaction
→ affected WorkItem resumes after preflight
```

## Failure and recovery model

- Renderer crash: reopen projections from SQLite; no domain transition depends on renderer memory.
- Main-process crash: SQLite transaction atomicity prevents partial state/outbox writes; startup runs integrity and reconciliation scans.
- Adapter crash or App Server exit: active ExecutionAttempt becomes `UNKNOWN`; worker restart negotiates compatibility and reconciles before any redispatch.
- Duplicate or out-of-order event: Inbox key and per-ExecutionAttempt sequence reject duplicates and hold gaps for reconciliation.

During recovery the main process reads App Server `status`, `events`, and
`result` through the Adapter boundary before enabling any new dispatch. The
renderer may show local projections and audit diagnostics in degraded mode, but
does not surface a retry action for `UNKNOWN` or `RECONCILING` work.
- Database busy or disk full: fail closed before side effects, surface an operational incident, and preserve the last committed state.
- Cancellation: remains `CANCELLING` until the process is terminated, terminal evidence is recorded, and leases are released.
- Super Assistant model/network outage: already authorized independent ExecutionAttempts may continue; new AI planning and automatic replanning are unavailable; read-only views remain usable.

## H1-H3 evolution contract

| Concern | H1 | H2 | H3 | Compatibility invariant |
|---|---|---|---|---|
| Users | One local owner | One owner with more agents | Team Workspace | Every record carries stable Workspace/owner scope from H1 |
| Adapters | Codex only | Multiple SAI adapters | Enterprise adapters | SAI envelopes and product states remain adapter-neutral |
| Scheduling | Primarily one Codex Task; DAG-ready core | Parallel multi-Agent DAG | Policy/tenant-aware scheduling | WorkItem and ExecutionAttempt identities never collapse into upstream IDs |
| Runtime | Local worker, `stdio` | Multiple workers; optional approved transports | Managed remote workers | Transport changes cannot alter operation semantics |
| Authorization | One approver, L1-L4 | Policy-bound automation | RBAC and multi-party approval | Grants remain versioned, immutable, scoped, and auditable |
| Monitoring | Task/Decision events | Aggregation, cooldown, budgets | Tenant and regulatory controls | Raw event evidence remains available beneath aggregation |
| Storage | SQLite + local ArtifactVersion content | Same logical schema with higher volume | Self-hosted Team Service with PostgreSQL authority; Electron SQLite is cache-only | Public IDs, state enums, event versions, and audit meaning remain stable |

Breaking changes require additive-read/dual-read migration, explicit deprecation, compatibility tests, and a superseding ADR. H1 code must ignore unknown additive fields and reject unsupported major protocol versions.

## Engineering fact map

- [Data model](data-model.md)
- [Security](security.md)
- [SAI](api/sai.md)
- [Codex Adapter](adapters/codex.md)
- DSH Adapter (introduced only after its compatibility probe passes)
- [Orchestration](orchestration.md)
- [UX](ux.md)
- [Operations](operations.md)

The desktop main-process lease supervisor is a separately constructed component
over a lease port and ownership predicate. It is not yet connected to a live
worker or application startup; its timer alone provides no process fencing.

TASK-875 正式桌面 task:get／task:list 使用 LocalTaskCatalog，在同一 SQLite 只读事务中从 local-owner 唯一活动 Workspace 派生范围、批量验证现有来源与不可变 Protected 身份，再调用 readScoped 投影。低层 SqliteTaskProjectionQuery 的原 get／list 不是授权边界，保留旧内部语义。无本地 Workspace 返回空；锁定／歧义或坏本地关联整批拒绝。历史暂停／归档不影响合法元数据读取。

TASK-875 第3轮按用户批准采用固定100项目录页与按需进度：LocalTaskCatalog先验证全部本地身份，再用readPage投影选中ID，附总数与nextTaskId。既有task:get仍提供最近100条安全活动；目录activitiesLoaded=false，详情为true。复用原IPC通道与事务，不新增持久状态或授权源，外部真实连通继续后置。

同页的decisionTaskIds为全部本地Legacy目录中已验证Decision归属的Task ID集合，不受展示页限制，只传ID，不读取问题内容；App据此保持首页待决事项可发现。Protected及其他Workspace均不参与自动内容读取。孤立或错配的本地Decision归属使整页拒绝，不能冒充无待决。

TASK-876 将正式 Decision 内容读取接入主进程 LocalDecisionCatalog。它在一致只读事务中先验证本地Owner、Task原来源及Decision父关联，再读取问题；原生审阅复用同一内容边界。低层Decision仓库仍服务内部事务，不作为正式IPC读取授权。Protected内容不经此Legacy端口解密或投影，答复记录仍不是执行恢复。
只读端口保留合法Legacy问题的完整长文本、换行与正常Unicode组合字符，不将原生确认的文本上限当作读取权限；原生确认原有1000字符和控制符规则继续独立执行，内容可读不等于答案可批准。

TASK-877 将通用排队撤回的两次snapshot接入同一不可变来源守卫，只允许合法Legacy；原绑定、目录错配和任意开始回执均否决。初读不合格时无提示，确认后变化在原即时事务更新前拒绝；原终态幂等与Lease释放事务保留。Protected及运行中取消另需认证与进程树终止证据，不经此通用路径完成。

## 正式历史与目录共用身份元数据校验

TASK-888第4轮在原一致读事务内为正式目录页合并authority／identity metadata查询，随后仍执行独立保留键冲突否决及原JavaScript资格判断，再排序投影100项；单Task get、History、Artifact及Proposal的分离入口保留。组合路径只连接一次同一Proposal，重复故障行不按legacy／root两别名平方放大。authority Map只返回原七字段；若范围内存在非字符串Task键，仍在同一事务回到原分离读取，保留Buffer键、扇出及同解码文本键的既有行为，不按字符串或内容去重，也不缓存旧授权。冻结19字段oracle、完整字节和外键反例保留；目标通过不替代原200ms完整基准、实际CI或H2吞吐验收。

TASK-879将Task目录及history:list的生产身份规则集中在local-workspace的validateLocalTaskMetadata。共享SQL仍扫描范围内全部Task，计算生产目录／Legacy根／Protected绑定头关系位，仅返回Task、WorkItem、Attempt、state及关系位五字段；显式类型及BINARY比较保持严格身份语义。JavaScript继续验证Task规范、authority Map、Attempt类型／状态和Protected原WI／Attempt，返回原状态Map；不把SQL NULL当作成功。目录分页／投影保持。history:list在同一只读事务内先requireLocalTaskAuthority、再调用共享校验，之后才准备活动及人工历史SQL；不通过Task目标投影加载额外内容，不增加第二个状态源。

TASK-880正式artifact:get覆盖内部仓库的无范围get，在同一只读事务中仅先解析当前本地Workspace内的Artifact父Task身份，再复用Task来源及生产元数据资格，验证所选版本的Project／Grant／WorkItem／Attempt血缘后读取描述符。artifact:list复用同一资格和原行规则，保留100／101窗口；单条按所选ID查询，旧版本不受该窗口限制。底层内部仓库语义、IPC形状和MIME分类不变，元数据投影不提供内容完整性或文件访问证明。
两入口在数据库内复核解码后重绑的Workspace仍精确属于活动local-owner；Artifact Project／Grant与父Task原列采用TEXT类型及BINARY比较，避免不同原始TEXT键解码为同一JavaScript字符串后混同。合法Unicode工作区保持可读，共享Task状态识别规则不变。
TASK-880第3轮把Workspace返回前的精确Owner复核放入共享findLocalWorkspace：在原唯一活动／锁定Owner选择后，拒绝非TEXT身份，并确认重绑的原列键仍属于活动local-owner。Task目录等现有调用者不再把坏TEXT解码结果作为其他Owner范围；无Owner仍返回null，合法Unicode保持原身份，调用者的一致读事务及状态规则不变。Artifact的行级Project／Grant校验继续独立保留。


## TASK-888 原生运行前置边界（未启用正式运行）

NativeConfinedOwner封装现有N-API Owner的独立LPAC实例和原Job，实例只保留内核句柄／原身份，不成为第二套Task状态源。创建新根与取得非delete共享的目录数据访问句柄为同一NtCreateFile操作；所有父目录拒绝重解析点并持有同样custody。原生共享IO入口先核对按已加载模块区分的VM类型，普通对象、RuntimeFile或其他构建的Owner不能借用回调。第2轮已批准的LPAC_REGISTRY_READ_CONSOLE_V1复核实际Token的包SID／低完整性／精确一个registryRead SID及enabled属性、成对AccessCheck语义和全部Job成员；main包装器启动前还检查原生版本兼容性。该基础注册表访问依Windows既有ACL，不是两key白名单，也不增加网络／COM／凭据能力。这是访问及实例观察，不是安装或业务终态证明。

系统宿主只接受固定System32/conhost.exe，冻结原文件／目录句柄、完整SHA及身份，认证真实Catalog成员、正常Authenticode／缓存撤销与独立Microsoft根公钥；所有SDK返回及上下文关闭须明确成功。Catalog核验资源由同一Owner持有，清理不确定不释放容量。工作负载及全部额外成员逐个验证实际映像角色，未知镜像拒绝，成员总上限64；同一快照的PID／角色／摘要仅供观察。此OS依赖策略不放宽应用原内嵌签名与完整运行清单合同，不认证任意进程内存或外部效果。

独立安装验证器要求受信main/bootstrap提供公钥、必需路径与PE签名者策略。认证清单的Ed25519签名覆盖规范完整字节清单；每个文件经原生句柄锁定、SHA-256及稳定身份复核，所需PE还须通过缓存模式WinVerifyTrust及精确签名者。最多512文件、单文件256MiB、合计1GiB，目录扫描32层／1024项及5秒，单文件原生哈希5秒；异常／关闭不确定拒绝。验证结果另以main私有来源表绑定根、清单及策略摘要，不能靠调用方isCurrent布尔伪造。该表不记录或驱动Task生命周期。打包选择清单runtime-manifest.json不是此认证安装清单；当前unsigned应用没有因此取得可信安装身份。

第1轮历史：当时main未接入该执行器，正式队列不会启动。一次测试专用比较中，精确registryRead能力使合成探针的固定初始化访问／WSA／后代创建恢复，直接网络仍拒绝；首次比较因Job实际4成员而预期2且额外镜像当时未分类而失败。临时补丁及全部产物按SHA恢复，当时生产仍精确零能力，原失败不变；不能据此推广生产策略或终态。Broker、正式启动／运行终态和Lease事务仍是后续独立门禁。

第1轮后续采集历史：一次临时身份采集将额外两成员定位到同SHA的System32/conhost.exe，公开只读签名查询为有效Catalog；这未改变原应用安装内嵌签名合同。四个已记录成员的原Token／Job验证、finally退出及清理有本次证据，数量断言仍失败，104文件已恢复。逐成员可信OS宿主及最小基础能力合同的第2轮修订当时尚未批准；当前主进程正式执行组合与终态／Lease事务仍继续缺失。

## TASK-889 原Attempt文件Broker（第3轮实现中，未接正式启动）

2026-12-08明确批准的当前基线边界：启动前仍核对原项目HEAD；运行中固定原Proposal批准的审核worktree与commit，不以源分支后续移动替换它。main在开放文件效果前，通过原生普通文件句柄固定worktree的.git标记、HEAD、commondir、gitdir回链、公共配置及既有松散任务ref，并持有原目录与祖先身份；文件不共享写入／删除。公共Git目录必须与登记项目相同，配置include、worktreeConfig／refStorage和缺失松散任务ref等尚无完整固定证明的布局拒绝开放，不回退多次观察或目录监听。每次效果核对原私有固定实例与当前DB授权，关闭不确定保留资源、UNKNOWN及Lease。源分支可独立推进；后续验收／合并必须重新核对和审阅，当前未实现这些正式入口。

包装器的21路径修订仅接纳固定构建来源protected_mcp_bridge.exe与固定dist/native目标，并将该成员精确解包到真实app.asar.unpacked目录，其他EXE仍拒绝；原生.node解包保留。运行安装根必须是物理目录，不能用ASAR虚拟路径。unsigned测试包及布局探针不构成生产签名或bootstrap证据。

固定MCP桥接程序经原Owner私有管道连接main。服务端以原挂起子进程Token的AppContainer对象路径及Session定位，首次实例／拒绝远程连接／唯一包SID／低IL保持；客户端LOCAL别名只作定位。客户端明确请求数据／同步掩码并使用独立重叠IO事件，连接后先比对持有句柄的原进程PID，再复核原Token、Job及固定镜像；即使陌生客户端不发数据也拒绝。安装成员从独立认证闭包的私有来源表提取，普通isCurrent对象无效。

ProtectedProposalAuthority只向同一实例所记录原claim及原认证回执签发main私有文件许可。许可绑定Attempt、Lease／fence、审核worktree和原LPAC principal；重启缺少实例连续性时拒绝。每次写入先异步准备原MAC／回执／完整Proposal、执行身份及Git基线，再在原即时事务中复核当前绑定、注册、Grant、Lease／fence／有效期与原生目录custody，同步句柄相对写入期间不await。托管worktree复用managed_worktrees，不新增SQLite迁移或Task状态源。

Broker只提供当前codex-file-write v1允许的FILE_WRITE，最多8个接纳请求串行执行、每Attempt最多256个不驱逐的去重身份，协议帧最多1MiB。同ID同参数复用原结果，改内容冲突；stop立即撤销本实例继续效果资格并等待已接纳IO明确结束。排空凭据绑定原实例且仅由私有来源表认证；它不设置成功／取消终态、不释放Lease。文件已写而事务结果不明时保守UNKNOWN及保留Lease，不能把SQLite回滚说成文件回滚。该模块仍在目标反例及审查阶段，包装闭包、正式启动、可信安装bootstrap及可信终态组合未验收。
