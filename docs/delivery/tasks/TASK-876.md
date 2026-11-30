# TASK-876: 正式 Decision 内容与原生审阅的本地归属边界

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户持续要求完成UI/UX之前的内部功能，普通实现和已授权范围修复无须重复确认。本项是现场发现的独立内容读取／原生审阅边界，不接通执行或外部系统，不修改TASK-871／872／873／875代码或解除其阻断及轮次。最初基线f59c0dd340ecc239927a0a4748353f3cf12a21b9；其两套实际CI成功后，先按TASK-875原授权仅回填DEV-875与其Pack并提交53926109430ac8a4d8a86d253184a516a8347b29，本项源码／测试WIP未暂存、应用基线字节未变。当前精确实施范围以5392610为base，不把两份TASK-875记录纳入本项范围或重做其实现；第1轮在主目录codex/phase-007-decision-scope串行开发，不创建工作树。

## Requirement IDs
REQ-041, REQ-043, REQ-044, REQ-090, REQ-094, REQ-098, REQ-099

## Objective
正式decision:get／list不再直接暴露无范围仓库。主进程推导本地Owner范围，校验原Task／Proposal来源及Decision父关联后才读取问题；原生审阅使用同一归属边界，非法或受保护来源不打开问题、不提示、不写答案／Outbox。

## Context Pack
main当前decisionPort为SqliteDecisionRepository；App跳过Protected自动加载不是IPC授权。NativeDecisionResolution虽有本地Scope和事务重读，但未使用不可变Protected绑定否决。复用local-workspace现有守卫和数据库，不创建状态表／缓存或平行权限源。TASK-875分页仍为独立候选，不追加其源码修复。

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
- docs/delivery/phase-007-integration-recovery.md
- docs/delivery/tasks/TASK-819.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-876.md
- docs/delivery/development-log.md
- docs/architecture.md
- docs/security.md
- apps/desktop/src/main/decision-ipc.ts
- apps/desktop/src/main/native-decision-resolution.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/tests/main/decision-scope.test.ts
- apps/desktop/tests/real-desktop/decision-scope.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外源码、旧Artifact／恢复／进程／native readiness夹具、TASK-871／872／873／875源码及记录、迁移、依赖、冻结日志和用户八份未跟踪文件。DEV-875仅在其原授权下独立回填实际结果，不作为本项实现成果。不得修改旧任务上限、执行、网络／Shell／文件能力策略，不调用真实凭据或外部DSH。

## Interfaces / Contracts
现有decision:get／list／review通道、preload方法和Renderer DTO保持。get／list仅规范ASCII ID，Renderer不能指定Actor／Workspace。正式main使用Scoped本地端口，低层SqliteDecisionRepository保持内部API。未知／外部get不返回内容，list未知／外部Task拒绝；本地无Decision返回明确空数组，坏关联整批拒绝。仍显示同一个权威Decision ID、问题、L3／L4与OPEN／RESOLVED状态，不返回fingerprint、答案／凭据／私有ID。

## Data Constraints
同一只读事务推导唯一活动本地Owner Workspace；锁定／歧义、缺注册表、非法Task原来源或受保护绑定冲突拒绝。内容读取前验证Decision Workspace／Project／Task／WorkItem及Agent／Function目录关联；本地错误行不可通过INNER JOIN消失。只允许合法Legacy内容；Protected保持不可读而不是自动解密或显示假问题。原不可变Protected Task／Grant／WorkItem／Attempt身份否决合法Legacy重关联；保留合法Legacy多WorkItem及历史暂停／归档的只读内容。字段及状态验证失败拒绝，不截短伪装完整问题；只读内容保留合法换行、长问题及正常Unicode组合字符，拒绝双向排版控制符及非文本控制字符，不把旧原生确认的1000字符／控制符限制当作读取授权。读与拒绝全库字节不变。原生审阅额外复用同一守卫，已有1000字符与控制符限制、即时事务／Grant／Lease／过期检查不减弱，答复记录仍不代表恢复执行。

## UI Constraints
保留现有同一Decision卡片和原生完整审阅，不新增按钮、导航或视觉方案；失败仍由既有错误路径展示。禁止将后台空结果掩盖权限／数据故障，禁止因Scope收紧退回固定Workspace或假数据。

## Implementation Requirements
先以现有正式仓库端口复现跨Owner读取和原Protected重关联原生提示，再实现本地Scoped端口并替换main。归属守卫由Decision读取和原生审阅复用，复用现有local-workspace原绑定规则，不存状态。同步变化的架构／安全事实；显式清单仅随实际构建必要变化，不做通配复制或依赖豁免。

## Test Requirements
外键开启的真实SQLite：合法双Owner、未知／锁定／歧义、空列表、错配Project／WI／Agent／Function、缺注册表、Protected内容拒绝、合法Legacy重关联、原Task及另一绑定占用Grant／WI／Attempt、问题字段／状态非法及整批原子拒绝。读前后数据库字节、Grant／Lease／回执不变；原生拒绝零提示／零答案／零Outbox，并保留原ALLOW／DENY、对话变更／并发／过期回归。规范ID和Renderer夹带Scope拒绝。新增真实Electron正式preload验证合法问题、外部拒绝及重启一致，不使用假preload替代主进程。目标、完整unit／contract、生产build／lint／typecheck、适配器非零覆盖、真实Electron及浏览器、适用原生安全检查与按顺序治理、精确提交及实际CI。九项既定skip保留，零扫描／额外skip不报绿，不改变超时或删除旧断言。

## Acceptance Criteria
合法本地Legacy Decision在两个现有表面来自同一数据库记录；外部、Protected和错配身份在问题读取与原生提示之前拒绝，拒绝无副作用。原绑定否决与现有原生答复事务共同成立。本项不证明结构化上游请求绑定、执行恢复、全局RBAC或H1–H3。

## Done Definition
真实RED→GREEN、一次独立最终审查及必要的一次集中修正、所需实际门禁和同一DEV-876记录。MAX_ITERATIONS=3；失败定位根因，耗尽保留BLOCKED，不借新任务重做。新旧外部延期和安全阻断保持。

## Risks
App过滤不是IPC授权。只检查当前Proposal会遗漏不可变生产身份；先加载question再拒绝不能满足最小读取边界。合法历史Decision不等于当前执行许可，Scope检查不能代替原生重新确认／Grant／Lease或操作系统效果边界。

## Output Required
正式Scoped Decision端口、共享原生审阅归属校验、真实SQLite／Electron否定证据、实际门禁和唯一中文DEV-876成果记录。

## Execution Plan
- [x] 建立真实SQLite读取与原生提示反例，观察原生产边界RED。
- [x] 实现共享归属守卫和正式端口接线，原回归与新反例GREEN，更新工程事实。
- [x] 真实桌面、完整门禁、一次最终审查和精确提交／实际CI；归并同一成果，不改旧阻断。

## Current Gate
第2轮独立功能PASS，MAX_ITERATIONS=3不变，已验收代码候选为afb8defa355d98332c5828c10dfae13bd57bb052。唯一审查后自查的兼容性缺陷已在同项一次集中修正，三项RED后最终目标47/47，不重派审查。最终unit198文件1512通过／9既定skip（598.07秒），contract50/50，生产build／lint／typecheck／Adapter非零覆盖、真实Electron5/5、浏览器12/12及三个合成原生检查通过；顺序治理432文档、220 Pack、99REQ、五Schema、10路径、34段冻结历史及Python69/69通过。该SHA两套实际CI的治理／Windows／PG16均success，PG16为13/13零skip；原失败、首轮与最终结果和实际CI归并同一[DEV-876](../development-log.md#记录-dev-876)。本次仅回填，不追加实现修复；回填提交的CI不冒充代码SHA的结果。旧Task阻断、轮次、外部延期及集中UI/UX顺序保持，main未合并。
