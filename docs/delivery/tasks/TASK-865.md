# TASK-865: 正式桌面加载已登记 Function 目录

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户明确要求持续推进应用功能、先修复 Agent Center 的空 Function 绑定；普通实现选择无须重复确认。沿用项目内独立验证克隆，基线为 TASK-863 代码提交 6d1915b；原八份 WIP 与主目录资料保留。
范围修订（第 2 轮）：e328279 的真实 Windows CI 在打包时因清单仍引用旧 Vite JS 文件名失败。沿既有修复授权，仅新增 runtime-manifest.json 这一精确路径，用当前生产构建的确定文件名替换原条目，不引入目录扫描、通配复制或依赖哈希豁免。复核修订后再改清单；本任务 MAX_ITERATIONS=3，TASK-863 仍保持原第 2 轮与结论。

## Requirement IDs
REQ-014, REQ-015, REQ-017, REQ-019, REQ-090, REQ-094, REQ-095, REQ-097, REQ-098, REQ-099

## Objective
将已存在的本地内置 Function 目录经正式只读 IPC 加载到 Agent Center，去掉恒定空数组。登记信息不能被显示为实时可执行能力，刷新与重启保持真实状态。

## Context Pack
- docs/delivery/project-handoff.md 位于主目录，F1／F3 的明确功能缺口；保留原资料，不复制到候选。
- docs/delivery/tasks/TASK-796.md
- apps/desktop/src/main/local-codex-function.ts
- apps/desktop/src/main/local-codex-registration.ts

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/architecture.md
- docs/security.md
- docs/adapters/codex.md
- docs/ux.md
- docs/verification/quality-gate.md

## Allowed Files
- docs/delivery/tasks/TASK-865.md
- docs/delivery/tasks/TASK-863.md
- docs/delivery/development-log.md
- docs/adapters/codex.md
- docs/ux.md
- apps/desktop/src/main/local-codex-function.ts
- apps/desktop/src/main/local-codex-registration.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/agent-center.tsx
- apps/desktop/tests/main/local-codex-registration.test.ts
- apps/desktop/tests/main/ipc-router.test.ts
- apps/desktop/tests/renderer/agent-center.test.tsx
- apps/desktop/tests/renderer/project-center.test.tsx
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外全部文件；TASK-863 代码、冻结日志、历史 SQL、依赖和锁文件、CI 门限、原八份 WIP、真实凭据、系统设置。禁止开启执行、审批、派发或 Team 服务；不合并 main，不发布，不借本任务重开耗尽的隔离探针。

## Interfaces / Contracts
在既有 codex:registration 只读投影的 RECHECK_REQUIRED 分支添加 functions 名称／版本数组。主进程在一致读事务中使用既有内置目录验证器，只返回同一活动 local-owner Workspace 的规范、ACTIVE 内置条目；未知版本、禁用或篡改目录不伪造条目。IPC 仅序列化规范展示字段，不传路径、凭据或授权。Renderer 在发现完成后重新读取目录，忽略过期异步结果；目录不能改变 Connection、Availability 或启用执行。

## Data Constraints
无迁移和新增持久状态；不写目录、Grant、Attempt、Lease 或 Proposal。仅使用既有 SQLite、合成可抛弃注册和假 App Server。真实 Electron 断言正式 preload／main 读链路及零 Grant／Attempt。

## UI Constraints
保持五个主导航、现有布局和框架。显示已登记功能名称与版本，明确只是目录信息；覆盖加载、空和错误状态，重启仍要求重新检查 Codex。不启动 U1–U4 的视觉改版，不把展示目录称为生产可信执行证明。

## Implementation Requirements
采用 writing-plans 的测试先行步骤，计划直接保留在本 Pack，不另建重复方案：
- [x] 先补登记目录及 App 加载／刷新／拒绝／旧响应的失败回归，观察 RED。
- [x] 复用内置目录验证器与 codex:registration；同步最小投影契约，接通页面。
- [x] 目标回归 GREEN 后构建、lint、typecheck、完整 unit／contract、真实 Electron 和浏览器投影；治理依原顺序。
- [x] 独立复核、精确提交与实际 CI；同一 DEV-865 收尾。同时只在原 DEV-863 与其 Pack 写回已核对的实际 CI，不修改原恢复实现。

## Test Requirements
覆盖无登记、合法目录、重启缓存、未知运行时版本、禁用 Agent／Function、篡改目录及跨 Workspace；IPC 不泄漏额外字段。App 覆盖初始加载、发现后刷新、错误清空、旧异步结果拒绝。既有真实桌面假 App Server 流程显示 Function，同时继续证明未授权、未创建 Attempt。保持既定跳过规则与测试门限。

## Acceptance Criteria
正式桌面能经已有 preload／main 查询显示规范已登记 Function，发现后更新、重启后仍为非实时登记信息。未知／禁用／错误状态不显示伪造条目；过期响应不覆盖新目录。读取与展示不产生 Grant、Attempt 或外部执行。

## Done Definition
实际测试、独立复核、范围和候选 CI 有证据；DEV-865 是唯一成果记录，DEV-863 只更新原条目。TASK-863 的第 2 轮与 MAX_ITERATIONS 不变，本任务不代表 H1–H3 或 UI/UX 阶段验收。

## Risks
缓存目录可能被误认为实时能力；异步读取可能在新发现后回写旧值。通过明确目录标签、现有健康状态及响应代次失效处理，不新增平行健康或权限状态源。

## Output Required
正式 Function 目录投影与页面绑定、真实 IPC 功能回归及同一 DEV-865 中文成果记录；TASK-863 实际 CI 原条目收尾。
