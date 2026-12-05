# Verification and test strategy

This document defines how Super Assistant turns planned checks into inspectable evidence. It covers the `PHASE-000` documentation baseline and the additional application checks required from `PHASE-001` onward.

## Evidence vocabulary

Every reported result is labeled as one of:

- `planned`: specified but not run;
- `local`: run in the current working tree;
- `isolated`: run from a clean worktree, clean install, sandbox, or disposable fixture;
- `external`: produced by a remote CI or review system.

A command written in a plan is not evidence. A report records the command, working directory, relevant tool versions, start time, exit code, result summary, and any retained output or Artifact. Skipped checks name both the reason and the approving authority.

The validation levels are named `VAL-L1` through `VAL-L4` so they cannot be confused with the product's `QR-L1` through `QR-L4` Question Router risk levels.

| Level | Required evidence |
|---|---|
| `VAL-L1` | Focused unit, contract, or manual check for the changed behavior |
| `VAL-L2` | Applicable local unit tests, lint, typecheck, build, and governance checks |
| `VAL-L3` | Clean/isolated execution, migration or recovery proof, and disposable integration fixtures |
| `VAL-L4` | Actually completed remote CI and review evidence |

Every Task Pack requires `VAL-L1`. A phase requires `VAL-L2`; persistence, security, worktree, adapter, and recovery changes also require `VAL-L3`. `VAL-L4` remains `planned` until a remote run has completed successfully.

## PHASE-000 local gate

Run the following commands from the repository root, in this exact fail-fast order. Do not continue after a non-zero exit. The standalone schema validator requires the repository's supported Python interpreter and the `jsonschema` package; a missing prerequisite is a failed environment gate, not a skipped schema check.

### 1. Documentation links and anchors

```powershell
python scripts/check_docs_links.py docs --json
```

Pass: exit `0`, `status` is `passed`, and `total_issues` is `0`.

### 2. Every Task Pack

```powershell
$taskPacks = @(Get-ChildItem -LiteralPath 'docs/delivery/tasks' -Filter 'TASK-*.md' -File | Sort-Object Name)
if ($taskPacks.Count -eq 0) { throw 'No TASK-*.md files were found.' }
foreach ($taskPack in $taskPacks) {
  python scripts/check_task_pack.py $taskPack.FullName --schemas references/schemas.md --json
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
```

Pass: at least one pack exists and every invocation exits `0`. This includes draft and future packs: a non-executable status does not exempt a pack from structural validation. Broad allowlists such as `*`, `**`, or `.` fail the gate.

### 3. Requirement traceability

```powershell
python scripts/check_traceability.py --requirements docs/requirements.md --matrix docs/requirement-traceability-matrix.md --json
```

Pass: every `REQ-*` has exactly one complete row with engineering, phase, Task Pack or explicit phase-plan handoff, `AC-*`, and `SCN-*` evidence references.

### 4. Five standalone JSON Schemas

```powershell
python scripts/check_schemas.py references/schemas --json
```

Pass: exit `0` and all five expected files validate as JSON Schemas:

- `AuditLogSchema.json`
- `ExecutionTraceSchema.json`
- `ExpansionSchema.json`
- `TaskPackSchema.json`
- `PainPointCardSchema.json`

### 5. 冻结历史与开发记录

```powershell
python scripts/check_delivery_records.py --task-pack docs/delivery/tasks/TASK-857.md --json
python scripts/check_task_audit_history.py
```

通过条件：新门禁与旧历史复核均 exit `0`。TASK-857 为当前示例，后续替换为实际活动任务。只对问题和独立成果更新 [中文开发记录](../delivery/development-log.md)，普通操作不追加事务。旧日志依 [ADR-009](../decisions/ADR-009-development-records.md) 冻结；旧事务失败仍按 [质量门禁](quality-gate.md#runtime-trace-dispatch) 分派，不得归一化成成功。

### 6. Governance unit tests

```powershell
python -m unittest discover -s tests -v
```

Pass: exit `0` with no failed or errored tests. Tests must assert meaningful behavior; empty tests, unconditional success, status-only checks, and mocks that replace the behavior under test are invalid evidence.

### 7. Patch integrity and Task Pack scope

```powershell
git diff --check
git diff --name-only -- .
git ls-files --others --exclude-standard
```

Pass: `git diff --check` exits `0`, and the union of changed and untracked paths is contained by the active Task Pack's exact `Allowed Files`. This step is an explicit local review because repository history and the active authorization boundary are required to interpret the result. Never infer scope compliance from a clean formatter run.

## Application-phase checks

Application phases retain the complete documentation gate and add the following evidence. `TASK-101` establishes the package scripts; once established, their names are stable engineering contracts recorded in `AGENTS.md`.

| Check | Required proof |
|---|---|
| Vitest | Domain, state-machine, repository, migration, IPC, redaction, and failure-path suites run non-interactively with meaningful assertions |
| Fake App Server contract | Stable JSON-RPC initialization and negotiated capability behavior; later phases add execution, duplicate/out-of-order events, malformed frames, cancellation, result collection, and reconciliation |
| Electron Playwright | Critical renderer-to-main user flows on the supported Windows target, including negative and degraded states; no test-only privilege bypass |
| Real Codex smoke | Explicit opt-in only, runs against a disposable fixture/worktree, records the exact Codex/App Server version, and has bounded time and resource limits |
| Static and package checks | Lint, typecheck, and production build all exit `0` |

The default application sequence is:

```powershell
npm run test:unit
npm run test:contract
npm run test:e2e
npm run lint
npm run typecheck
npm run build
```

The real-Codex smoke is a separate, opt-in command established by its owning Task Pack. It is never part of the default local or CI sequence, never runs against a user's live Project, and never substitutes for the deterministic fake-server contract suite. In `PHASE-001` it is read-only discovery only; mutating execution is not authorized until the applicable `PHASE-002` pack is approved.

## Coverage by risk

- State transitions: success, rejection, retry, boundary, illegal transition, crash-before/after-commit, restart, and idempotent replay.
- SQLite: forward migration, rollback where supported, interrupted migration, constraint enforcement, and restart persistence.
- IPC and security: schema rejection, origin rejection, path containment, secret redaction, grant expiry/scope, and least-privilege negative cases.
- Worktrees: dirty source, symlink/path escape, fencing token, cancellation, quarantine, and proof that the source repository remains unchanged.
- Adapter: supported and unsupported versions, malformed/oversized frames, process exit, duplicate/late events, cancellation, and ambiguous outcome reconciliation.
- UI: keyboard and screen-reader semantics, loading/empty/error states, confirmation text, and degraded read-only behavior.

## Test data and cleanup

Tests use temporary directories, disposable repositories, fake credentials, fake App Server processes, and deterministic clocks/identifiers where practical. They do not use production credentials or mutable user Projects. Cleanup is verified, but ambiguous or dirty worktrees are quarantined rather than destructively removed.

## Reporting

自 TASK-857 起，任务成果与问题只在 [中文开发记录](../delivery/development-log.md) 保存一份人工结论，Task Pack／阶段摘要使用链接；命令输出保留为证据，不逐命令写人工流水。旧 reports 与归档保持不变。失败与跳过必须区分，远程 CI 没有实际 Run URL 和结论前仍为 planned。


## TASK-881诊断的有界验证

3a0914b的同环境探针已确认classic／native路径表示分歧，目录、文件完整身份及Git均有效，原同步基线成功而新预检拒绝；据此新增指纹与基线两项表示兼容反例，均形成有效RED。修复使用旧规范表示的异步兼容读取，另验证native权限拒绝不触发兼容路径、真正非规范基线不启动Git、原精确比较／身份／资源约束不变。新增5项使预检文件为20项、完整unit最低数提高到1833，原9项延期不增；不靠删除失败用例、大小写折叠或提高时限通过。

本轮dc5a151实际CI的48项共同拒绝后，应用工作流在build后先运行原生I/O夹具校验：使用runner真实TEMP及旧同步规范路径，比较同步／回调／Promise语义、只读句柄与路径元数据及Git回调／close，验证当前API可读取自己的合成文件与仓库。输出只含有界布尔值／有限状态，不输出路径、内容或凭据；不通过即停止该次CI，后续门禁明确未运行。此处既不替代unit／contract／桌面门禁，也不把仅采证通过当根因修复。原真实Git测试保留原断言与时限，只在拒绝时补同一输入路径的语义布尔值。全部旧失败及MAX3保留，产品逻辑须等同环境证据再改。

2026-12-05用户授权在故障未能查清时重做模块，当前预检替代方案在原Pack验收：以无需额外Worker权限的文件读取／Git基线形成新契约RED；再覆盖FileHandle关闭前不发布、关闭失败、规范路径／元数据变化、非普通文件、超量文件、短读／读错拒绝、双容量及精确5000／6000ms和晚到无效。实际Node权限进程分别验证允许读取可成功、未授权读取拒绝，不授予Worker权限。旧Worker构造／message／exit专属测试更新为等效I/O资源及拒绝契约，原业务身份／回执／UNKNOWN／Lease、真实进程恢复及安全审计断言保留。旧失败与原代码留在Git和既有证据目录；新版本通过不反填旧首因。完整应用、顺序治理及实际SHA CI仍独立运行，不把单元测试当桌面闭环或发布证明。

默认关闭与私有根校验、无内容去敏、敌意getter、独占文件、96条／16384字节每文件及256文件每根、写入失败／短写均用独立行为断言验证。对真实调用者注入Worker事件及Git失败，保留原4000／5000／6000ms和返回／隔离语义，区分message后退出、error、非零exit及watchdog；使用受控边界替代原生进程和真实凭据。预期RED后一次针对审查、一次新文件目标验证，失败即停；不执行原58项组合、完整门禁或CI。定向成功只证明诊断能力，原ack根因及main合并继续阻断。


原42项目标41通过／1失败的目录rename前置EPERM及准备／RED失败均保留在同一DEV-881与原始输出。随后用户明确批准一次单文件确定性lstat身份变化注入及同42项再验证，结果42/42、零skip，原拒写／原日志不变和无新日志断言执行；不依赖Windows实际rename，不声称验证真实OS替换竞态。输出保留一条既有异步断言等待提示及workspace弃用提示：本地Vitest 3.2.4只在包装then方法置显式等待标记，测试await了finally返回的Promise，仍不作为零警告结果；未扩范围修改、重跑或启动完整门禁／CI。


TASK-881的20路径修订新增九项故障注入，复用既有内存SQLite、合成Vault及指纹／基线／consent mock：覆盖初次与复核指纹、基线、载荷、MAC、claim、回执证明与codec，以及真实受控sink对固定检查点的准入和私有字段去敏。拒绝结果、原持久记录及外键保持是前置断言，诊断缺失必须形成有效RED。仅选择新增九项，各一次RED／GREEN，旧用例因筛选未运行必须独立标明；不以此替代原ACK、完整回归、Electron或CI。所有旧失败及轮次／MAX3保持，实际结果归同一DEV-881。
