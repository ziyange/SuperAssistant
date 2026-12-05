# TASK-884: 原 App Server 问题的 Decision 答复与不可重放投递

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户2026-12-05明确“授权”，承接已验收TASK-883后的原Attempt授权内恢复；沿此前内部闭环自主开发授权实施，不重复确认普通选择。基线71268048e9be2b500367523cd97f5fccc6731233，主目录codex/phase-007-decision-resume，当前第3轮；第1轮完整unit及第2轮打包拒绝保留。旧失败／BLOCKED／MAX3保留，不用本项续跑旧采证；DSH／外部连通、真实Codex执行及Electron沙箱验证继续暂缓。

## Requirement IDs
REQ-015, REQ-037, REQ-041, REQ-043, REQ-044, REQ-049, REQ-092, REQ-094, REQ-095, REQ-098, REQ-099
当前子集为现有Legacy Decision入口的原请求答复投递，不等于Protected原生授权、完整选项／多问题、效果约束或H1–H3验收。

## Objective
让当前原生Decision答复通过正式桌面IPC回到同一活App Server会话的原请求。重复输入／确认／投递只有一次答复；断线、重启、身份或授权变化均不能把UNKNOWN／RECONCILING重派。明确保存、排队、已投递和待对账，保留原Attempt、Grant及Lease。

## Context Pack
TASK-883完成双入口，但NativeDecisionResolution只保存答案及PENDING resume；TASK-818只到假Adapter，AppServerExecutionClient会拒绝所有服务器请求。采用既有持久Outbox和客户端扩展，不另建业务状态机。协议以rust-v0.121.0的common.rs、v2.rs及bespoke_event_handling.rs为原始依据；item/tool/requestUserInput通过原JSON-RPC ID回复，serverRequest/resolved只证明请求关闭，不证明执行成功或整个进程停止。当前实现支持单个非secret、非other、选项为Allow／Deny的问题，不将一次选择扩为会话权限。其余类型保持原拒绝，Shell／文件／网络等产品能力未被全局移除。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/requirement-traceability-matrix.md
- docs/architecture.md
- docs/data-model.md
- docs/orchestration.md
- docs/security.md
- docs/api/sai.md
- docs/adapters/codex.md
- docs/ux.md
- docs/delivery/phase-007-integration-recovery.md
- docs/delivery/tasks/TASK-883.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-884.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/orchestration.md
- docs/security.md
- docs/adapters/codex.md
- docs/ux.md
- docs/requirement-traceability-matrix.md
- packages/persistence/src/sqlite/migration-runner.ts
- packages/persistence/src/sqlite/migrations/036-decision-request-bindings.sql
- packages/persistence/src/repositories/outbox-repository.ts
- packages/persistence/tests/decision-request-bindings.test.ts
- packages/persistence/tests/migration-runner.test.ts
- packages/persistence/tests/proposal-authority-rebuild.test.ts
- packages/persistence/tests/protected-execution-migration.test.ts
- packages/persistence/tests/task-identity-indexes.test.ts
- apps/desktop/tests/main/display-settings-ipc.test.ts
- packages/codex-adapter/src/index.ts
- packages/codex-adapter/src/app-server-user-input.ts
- packages/codex-adapter/src/app-server-execution-client.ts
- packages/codex-adapter/tests/app-server-user-input.test.ts
- packages/codex-adapter/tests/fixtures/decision-app-server.mjs
- apps/desktop/src/main/decision-resume.ts
- apps/desktop/src/main/native-decision-resolution.ts
- apps/desktop/src/main/decision-ipc.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/decision-center.tsx
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/tests/main/decision-resume.test.ts
- apps/desktop/tests/main/native-decision-resolution.test.ts
- apps/desktop/tests/renderer/decision-surfaces.test.tsx
- apps/desktop/tests/real-desktop/decision-resume.spec.ts
- apps/desktop/tests/e2e/decision-resume.spec.ts

## Forbidden Files
清单外路径、旧审计／归档／Task记录、旧夹具Buffer／loader、真实用户数据库／凭据、系统审计／防火墙／证书／服务及旧脏工作树。只维护本次迁移使当前链末35到36的版本及精确新增schema／空表期望，所有原对象与业务行仍完整比较；不删断言、不提高时限／增加skip。

## Interfaces / Contracts
AppServerExecutionClient新增主进程私有bindUserInput、pendingUserInput、activeContext及answerUserInput接口；解析与规范化放在app-server-user-input模块。Client为会话创建内存密钥，原ID与问题摘要用会话HMAC，密钥不持久化，正文不进入SQLite／renderer／日志。LocalDecisionResume在同一主进程持有活连接索引，通过原启动claim／回执、数据库来源与当前权限认证接入；此索引不是业务状态源，也不授予启动权。捕获问题原子写原Decision及不可变请求绑定，Attempt进入WAITING_USER。原NativeDecisionResolution完整审阅活请求，原事务保存答案；之后仅领取此Decision的resume，以原OutboxDispatcher与authorizeResume及客户端最终同步守卫完成投递。未连接时不领取，已领取不确定时原子隔离。回复携带原请求ID和原Allow／Deny标签，serverRequest/resolved确认后Outbox才ACKNOWLEDGED；Attempt保持待验证状态，不凭该通知写RUNNING／终态或释放Lease。

## Data Constraints
迁移036增加decision_request_bindings，只存decision_id、attempt_id、session_hash、request_hash、payload_hash、authority_hash、created_at等不可变元数据，Decision／Outbox／Attempt仍是唯一状态权威。唯一会话请求不能重新绑定，更新／删除／REPLACE拒绝，触发器核对原WorkItem／Task／Workspace／Project及明确Legacy来源，原Protected绑定持续否决通用路径。旧Decision不自动补造绑定。问题正文与选项仅保留内存，DB只存通用问题提示及会话HMAC；重启丢失会话不猜测原请求。复用完整Proposal、原Grant／回执／claim、Owner、当前版本和Lease时间检查；在异步账户／约束校验后、实际写流前同步复核，未知／过期／错配／改关联拒绝。源数据库事务保持，迁移备份／外键及失败回滚不放宽。

## UI Constraints
保留五导航及完整原生审阅。renderer只提交Decision ID；原请求正文只在原生只读窗口展示，不暴露私有Thread／Turn／Request ID。Decision投影增可选resumeDelivery（QUEUED、DELIVERING、DELIVERED、RECONCILING），纯数据库推导；DELIVERED文案明确等待经验证的进度。主进程仅向当前受信主窗口通知Decision ID变化，preload只暴露有验证且可取消的订阅，App再按原接口重读，不信任通知内容。无新运行／确认授权按钮，不进入集中UI/UX。

## Implementation Requirements
沿明确授权采用本Pack设计，原计划内联执行。先有效RED：缺少请求接收／定向领取／绑定／投递；再最小实现、局部GREEN。复用原模块及Outbox，新增源绑定不创建平行状态；main安装服务但不自动启动进程，连接仅由主进程已有授权执行Owner提供，缺可信安装／效果约束的生产启动仍关闭。独立只读安全审查一次，集中修正后固定代码做完整门禁。真实协议与fake子进程均按固定版本形状验证，不导入老夹具修复。MAX3不重置。

## Test Requirements
真实SQLite迁移35到36、备份／重开／外键／原行保持、绑定不可更新替换、跨Scope／改关联／Protected否决。协议覆盖原ID、分片、重复／冲突请求、错误会话、secret／未知类型、取消／断线、异步校验期间权限变化、无ack、晚到ack及内存正文不持久化。实际子进程fake App Server接收JSON-RPC答复并只继续一次；Native IPC到原事务／原Attempt／原回复、数据库重开及UNKNOWN不重派。完整build、lint、typecheck、非零Adapter扫描、unit／contract严格延期汇总、真实Electron及浏览器、打包／原生／数据库检查。失败先定位不盲重跑；治理按quality-gate顺序，实际CI核对完整SHA。

## Acceptance Criteria
原生保存的确切答案只回到被认证的原会话／原请求；跨窗口重复或重启不产生第二Attempt／第二答复。变化及不确定路径零新增外部效果，原Grant／回执和Lease保全，投影不冒称恢复成功。实际fake进程和正式桌面链路证明投递；生产安装与效果约束仍须独立证据，不能以注入guard、路径hash或Job当证明。

## Done Definition
清单36路径内完成实现、有效反例、独立审查及适用完整本地／实际CI验证，同一DEV-884一次成果收尾。仅达到本次Legacy答复投递子集，未授权自动main合并或发布；沿既有合并条件处理。

## Risks
DB检查到外部写存在跨进程TOCTOU，必须由已批准执行Owner的独立效果约束守卫继续负责；此代码不提供生产验证器。serverRequest/resolved在上游真正处理输入前也可能发送，不能升级执行状态。会话正文字符串只解除引用，不宣称内存零化；HMAC密钥尽力清除。多问题、自由文本、secret及Protected问题不由当前二选投递替代。

## Output Required
原请求绑定、真实受控回复链路、准确状态投影与通知、实际桌面／浏览器及治理证据；原问题记录／用户资料和冻结历史保全。

## Execution Plan
- [x] 模型及协议反例RED，绑定迁移和客户端最小实现。
- [x] 复用Outbox的主进程捕获／原生投递、通知与准确投影，目标GREEN。
- [x] 独立只读安全审查及一次集中修正。
- [x] 固定代码完整应用、顺序治理和实际CI，原条目收尾。

## Scope Revision
2026-12-05第1轮构建发现main直接类型导入Adapter源码越过rootDir。沿已授权内部集成范围，精确清单35→36，仅增加packages/codex-adapter/src/index.ts导出已有私有协议端口类型；不新增运行权限或扩大支持协议。其余构建／断言和旧上限不变。

## Round 2 Bounded Revision
第1轮4edb449完整unit在三处遗漏新增36的严格数组断言、main新常量运行依赖未入打包清单处拒绝，共4项；1882通过加原9延期。按已有内部开发／普通修复授权在原36路径内进行第2轮收尾：仅维护三个版本数组末项及精确运行依赖；v34→现行链的保全断言明确加入036的一张空表、五个触发器、两个自动索引，仍全量比较原schema／业务行及精确新增集合，不删断言、不使用宽泛过滤；并补同类通知与原生正式重读交错回归，必要时最小事件顺序守卫。保留原断言、关闭逻辑、超时、全部旧失败／BLOCKED／MAX3；不追加独立审查（原一次上限不变），允许一次同类有界集中收尾及完整验证，不原样刷绿或启动旧采证。首轮后续完整contract／桌面／打包等未执行，不计通过。

## Round 3 Bounded Revision
第2轮固定b20ad3e的unit1897（1888通过／原9延期）、contract50、Electron25、浏览器17均通过；严格打包在INVALID_RUNTIME_MANIFEST拒绝。已定位package-fixture只接受dist/main／preload／renderer，新增main运行时引用要求dist/shared而该目录未获准。第3轮／MAX3仅在原清单内修改main.ts、runtime-manifest.json及本Pack／DEV-884：main以类型导入及satisfies字面量遵守同一事件契约，preload继续打包规范常量，移除不再需要的shared运行输入。保持打包器路径策略、断言、超时和skip原样，不扩充脚本目录策略。先真实构建与原闭包／打包启动／篡改拒绝目标，再一次完整门禁及实际CI；本轮再拒绝即停止，旧失败／BLOCKED及全部MAX3不变，不追加独立审查或旧采证。

## Current Gate
PASS — 当前第3轮／MAX3，本子集已实现、验证并验收。固定c6616ff3cc27811c4d3c370ca73d53adb39b17ed的完整本地应用／顺序治理及实际应用／PG16／治理CI均成功，三个检出完整SHA已核对；所有实际拒绝、修正和结果归并到[DEV-884](../development-log.md#记录-dev-884)。只覆盖本Pack的Legacy二选原请求答复投递，不能据请求关闭宣称执行或Lease终结。收尾只本地提交本Pack、原条目和追踪矩阵，复核顺序治理；应用560输入保持，无额外应用测试／推送／CI。原失败、旧阻断及所有MAX3不变，真实Codex／DSH／Electron沙箱安全延期，H1–H3未验收，main未合并。
