# TASK-886: 原活会话的新问题必须沿原授权身份

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户2026-12-07要求继续修复合并前内容，沿现行内部功能及普通修复自主授权执行。基线54272fd2eb4490647f08c64aca4377a045a4e5f2，主目录codex/phase-007-session-authority，第1轮。旧TASK-871／872／881／882的失败、BLOCKED及MAX3不变；已验收TASK-884／885的原失败和轮次也保留，不续跑旧采证，不以本项重开耗尽任务。DSH外部连通、真实Codex执行及Electron沙箱安全延期。

## Requirement IDs
REQ-037, REQ-041, REQ-043, REQ-044, REQ-092, REQ-094, REQ-095, REQ-099

## Objective
禁止连接建立后、首个问题捕获前，改关联另一合法Consumed Grant或同Attempt的新Lease／fence，让旧活会话借新身份创建Decision或投递答案。复用已有连接原身份摘要作为否决基准，保留实时权限检查及原Lease正常续期。

## Context Pack
TASK-885仅在停止入口比较connect固化的origin；问题capture／review／deliver复用authority，目前未比较connect的origin。原启动回执绑定Proposal摘要、claim、runtime和Thread／Turn／cwd，却不固定Grant／Lease ID，故须以实际假App Server反例确认新问题阶段是否接纳已换绑身份。本项不触及生产启动、可信安装、终态或Lease释放。用户所报7d1396b的DEV-883“成果”类型错误已由c4d4f04修正；已核对其与1826187实际应用／治理均success，当前材料校验无错误，不重复更改校验器或制造新文档修复任务。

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
- docs/api/sai.md
- docs/adapters/codex.md
- docs/delivery/phase-007-integration-recovery.md
- docs/delivery/tasks/TASK-884.md
- docs/delivery/tasks/TASK-885.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-886.md
- docs/delivery/development-log.md
- docs/security.md
- docs/orchestration.md
- docs/adapters/codex.md
- docs/requirement-traceability-matrix.md
- apps/desktop/src/main/decision-resume.ts
- apps/desktop/tests/main/decision-session-authority.test.ts

## Forbidden Files
清单外文件、旧Task记录／冻结审计／归档、原ACK／WAL夹具及Buffer／loader、真实凭据或用户数据库、系统权限和旧脏工作树。不改校验器、测试原断言／时限／skip，不启动真实Codex／DSH，不建新worktree或克隆、不自动main合并。

## Interfaces / Contracts
不加IPC、schema或生产提供者。LocalDecisionResume.authority在已启动会话路径核对同一owners索引中的原对象和origin，capture／review／deliver共同拒绝换绑；connect尚未入表的原始校验保持，运行中的拒绝仍沿原客户端故障隔离，不新建业务状态源。origin仅作否决，不能替代当前完整Proposal／Grant、Owner、版本、原启动回执、Lease窗口或最后写流前校验。

## Data Constraints
沿原事务及原Attempt／Decision／Outbox，拒绝时零新Decision／请求绑定／resume答复／Attempt／Grant，不更新或释放Lease。原进程协议失败可沿现有回调把同一原Attempt保守隔离为UNKNOWN，不以此证明终止，不改变原失败隔离权限。本项不改变SQLite允许的合法换绑结构或补造数据库原身份，不新增持久缓存／迁移。正常Lease续期、start ACK及原序列推进不能因摘要误判为身份变化。

## UI Constraints
无UI、文案、视觉或导航改动；无可用原问题时原生Decision不得出现或保存。完整正式Electron／浏览器回归仍须执行，不能以新增模块用例替代正式入口验收。

## Implementation Requirements
内联TDD，先真实SQLite及现有假App Server：recordStart成功后、首问题到达前合法替换Grant或Lease，验证是否错误建Decision。仅在有效RED后给原authority最小原身份否决，不新建模块或并行状态。保留正常接收、原生答复、真实改变续期窗口、旧问题后换绑拒绝及时间观察回滚控制。一次独立只读安全审查和一次集中修正；固定提交一次完整本地／实际CI，按quality-gate顺序治理，任何完整失败先停止定位，MAX3不重置。

## Test Requirements
实际子进程协议输入、原启动回执和SQLite，不仅检查mock调用。两项缺陷反例必须有效RED；身份替换由正常Repository或数据库允许的合法新Consumed Grant产生。拒绝无新增Decision／绑定／resume／外部答案，原Grant／Lease／回执保持，原Attempt至多保守UNKNOWN。正常原身份二选答复只投一次、实际续期窗口改变仍可答、捕获后换绑仍拒绝、过期观察不能回滚后恢复、跨Scope及Protected原规则完整回归。完整build／lint／typecheck、unit／contract严格延期汇总、Adapter非零扫描、真实Electron／浏览器、打包及数据库／安全／原生检查；不加skip。实际CI核对完整SHA，原DEV-883枚举失败与修正证据保留。

## Acceptance Criteria
新问题只能沿connect时的原Grant／Lease／fence进入正式原生Decision与原请求投递；另一个当前合法身份不能洗白旧会话。正常续期不受阻，原状态源、权限及故障隔离保持。只验收此授权连续性修复，不宣称完整执行、取消或H1–H3完成。

## Done Definition
精确8路径内完成有效RED／GREEN、一次独立审查及适用完整本地／顺序治理／实际CI，同一DEV-886收尾。main合并条件仍按完整内部功能及独立安全门禁判定。

## Risks
连接origin只在内存，重启必须拒绝而非恢复该会话；它不是安装、效果约束或新授权证明。原协议错误回调拥有的UNKNOWN隔离行为保留，不把来源变化后的隔离说成整库不变或完成取消。不能凭一个私有连接索引证明生产可信执行。

## Output Required
原会话授权连续性最小修复及真实协议反例、原资格与续期保全、实际完整证据，同一中文记录。旧CI类型失败的根因和已修正实际CI给用户准确说明，不另建重复报告。

## Execution Plan
- [x] 真实原问题换绑反例RED，最小修复后新7项GREEN；受影响组合2个旧超时及RPC错误保留，不称整体通过。
- [x] 一次独立审查，固定代码完整本地／实际CI及顺序治理通过，无生产集中修正。
- [x] 同一DEV-886事实收尾，保全用户资料及旧失败／上限。

## Review Focus
connect尚未入表与已启动会话的区分；原对象不可被另一连接替代；原Lease续期、start ACK、序列推进与身份变化区别；首问题前换绑和原生审阅后异步投递变化；故障隔离不得冒称终止或释放Lease。检查是否无意重开旧ACK／WAL阻断或添加生产权限。

## Current Gate
PASS — 当前第1轮／MAX3，本项原会话授权连续性已实现、验证并验收。固定296053067605a1c7ff6598ba0de95536820dd353的完整本地应用、顺序治理及实际应用／PG16／治理CI均成功，三个检出完整SHA已核对，收尾链接[DEV-886](../development-log.md#记录-dev-886)。前述目标两个旧5000ms超时和RPC错误保留，未复现不等于修复，旧失败／BLOCKED及所有MAX3不重开；无可信终态／Lease释放或H1–H3完成声明，main未合并。收尾仅本地三份事实文档与顺序治理，566应用输入不变，无额外应用测试／推送／CI。

## Review and Target Findings
独立审查0 Critical／0 Important／1 Minor：原生答案已保存、最终异步约束返回前合法换绑的专门真实协议回归延期；静态复核原共同authority与客户端最终写流守卫均会拒绝该变化。完整实际门禁由主线采证；真实Codex／DSH／沙箱／生产效果／终态和旧ACK／WAL／DEV-883不由本项重新判定。目标组合两旧5000ms超时和Vitest onTaskUpdate错误不抹去，未采到完整现场分段，不说已查清全部成因；单次微探针仅证明快照断言有CPU成本，不改旧断言或时限。正常用户私有Temp及串行完整门禁沿既有权限执行，不能把通过用作旧超时根因结论。
