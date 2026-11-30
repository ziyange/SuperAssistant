# TASK-875: 正式 Task 目录范围与受保护状态投影

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
第3轮授权修订：用户已明确选择“同意分页与按需加载”，本轮不重置原第1／2轮或上限；下面原全量方案及失败保留为历史，本节为当前更具体执行事实。
第2轮保留授权记录：用户持续授权推进不受影响的独立功能；2026-11-30再次要求继续。当时第2轮（第1轮独立审查发现非法Attempt状态及NULL身份，原轮次不重置），从d207bed37435e0cede9d300f2ff6965b3f6d1dcc在主目录codex/phase-007-task-catalog开发。TASK-871／872第3轮耗尽、TASK-873第2轮BLOCKED及所有原失败均保留，不借本项重做其修复。

## 当前优先级（2026-11-30用户调整）

用户明确暂缓DSH及其他真实外部系统连通，先收敛本应用内部内容与可合并基线，再恢复外部集成。本项先处理Task目录性能、内部数据库／恢复门禁及正式桌面读取交互；不访问或升级DSH上游，不调用真实模型、外部凭据或服务。延期是排期调整，不是外部能力已验收；现有本地离线Adapter／Guard回归仍保留，已发生的SDK与重建超时不因延期而自动豁免。内部安全、原身份、取消／恢复和验收约束不变，前端集中UI/UX阶段仍保留。

第2轮保留排期记录（已由下面第3轮授权修订接续）：TASK-875当时第2轮、MAX_ITERATIONS=3；该次仅重新排序并进行独立内存诊断，没有修改生产代码或消费第3轮修复。后续修改须先形成有执行计划证据的内部方案，保持完整任务目录、不放宽200ms、不默默隐藏活动。TASK-871／872第3轮耗尽和TASK-873原阻断保持，不转新任务绕过；内部候选满足实际合并门禁后才按既有Git授权处理main。

## Requirement IDs
REQ-001, REQ-035, REQ-037, REQ-062, REQ-090, REQ-091, REQ-094, REQ-098, REQ-099

## Objective
正式task:get／task:list仅展示主进程派生的本地Owner Workspace任务；受保护Task可显示原Attempt的只读状态元数据，不读取目标密文／凭据，不把登记取消或成功当作已验证终止、验收或新增操作许可。

## Context Pack
main当前直接使用全库SqliteTaskProjectionQuery，查询又INNER JOIN旧Proposal导致Protected任务消失。本项复用local-workspace的既有来源规则，在同一事务中批量验证范围和不可变绑定，再用现有投影聚合。内部低层查询保留原get／list语义供既有使用者；正式main固定接入LocalTaskCatalog，不保留无范围生产回退。既有Task数组API保持完整目录语义，不静默截断或增加分页状态。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/requirement-traceability-matrix.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/api/sai.md
- docs/adapters/codex.md
- docs/delivery/phase-007-integration-recovery.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-875.md
- docs/delivery/development-log.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- apps/desktop/src/main/task-ipc.ts
- apps/desktop/src/main/local-workspace.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/src/renderer/App.tsx
- packages/persistence/src/queries/task-projection.ts
- apps/desktop/tests/main/task-catalog.test.ts
- packages/persistence/tests/task-projection.test.ts
- apps/desktop/tests/renderer/task-catalog.test.tsx
- apps/desktop/tests/e2e/task-catalog.spec.ts
- apps/desktop/tests/real-desktop/task-catalog.spec.ts
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/renderer/task-detail.tsx
- apps/desktop/scripts/benchmark-task-catalog.mjs
- packages/persistence/tests/proposal-authority-rebuild.test.ts

## Forbidden Files
清单外源码、依赖和迁移；旧Artifact失败用例／快照比较／超时、受保护执行／恢复／进程夹具、既有project-registration.spec.ts和TASK-871／872／873记录。App只修改Task目录消费时对受保护元数据的Decision自动读取边界，不移入首页或Project监测实现。冻结日志、旧工作树WIP及根八份用户资料不改、不暂存。禁止通过本项解除旧阻断、提高轮次或合并main。

## Interfaces / Contracts
task:get仅接受规范Task ID；task:list继续仅空对象，Workspace／Actor／SQL均不可由Renderer指定。保留task和tasks响应，TaskRendererProjection可选增加protectedMetadataOnly=true及recordedAttemptState。旧调用者和Legacy状态语义保持，查询新增Workspace过滤方法不构成授权源。SAI、preload方法及通道集合不变。

## Data Constraints
复用findLocalWorkspace，锁定／歧义范围拒绝；没有本地Workspace时列表为空而不读取其他Owner，get未知／其他范围均不返回任务。既有requireLocalTaskAuthority保持调用签名与规则，增加同一规则的批量一致读；LEFT JOIN保留坏Task后整批拒绝，原Protected绑定对Task／Grant／WorkItem／Attempt身份的否决保持。批量守卫使用既有表和索引，不存授权缓存或并行状态。所有WorkItem和Attempt的Task、Agent Workspace及Function所属关联完整；Legacy根Proposal目录关联必须同Scope，保留合法多WorkItem和同时间Attempt歧义聚合。Protected只能使用原不可变WorkItem／Attempt，注册表缺失、矛盾或额外身份整份拒绝。允许历史Project／Agent暂停及归档，只读查询不要求当前执行健康。读不写Grant／Lease／回执／Task，事务失败原子不变。

## UI Constraints
Protected标题使用包含Task ID的明确占位文本，标示目标未读取、状态元数据未验证运行权限／终止／验收。保留记录Attempt状态；未经认证的Protected CANCELLED以对账态显示，SUCCEEDED不显示COMPLETED。隐藏Protected排队撤回入口，App不自动加载这类卡片的Decision内容；这不是替代主进程授权。Legacy排队撤回及状态优先级不变。保留五导航及既有布局，不进入未批准的视觉重设计。

## Implementation Requirements
主目录先安装现有锁定依赖（仅node_modules／构建缓存，package.json与lock不变），不创建新开发工作树。先跑既有投影／Task页面基线；新增真实SQLite、正式App和IPC反例并观察RED，再实现LocalTaskCatalog和共享批量守卫。投影查询新增Workspace筛选，Legacy完成证据与不确定状态聚合不放宽；保护目标不读protected_payloads或凭据，活动只映射既有安全标签。同步变化的工程事实、实际renderer资产名及同一DEV-875。

## Test Requirements
真实SQLite开外键，覆盖双Owner过滤、单Task拒绝、无Workspace、锁定／歧义、混合合法Legacy／Protected、注册表／目录／Project／WorkItem／Attempt错配、合法Legacy重关联和另一Task占用原受保护身份。列表与get同一事务，坏本地任务整批拒绝，坏外部数据不能影响本地列表；所有读及拒绝全库字节不变。保留Legacy多WorkItem、同时间Attempt、失败／取消／成功未验收和完成证据的既有回归。受保护原状态、额外身份、CANCELLED和SUCCEEDED均不产生虚假终止／完成或调用Decision／撤回。目标用例、完整unit／contract、生产build、lint／typecheck及适配器真实文件覆盖、真实Electron正式IPC与浏览器投影、适用安全检查和按顺序治理；零扫描、额外skip或旧失败均不得报绿。10,000 Task／100,000 Activity参考规模读取测量保留200ms预算，不把内存微测当作完整REQ-091验收。旧失败只在必要新范围的完整门禁中保留，不定向重跑或修复。

## Acceptance Criteria
本地Owner只能通过正式Task IPC看到合法范围且完整关联的任务，Protected原Attempt元数据可见且边界真实；未知或矛盾身份拒绝；无副作用、不新增执行许可或完成断言。独立功能、真实门禁和旧限制归并DEV-875，不宣称正式执行闭环或全局RBAC已完成。

## Done Definition
功能、负面用例、独立审查、真实桌面与适用门禁具备直接证据；最多3轮，完整门禁失败则保留BLOCKED，不合并main，不以新任务修旧耗尽范围。

## Risks
低层查询不是授权边界；必须证明正式main实际接线。批量化不能筛掉坏行或失去原绑定否决；10k规模不能引入逐Task重复预编译或全表嵌套扫描。Protected元数据不是envelope／内容／终止认证，其他Decision接口及完整Team权限仍是独立门禁。

## Output Required
主进程Scoped Task目录、Protected安全状态卡片、原身份及只读回归、真实Electron／浏览器与性能测量证据、唯一中文成果记录。

## Execution Plan
- [x] 安装主目录锁定环境、基线验证，写SQLite／IPC／页面反例并观察RED。
- [x] 共享守卫批量化和正式Task入口接线，投影／卡片实现，目标GREEN和独立审查。
- [x] 已执行但未通过：真实桌面／浏览器、性能与完整应用及顺序治理，精确提交及实际CI，保留旧阻断。

## Current Gate
第3轮独立功能PASS（MAX_ITERATIONS=3不变），已验收候选为f59c0dd340ecc239927a0a4748353f3cf12a21b9。完整unit1481通过／9既定跳过、contract50/50、生产build／lint／typecheck／Adapter非零覆盖、真实Electron4/4、浏览器12/12、合成原生检查及完整顺序治理通过；参考规模目录p95为134.7104ms、详情20.2291ms。该SHA两套实际CI的治理／Windows／PG16均success，PG16为13/13零跳过；实际证据、首轮字段格式失败及修正归并同一[DEV-875](../development-log.md#记录-dev-875)。本次只回填结果，不追加实现修复或重置原轮次。TASK-871／872／873及原失败均保留，正式内部闭环尚未完成，不合并main；后续回填提交的CI不冒充当前已核对SHA的结果。

## 第3轮当前契约与精确执行计划

本轮独立审查在最终完整门禁之前发现4项Important，按executing-plans的ONE fix pass，在同一第3轮集中修正并逐项RED→GREEN，不新增审查轮次、不重新派发审查。当前页元数据补充只含ID的decisionTaskIds，来自同一事务内已验证的全部本地Legacy Task的Decision归属，不带问题内容、不含Protected或其他Workspace，避免分页漏首页待决；无新增IPC通道或Task-872首页布局／能力代码。首读失败保留重试入口；目录请求用独占令牌释放，Decision完成不影响后页锁；进度刷新失败清除“无活动”展示。原审查及反例失败保留，集中修正后任何最终门禁失败均停止本项修复。

本节取代上述“task:list只接受空对象”“一次返回完整目录及活动”两处原契约。task:list接受空对象或规范afterTaskId，不允许Renderer传limit／Workspace／Actor／SQL。保留tasks数组，正式响应增加taskPage.total及可选nextTaskId，固定100项；所有任务仍可遍历，不静默截断。排序使用created_at DESC、task_id BINARY ASC；锚点须为当前本地Workspace真实Task，未知／跨范围／失效均拒绝。TaskRendererProjection增加可选activitiesLoaded；目录标明false，task:get提供最近100条活动及true。未加载或失败不得显示为无活动。

同一只读事务仍先验证全部本地Task、WI、Attempt、原不可变绑定及生产目录（包括不展示页），再仅投影选定100个ID；不引入表、索引、迁移或授权缓存。低层查询get／list／readScoped默认行为保持，另加有界readPage。正式App显示已加载／总数、加载更多、失败重试及重新读取；进度通过已有getTask按需加载，拒绝错配及过期响应。保留取消状态、Protected Decision边界、Legacy聚合和全部旧断言；保留五导航，不开始视觉改版。

在已有精确允许清单补入的重建测试中，只准将legacy helper的<=31初始化与相同seed包入现有SQLite外层事务以减少夹具同步提交；持久数据库类型、全部40项断言／外键状态／原5秒门限及生产迁移均不变。禁止修改旧Artifact、恢复／进程fixture或871／872耗尽范围。

验收先RED后实现：首次／中间／末页与完整可达、隐藏页坏身份整批拒绝、未知／外部／失效cursor、列表不读取活动表而get保留100条顺序；正式App分页与Decision迟到、未加载／失败／重试／卸载；真实Electron通过正式preload验证100＋末页及总数。版本化benchmark遍历10000个真实Task、100000 Activity并验证所有ID和每页上限，分别记录目录／详情p95与机器信息，预算均为200ms，不把旧全量失败改成通过。最后运行适用完整门禁及一次独立审查；若仍失败保留BLOCKED并停止本项修复，不转新任务或默认迭代1绕过。

## 第2轮保留证据
BLOCKED — 第2轮，功能正确性独立审查可接受，完整门禁不通过。本地完整unit有两项未改动DSH超时，代码ec09aba的实际Windows CI有一项未改动重建用例超时；最后独占参考规模p95为521.914ms，仍超过200ms。原门限和断言保持，未定向重跑，未解除871／872／873原阻断。治理431文档／219 Pack／99REQ／五Schema／20文件／34段冻结历史／Python69及空白范围已验证；具体成果、失败及代码SHA实际CI归并[DEV-875](../development-log.md#记录-dev-875)。main保持8b9f710；本次未证明正式执行闭环、可信安装、沙箱安全或H1–H3验收。
