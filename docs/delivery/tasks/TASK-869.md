# TASK-869: 正式桌面本地活动快照确认与读取

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权正式前端真实绑定及授权范围内的修复。基线 8e5e5a1，使用项目内独立验证克隆并保全原 WIP。当前第 2 轮：独立复核发现旧格式被误套用新建数量上限，建立合法旧快照反例后修正，字节与来源门禁不变；独立完成本地活动快照，不重开旧任务或重置迭代。 执行结果：c2c151c 完成本地、独立复核与实际 CI，详见同一 DEV-869。

## Requirement IDs
REQ-045, REQ-085, REQ-094, REQ-095, REQ-096, REQ-098, REQ-099

## Objective
Project 卡片读取真实已保存活动快照，经原生确认生成不可变、幂等的本地活动快照，关闭旧创建接口信任 Renderer Workspace 的绕过。清楚标注覆盖范围，不冒充完整企业审计导出。

## Context Pack
复用 audit_exports、createAuditExport、公共 Task 归属校验及 sharedPromptGate；不新增数据库表、权限源、导出目录或文件／网络效果。

## Must Read
- AGENTS.md
- docs/README.md
- docs/requirements.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- docs/verification/quality-gate.md

## Allowed Files
- docs/delivery/tasks/TASK-869.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- apps/desktop/src/main/audit-export-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/project-center.tsx
- apps/desktop/src/renderer/audit-export.tsx
- apps/desktop/tests/main/audit-export-ipc.test.ts
- apps/desktop/tests/renderer/audit-export.test.tsx
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、原 WIP、冻结日志、历史 SQL、依赖锁、门限、正式执行／取消及 Team 权限逻辑、真实凭据或系统策略；禁止 main 合并和发布。

## Interfaces / Contracts
新增 audit-export:list，仅接受 projectId；audit-export:create 同样改 Project-only。主进程推导唯一活动 local-owner Workspace，逐一核对 Task、原 Attempt／WorkItem、Grant／Proposal 及不可变 Protected 身份。Renderer 只接收快照 ID、生成时间、记录／活动数量、摘要和旧／新格式标记，不接收原始 records。最近读取 21 条检测截断，最多 20 条；逐条验证保存摘要、记录数、作用域和原活动关联，错误整批拒绝。

## Data Constraints
新建最多 1000 条活动，超限／无活动不生成部分或空快照。新格式记录仅含活动及生产关联、规范事件标签、时间和一份本地 Owner 原生确认记录；未知事件内容不复制。安全字段投影的内容摘要作为幂等 ID，同一内容重复确认或并发仅有一个快照。确认前零持久变更，确认后在原 SQLite 即时事务中重新核对作用域、来源和内容摘要；中途变化拒绝，插入故障原子回滚。旧 Activity-only 快照保留并验证，未知格式拒绝；每份 JSON 最多 1 MiB、最近窗口合计最多 8 MiB，不允许绕过边界后静默截断内容。

## UI Constraints
保留五导航和 Project 布局。按需读取，区分未加载／加载／空／错误／重试和截断。保存按钮明确为活动快照，通过现有原生确认门禁展示 Project、数量、字段范围和内容摘要；取消、忙、来源变化、超限和保存成功分别反馈。显示旧格式缺少原生确认信息；新格式是活动元数据及本地确认记录，不声称包含完整审批、授权、凭据、产物、变更或保留审计。没有下载、文件、网络或执行入口；离开后旧响应失效。

## Implementation Requirements
先复现旧 Workspace 信任和无页面接线，再实现主进程查询／确认／事务及正式 preload／Project 卡片。复用公共 Task 来源校验，保留原 Claim／Receipt／Grant／Lease。新确认记录和活动数据一起纳入现有不可变导出摘要，不引入平行日志或授权源。同步数据／安全／UX 事实；仅按最终构建同步 renderer 资产 from／to。

## Test Requirements
覆盖合法／外部／缺失 Project、锁定／歧义 Workspace、错配 Task／Attempt／WorkItem／Grant／Proposal、原 Protected 各身份冲突、伪造／错配快照摘要和记录数、额外敏感键、未知事件脱敏、边界／截断。覆盖拒绝／确认前零写入、取消、全局门禁忙、重复／并发幂等、确认期间来源或 Workspace 变化、SQL 故障回滚，原非审计表不变。页面覆盖加载、错误重试、空、保存结果和跨 Project 旧响应。真实 Electron 通过正式 IPC 校验旧快照、取消／确认／重复保存、重启读取及原 UNKNOWN Attempt 不变。运行 build、lint、typecheck、完整 unit／contract、浏览器、真实 Electron，适用数据库／安全／恢复检查，治理按规定顺序，实际 CI 核对 SHA。

## Acceptance Criteria
正式 Project 卡片可读取及显式确认保存本地活动快照；范围、完整性、原身份和幂等验证由主进程执行，原始内容不进入 Renderer。取消、来源变化或失败没有部分写入；旧快照保全。该功能不作为完整 REQ-085 或 H1–H3 验收。

## Done Definition
独立复核、精确范围、本地及实际 CI 后，在唯一 DEV-869 收尾；保留原始失败证据和授权状态。

## Risks
旧创建接口依赖调用者作用域且会持久化原始事件字符串；旧表关联和 JSON 形状较弱，必须在读取与确认写入边界校验。活动集合可在原生确认期间变化；读取不证明数据库或完整企业审计已受信任。

## Output Required
正式本地活动快照读取／确认保存流程、拒绝和原子性回归、真实 Electron 证据、同步契约及唯一中文记录。
