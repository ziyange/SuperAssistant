# TASK-871: 正式 Project 监测概况与本地作用域

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权正式前端真实绑定及范围内修复；基线 70f0f13，继续使用项目内独立验证克隆，原 WIP 保全。当前第 3 轮，达到本任务最后允许轮次。本项为独立 Project 监测读取，不重开旧任务或重置其迭代。

## Requirement IDs
REQ-001, REQ-003, REQ-066, REQ-068, REQ-069, REQ-090, REQ-094, REQ-095, REQ-098, REQ-099

## Objective
每张真实 Project 卡片可按需加载、重试其监测概况，移除固定 default-project 查询。主进程推导当前本地 Owner Workspace，拒绝跨范围和不一致来源，只读返回三项登记计数及真实的采集器未接入状态。

## Context Pack
现有 monitoring:status 接受 Project ID，生产入口直接使用无 Workspace 校验的计数仓库，页面只查询固定 ID。复用当前 Project 目录、findLocalWorkspace、既有监测表及投影；不增加状态源或数据库迁移。

## Must Read
- AGENTS.md
- docs/README.md
- docs/requirements.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- docs/verification/quality-gate.md

## Allowed Files
- docs/delivery/tasks/TASK-871.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- packages/persistence/src/repositories/monitoring-status-repository.ts
- packages/persistence/tests/monitoring-status-repository.test.ts
- apps/desktop/src/main/monitoring-status-ipc.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/project-center.tsx
- apps/desktop/src/renderer/monitoring-status.tsx
- apps/desktop/tests/main/monitoring-status-ipc.test.ts
- apps/desktop/tests/main/project-change-ipc.test.ts
- apps/desktop/tests/main/artifact-ipc.test.ts
- apps/desktop/tests/main/recovery-service.test.ts
- apps/desktop/tests/main/audit-export-ipc.test.ts
- apps/desktop/tests/main/protected-process-recovery.test.ts
- apps/desktop/tests/fixtures/protected-process-loader.mjs
- apps/desktop/tests/renderer/monitoring-status.test.tsx
- apps/desktop/tests/e2e/monitoring-bounds.spec.ts
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、原 WIP、冻结日志、历史迁移、依赖锁、测试门限、执行／权限／取消／Team 策略。禁止 main 合并、发布、系统审计／防火墙／信任修改，禁止清理上轮被自动审批拒绝的临时目录。

## Interfaces / Contracts
保留 monitoring:status 的 Project-only IPC 和三计数／collector 投影。收紧 Project ID 到既有目录身份语法；额外 Workspace、Actor、过滤 SQL 或 payload 一律拒绝。生产 main 通过本地控制器在一致读事务中调用 findLocalWorkspace，再以该 Workspace 查询仓库；仓库显式要求 Workspace 参数和合法所属 Project。无本地 Workspace、多活动／锁定 Workspace、未知／其他 Owner Project 均拒绝，不返回伪造零。

## Data Constraints
不新增表或修改已有记录。Raw Event 必须属于所选 Project 及可信 Workspace；同 Project ID 却有异 Workspace 原始事件时整份投影拒绝。选中聚合组的 correlation_key 必须具有精确 Project 冒号前缀，其已登记 lineage 必须指向同 Project／Workspace 的存在原始事件，否则拒绝；没有 lineage 的旧登记组只表示登记元数据，不作为采集完整性证明。Budget 计数只匹配完整字面 Project 冒号前缀，不能将下划线当 LIKE 通配符，不能匹配另一相似 ID。采集器仍为 UNAVAILABLE，计数不能证明采集实时性、预算执行或后续任务授权。

## UI Constraints
保持五导航、Project 卡片和现有布局；每个 Project 独立加载／失败／重试，尚未加载不能显示零计数。错误不保留另一 Project 的旧概况；迟到响应不得跨 Project 展示，回调引用变化不得重放查询。Renderer 只传卡片实际 ID，不再调用 default-project。现有 Team unavailable、首页常量降级和完整 Workspace 选择仍是后续问题，禁止借本项宣称解决。

## Implementation Requirements
先复现跨 Workspace／前缀错计和缺少真实卡片绑定，再修复现有仓库、main 控制器和按需读取。复用已有 MonitoringStatus 显示组件，只呈现登记计数，不提供派发／重试执行／创建 follow-up。同步数据、安全、UX 事实；只按真实 renderer 构建更新清单资产名，不更改打包或依赖校验规则。

## Test Requirements
完整门禁范围补充：既有 Project Change／Artifact 用例使用 Vitest 深比较整库 Buffer，当前完整回归出现 5 秒超时；同上下文 150 万字节实测深比较 6345.18ms、原生完整字节比较 0.327ms。新增上述两个精确测试路径，只将 Buffer 快照比较改为等价的完整 Buffer.equals，不改数据库、断言数量／预期、数据规模或任何超时门限。其他原生恢复用例的 30 秒超时另行诊断，不在此扩展内修改其生命周期、测试门限或授权规则。
随后同一完整回归确认 recovery-service 两处和 audit-export 的 1001 活动上限用例一处仍使用相同深比较并超时；再补入这两个精确测试路径，仍只执行完整字节等价替换。总计四文件 16 处比较，不更改各原任务的功能、授权、历史证据或迭代状态。
第 3 轮范围补充：完整复核仍有一个 Git 元数据发现失败及三个恢复 producer 派发前拒绝，不能再原样重跑。实测七个动态导入 Worker 的自然退出总耗时约 4.3 秒（旧 async hook）与 2.4 秒（同步透传 hook），证明 fixture bootstrap 存在可减少的额外开销，但不声称解释全部失败。增加上述两个精确 fixture 路径，仅在既有 Node22 运行时改用同步 registerHooks 和 --import；保留原 SA_PROTECTED_PROCESS_FIXTURE 守卫、精确 authority→consent 替换、原生产校验及所有超时。补未启用 fixture 时拒绝的验证；最后完整集再失败则保留 REQUEST_CHANGES，不开新任务绕过本轮耗尽。
覆盖多个本地 Project、其他 Owner、未知／锁定／多 Workspace、合法暂停／归档只读、伪造原始事件 Workspace、聚合 correlation／缺失和跨范围 lineage、精确字面前缀／相似 ID、空登记、故障与全库零写入。页面覆盖按需、真实 ID、独立卡片、失败／重试、Project 切换迟到响应、回调换引用不重放、卸载；浏览器保留 backpressure 和无 follow-up 操作断言。真实 Electron 通过正式目录登记两个 Project，加载不同计数并拒绝其他 Workspace，重启保持，业务库零更改且不泄露 payload。执行生产 build、lint、typecheck、完整 unit／contract、浏览器、真实桌面及适用数据库／恢复／安全检查；治理按规定顺序，实际 CI 核对 SHA。

## Acceptance Criteria
已登记 Project 显示自己的监测概况；未知或跨范围身份与矛盾来源不能读取，失败可重试且不冒充零或实时采集；所有读取零写入，不产生 Attempt、Grant、Lease 或 follow-up。原 WIP 保全。本项不声明完整监测／H2／H3 或执行闭环完成。

## Done Definition
独立复核与本地／实际 CI 通过，在唯一 DEV-871 收尾；保留失败输出，最多 3 轮，不绕过已有耗尽边界。

## Risks
监测旧表没有完整外键，必须验证范围和已登记 lineage；预算表只有 correlation_key，字面前缀计数仅代表登记元数据。回调引用／迟到结果可导致串 Project；不将 UNAVAILABLE 换成假健康状态来通过验收。

## Output Required
正式 Project 监测读取、可信作用域、前缀与来源回归、真实 Electron 及统一中文成果记录。

## Current Gate
REQUEST_CHANGES — 已到第3轮上限，停止本任务继续代码修复。Project监测目标23/23、实际桌面3/3、浏览器9/9、契约50/50通过；旧失败模块组合复核201/201后，完整复核仍4失败，最终fixture及Project定向16/17，剩余ack producer readiness超时（134.98秒），Git目录7/7通过。保留实际失败，不声称全量本地通过，不合并main。当前24文件只提交／推送独立功能分支 codex/phase-007-project-monitoring 获取审查和CI证据，不转入正式 codex/phase-007-desktop-lifecycle 候选；该正式候选保持70f0f13。CI成功也不能抹去本地阻断。

独立代码提交 `4b409d51ee38936dbdd693634524e252d8df4502` 的实际 CI 已核对 headSha：[治理成功](https://github.com/ziyange/SuperAssistant/actions/runs/46346416037)、[应用及 PG16 成功](https://github.com/ziyange/SuperAssistant/actions/runs/46346416579)。完整 unit 1402 通过／9 项既定跳过（总计 1411），契约 50/50、真实桌面 3/3、PG16 13/13；构建、lint、typecheck、442 文件打包、合成凭据及自建进程树／I/O 均通过。结果回填同一 [DEV-871](../development-log.md#记录-dev-871)，仍保留本地最后 ack producer readiness 超时及第 3 轮停止边界；本任务未验收、未提升正式候选、未合并 main。
