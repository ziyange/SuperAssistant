# TASK-868: 正式桌面按 Project 加载最近变更记录

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权修复正式前端真实数据绑定；基线 eba743b，沿用项目内独立验证克隆，原 WIP 保全。当前第 2 轮：独立复核要求补齐祖先 100／101 边界、缓存及窗口外错误原记录证据，并使每行 ID 可与补偿引用对应；本次为独立 Project Change 读取成果，不重开旧任务或重置其迭代。 执行结果：b1a5ee4 完成本地、独立复核及实际 CI，详见同一 DEV-868。

## Requirement IDs
REQ-048, REQ-092, REQ-094, REQ-095, REQ-098, REQ-099

## Objective
Project Center 各 Project 卡片按需加载真实最近变更记录，区分未加载、加载、空、失败／重试及截断，保留原变更与补偿关联。

## Context Pack
复用 project_changes 及既有 ProjectChanges 组件；在现有 local-workspace 模块抽取 TASK-867 的 Task 来源校验，供原 Artifact 与变更读取共用，不新增持久状态。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- docs/verification/quality-gate.md

## Allowed Files
- docs/delivery/tasks/TASK-868.md
- docs/delivery/development-log.md
- docs/security.md
- docs/ux.md
- apps/desktop/src/main/local-workspace.ts
- apps/desktop/src/main/artifact-ipc.ts
- apps/desktop/src/main/history-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/project-center.tsx
- apps/desktop/src/renderer/project-changes.tsx
- apps/desktop/tests/main/project-change-ipc.test.ts
- apps/desktop/tests/renderer/project-changes.test.tsx
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、原 WIP、冻结日志、依赖锁、历史 SQL、CI 或测试门限、正式执行／取消／回滚逻辑、真实凭据及系统策略；禁止 main 合并和发布。

## Interfaces / Contracts
project-change:list 收紧为只接受 projectId，主进程在一致读事务中推导唯一活动 local-owner Workspace 并核对 Project。按 Project 查询最近 101 条检测截断，最多返回 100 条及 truncated 标识。响应保留 changes 数组，新增可选 truncated；每条增加生产 WorkItem／Attempt。所有变更校验 Task、WorkItem、原 Attempt、Agent、Grant、Proposal 来源与不可变 Protected 身份；错误记录拒绝整批，不过滤为空。补偿关联要求同 Project／Workspace／资源、原记录 APPLIED、基线等于原结果，核对原记录身份；链循环或超过 100 层拒绝。原记录可在当前最近窗口外，不借截断伪造完整关联。

## Data Constraints
只读 SQLite，不读 Git／文件／网络，不改变 Change／Grant／Attempt／Lease，不创建回滚或补偿。抽取公共 Task 读取规则保持 Artifact 的来源拒绝与输出契约不变；同一事务核对与读取。

## UI Constraints
保留五导航和 Project 布局，在每个 Project 卡片复用变更展示；没有恒定空列表替代真实状态。资源标识与版本按纯文本显示，不解释为路径／命令／URL，不提供回滚按钮。注明这是登记历史、没有重新验证当前工作区；离开后忽略旧响应。最近记录不冒充完整历史或 REQ-048 全部验收。

## Implementation Requirements
先复现接口接受外部身份和页面固定空列表，再接通正式 preload／main／Project 卡片。来源检查复用单一实现；正确保留 APPLIED／FAILED／UNKNOWN 和补偿链，不推断原记录已经被执行回滚。同步安全／UX 事实，仅按真实构建更新 renderer 资产 from／to。

## Test Requirements
覆盖合法／外部／缺失 Project、锁定／歧义 Workspace、错配或缺失 Task／WorkItem／Attempt／Agent／Grant、Protected 原绑定各身份冲突、恶意文本、非法状态及超长字段、截断、窗口外原记录、补偿错配／自引用／长链和零写入；复跑原 Artifact 来源回归。页面覆盖按需、空／加载／错误／重试、多 Project 隔离及旧响应。真实 Electron 重启夹具经正式 IPC 展示原变更及补偿，原 UNKNOWN Attempt 不变。运行生产 build、lint、typecheck、完整 unit／contract、真实 Electron、浏览器和适用数据库／安全／恢复检查，治理按规定顺序，实际 CI 核对 SHA。

## Acceptance Criteria
正式 Project 卡片可加载受主进程作用域约束的真实最近变更，并展示原变更与合法补偿关联；错误不冒充空，读取没有副作用。Artifact 共用校验保留原拒绝行为，未启用执行或回滚。

## Done Definition
独立复核、精确范围、本地检查和实际 CI 后，在唯一 DEV-868 收尾；授权状态保留，不新建重复报告。

## Risks
旧变更表只有弱关联约束，原记录可能指向外部 Project 或产生循环；原 Protected 身份可与当前 Task 关联矛盾。公共校验抽取可能回归 Artifact 边界，异步请求可能跨 Project 返回。

## Output Required
正式 Project 最近变更只读功能、来源／补偿／异步回归、真实 Electron 证据、当前打包清单及唯一中文开发记录。
