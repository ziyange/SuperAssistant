# TASK-867: 正式桌面按 Task 加载最近产物元数据

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权补齐正式页面的真实数据绑定。基线 af3a185；沿用独立验证克隆，原 WIP 不纳入。当前第 2 轮：独立复核发现原绑定只按 Task 查询仍漏 WorkItem／Attempt 关联，先建立合法约束下的失败反例再修复；这是独立 Artifact 展示成果，不重开或重置 TASK-866。 执行结果：1c5a14c 完成本地、独立复核与实际 CI，详见同一 DEV-867。

## Requirement IDs
REQ-046, REQ-047, REQ-092, REQ-094, REQ-095, REQ-098, REQ-099

## Objective
Task 卡片通过正式 preload／IPC 按需显示真实最近 ArtifactVersion 元数据，区分未加载、加载、空和错误；不把数据库中的摘要或 MIME 当作内容已验证证据。

## Context Pack
复用既有 artifact_versions、ArtifactView、Task 页面和本地 Workspace 归属规则；不增加平行持久状态。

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
- docs/delivery/tasks/TASK-867.md
- docs/delivery/development-log.md
- docs/security.md
- docs/ux.md
- apps/desktop/src/main/artifact-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/src/renderer/task-detail.tsx
- apps/desktop/src/renderer/artifact-view.tsx
- apps/desktop/tests/main/artifact-ipc.test.ts
- apps/desktop/tests/renderer/artifact-view.test.tsx
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、原 WIP、冻结日志、依赖锁、历史 SQL、CI／测试门限、真实凭据和系统策略；不合并 main、不发布。

## Interfaces / Contracts
新增 artifact:list 仅接受 taskId；主进程同一读事务推导唯一活动 local-owner Workspace，验证 Task／Project 与产物的 WorkItem／原 Attempt／Grant／Proposal 来源关联。不可变 Protected 绑定不能被当前 Task 关联的 Legacy 身份绕过。最近读取 101 条检测截断，最多投影 100 条；只返回稳定版本身份、生产 WorkItem／Attempt、逻辑名、类型、大小、记录摘要、时间和 METADATA_ONLY 状态，不返回授权标识、存储位置或内容。保留既有单项接口的独立边界，本次页面不调用它。

## Data Constraints
只读 SQLite；跨 Workspace、缺失／锁定／歧义身份、错配关联拒绝，不修改 Artifact／Grant／Lease／Attempt，不读文件、不执行 Adapter，不触发恢复或内容打开。

## UI Constraints
保留五导航、布局和既有组件。产物按用户请求读取并明确显示仅元数据、内容完整性未验证；无预览／下载／路径入口。新版本保留独立版本 ID，截断有提示。页面卸载后旧响应失效。

## Implementation Requirements
先观察缺失主进程读取和页面接线的失败，再实现最小只读链路，同步安全与 UX 事实；更新当前 renderer 的显式资产清单，不修改依赖摘要或打包规则。

## Test Requirements
覆盖合法／外部／不存在 Task、锁定／歧义 Workspace、原 Attempt／WorkItem／Grant 错配、Protected 矛盾、恶意 HTML、摘要格式、多个不可变版本、截断、零写入及 IPC 拒绝额外身份。页面覆盖按需、空／错误／重试、旧响应及 TaskCenter 接线。真实 Electron 重启夹具经正式 preload 读取真实 SQLite 元数据，原 UNKNOWN Attempt 不变。执行生产 build、lint、typecheck、完整 unit／contract、浏览器及适用数据库／安全／恢复检查；治理按规定顺序，CI 核对实际 SHA。

## Acceptance Criteria
正式 Task 卡片能加载真实、受 Task 作用域约束的最近产物；失败不冒充空，记录摘要不冒充内容验证，多版本不覆盖，读取零副作用。元数据读取不被描述为产物收集、内容访问或整条执行验收完成。

## Done Definition
独立复核、精确范围、本地检查及实际 CI 后，在唯一 DEV-867 更新真实结果；保留授权状态及原始失败证据。

## Risks
旧表外键不能保证组合关联一致；原 Protected Attempt 可能保留与当前 Task 矛盾的身份。MIME／摘要是未验证记录，异步返回可能跨页面到达。

## Output Required
正式只读产物列表、边界与页面回归、真实 Electron 证据、同步事实与唯一中文成果记录。
