# TASK-866: 正式桌面按 Task 加载最近历史

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权修复正式前端数据绑定；基线 62760b5，沿用项目内独立验证克隆，保留原 WIP。当前第 3 轮：独立复核发现人工记录漏 Decision 关联及 Proposal 记录夹带无效 Decision 关联，修复与拒绝回归均在既有精确范围内；不重置 MAX_ITERATIONS。执行结果：99b042e 已完成本地、独立复核与实际 CI 验证，结论见同一 DEV-866。

## Requirement IDs
REQ-045, REQ-092, REQ-094, REQ-095, REQ-098, REQ-099

## Objective
将 Task 的最近 Activity／人工历史接入正式 IPC 和页面，不再始终显示未加载。每流最多 100 条，超出明确提示，不冒充完整审计导出。

## Context Pack
复用现有 history 表、投影函数和 TaskHistory 组件，不新增持久状态。

## Must Read
- AGENTS.md
- docs/product.md
- docs/requirements.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- docs/verification/quality-gate.md

## Allowed Files
- docs/delivery/tasks/TASK-866.md
- docs/delivery/development-log.md
- docs/security.md
- docs/ux.md
- apps/desktop/src/main/history-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/src/renderer/task-history.tsx
- apps/desktop/tests/main/history-ipc.test.ts
- apps/desktop/tests/renderer/task-history.test.tsx
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、原 WIP、冻结日志、依赖锁、历史 SQL、CI 门限、正式执行／取消逻辑、真实凭据和系统策略。禁止 main 合并和发布。

## Interfaces / Contracts
history:list 改为只接受 taskId；主进程在同一读事务推导唯一活动 local-owner Workspace、Task 和 Project，拒绝缺失／外部作用域。历史 Activity 必须关联同 Task 的原 Attempt；未知事件只显示通用标签。每流读 101 条以检测截断，最多返回 100 条并提示；不返回源版本、路径或原始日志。页面按用户请求加载，区分未加载、加载、空和错误，离开后忽略旧响应。

## Data Constraints
只读 SQLite；不创建 Task、Grant、Attempt，不触发恢复或执行。只用合成数据库夹具；同一事务检查身份并读取历史。

## UI Constraints
保留导航、既有组件和布局。历史分为 Activity 和人工历史，不把读取失败当成空历史，不因未知事件显示原始内容。分页／完整导出不属于本次最近记录投影。

## Implementation Requirements
先复现任务身份拒绝与页面未接线，再实现 main-only 作用域查询、现有 IPC 投影和按需加载；同步安全／UX 事实。只按当前构建更新显式 renderer 资产条目，不改依赖哈希或放宽打包规则。

## Test Requirements
覆盖合法／外部／缺失 Task、锁定／歧义 Workspace、错配 Attempt、未知事件、截断、读取零副作用及 IPC 拒绝额外身份。页面覆盖按需、空／错误／重试和卸载期间响应。执行构建、lint、typecheck、完整 unit／contract、真实 Electron 功能及浏览器回归，治理依原顺序，候选 CI 据实际 SHA。

## Acceptance Criteria
Task 卡片可加载实际最近历史；主进程拒绝 Renderer 提供 Workspace／Project，读取不改变数据库。错误、截断与空列表明确可区分，不声明执行链或完整审计闭环完成。

## Done Definition
独立复核、精确范围、本地检查与实际 CI 在同一 DEV-866 收尾；APPROVED 保留授权事实，最终结论以该条目为准。

## Risks
旧 history 表没有完整外键，需要在查询中检查记录关联；异步响应可能在离开页面后到达。原始字符串不是可信事件标签。

## Output Required
正式最近历史功能、拒绝及异步回归、当前打包清单和唯一中文 DEV-866 记录。
