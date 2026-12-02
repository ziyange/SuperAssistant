# TASK-863: 启动恢复按 Proposal 授权来源分流

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户持续授权独立修复剩余合并阻断、普通实现选择无需再次确认。本任务基于已验证并推送的 52b8fbe7e749998d91f27d0f042c1b2b57be917c；TASK-862 的外部 CI 单独核对，不预设通过。
执行进度：保留既有第 2 轮审查修复，MAX_ITERATIONS 不重置。最新 claimed／acknowledged 两例已复现失败；修复在两段通用恢复前检查原不可变绑定，目标集 184/184、独立复核、本地完整门禁及 6d1915b 两套实际 CI 均通过。最终结论只见同一 DEV-863，不代表正式执行或 H1–H3 验收。

2026-12-02 第3轮：用户“继续，修复已有bug”继续授权原7路径内的普通修复，基线为8921d5ddc4141b7a8a2454f748a72a747fb8a9d5。开启外键的内存反例已证明，启动仍自行解码Workspace键，绕过共享Owner守卫，错误隔离其他Owner的claimed／running Attempt并清除旧claim。本轮复用现有findLocalWorkspace，在两段更新之前验证精确身份；保留无Owner／锁定／歧义的既有无操作结果、合法Legacy及Unicode行为。沿原任务第3轮／MAX3，不新开任务、不增加路径，不修改TASK-880或TASK-871／872的失败、阻断及上限。完整门禁失败即停，不自动追加轮次。

## Requirement IDs
REQ-025, REQ-049, REQ-092, REQ-094, REQ-095, REQ-097, REQ-099
SCN-RECOVERY-RECONCILE、SCN-PERSISTENCE-DURABILITY 的启动来源分流子集。

## Objective
修复正式启动的通用恢复路径未筛选授权来源、可能无认证改写受保护 Attempt 的缺陷。通用恢复仅操作同一 Workspace／Project 下明确 LEGACY 的记录；PROTECTED、缺失或错配身份保持不变，由已有认证恢复边界负责，不新增生产执行。

## Context Pack
- docs/delivery/tasks/TASK-862.md
- apps/desktop/src/main/recovery-service.ts
- packages/persistence/src/repositories/outbox-repository.ts
沿用现有独立验证副本及锁文件，不新建依赖或永久工作树；原八份 WIP 保留。本任务同时在唯一记录中收尾已取得实际 CI 证据的 TASK-862，不改其代码或历史证据。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/verification/quality-gate.md
- docs/delivery/tasks/TASK-862.md

## Allowed Files
- docs/delivery/tasks/TASK-863.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- apps/desktop/src/main/recovery-service.ts
- apps/desktop/tests/main/recovery-service.test.ts
- apps/desktop/tests/main/protected-proposal-authority.test.ts

## Forbidden Files
清单外所有文件，既有 Task Pack、冻结日志、历史 SQL、依赖与锁文件、CI 门限、正式执行入口／IPC／renderer、原八份 WIP、真实项目和凭据、系统审计／网络／信任设置。禁止合并 main、发布、删除工作树、真实 Codex 及 Electron 沙箱安全验证。

## Interfaces / Contracts
`recoverLocalStartup(database)` 保持现有返回结构和事务边界。仅活动且唯一的 local-owner Workspace 中、Proposal 身份及 Workspace／Project 完整匹配的 LEGACY Attempt 可被通用恢复隔离；PROTECTED 或未知来源不得更新。不可变 Protected Attempt 绑定优先于当前 Task 来源：二者冲突时，在任何通用更新前抛出无敏感内容的 `RECOVERY_AUTHORITY_CONFLICT`，整批回滚，不能把当前 Legacy 关联当作降级授权。注册表缺失或事务失败必须回滚，不能留下部分 Outbox 隔离。受保护记录只允许走 TASK-862 的认证恢复接口，本任务不加载 vault 或启动客户端。

## Data Constraints
只用可抛弃 SQLite 和既有合成 Proposal fixture。拒绝路径验证 Attempt、Outbox、Grant、Lease 和加密回执不变；不读取真实凭据或改变密钥。旧记录缺失身份不能被猜测归为 LEGACY。

第3轮仅恢复原有本地Owner限定：在原immediate事务内沿原选择策略拒绝无效身份，不能把驱动解码后的字符串直接重绑为另一Owner的数据库键。复用现有共享解析器，不复制新的字节规则或创建状态源；无Owner／锁定／歧义仍返回原零计数，坏键及查询故障在任何更新前失败。测试保持外键和触发器开启，整库字节不变，并保留正常Unicode、原Protected冲突及事务故障回滚。

## UI Constraints
无 UI 修改。不将未验证的受保护启动记录显示为已恢复、已完成或已取消，不启用正式执行按钮。

## Implementation Requirements
先用真实受保护绑定和原回执复现启动无认证更新，再写最小来源关联过滤。补未知／错配身份、注册表缺失、事务部分失败和 Legacy 正常恢复回归；复用既有 fixture，避免并行状态源或重复恢复服务。

## Test Requirements
目标 authority 与启动恢复测试先 RED 后 GREEN；保持 Legacy 和跨 Workspace 断言。执行 build、lint、typecheck、完整 unit／contract、真实 Electron 功能及浏览器投影；治理依 quality-gate 原顺序。独立复核来源分流与回滚，按最终候选 SHA 核对实际 CI。

## Acceptance Criteria
无 vault 的通用启动调用不能改写任何受保护、未知或错配身份；合格 Legacy 仍能幂等隔离。Outbox 与 Attempt 的通用恢复保持一个事务，故障后无部分提交，Grant／Lease 不变。不以此宣称正式受保护执行、可信安装、终止／释放或完整 H1 已验收。

## Done Definition
DEV-863 是唯一中文问题与成果记录；TASK-862 仅在其实际 CI 成功后更新原 DEV-862，不复制日志。精确七路径门禁、实际测试、独立复核及候选 CI 均有证据，原 WIP 不混入提交。

## Risks
只按 proposal ID 而不匹配 Workspace／Project 会错用别的身份；注册表缺失时兜底更新会绕过权限边界。通用隔离与认证隔离不能互相冒充；缺少生产可信安装和进程终止证据仍是独立阻断。

## Output Required
来源限定的启动恢复实现、授权拒绝／原子性回归、事实同步及同一 [DEV-863](../development-log.md#记录-dev-863) 记录。无新重复报告。

## Execution Plan
- [x] 当前正式构建与有效FK内存库证明两段跨Owner恢复绕过；原输出保留。
- [x] 原测试文件新增拒绝／合法对照并观察RED；原夹具及断言不改。
- [x] 在原事务复用共享身份守卫，定向GREEN及真实Electron启动／合法Unicode对照证明。
- [ ] 一次独立针对审查、至多一次集中修正；一次完整应用门禁、顺序治理、精确提交及实际SHA CI。

## Current Gate
PLANNED — 当前第3轮／MAX3，原第2轮184项目标和6d1915b实际CI成功记录保留为历史。8921d5d的有效FK诊断及4项拒绝RED后，原事务已复用共享Owner解析；目标192/192零skip通过。真实Electron完整main在坏键下窗口前停止、整库字节不变，合法Unicode创建窗口并隔离原Attempt／旧claim，Grant／Lease不变，两项均通过。初次Native准备脚本漏建profile父目录，SQLite打开前失败且Electron未启动；补齐独占目录后按原断言通过，原失败日志保留。一次独立审查0 Critical／0 Important／0 Minor，通过且不需集中修正；两种Native场景各补同一profile二次启动、第二次全库字节不变。唯一完整本地应用门禁已通过：生产build／lint／全部typecheck，unit204文件1723通过／9既定skip共1732项及严格汇总、contract50/50零skip，Codex15源／16测试和DSH9源／12测试非零扫描，真实Electron18/18、浏览器13/13，443文件临时包完整性／启动／篡改拒绝／清理及合成WinCred、自有进程树／假App Server／有界I/O原生检查。543应用输入SHA一致；1万任务全部可达且数据库不变，目录p95=72.1303ms、详情p95=1.1068ms，原200ms预算不变。完整原始证据在忽略目录full；精确提交、顺序治理和实际代码SHA CI仍待完成，尚无本轮验收结论。只用现有7路径，不改旧夹具、超时／skip或系统信任；可信安装及独立终态证据、原WAL未知和TASK-880／871／872阻断不由本轮清除。当前不具备main合并条件。
