# TASK-883: 同一 Decision 的双入口审阅与权威状态同步

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户2026-12-05明确“现在能跑能联通就继续”，沿已批准的UI/UX前内部功能接线计划自主推进。基线ba53aee5e7ad3d51907b1d0fe4b5ea1a9f373c6b，主目录codex/phase-007-decision-surfaces，第1轮。当前可运行版本为开发基线；旧失败、BLOCKED和所有MAX3保留，不再以未复现旧首因阻止独立功能。此项是REQ-043既定双入口缺失及状态同步功能，不重跑旧采证、不修旧Buffer／loader，不新增执行权限。DSH等外部连通继续暂缓。

## Requirement IDs
REQ-003, REQ-043, REQ-044, REQ-092, REQ-094, REQ-095, REQ-098, REQ-099
REQ-043覆盖双入口同一记录及刷新子集；REQ-044只验证复用原事务队列不重复，不代表授权内恢复执行已交付。

## Objective
首页与Task Detail均能请求现有原生Decision审阅；记录成功后按原ID读取主进程权威记录并同步两处。跨导航的并发点击不重复提交，读取失败可单独重试而不再次提交答案。保留分页、未知执行状态和已有身份拒绝。

## Context Pack
App只在首页传入reviewDecision，Task Detail仅渲染Decision；原DecisionCenter记录后仍显示Waiting文案且不更新App数据。现有decision:review只接收ID，由主进程原生窗口决定答案；现有getDecision、NativeDecisionResolution及原SQLite事务继续拥有身份和状态。沿用现有布局，不进入集中UI/UX阶段。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/requirement-traceability-matrix.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- docs/api/sai.md
- docs/adapters/codex.md
- docs/delivery/phase-007-integration-recovery.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-883.md
- docs/delivery/development-log.md
- docs/requirement-traceability-matrix.md
- docs/ux.md
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/decision-center.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/src/renderer/task-detail.tsx
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/tests/renderer/decision-surfaces.test.tsx
- apps/desktop/tests/real-desktop/decision-surfaces.spec.ts
- apps/desktop/tests/e2e/decision-surfaces.spec.ts

## Forbidden Files
所有未列路径；旧Task／原测试断言／时限、生产main／IPC／数据库／授权／回执／Lease和冻结审计不改，八份用户文件及三个脏工作树保全。

## Interfaces / Contracts
不增加IPC。现有DecisionCenter模块导出useDecisionReviews及DecisionReviewController，复用reviewDecision(decisionId)和getDecision(decisionId)。controller提供共享pending、available、phase(decision)、review(decisionId)、refresh(decisionId)；App以原ID／Task／question／level比对应用权威RESOLVED记录，TaskCenter和TaskDetail透传同一controller。审阅从renderer只传原ID，不传答案或身份。

## Data Constraints
无迁移、新数据库写入逻辑或新持久状态源。组件状态仅表示本次请求，不推导授权／执行状态；真正Decision与原Attempt的唯一resume Outbox仍由现有主进程事务决定，原授权检查可推进Lease时间水位，Lease归属／fence／状态不变。未确认RESOLVED、身份错配或读取失败均不伪造权威状态。已收到RECORDED后即使读取失败也不得自动再提交；重试只读。迟到响应不能覆盖新身份或卸载后的页面。

## UI Constraints
五导航、完整原生审阅和现有布局保持；两入口使用同一待处理状态，记录成功不再显示等待答案或恢复成功。同步失败明确显示答案已记录但状态未同步，并提供只读刷新。取消／不可用允许显式再审阅；没有原生端口不提供提交按钮。Protected metadata-only原拒绝及不读取Decision规则不变。

## Implementation Requirements
按既有授权采用最小接线方案：在现有DecisionCenter模块内集中请求监督与状态，App更新同一Decision的两个投影，任务组件只透传，不新增并行业务控制器。先写缺失入口／同步反例确认RED，再实现、目标GREEN及一次独立只读审查。普通实现和准备问题自行定位修正；完整门禁失败先分析，不盲重跑，最多3轮；不借本项解除旧任务上限。

## Test Requirements
覆盖双入口、同一ID参数、跨导航并发、取消／拒绝、记录后同步失败及只读重试、错误ID／Task／内容／状态拒绝、迟到与卸载、分页保持、无端口和Protected拒绝控制。真实Electron用独占profile及合成已授权Legacy等待记录，通过正式preload／原生审阅入口完成答案保存，核对原Attempt、唯一resume行、Lease不变、重启后同一RESOLVED记录；不启动真实Codex或派发resume。浏览器实际App验证两入口同步，明确只是投影。生产build、lint／全部typecheck、非零适配器扫描、完整unit／contract、真实Electron／浏览器、适用打包与原生检查；不增加skip或调整超时。治理按quality-gate顺序，实际CI以完整代码SHA核对。

## Acceptance Criteria
用户能从首页或Task Detail审阅同一Decision，记录后两处显示同一权威已解决状态且跨导航只提交一次。原生记录成功但读取失败时用户可恢复显示而不重复提交；错配／迟到数据不覆盖。真实数据库只有一条原Attempt恢复队列记录，未派发、不声称完成或释放Lease。有效反例、真实桌面及规定门禁通过后才接受局部成果。

## Done Definition
精确12路径、独立复核、实际功能及适用完整本地／实际CI证据齐备，真实结果仅归同一DEV-883；main仍按独立合并条件处理，不以本项宣布H1–H3或UI/UX完成。清单12路径是在首次打包前沿已有普通实现授权精确补入runtime-manifest.json，仅同步本次renderer产物文件名，不更改依赖、可信安装或包安全规则。

## Risks
原生RECORDED与读取之间存在异步窗口；以共享请求锁和单独读取重试避免误导及重放。renderer不是Decision授权源，重启后原数据库与通用恢复规则保持。现有Decision投影尚无完整版本／选项及结构化上游请求，不能声称REQ-043／044全量验收或执行闭环完成。

## Output Required
双入口接线及权威同步、失败恢复、实际桌面与浏览器证据、唯一中文成果记录，保留用户资料和旧失败。

## Execution Plan
- [x] 新反例RED与控制组，最小接线和目标GREEN。
- [x] 独立只读审查，补强真实投影断言及必要验证。
- [x] 固定代码完整应用、顺序治理及实际CI，精确提交与成果收尾。

## Current Gate
PASS／双入口与权威同步子集已验收，第2轮 — 当前c4d4f0419ff8ad398af5038d1725955ad9dd42b1的[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47489525411)和[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47489525409)均success，三个job检出SHA已核对；远端207文件unit1840通过加原9延期（1849）、contract50/50、Electron22/22、PG16 13/13零skip、必需凭据集成、打包及原生检查通过。完整本地同为207文件unit1840加原9延期、contract50/50、Electron22/22、浏览器15/15，build／目录200ms／lint／全部typecheck／非零Adapter扫描／444文件打包与原生检查全部通过；551应用输入SHA保持。顺序治理227 Pack、99REQ、5份Schema、34段冻结历史、69测试及12路径通过。真实双入口只经原生窗口保存同一Decision及原Attempt的一条PENDING resume，重启可读，两投影直接状态断言和有效缺陷注入证明同步，未派发恢复或释放Lease。首轮类型字段拒绝与被并发配置取消的应用CI保留，不称其通过；原旧失败／BLOCKED及所有MAX3不变。收尾只本地提交本Pack与同一[DEV-883](../development-log.md#记录-dev-883)并核对文档治理，不追加应用测试／推送／CI，main未合并，DSH外部连通继续暂缓。完整版本／选项、结构化上游问题、授权内恢复及可信安装／效果约束仍是独立门禁；不把本子集扩成H1–H3或发布验收。

REQUEST_CHANGES／第2轮记录格式修正 — 第1轮7d1396b的本地治理和[实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47489201053)均在材料项拒绝：DEV-883类型“成果”不在“阶段成果／问题”枚举内，已确认是单字段格式错误。只修本Pack与原DEV-883并恢复旧记录末尾原字节，不改校验器或应用源码；完整本地应用继续验证原固定输入，不重复启动。修正后运行一次顺序治理及新文档SHA的实际CI，原失败／未执行项及MAX3保留，不清除旧任务阻断。

PLANNED — 第1轮目标完成，完整应用／实际CI待运行。初始14项为13个预期失败及1个拒绝控制通过；卸载边界另有1项有效RED后最小修复。目标相关组29/29零skip，新16项和原13项均执行；Electron原范围及两新入口3/3、浏览器两入口2/2通过。原生选择用合成测试答案，实际窗口、正式preload／IPC、原事务及重启路径真实执行。一次只读审查0 Critical／0 Important／1 Minor，投影断言不足已补强：分别移除首页／Task投影更新的两次有界缺陷注入都因OPEN未变为RESOLVED而失败，随后App按SHA恢复，新增直接断言GREEN，不追加审查。初次新夹具类型／lint准备错误已修正，不放宽项目规则。固定代码提交后本地完整应用、顺序治理及实际CI可独立并行；失败先分析，不盲重跑。当前只完成局部功能，正式resume未派发、main未合并；事实归同一DEV-883。
