## TASK-884 固定版本用户输入回复契约

依据[0.121.0协议类型](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server-protocol/src/protocol/v2.rs)及[处理顺序](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server/src/bespoke_event_handling.rs)，item/tool/requestUserInput使用原JSON-RPC ID返回answers映射，不发送虚构turn/resume。当前支持原会话单个非secret／非other的Allow、Deny选项；其他类型不被转换为宽泛允许。serverRequest/resolved可能早于内部处理输入，只证明请求关闭，不证明执行继续。重复／改内容／跨会话／晚到请求及缺确认失败关闭。真实Codex执行保持延期。

# Codex Adapter

### TASK-882 version-probe failure cleanup

If a launched version-probe child has no stdout stream, the existing bounded
termination path runs instead of rejecting before cleanup is installed. The
probe rejects after both its termination callback and child close, in either
order; callback failure or the original 10000ms cleanup deadline also rejects
without claiming termination. Version/output limits and normal success rules
are unchanged. Production composition requests piped stdout; deterministic
event tests cover the missing-stream boundary, not evidence that production
spawn has exhibited it. This correction does not authenticate a selected
executable, provide effect confinement, or close historical ACK failures.

### TASK-800 review-time executable consistency

Review-only goal drafts bind an in-memory fingerprint of the registered
executable. A bounded asynchronous read checks the canonical file through a handle,
compares before/after metadata and SHA-256, and rechecks it before and after
native review. Literal UNC and extended-device paths are rejected; mapped
drives or reparse points can still reach remote storage. Two fingerprint
reads are allowed concurrently; an I/O-stalled or uncertain-close operation retains
its slot until the handle is confirmed closed, even after the request times out.
TASK-881 replaces temporary preflight Workers with host asynchronous I/O. Baseline
queries use asynchronous Git with the existing policy, two-operation capacity,
4000ms Git and 6000ms overall limits; fingerprints retain 5000ms, the 128MiB file
limit, 256KiB buffer, immutable metadata and post-close publication. No new Worker
permission is required. This replacement does not explain the historical ACK
failure; its evidence is assessed independently. Other paths may still use
synchronous checks.

Preflight input canonicalization preserves the classic registry representation:
use a successful native result directly only when it exactly equals the input;
otherwise use the classic callback implementation asynchronously. Native errors,
including permission denial, propagate without trying an alternative authority.
The original exact input checks remain. Git output/project root equivalence still
compares both native forms, matching the synchronous policy. This distinction is
required on Windows where native and classic APIs can name the same entity
differently; file identity, resource limits and approval bindings are unchanged.

This observation is not publisher authentication, proof of the image loaded
by a process, an atomic launch binding or proof of sandbox enforcement.
Authorization and execution remain disabled until those independently
verified boundaries exist.

### TASK-799 legacy cancellation is fail-closed

The exported legacy PID-only cancellation method currently returns
`CANCELLATION_INCOMPLETE` without interrupting, terminating a process or
releasing a lease. It has no OS-owned process incarnation and cannot safely
cancel a delayed kill or release callback. Prior simulated-success tests were
superseded; they do not prove a Windows process tree exited. Real running
cancellation requires an owned-process supervisor, whole-tree exit evidence,
and an atomic Attempt/incarnation/lease-fence-aware release. Until those exist,
this legacy method must not be presented as functional cancellation.
The legacy `describe` operation still enumerates the SAI method names for
interface compatibility; that enumeration is not a live availability claim.
Windows Job Objects are a candidate ownership primitive, not by themselves a
complete sandbox. Microsoft documents that children created through
`Win32_Process.Create` are not automatically associated with the job; the
future supervisor must prevent or account for such escape paths before claiming
whole-tree termination. See [Microsoft Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects).

### TASK-797 Proposal registration generation

New local Proposal drafts persist the registered Agent row version in an
append-only binding. Draft reads and the final write-locked Proposal review
transactions recheck that binding and the immutable Proposal digest; existing
drafts without bindings fail closed. A re-registration changes the Agent row
version, so a version change and later rollback does not make an old draft
valid in the same current database. This is not an anti-rollback guarantee
against restoring an older database or a malicious database writer, nor does
it identify the executable bytes. Grant consumption still requires independent
binary identity, OS confinement, current Git baseline and authorization checks.

### TASK-796 built-in Function catalog boundary

TASK-865 将现有规范内置目录通过 `codex:registration` 的只读 `functions` 名称／版本数组投影到 Agent Center。登记读取在同一 SQLite 快照中复用既有目录验证器；禁用、未知版本、错配 Agent／Workspace 或修改后的目录不返回可用条目。投影只是已登记目录，不证明安装可信、实时健康或执行权限；重启仍为 RECHECK_REQUIRED。Renderer 在发现完成后重读目录，并忽略旧请求结果，不新增健康或授权状态源。

The local Codex registration transaction provisions a fixed, versioned built-in
Function only for reported App Server 0.121.0. Its deterministic Agent-scoped
identity and fixed fields are checked when projecting Proposal prerequisites
and checking a candidate; arbitrary active Function rows do not qualify. A
disabled Function is not reactivated, and re-registration cannot re-enable a
disabled Agent. The identifier is publicly derivable and database state is not
independent provenance. Version rollback or replacement of a same-version
executable can make an old review appear catalog-compatible again: production
authorization must bind an unrollbackable registration generation and verified
binary identity to the immutable Proposal and Grant, then revalidate atomically
at consumption. This catalog check never grants permission or dispatches.

### TASK-795 execution transport, not yet enabled

The private one-shot execution client targets App Server 0.121.0 and has no
production entry point. Fake-server tests do not establish trusted binary
provenance, account identity, OS confinement or effective Turn policy.
The pinned upstream thread workspace-write configuration resolves read access
to fullAccess. The server submits the restricted Turn override without checking
the submission result before submitting user input. Independent owned-process
confinement, continuously valid and bound to the Attempt, is mandatory before
dispatch. The injected boolean verifier is a test seam, not production proof.
The compared principal is self-reported and must be bound to a verified
executable and the native Grant.

The client synchronously records the original start receipt before processing
another frame or returning RUNNING. Its UNKNOWN callback can atomically fence
the original claim in SQLite, quarantine subsequent outbox deliveries and keep
the lease active. Fake-child and concurrent SQLite tests exercise these paths,
but neither callback is wired into production dispatch. Quarantining a claimed
delivery does not prove its worker stopped. A terminal event still yields
UNKNOWN until a durable ordered event bridge exists; an event preceding the
start response may leave no receipt. Interrupt acknowledges a request only:
it does not prove the process tree exited or authorize lease release.

Pinned protocol evidence: [ThreadStartParams](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server-protocol/schema/typescript/v2/ThreadStartParams.ts),
[ThreadStartResponse](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server-protocol/schema/typescript/v2/ThreadStartResponse.ts),
[TurnStartParams](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server-protocol/schema/typescript/v2/TurnStartParams.ts),
and [turn-start implementation](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server/src/codex_message_processor.rs).
Real Codex and Electron sandbox verification remain deferred.
For recovery, original Turn evidence is read-only. The exact-Turn read is
supported by the desktop observer for the authenticated `0.121.0` session;
other builds remain indeterminate for this operation. Use `thread/read` with
`includeTurns: true` and the privately stored Thread identifier. A terminal
result applies only when the response has the exact Thread ID and exactly
one matching Turn ID. An active, absent, duplicate or mismatched Turn is
indeterminate; this read cannot release the resource lease or prove that
the App Server process tree terminated.

## Current integration correction

The [official App Server documentation](https://learn.chatgpt.com/docs/app-server)
documents request IDs, the initialization handshake and read-only `thread/read`.
TASK-748 specifies a correlated observation-only client that sends those read
methods, sanitizes observations and shares transport logic with discovery.
`idle` alone is not evidence of an Attempt outcome and never authorizes
redispatch. This client ignores notifications and therefore cannot serve an
active execution stream; execution, recovery and version compatibility remain
separate gates.

TASK-749 keeps this read-only client attached to its supervised child for
internal status observations. Shutdown or an observation failure closes the
client and invalidates discovery. A client closed by unsolicited malformed
protocol data also invalidates cached health before it is returned. The only projected statuses are ACTIVE,
IDLE and INDETERMINATE; none establishes an accepted Task result or permits
redispatch. TASK-749 did not wire the supervisor to the desktop or an active turn.

TASK-750 wires an explicitly user-selected executable to a
one-shot supervised read-only discovery check. The result is a sanitized
last observation, not a live session or execution capability. The existing
Codex version allowlist remains unchanged.
The discovery child receives only the operating-system and user-profile
locations needed to locate local configuration: SystemRoot, TEMP, TMP,
USERPROFILE, HOME, APPDATA and LOCALAPPDATA when present. Arbitrary
environment variables and credentials are not forwarded.
The one-shot version probe must terminate its owned process tree on timeout
or oversized output and confirm child closure before reporting failure; an
unconfirmed termination is not a successful check and is never auto-retried.
For process existence checks, only an explicit ESRCH establishes that the
process is gone; permission or other operating-system errors remain unknown.

TASK-735 adds an isolated read-only App Server JSON-RPC handshake. The locally
installed Codex CLI 0.157.1 generated schemas on 2026-11-05 describing
`initialize`, the `initialized` notification, and `account/read`. The
existing one-line synthetic discovery fixture is not evidence of this protocol.
The existing fake execution operations including `turn/status`,
`turn/events`, `turn/result` and `turn/resume` are not established by that
generated request schema and must not be connected to a real App Server.
No compatibility allowlist is expanded and no real model or App Server run is
claimed by this isolated transport task.

The Codex Adapter is the H1 anti-corruption layer between product-neutral [SAI](../api/sai.md) and the documented stable Codex App Server API. It owns upstream protocol correlation and local execution mechanics; it does not own Task truth.

## Fixed integration boundary

Under [ADR-002](../decisions/ADR-002-codex-app-server-stdio.md), H1 launches a supervised Codex App Server child process and exchanges newline-delimited JSON-RPC through local `stdio`.

The adapter must not:

- scrape CLI terminal output;
- import or call private Codex modules;
- inspect or mutate Codex internal databases/files;
- use experimental App Server methods in production paths;
- expose App Server Thread or Turn identifiers to SAI, domain records, renderer IPC, UI, user logs, or ArtifactVersion names;
- silently downgrade to another integration surface.

If initialization or compatibility checks fail, Agent Connection becomes `UNAVAILABLE` with a stable reason and no execution is accepted.

## Process topology and lifecycle

TASK-739 specifies a read-only discovery supervisor: it owns exactly one child,
uses the TASK-735 JSON-RPC handshake, rejects repeated initialization and late
results after shutdown or exit, and invalidates cached health on child exit.
Failure or explicit shutdown must terminate the owned process. This boundary is
not desktop IPC, does not enable execution, and does not change the version gate.

```text
Electron main/control plane
↕ authenticated, schema-versioned worker IPC
Codex Adapter Worker
↕ stable JSON-RPC over stdio
Codex App Server child process
↕ approved tools and one Task worktree
Project resources
```

Worker startup creates an instance identity, authenticates IPC, starts App Server with explicit argument arrays, performs initialization and version/capability negotiation, installs stream handlers, and reports Agent status. Standard error is captured as redacted diagnostic evidence, never parsed as the protocol.

The worker supervises process exit, bounds message size and buffering, detects malformed frames, and terminates the child on protocol compromise. A discovery child exit is classified only after its stdout stream is drained, so a frame already buffered by the operating system is not discarded. App Server exit during a nonterminal ExecutionAttempt emits `CONNECTION_LOST`; the control plane moves the ExecutionAttempt to `UNKNOWN`.

## Private correlation model

The adapter persists a correlation record containing `attempt_id`, worker instance, negotiated protocol version, private upstream thread/turn identifiers, last upstream cursor, last emitted SAI sequence, process identity, and reconciliation evidence. Only adapter code and its persistence port can read this record.

Product identity always remains:

```text
Task → WorkItem → ExecutionAttempt
```

Thread and Turn are implementation details that may be recreated, resumed, or replaced without changing the product identity or UI.

## SAI mapping

### Discovery and status

Codex version, App Server protocol range, configured Skills, MCP/App/Tool connections, authentication state, and capacity are normalized into Agent, Function, Capability, Connection, and Availability. Project-scoped capabilities are recomputed during preflight and carry an observation expiry.

### Starting execution

`start` validates the AuthorizationGrant, ProposalVersion digest, Project snapshot, pinned Function, budgets, and ResourceLease fences. It verifies or creates the Task worktree, records the immutable baseline, then maps the request to stable App Server initialization/thread/turn methods. The idempotency record is persisted before the upstream side effect.

### Resume and input

`resume` maps continuation and optional structured input to the stable methods advertised during negotiation. A Decision resolution includes a unique input ID and expected ExecutionAttempt state. A stale or repeated resolution is acknowledged idempotently and is never applied twice.

### Cancel

The existing synthetic cancellation adapter must fail closed: it cannot accept
caller-provided booleans as termination or release evidence, and it must never
call release if termination is unconfirmed. If interrupt fails, it attempts
termination but retains the lease for reconciliation. This internal contract
does not make the synthetic transport a real App Server implementation.
The synthetic sequence bounds interrupt to five seconds and all cancellation
steps together to fifteen seconds. A timed-out release has an uncertain outcome
and is never automatically repeated; the control plane must reconcile it.
Within one synthetic adapter instance, calls for the same Attempt and process
share one cancellation outcome, including an incomplete outcome; a changed
process identity conflicts. This cache is not restart-durable and is not a
substitute for a persistent cancellation/reconciliation record.

`cancel` uses the stable upstream interrupt as an internal Codex action, then terminates every descendant process owned by that ExecutionAttempt after the bounded grace policy, captures final or ambiguous evidence, determines worktree disposition, and releases or fences ResourceLeases. The Adapter Worker remains available for other work unless the worker itself has failed. The adapter reports `CANCELLATION_INCOMPLETE` until every condition holds.

### Events and results

App Server notifications are mapped to normalized SAI events, structurally redacted, assigned a monotonically increasing ExecutionAttempt sequence, durably staged, and then published at least once. Partial text is Activity, not a result. Completion requires a stable upstream terminal observation plus collected ArtifactVersion manifests and process state.

## Reconciliation

Reconciliation runs on application startup, worker restart, App Server exit, IPC loss, sequence gap, cancellation timeout, and an operator request.

1. Load the authoritative ExecutionAttempt and private correlation.
2. Verify worktree, process identity, App Server health, and last event cursor.
3. Query only stable App Server status/history methods negotiated at initialization.
4. Replay missing normalized events without changing prior IDs or sequences.
5. Return `ACTIVE`, a terminal outcome, `NOT_STARTED`, or `INDETERMINATE` with evidence.

`INDETERMINATE` retains `RECONCILING`. `UNKNOWN` and `RECONCILING` are never sent to `start` again. A timeout, absent process, or missing response alone does not prove `NOT_STARTED`.

## Worktree and resource isolation

[ADR-004](../decisions/ADR-004-task-worktrees.md) governs worktrees. The adapter:

- uses one writable worktree per mutating Task and never shares it across Tasks;
- records repository identity, baseline commit, branch, normalized path, owner Task, and fencing token;
- validates resolved paths remain inside the managed worktree;
- refuses mutation when the user's source checkout is dirty or selected as the target;
- presents current resource fencing tokens before each mutation;
- quarantines dirty or ambiguous worktrees instead of deleting them;
- treats Git, database schema, generated assets, shared configuration, and external systems as separately leaseable resources.

## Credentials and authorization

The adapter receives no persistent secret store. It requests an opaque credential handle from the main-process broker only for an action covered by the active AuthorizationGrant. Secret values are not placed in SAI envelopes, App Server prompts, command-line arguments, logs, or ArtifactVersions. A capability discovered in Codex does not imply authorization to use it.

Tool approval prompts are mapped to L1-L4 policy. A prompt that is not already and precisely covered by the Grant creates a Decision; the adapter cannot answer it by widening scope.

## Failure mapping

| Condition | SAI behavior | Product effect |
|---|---|---|
| Unsupported App Server version | `VERSION_UNSUPPORTED` | Agent unavailable; no dispatch |
| Authentication required | `CREDENTIAL_UNAVAILABLE` or status observation | Connection `AUTH_REQUIRED` |
| Malformed/oversized frame | `UPSTREAM_UNAVAILABLE` and worker stop | Active ExecutionAttempt `UNKNOWN` |
| App Server process exits | `CONNECTION_LOST` | `UNKNOWN → RECONCILING` |
| Event sequence gap | `EVENT_GAP` | Replay or reconcile; do not infer completion |
| Resource fence rejected | `RESOURCE_FENCE_REJECTED` | ExecutionAttempt blocked/failed before write |
| Cancel grace exceeded | `CANCELLATION_INCOMPLETE` | Remain `CANCELLING` or reconcile |
| Result output missing | `RESULT_NOT_READY` or reconciliation | No success transition |

## Verification

Desktop restart first quarantines in-flight work. On the next explicit Codex
check, recovery may read an original Turn on the same registered executable
path, binary SHA-256 and pinned authenticated runtime. Migration 025 has no
backfill: a private start receipt and Outbox acknowledgement must commit
together for the original Attempt. Only an exact Thread, Turn and worktree
match can establish its upstream terminal observation. Migration 026 also pins the
observed personal ChatGPT identity and plan by opaque SHA-256. Raw email
does not enter SQLite, IPC or logs. Key-only accounts, organizational plans
without an upstream Workspace identifier and old receipts lacking the pin
remain unresolved; no credential file is read. Recovery does not complete the
Task, release the Lease, or interrupt or restart execution. Missing receipts
(including fixture-only history) remain unresolved. See [TASK-790](../delivery/tasks/TASK-790.md).

[TASK-881](../delivery/tasks/TASK-881.md) makes the generic desktop reconnect
observation-only, matching the existing protected observer principle. The
main-only result contains the original Attempt ID and `OBSERVED_COMPLETED` or
`OBSERVED_FAILED`; it never promotes `UNKNOWN` or `RECONCILING` to a terminal
state. Runtime identity is captured before awaiting the server, and current
authority, state and sequence are checked again afterward and for all returned
candidates in one synchronous transaction after the last upstream wait. A matching binary,
account and upstream status are still declarations from the same source;
independent process, effect and acceptance evidence remain required for a
terminal transaction. No persistent observation cache or new state source is
introduced. This correction does not prove trusted executable installation or
the complete execution/cancellation loop.

H1 requires a fake App Server contract suite for initialization, compatible/incompatible versions, start, resume, input, interrupt, cancellation, duplicate commands, duplicate/out-of-order events, malformed frames, process exit, result collection, and reconciliation. Test-only fixture watchdogs bound one fake process operation to five seconds and aggregate lifecycle tests to twenty seconds under concurrent Windows process scheduling; these watchdogs do not alter the frozen production discovery timeout. Worktree tests cover dirty source trees, symlink/path escapes, stale fencing tokens, crash quarantine, and cleanup. A real-Codex smoke test is opt-in and reports the exact installed version; it is not a substitute for the fake contract suite.

## H1-H3 compatibility

- H1 supports one local Codex adapter type and `stdio` transport.
- H2 supports multiple Codex workers and other SAI adapters. Correlation, ResourceLeases, capacity, and reconciliation are per ExecutionAttempt/worker; no upstream identifier enters the domain.
- H3 may add managed remote workers only after a transport ADR defines mutual authentication, tenant routing, egress, and remote sandbox proof. Stable App Server methods, product-neutral SAI, Grant enforcement, event order, and ambiguous-state rules remain mandatory.

## Untrusted owner stream integration

TASK-843 connects the existing App Server client to framed streams supplied by
the Windows owner protocol. The transport is bounded and propagates owner
channel loss; it does not authenticate the owner, prove sandbox confinement,
or authorize release of a Lease. Real Codex compatibility and production
activation remain separate gates.

## TASK-885：正式停止请求集成

LocalDecisionResume原活连接Owner可提供主进程私有stopOwned，复用原AppServerExecutionClient.interrupt和原生Owner的幂等有界stop。interrupt只送原Thread／Turn；其成功不代表进程终止。请求先在SQLite隔离原Attempt／待定回复，原子记录本机Owner请求，再尝试interrupt；失败仍等待原Owner.stop。此入口仅支持当前可认证的活Legacy连接；失联、重启或权限变化不猜测原进程，不重发执行，也不创建生产启动授权。返回RECONCILING，不处理终态或Lease释放。

## TASK-886：接收问题时拒绝换绑原授权

主进程LocalDecisionResume在已启动会话的共同authority中增加原对象及原身份摘要否决，复用TASK-885登记信息；私有问题捕获、原生review及投递复用该入口。真实假App Server在recordStart后换绑合法Grant或Lease的输入不得生成Decision；正常续期继续沿原JSON-RPC ID回复。协议失败沿现有回调保守UNKNOWN，原Grant／Lease／回执不被本修复更新或释放；不新增Adapter方法、生产启动或可信终态证明。

## TASK-889 文件Broker的标准MCP边界（未接正式App Server启动）

当前批准运行期固定原审核worktree／Git元数据／commit，MCP调用方不能提交新的基线；源分支移动不替换该基线，启动前及后续验收／合并仍须核对和审阅。固定桥接EXE必须是独立认证闭包的物理解包成员，不能从app.asar虚拟路径启动。main基线与剩余时长守卫、IO排空凭据均不扩展App Server方法，也不独自决定原Attempt业务终态或Lease释放。

预备文件Broker采用MCP 2025-06-18 stdio：UTF-8换行JSON-RPC、initialize／notifications/initialized／ping／tools/list／tools/call；固定桥接内部使用main自有的本Attempt私有管道。原App Server stdio协议与固定0.121.0保持，不使用experimental dynamicTools／item/tool/call，也不将私有管道称为upstream接口。

当前工具集仅对应原Proposal的codex-file-write v1／FILE_WRITE／project WRITE；sa_file_write参数为requestId、相对路径及UTF-8内容，不接收替换Attempt／Grant／fence／根路径。COMMAND、NETWORK、EXTERNAL_WRITE、CREDENTIAL在本Grant下拒绝；这不是全局删除Shell／网络／插件能力或宣称全部效果围控完成。实际Codex与该MCP配置的兼容性、正式启动组合及可信终态／Lease仍是后续独立条件。
