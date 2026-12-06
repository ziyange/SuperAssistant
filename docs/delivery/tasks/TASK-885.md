# TASK-885: 正式桌面运行中停止请求与原 Attempt 隔离

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户2026-12-06“继续”，沿内部功能自主实施授权执行。基线a4b63266761271e912928efe3f884bada79419d7；主目录codex/phase-007-running-cancellation，当前第3轮，第1轮lint及第2轮运行清单拒绝保留。旧TASK-871／872／881／882失败、BLOCKED及全部MAX3保留，不续跑旧采证。DSH／外部连通、真实Codex及Electron沙箱安全验证延期。

## Requirement IDs
REQ-030, REQ-037, REQ-038, REQ-045, REQ-092, REQ-095, REQ-098, REQ-099

## Objective
把原活连接的停止请求接到正式桌面IPC及Task Center。用户确认前没有interrupt／stop；确认后原子隔离原Attempt及未定投递，再请求原Thread／Turn中断，等待原Owner停止。重复请求不能重复确认或操作其他进程。停止报告未认证，结果只为RECONCILING，Attempt保持UNKNOWN、Lease不释放，绝不冒称取消完成。

## Context Pack
TASK-884已验收原请求二选答复。正式桌面只有排队取消，现有InProcessOwnerTransport.stop仅返回TERMINATED_UNVERIFIED／UNKNOWN；没有可信安装、效果约束和终态证明提供者。本项独立完成已登记连接的用户停止请求，不升级Job报告为生产安全证明，不启用生产启动。既有LocalDecisionResume活连接表是唯一内存连接索引，SQLite仍是状态权威。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/requirement-traceability-matrix.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/orchestration.md
- docs/adapters/codex.md
- docs/api/sai.md
- docs/delivery/phase-007-integration-recovery.md
- docs/delivery/tasks/TASK-884.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-885.md
- docs/delivery/development-log.md
- docs/orchestration.md
- docs/security.md
- docs/adapters/codex.md
- docs/ux.md
- docs/requirement-traceability-matrix.md
- apps/desktop/src/main/decision-resume.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/main/history-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/tests/main/running-task-cancellation.test.ts
- apps/desktop/tests/renderer/running-task-cancellation.test.tsx
- apps/desktop/tests/real-desktop/running-task-cancellation.spec.ts
- apps/desktop/tests/e2e/running-task-cancellation.spec.ts
- apps/desktop/tests/fixtures/cancellable-app-server.mjs
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外路径、旧夹具Buffer／loader、旧Task／审计历史、真实数据库和凭据、系统权限及脏工作树；不建新worktree／克隆、不改main、不放宽断言／时限／skip。现有native Owner与打包边界不变，不把本项扩为可信安装或效果约束实现。

## Interfaces / Contracts
复用LocalDecisionResume.connect，Owner增加可选stopOwned及原client.interrupt端口；没有端口时拒绝。新增requestCancellation(taskId, confirmInMain)，只接收Task ID；IPC task:cancel-running只返回DISMISSED／UNAVAILABLE／RECONCILING。连接建立时在同一索引固化原Task／WorkItem／Request／Grant／Lease及fence身份摘要，仅作否决基准，正常续期不改身份。主进程仍从SQLite校验原回执、claim、完整Proposal／Grant、Owner、注册、当前基线及Lease；确认与异步Owner检查后同步重校验。仅明确Legacy原身份、单Task／WorkItem／Attempt、活RUNNING／WAITING_USER／WAITING_INPUT可用；Protected不可变绑定的Task／Grant／WorkItem／Attempt／Lease／Request预留均否决。UNKNOWN／RECONCILING、重启缺连接、变化或过期均不猜测、不重派。此保守子集不提供失联或权限失效后的应急停止替代方案。

## Data Constraints
不新增迁移或业务状态源。在原immediate事务内调用CodexAttemptRecovery.markUnknown，隔离原待定resume；同事务递增原Attempt序号并append-only记录固定LOCAL_OWNER_CANCEL_REQUESTED事件，确定性activity ID绑定原Attempt。任意失败整笔回滚、零外部效果。复用现有activity_history和安全历史投影，不虚构PROPOSAL_CONFIRMED或DECISION_RESOLVED。Grant、启动回执、Lease和原Attempt身份不变。确认后的不可确定停止也保留该请求及UNKNOWN，不自动重试。

## UI Constraints
保留五导航；仅非Protected活任务显示“请求停止运行”，原生默认继续运行。文案明确进程树停止仍未认证、资源尚未释放；所有返回及IPC错误均重读数据库，目录代次／任务身份／卸载否决迟到回执，关闭确认不声称进程仍运行；不在renderer把任务写为CANCELLED。无集中UI风格改造，键盘可用、busy反馈及错误可重试但不重派执行。

## Implementation Requirements
同一分支内联TDD：先新服务调用及实际持久隔离的RED，再最小实现；正式IPC／renderer／真实Electron与浏览器贯通。只对已登记原Owner调用stopOwned，不收PID／命令／路径，不使用根进程kill替代。原client的有界interrupt完成或失败后，等待原Owner有界stop；任何报告仍不授权终态／Lease释放。一次独立只读安全审查、一次集中修正，固定代码做完整应用和顺序治理及实际SHA CI。MAX3不重置，完整失败先定位，不能原样重跑刷绿。

## Test Requirements
真实SQLite完整原Proposal／Grant／启动回执；确认前／dismiss零效果；重复／并发一次；身份、基线、Grant、Lease、Owner变化、跨Workspace、缺连接／端口、Protected绑定拒绝；事务故障零效果并回滚；interrupt或stop失败仍UNKNOWN、Lease保全；重启不重发。真实原生Owner运行新假App Server及其后代，停止后原树退出、无关自有控制进程存活；正式Electron IPC原生确认和数据库重开，浏览器真实投影／重读及键盘。生产build、lint、typecheck、完整unit／contract、Adapter非零扫描、Electron／浏览器、打包及适用native／数据库／安全检查，零额外skip。治理严格按quality-gate顺序。

## Acceptance Criteria
正式用户停止请求只到原会话／进程树，持久原Attempt隔离及请求历史可读；重放、改身份和重启不发送新执行。实际受控进程停止证据可验证，应用仍诚实保留UNKNOWN与Lease，不把本子集当完整REQ-030或H1–H3完成。

## Done Definition
精确22路径内完成实现、有效RED／GREEN、独立审查及完整本地／实际CI，同一DEV-885收尾。未取得生产终止／效果证明前不合并main，不自动发布。

## Risks
stopOwned由主进程已认证执行Owner提供，本项不创造生产验证器。异步interrupt可能与协议断开或已有停止交错，Owner停止必须幂等。进程树停止报告不是安装或效果约束证明，故没有终态与Lease释放；失联或授权过期后本入口拒绝，需独立对账／应急设计。

## Output Required
正式停止请求与真实桌面链路、准确隔离历史、原身份及Lease保全证据，原问题记录和用户资料保全。

## Execution Plan
- [x] 原活连接请求与持久隔离RED／GREEN；接口与事务故障反例。
- [x] 正式IPC、原生确认、Task Center重读；真实自有进程树／Electron及浏览器目标回归；集中修正后的完整链路已通过最终门禁。
- [x] 一次独立安全审查及集中修正，固定代码完整门禁与实际CI，原条目收尾。

## Review Focus
确认与异步校验期间变化、重复与Decision答复交错、UNKNOWN不重派、事务回滚时无外部I/O；活连接不得替代权限源，stop报告不得释放Lease或变CANCELLED。检查单Task多Attempt拒绝、Protected不可变绑定、无关进程保全，以及renderer晚到结果不伪造状态。

## Current Gate
PASS — 当前第3轮／MAX3，本停止请求子集已实现、验证并验收。固定18261874fcfaed83b954d1c228e70ab94d7e98c1的完整本地应用／顺序治理及实际应用／PG16／治理CI均成功，三个实际检出SHA已核对；两次门禁拒绝及修正归并到[DEV-885](../development-log.md#记录-dev-885)。所有报告仍不证明生产终止或授权释放Lease，取消未完成，H1–H3未验收，main未合并。收尾仅本地三份事实文档及顺序治理，565个应用输入保持，不追加应用测试／推送／CI。旧失败／BLOCKED及所有MAX3保留。

## Review Revision
独立审查0 Critical／3 Important／2 Minor。三个Important由8项有效RED确认后在原21路径集中修正：连接原身份固化、Protected Lease／Request否决、所有结果重读与迟到反馈隔离。通用待对账卡片误称资源必定未释放，按实际用户影响重评为事实准确性Important，改为终止及释放未确认；只有本次停止回执及确定活动描述本操作保留Lease。直接deliver的异步领取交错覆盖建议记为Minor延期；现有待定回复隔离与原投递写流前守卫仍须完整回归。生产信任、完整取消及实际门禁由本Pack边界独立判断，不因审查免责。

## Round 2 Bounded Revision
第1轮03424c72cf2892affabd9cbcf1b774b1252fa7ec完整应用门禁在新增renderer测试的回调类型参数触发no-unused-vars后停止，未运行后续应用检查。根因明确为类型签名被基础eslint规则当作运行时未使用变量，并非产品状态或执行逻辑。沿用户普通修复自主授权，在原21路径内第2轮仅拆分该声明并加单行类型参数说明，保持运行时、全部断言／时限／skip、原失败和旧BLOCKED／全部MAX3不变；先复查lint及相关测试，再固定代码一次完整门禁及实际CI。不追加独立审查，不扩大精确范围或重置轮次，失败继续按门禁停止定位。

## Round 3 Bounded Revision
第2轮8974435df34e897df8eeda445a9c6c4351f9f686的构建、原生预检、目录200ms预算、lint／typecheck通过，完整212文件unit为1930通过／原9延期／1失败。原runtime-package闭包测试读取清单中的index-B8YaM40o.js出现ENOENT，实际新renderer资产为index-DTPML7Kq.js，CSS名保持；并非运行授权或原ACK故障。按用户既有“若需清单外文件先修订精确范围”与普通内部修复自主授权，编辑前本修订明确清单21→22，仅增加apps/desktop/packaging/runtime-manifest.json，更新该JS资产from／to为实际产物。保持打包目录政策、原依赖闭包断言、全部产品源码／时限／skip及历史失败／旧阻断／所有MAX3；先验证原闭包3项和HTML引用，再固定代码最后一次完整门禁及实际CI。本第3轮再失败即停止，不重置或借新任务续跑，不追加独立审查。
