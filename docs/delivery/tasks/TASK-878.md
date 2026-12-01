# TASK-878: 当前目录基线的 Project 监测与首页概况有界集成

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 4
user_confirmed: true
2026-12-01用户明确同意“有界重新规划和集成，保留TASK-871／872原失败、状态和第3轮上限，不导入旧夹具修复，完整门禁失败即停止”。基线6e1212c0a344e6cd67ab7bd780c2689c1d2c1ba2，根目录分支codex/phase-007-readonly-overview-integration。此批准仅覆盖两项只读功能在当前分页、Decision及撤回身份基线上的集成；不是旧任务续轮或旧失败修复。第1轮实现，第2轮仅允许完整门禁前的一次独立审查集中修正；任一完整门禁失败立即BLOCKED，不再完整重跑。

本次明确续授权修订：用户允许有界修订本TASK-878的范围及轮次上限，修复监测浏览器用例与按需读取契约不兼容。仅把本项MAX_ITERATIONS从2提高到3，沿用已发生的第1／2轮，不重置计数；第3轮只增加下列monitoring-bounds.spec.ts精确路径，使既有用例提供真实Project目录并主动读取自身卡片，保留背压、计数及无follow-up断言和原超时。原第2轮完整失败保留，完成一次新的固定输入完整门禁；再失败即停，不另开任务绕过。不改变TASK-871／872状态、原失败和MAX_ITERATIONS=3。

根因修复续授权：用户进一步明确要求“先找清楚导致失败的原因，解决后再开始继续执行”。本次暂停新功能，以当前源码做分段计时及原Vitest worker插桩，证实610304–626688字节SQLite快照的通用toEqual深比较是主要同步耗时，查询为毫秒级，整批事件循环可停顿58秒。按该明确修复指令仅增加project-change-ipc.test.ts精确路径及第4轮（MAX_ITERATIONS从3到4，旧轮不重置）。只使用本轮独立测量选择Node内置严格深比较替换该文件的完整Buffer断言，增加字节及长度篡改拒绝对照；不导入旧分支补丁、不复制旧Buffer.equals／loader等夹具修复，不改其他既有测试、生产逻辑、数据规模、超时、RPC门限或skip。最多一次根因修复及修后固定输入完整验证；只有失败原因解决并通过验证后才恢复功能推进。旧TASK-871／872状态、原失败和第3轮上限保持。

## Requirement IDs
REQ-003, REQ-049, REQ-067, REQ-068, REQ-069, REQ-090, REQ-097, REQ-098, REQ-099

## Objective
正式Project卡片按实际ID读取本地可信范围的已登记监测计数；首页消费现有登记、检查和分页Task投影，明确未读取范围与未知恢复情况，提供只读刷新及既有导航。

## Context Pack
原TASK-871为REQUEST_CHANGES、TASK-872为BLOCKED，均已耗尽第3轮；原记录、分支和失败不改变。当前TASK-875分页、TASK-876 Decision来源守卫、TASK-877排队撤回否决均已有实际全量及CI证据。只选择旧只读产品逻辑并适配当前接口，不导入任何旧Buffer、loader、registerHooks、native点击或受保护执行夹具修复。外部DSH连通暂缓。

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
- docs/delivery/tasks/TASK-878.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- packages/persistence/src/repositories/monitoring-status-repository.ts
- apps/desktop/src/main/monitoring-status-ipc.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/project-center.tsx
- apps/desktop/src/renderer/monitoring-status.tsx
- apps/desktop/src/renderer/degraded-state.tsx
- apps/desktop/tests/main/overview-monitoring-authority.test.ts
- apps/desktop/tests/main/project-change-ipc.test.ts
- apps/desktop/tests/renderer/readonly-overviews.test.tsx
- apps/desktop/tests/e2e/readonly-overviews.spec.ts
- apps/desktop/tests/e2e/monitoring-bounds.spec.ts
- apps/desktop/tests/real-desktop/readonly-overviews.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、旧TASK-871／872及其失败／状态／上限、除明确列出的monitoring-bounds.spec.ts和project-change-ipc.test.ts以外的所有既有测试和夹具、冻结审计、八份用户资料、旧工作树WIP、依赖／迁移／系统设置／真实凭据。不得放宽断言或修改超时／loader／registerHooks；monitoring-bounds只协调读取契约，project-change仅用内置严格深比较保留完整快照证明及新增篡改拒绝。禁止新增开发工作树和外部克隆，不修改执行／取消／恢复／授权策略，不把局部成果冒充H1–H3完成。

## Interfaces / Contracts
monitoring:status仍只接受规范Project ID；主进程从findLocalWorkspace取得Owner范围，不信任Renderer Workspace。新增仓库readScoped一致读，保留原内部get兼容调用。只有三计数与UNAVAILABLE采集器出进程，不展示payload。首页只使用现有TaskPageMetadata及Codex投影，不新增IPC或持久状态；刷新重读现有目录与登记，不触发检查／派发。

## Data Constraints
Project必须存在并属于唯一未锁定本地Owner Workspace；暂停／归档仍可只读。Raw和所选聚合的已登记lineage必须同Project／Workspace，聚合关联键使用精确字面Project冒号前缀。无lineage旧组只是登记元数据。Budget只按完整字面前缀计数。未知／矛盾／读取故障拒绝整份投影，不造零。数据库字节、Grant／Attempt／Lease及回执不变。首页只统计已加载页；剩余任务、未知状态、读取失败不能声称恢复完成。

## UI Constraints
保留五导航、既有布局和完整权限审阅。Project独立按需、失败重试、切换与迟到响应隔离，回调引用变化不重放。首页中文显示登记／检查历史／加载／错误／Decision错误及已加载与总量；检查中隐藏旧观察。UNKNOWN／RECONCILING无重派入口，CANCELLING不冒充进程树终止。导航回首页重读，刷新不等待Decision。具体UI/UX集中阶段仍在内部功能之后。

## Implementation Requirements
先观察正式旧查询越界与固定首页／默认Project绑定的RED，再在原模块内集成，保留当前分页generation和request守卫、全目录Decision发现及来源校验。旧DegradedState reason调用仅作原只读说明兼容，正式App必须传真实状态。事实仅同步数据、安全、UX实际变化；打包清单仅更新实际构建资产名。

## Test Requirements
新增独立测试覆盖Owner／未知／锁定／歧义、前缀与lineage矛盾、空登记、暂停归档、故障零写入，Project独立加载／重试／迟到／回调变化，首页历史检查／部分页／未知／错误／刷新竞态与真实App接线。实际浏览器和Electron正式IPC验证不同Project计数、重启及原数据不变。生产build、lint、全部typecheck与适配器非零覆盖、完整unit／contract、完整Electron／浏览器、适用原生检查；按quality-gate顺序治理，精确范围和实际CI核对SHA。零测试、额外skip、未执行不得报绿。完整门禁任一失败即停止本集成，不修复旧夹具或刷绿。

第3轮契约协调仅更新现有监测浏览器用例：提供一份非default-project的已登记Project，断言读取前没有监测区域／调用，点击该卡片的加载入口后读取实际Project ID，再保持原Monitoring status、Collector backpressure、Raw evidence:100及无创建follow-up动作的全部断言，并补聚合／阻断计数。先保留原完整RED，目标GREEN后再运行完整门禁。不得借此修改Vitest、恢复producer、原生点击、loader或registerHooks夹具。

第4轮先保留当前失败、分段计时及原worker插桩证据：同一原fixture、原生产reader、原toEqual比较器，隔离运行可能通过但耗时与事件循环停顿仍须记录，不能冒充稳定。修正限定为该文件序列化Buffer断言改用node:assert的deepStrictEqual；继续比较完整SQLite映像，不改历史行、外键、数据量或业务断言。新增真实快照的首／中／末字节变异、截短和加长均拒绝，原库不变。修后用同一诊断工况比较读取／断言／事件循环，正式目标与完整unit保持原5000ms默认值及RPC门限，完整门禁零额外skip。不得因为目标通过而跳过完整验证。

## Acceptance Criteria
已登记卡片读取自身可信监测概况，拒绝越界及矛盾且零写入；首页不再固定原因，部分目录明确整体恢复未知，只读刷新与导航可靠。旧任务原停止边界保留，不以本项宣称监测采集／正式执行／Team闭环完成。

## Done Definition
一次最终独立审查、最多一次集中修正且完整门禁失败即停；同一DEV-878记录实际结果、原失败保留及当前限制。只有完整本地和实际CI成功才验收本项；main仍须用户要求的UI/UX前内部范围全部满足合并条件。

## Risks
旧监测表外键不足与LIKE下划线通配会产生错误计数；Task分页和历史连接观察不能当全局恢复或授权。原被阻断测试未移植修复，若当前完整集复现则保全并停止。

## Output Required
两项正式只读功能、新增反例及桌面证据、完整门禁真实结论和唯一中文成果记录。

## Execution Plan
- [x] 新增反例并观察RED，集成当前基线两项只读功能。
- [x] 新增浏览器／正式Electron证据，一次独立审查及至多一次集中修正。
- [x] 固定源码完整门禁；失败停止，成功后顺序治理、精确提交及实际CI回填。

## Preserved Round 2 Failure
BLOCKED — 第2轮已到MAX_ITERATIONS=2，完整门禁失败即停条件已触发，不再自主修复或重跑。生产build／lint／全部typecheck、完整unit1554通过／9既定skip、contract50/50、非零Adapter覆盖及真实Electron10/10通过；完整浏览器12通过／1失败，既有monitoring-bounds仍期待无Project目录时自动出现全局监测区域，与本次真实Project卡片按需读取不兼容。属于本次重新规划遗漏，不归因于网络／旧夹具，不导入旧修复或恢复default-project。后续原生／顺序治理／当前CI未执行；不得报绿。新增目标27/27及新增专属桌面／浏览器成功不替代完整门禁。失败、实现及限制归并同一[DEV-878](../development-log.md#记录-dev-878)。当前根分支工作区保留18路径未提交，HEAD仍6e1212c；未推送／未合并main。原TASK-871／872状态、原失败和第3轮上限保持。

## Preserved Round 3 Failure
BLOCKED — 第3轮已到本次明确修订后的MAX_ITERATIONS=3，完整门禁再次失败即停条件已触发。监测浏览器用例契约已协调，全部原断言／超时保留并新增实际Project ID和零自动查询检查，专属1/1通过；生产build／lint／全部typecheck通过。完整unit1551通过／3失败／9既定skip，另1条runner错误，201文件／1563项／914.01秒；失败均为未改动project-change-ipc.test.ts的原5000ms超时（foreign Workspace身份、self／deep祖先、100／101边界），runner为onTaskUpdate超时。仅日志确认超时，尚未完成耗时归因；不移入旧Buffer／loader／registerHooks修复，不改断言／超时／skip，不重跑刷绿。后续unit严格汇总、contract／Adapter复核／Electron／完整浏览器／原生／治理／本轮CI未执行，不能沿用第2轮或基线通过。固定源码537路径SHA未变，新增27项unit均通过仍不构成全量验收。第2轮原失败和当时停止事实按上节与同一[DEV-878](../development-log.md#记录-dev-878)完整保留。本次19路径留在根分支未提交，HEAD仍6e1212c；未推送／未合并main。原TASK-871／872失败、阻断和第3轮上限不变；后续内部功能等待本轮条件，不另开任务绕过停止边界。

## Current Gate
PASS — 第4轮代码候选1cfecd54c073a9768b997ad134cef0236c6cfebf已独立验收。当前实测定位通用Buffer深比较累计56.678秒、事件循环停顿58.520秒；同一原业务断言改Node完整Buffer严格比较后累计5.613ms，新增五种首／中／末字节及长度变异对照均拒绝，未改业务断言／数据／超时／RPC门限／skip或导入旧夹具。完整unit1559通过／9既定skip、零失败及零runner错误，原失败Project Change32/32；contract50/50、Electron10/10、浏览器13/13、生产build／lint／typecheck／非零Adapter／原生检查通过。顺序治理434文档、222Pack、99REQ、五Schema、20路径、34冻结范围和Python69/69通过。上述SHA两套实际CI核对headSha，治理／Windows／PG16全部success：Windows1559通过／9既定skip、contract50/50、Electron10/10，PG16为13/13零skip。只陈述原RPC错误在完整本地及CI复核未再现，不宣称其唯一原因已独立证明。本次仅回填实际结果，回填提交CI另作证据，不冒充代码SHA验证。原第2／3轮失败、停止行为及TASK-871／872原阻断／上限完整保留，同一[DEV-878](../development-log.md#记录-dev-878)收尾，不提升H1–H3，不合并main。
