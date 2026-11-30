# TASK-877: 通用排队撤回的不可变来源与开始证据否决

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户持续授权完成UI/UX之前的内部功能及范围内安全修复。现场合成SQLite已复现原Protected Attempt和回执在合法Legacy重关联后被通用撤回写CANCELLED并释放Lease；本项是独立已授权修复，不属于TASK-871／872监测／首页、旧受保护执行／恢复／producer夹具或已耗尽修复。基线de899a6bf62a5a48c6d89938d3389a3ba5a05a9f的两套实际CI均success，主目录codex/phase-007-queued-cancellation-authority，第1轮。

## Requirement IDs
REQ-025, REQ-030, REQ-037, REQ-049, REQ-060, REQ-090, REQ-094, REQ-098, REQ-099

## Objective
通用task:cancel-queued仅撤回已证明属于合法Legacy且尚未领取、无任何开始证据的队列。不可变Protected身份必须在原生提示、幂等终态返回及任何通用更新之前否决；不把确认Task ID当作Protected取消或进程终止许可。

## Context Pack
QueuedTaskCancellation.snapshot只JOIN当前Legacy Proposal／Grant，漏不可变原绑定和protected_start_receipts。内存数据库开外键，原Task合法改关联另一份由domain创建的Legacy Proposal／Grant，原Attempt／Outbox／Lease／受保护回执均在；拒绝确认仍出现提示，允许确认返回CANCELLED且五类状态变为取消／释放。仅合成内存夹具受影响，未访问产品数据库、真实凭据或进程。复用local-workspace来源守卫和原事务，不建平行状态。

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
- docs/delivery/tasks/TASK-789.md
- docs/delivery/tasks/TASK-790.md
- docs/delivery/tasks/TASK-823.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-877.md
- docs/delivery/development-log.md
- docs/architecture.md
- docs/security.md
- apps/desktop/src/main/queued-task-cancellation.ts
- apps/desktop/tests/main/queued-cancellation-authority.test.ts
- apps/desktop/tests/real-desktop/queued-cancellation-authority.spec.ts

## Forbidden Files
清单外文件、原Task与上限、旧Artifact／恢复／执行／进程／producer／原生readiness夹具、冻结审计、依赖、迁移、用户八份资料和旧WIP。TASK-871／872重新规划授权仍单独待回复，不因本项恢复；不改TASK-875／876实现或记录，不借本项接通运行中取消、真实执行、模型／DSH、系统审计／防火墙／信任或长期服务。

## Interfaces / Contracts
现有task:cancel-queued、preload和QueuedCancellationStatus不变。未知、来源不明、Protected或矛盾身份返回NOT_CANCELLABLE，不提示、不更新、不把登记终态冒充已取消。合法Legacy未领取队列仍原生确认，重复成功返回同一CANCELLED且不创建Attempt。Renderer不增加作用域或verified字段。

## Data Constraints
初次一致读和原生确认后的即时事务都复用现有本地Owner与不可变Task来源守卫，仅允许LEGACY。原Protected Task改合法Legacy父关联、另一绑定占用Grant／WorkItem／Attempt、缺注册表均否决；Agent Workspace／Function Agent必须归属当前Task。任何Codex／fixture／Protected开始证据均拒绝通用撤回。Lease还须独立按资源ID否决任何不可变Protected绑定占用，不能只查当前Attempt回执；另一绑定的其他生产身份及回执完全独立时也不允许释放其保留的同一Lease。保留原唯一WI／Attempt／Outbox／Lease、未领取／无claim、last_sequence=0、栅栏与payload完全匹配等规则。拒绝不得改变Task／Attempt／Outbox／Grant／Lease／回执；确认期间新矛盾只保留外部变化，原通用事务零更新。Legacy暂停Agent／过期授权不自动授予执行，但仍允许安全撤回已证明未发送的工作。

## UI Constraints
不修改UI、五导航或Protected卡片。直接IPC与旧界面缓存均不能绕过主进程资格；拒绝保持既有未取消结果，不增加终止、对账或重新派发入口。

## Implementation Requirements
先用真实SQLite反例观察当前取消成功及Lease释放，再在snapshot中复用requireLocalTaskAuthority并限定LEGACY，补开始回执与目录归属否决。原事务、提示gate、幂等和资源释放方法不替换。工程事实只同步发生变化的安全／架构边界，不改历史证据。

## Test Requirements
外键开启：原Protected有／无回执、合法Legacy重关联后的允许／拒绝确认、另一绑定占Grant／WI／Attempt、缺注册表、跨Workspace Agent／错配Function、未知／锁定、确认期间新增矛盾、原回执及整库字节不变。保留合法Legacy成功／重复、dismiss、已领取、上游证据、栅栏与故障回滚的原断言／超时；不修改旧测试。真实Electron正式preload在应用启动后注入合法数据库允许的原绑定矛盾，零提示／零更新，回执和Lease保留；不更改旧桌面夹具。目标、生产build／lint／typecheck、完整unit／contract、非零Adapter覆盖、真实Electron／浏览器与适用原生检查，顺序治理、精确提交和实际CI。零扫描、额外skip不报绿。

## Acceptance Criteria
通用排队撤回不能改变原Protected或矛盾生产身份的任何状态或释放Lease；初读拒绝零提示，提示后变化在任何更新前拒绝。合法Legacy仍可撤回且事务幂等。此项仅消除通用来源绕过，不证明Protected或运行中取消完成；后者仍须整棵进程树终止证据和原Attempt事务。

## Done Definition
真实RED→GREEN、一次独立最终审查及最多一次集中修正、当前源码所需完整门禁与唯一DEV-877；MAX_ITERATIONS=3，失败定位根因，耗尽保留BLOCKED，不转新任务绕过。main继续受内部闭环及真实安全门禁约束。

## Risks
登记PENDING和last_sequence=0不否决已存在的受保护开始证据。当前Task父Proposal可变，不可替代原不可变绑定；数据库允许的合法重新关联必须显式拒绝。简单Task-ID确认不是进程终止或Protected envelope认证。

## Output Required
收紧通用排队撤回资格、真实数据库／正式桌面拒绝证据、完整实际门禁及同一中文成果记录。

## Execution Plan
- [x] 在当前正式实现上观察原Protected重关联后的真实取消／Lease释放RED，保留合法Legacy对照。
- [x] 复用原绑定守卫及回执／目录否决，目标GREEN；完成真实Electron及一次最终审查。
- [x] 固定源码完整验证、顺序治理、精确提交／实际CI并回填同一DEV-877；保全旧资料和停止边界。

## Current Gate
第2轮独立功能PASS，MAX_ITERATIONS=3不变，已验收代码候选为e8632a794e0b3fe349bae0380e8ac76ea94aa786。唯一审查的Lease ID占用问题已同项一次集中修正，SQLite及正式Electron反例实际RED后目标24/24、桌面9/9（本地38.7秒），不重派审查。最终unit199文件1527通过／9既定skip（509.48秒）、contract50/50，build／lint／typecheck／非零Adapter覆盖、浏览器12/12及原生合成检查通过。顺序治理433文档、221 Pack、99REQ、五Schema、7路径、34冻结范围与Python69/69通过。该SHA实际治理／Windows／PG16 CI均success，Windows1527通过／9既定skip、contract50/50、桌面9/9（26.6秒），PG16为13/13零skip。实际结果、原失败和一次集中修正归并同一[DEV-877](../development-log.md#记录-dev-877)；本次仅回填，不追加实现修复，回填提交的CI不冒充代码SHA证据。旧停止边界、外部延期及UI/UX顺序保留，main未合并。
