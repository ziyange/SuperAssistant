# 开发记录与历史总览

这是人工开发记录的唯一入口。只写有意义的问题和可独立验收的阶段成果；同一问题持续更新原条目，不按命令、文件修改或重复重试新增流水。说明、验证和遗留项使用中文；命令、状态码、任务编号和原始机器输出保留原文。

开工、权限范围变化和收尾仍更新 Task Pack；工程事实变化更新所属事实源。索引、报告和归档引用本页或原始证据，不重复复制结论。阶段成果的 PASS 只代表明确列出的范围，不代表整项目通过。详细规则见 [ADR-009](../decisions/ADR-009-development-records.md) 和 [质量门禁](../verification/quality-gate.md)。

## 历史总览（截至迁移基线）

来源为当前候选分支 codex/phase-007-desktop-lifecycle，提交 a85907b6c16b2ef88b9bc95470d09a76c7bafa45 加迁移前未提交补丁；不是 main 已合并状态。main 当前为 8b9f7101b3703c9613c6427f413c81ff548972d0。基线的文件哈希、条目数和既有改动清单见 [冻结清单](logging-baseline.json)。原始英文证据不重写、不补造、不删除。

| 范围 | 已有成果或记录 | 验证与验收边界 | 后续缺口 |
|---|---|---|---|
| 历史 PHASE-001–006 | 平台、执行、决策、多 Agent、监测及领域模块的局部实现和归档 | 历史局部验收不能证明当前完整接线或 H1–H3 验收 | 按现行集成门禁逐项证明；[恢复计划](phase-007-integration-recovery.md) |
| 桌面候选 | 已有可信凭据、加密 Proposal、原 Attempt 与进程所有权相关基础模块 | 工程文档含原型及未启用说明；不能以模块测试推断正式用户闭环完成 | 正式接线与候选全量证据；[架构](../architecture.md)、[数据模型](../data-model.md) |
| TASK-850–851 | 可抛弃的原生隔离探针、Winsock 分类和清理诊断 | 网络隔离未证明；存在超出迭代上限及命令审计遗漏，仍未验收 | 保留阻断，不把 UNKNOWN 当作拒绝；[850](tasks/TASK-850.md)、[851](tasks/TASK-851.md) |
| TASK-852–854 | 恢复器、管道和所有权文件夹具的局部测试 | 同值并发、写入中强杀、双进程故障及真实审计策略协调未完整证明；不是生产恢复机制 | 不修改真实审计策略；[852](tasks/TASK-852.md)、[853](tasks/TASK-853.md)、[854](tasks/TASK-854.md) |
| TASK-855 | 只读 WFP 关联与合成解码测试 | 定向测试记录 11/11；最近完整 Python 运行仍失败；真实枚举及身份可信度未证明，迭代耗尽 | 只读接口拒绝访问与未知结果继续保留；[855](tasks/TASK-855.md) |
| TASK-856 | Team 请求体上限、流式拒绝和连接清理修复 | 记录定向测试 13/13、契约 50/50 及 lint/typecheck/build；不是本次重新验证 | 完整 unit、治理、桌面集成与干净候选 CI 未齐，任务未验收；[856](tasks/TASK-856.md) |

### 两份旧日志与存储说明

- [权限意图日志](permission-audit.log)：2,922 条，1,337,754 字节。
- [执行结果轨迹](execution-trace.json)：2,920 条，1,231,750 字节。
- [授权扩展](expansions.json)：2 条。意图与结果数量相差两条不能单凭数量断言丢失；PERMISSION_GRANT 按旧协议不要求 Result，仍须旧校验器核查事务关系。
- 两份旧日志合计约 2.45 MiB，其中记录 2,695 次文件写入、222 次命令；836 次为文档写入，TASK-851 任务文档写入 32 次。日志是过程噪声问题，不是主要存储来源。
- 2026-11-27 只读扫描：主目录（含内部工作树）约 1.37 GiB，旧外部工作树目录约 1.22 GiB，总计约 2.59 GiB；四份 node_modules 约占 96.4%。这是避开目录链接后的文件逻辑大小，不是 NTFS 分配块统计，也不包含全局缓存。本任务不清理存储。

### 保留的验收边界

上述内容是原记录的中文归纳，不是新的功能认证。未处理的审计遗漏、迭代耗尽、安全 UNKNOWN 和未完成集成不会因冻结日志而消失。真实 Codex 和 Electron 沙箱验证继续延期；没有新的合并、推送或发布结论。其他工作树和主工作区的原始材料保持不变。

## 记录 DEV-857

- 任务：TASK-857
- 日期：2026-11-27
- 类型：阶段成果
- 结论：PASS
- 说明：完成本地开发日志治理迁移：原始材料冻结、历史中文归纳、单一成果／问题记录、本地与 CI 文件范围入口同步。此 PASS 只适用于本次迁移，不是应用、H1/H3 或合并验收。
- 验证状态：PASS
- 验证：完整 Python 治理测试 104/104 通过，零失败、零跳过；其中新记录门禁 25/25、历史兼容 2/2。文档 416 份、Task Pack 204 份、需求追踪、五份 Schema、冻结历史、新范围门禁及 diff 空白检查均通过。
- 证据：[迁移任务](tasks/TASK-857.md)、[冻结清单](logging-baseline.json)、[替代决策](../decisions/ADR-009-development-records.md)、[新门禁回归](../../tests/test_delivery_records.py)、[历史兼容回归](../../tests/test_check_task_audit_history.py)。
- 遗留：远程 CI 为 PLANNED，尚无本补丁的干净提交和 Run URL；未提交、合并或推送。应用和历史验收边界见上节，不因治理回归通过而解除。早期超时原因不能仅凭后续通过认定已彻底消除。

### 当前补丁与验证环境

工作目录：`E:/Programs/Super Assistant/.worktrees/TASK-789-desktop-lifecycle`；HEAD 为 `a85907b6c16b2ef88b9bc95470d09a76c7bafa45` 加本地迁移补丁。环境为 Windows NT 10.0.26320.0、PowerShell 7.6.9、Python 3.9.12、Git 2.56.0.windows.4。2026-11-27 13:12（Asia/Shanghai）复核了最后一轮测试输出。

13 个迁移输入文件的一致性指纹为 `sha256:e922cf61232c9e8f62d612d29d1823e3df048307568d8f17539633fa9fbba1b5`：对 Task Pack 允许清单中除本记录和 Task Pack 自身外的文件，计算逐文件 SHA256，再对按路径排序、紧凑 JSON 的指纹映射计算 SHA256。它用于区分被验证的工作补丁，不是签名或授权证明。既有 19 个未提交文件指纹未变；两份旧流水和授权扩展的字节、哈希和条目数均未变。

| 实际命令或入口（均在上述目录） | 结果 |
|---|---|
| `python scripts/check_docs_links.py docs --json` | Exit 0；416 份文档，无断链 |
| 对每份 Pack 调用 `check_task_pack.py` 的同一校验函数 | Exit 0；204 份，零问题；本地批量复核使用单个 Python 进程，避免重复启动成本 |
| `python scripts/check_traceability.py --requirements docs/requirements.md --matrix docs/requirement-traceability-matrix.md --json` | Exit 0 |
| `python scripts/check_schemas.py references/schemas --json` | Exit 0；五份独立 Schema |
| `python scripts/check_delivery_records.py --task-pack docs/delivery/tasks/TASK-857.md --iteration 3 --json` | Exit 0；34 个 Git 变更路径，15 个迁移文件在允许范围内，19 个迁移前文件内容不变 |
| `python scripts/check_task_audit_history.py` | Exit 0；34 个任务范围，仍由原底层验证器校验完整历史 |
| `python -m unittest discover -s tests -v` | Exit 0；最终完整运行 104/104，147.917 秒，零跳过；Windows 临时文件夹具使用适当的非沙箱进程环境，未修改系统执行策略、审计或防火墙 |
| `git diff --check` | Exit 0 |

### 本次发现的问题及处理

独立审查的八项重要问题已用回归测试修复：重命名源路径漏检、普通提交在 CI 被迫改日志、脏补丁冒充提交 SHA、既有修改被暂存／提交时仍获排除、冻结材料集合不完整、旧耗尽或非规范／未批准 Pack 被当作新授权、中文失败说明搭配 PASS、Python 3.9 GBK 管道兼容。随后补充真实 Git 场景，区分“历史 Pack 作为受控文件目标”与“历史 Pack 作为执行授权”，前者必须由新批准清单覆盖，后者仍被拒绝。

历史复核首次返回 Exit 3，定位到第 2816 项 `task-855-plan-switch-001`：合法 MODE_SWITCH 发生在 `task-855-write-001` 之前，旧分组器错误地把控制事务当作任务首个文件写入。补充失败测试后修正分组，不删除任何事务、不重排日志。篡改仍返回 5、缺 Result 仍返回 4、非法状态仍返回 6，越界仍失败；实际 34 个任务范围复核通过。这不消除历史未记录命令或隔离未证明等问题。

早期中间补丁的完整运行曾有 96 例、25 失败及 1 错误，包含 AuthorizationManager 拒绝、夹具就绪和超时问题；随后一个非沙箱单项也曾超过原 25 秒时限。这些运行没有算作通过，未放宽原门限、未改为跳过。最终在适当环境、原门限下完整通过 104 例；仅证明本次观察到的结果，不证明真实审计策略恢复或生产隔离已验收。超时单项的特定夹具进程和目录已确认无残留。

## 记录 DEV-858

- 任务：TASK-858
- 日期：2026-11-27
- 类型：阶段成果
- 结论：PASS
- 说明：按用户授权独立提交日志迁移，旧日志和 TASK-850–856 作为证据依赖，应用 WIP 不纳入。三份旧文档因 EOF 空行被严格门禁拒绝，原始字节已保存在冻结清单 format_sources 并以原 SHA256 校验，提交副本只规范化末尾空行；首次干净克隆又暴露 CRLF 转换问题，追加精确保真属性，不禁用 diff／空白检查。旧任务保持未验收，不恢复执行权。
- 验证状态：PASS
- 验证：85f4183 与换行修正 548f92b 已独立提交并正常推送候选分支，未更新 main；两次提交零应用源码，原有十份应用 WIP 哈希未变且未提交。548f92bfe1a8339043b6a31ef8f04e7922101f2b 的全新干净克隆通过 417 份文档、205 份 Task Pack、追踪、五份 Schema、26 路径精确范围、34 个历史范围、69/69 项 Python 测试（53.160 秒，零跳过）及空白检查。两套实际 CI 均成功：治理；Windows 构建、打包完整性、合成凭据、进程树、桌面注册重启 2/2、lint/typecheck、单测 1182 通过及既定 9 项跳过、契约 50/50；独立 PostgreSQL 16 测试 13/13。DEV-857 的 104 例仍仅属于历史混合工作补丁。
- 证据：[安全提交任务](tasks/TASK-858.md)、[冻结清单](logging-baseline.json)、[548f92b 文档 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45957666190)、[548f92b 应用 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45957666249)。两个 Run 的 headSha 均已核对，Governance validators、Windows build and deterministic tests、PostgreSQL 16 disposable compatibility 均为 success。
- 遗留：只验收日志迁移与该候选提交的既定 CI，不代表 H1/H3 或 main 合并验收。生产桌面执行接线、可信安装与效果约束等原有缺口仍在；应用 WIP 由后续独立任务处理。真实 Codex 和 Electron 沙箱仍延期。

## 记录 DEV-859

- 任务：TASK-859
- 日期：2026-11-27
- 类型：阶段成果
- 结论：PASS
- 说明：在独立干净副本复现了两项缺陷：1,048,577 字节请求返回 201 并进入仓库，非法 JSON 进入业务授权端。修复为认证前置、声明及流式 1 MiB 边界、非法 JSON 直接拒绝，以及有限排空和连接关闭；不启用任何生产桌面执行或 Team 连接。REQ-081、093–095、097、099；仅覆盖 SCN-TEAM-GOVERNANCE、SCN-NFR-QUALITY 的请求边界子集。
- 验证状态：PASS
- 验证：Windows、Node 22.23.2、npm 10.9.8、Python 3.9.12；基线 548f92b 加本任务五文件补丁。`vitest run --project unit services/team/tests/server.test.ts --maxWorkers=1` 13/13；独立安全复核无阻断，适当 loopback 进程环境独立运行也是 13/13。完整 `npm run build`、`npm run lint`、`npm run typecheck` 返回 0；`npm run test:unit -- --maxWorkers=1` 187 文件，1193 通过、既定 9 项跳过，515.96 秒；`npm run test:contract -- --maxWorkers=1` 50/50。真实 Electron 功能回归 2/2（注册重启与只读 Proposal 审阅，不是沙箱或执行验收），浏览器投影回归 9/9。文档 418 份、Task Pack 206 份、追踪、五份 Schema、34 个历史范围及 Python 69/69（50.254 秒）通过；五路径范围及 diff 空白检查通过。
- 证据：[任务与精确范围](tasks/TASK-859.md)、[真实 socket 回归](../../services/team/tests/server.test.ts)、[HTTP 安全事实](../security.md#team-http-请求体边界)、[8ae7544 文档 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45961724611)、[8ae7544 应用 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45961724326)。提交为 8ae7544f7af7fca7c1504968ed513fb33363007c，整个提交树 2aaf8aaf63e42461d0618356a05afe9bb514c3da 与独立验证副本一致；干净副本按真实 SHA 的范围门禁返回 0。两套 CI 的 headSha 已核对，治理、Windows 构建与确定性测试、PostgreSQL 兼容性三项 job 均 success；CI 单测 1193 通过／9 跳过、契约 50/50、数据库 13/13、桌面功能 2/2，均读取实际运行输出。未更新 main。
- 遗留：只关闭本任务 HTTP 边界问题，不代表 H1/H3 或可合并。9 项跳过为 6 项需数据库用例及 3 项显式启用原生探针，不能当作本地通过；数据库已由独立 CI 执行。正式入口仍为 Team unavailable、Decision 只记录答案、保护执行未接入；可信安装、文件／网络效果约束和原 Attempt 终止／租约事务仍为合并阻断。剩余 8 份原生诊断 WIP 保留未提交，未更改系统审计或信任设置。真实 Codex 和 Electron 沙箱继续延期。

### 验证环境边界

独立审查首次在受限沙箱运行因 loopback EACCES 及连带超时失败，不计为通过；随后同一测试在适当进程环境通过，未改代码、断言或门限。拒绝期限用例证明观察到的及时关闭，不单独证明一定由 10 秒定时器触发；未声称一般 DoS 防护、生产认证延迟、TLS 或全局连接配额已验收。原工作树中的应用 WIP 在独立验证期间保持不变，后续只转入本任务明确审查的部分。

精确转入时，首次 `git apply --cached --whitespace=error` 因 PowerShell 给补丁末行追加 CRLF 而被拒；保留暂存现场、修正传输边界后通过，并以完整树哈希证明没有带入混合的原生安全文档。未放宽空白规则。保留文件剔除本次新增的 10 行已验收 HTTP 说明后，原有内容指纹逐一不变。

正式接线依赖复核确认：默认迁移只到 032，033 仍由夹具手动执行；现有凭据“重启”用例是同进程用原 vault 重开备份，不是结束首进程后的恢复证明；正式启动仍选择旧回执，退出也只等待发现流程。这些是现存开发缺口，不是本次 CI 失败；不能跳过它们，或把 unsigned 包、哈希／实例检查替代安装信任和效果约束来宣称可以合并。

## 记录 DEV-860

- 任务：TASK-860
- 日期：2026-11-27
- 类型：问题
- 结论：PASS
- 说明：最终收尾提交 a17d733 的 Windows CI 在 unsigned 包完整性断言后，删除临时复制 EXE 报 EBUSY，门禁真实失败，后续测试未执行；不能沿用 8ae7544 的成功覆盖它。行为不变的清理接缝加真实 Windows FileShare 文件锁，在本地稳定复现同一错误。已识别问题为立即删除缺少有界占用处理、PASS 先于清理；具体外部句柄持有者未证明，不擅自终止未知进程。新增等待同时要求目录身份及重复调用保护。
- 验证状态：PASS
- 验证：Windows / Node 22.23.2 / npm 10.9.8 / Python 3.9.12，独立临时克隆，基线 a17d733 加本任务六文件补丁。清理定向 11/11；`npm run build`、`npm run lint`、`npm run typecheck` 返回 0。实际 unsigned 打包烟测通过 440 个清单文件、启动、篡改拒绝及全部清理，PASS 在清理之后输出；输出目录为独占的 sa-package-output-6e93119d881b48c4960a2ad02acdd110。完整 `npm run test:unit -- --maxWorkers=1` 为 188 文件、1204 通过及既定 9 项跳过，450.91 秒；contract 50/50，真实 Electron 功能 2/2、浏览器投影 9/9。治理按原顺序通过 419 文档、207 Task Pack、追踪、五份 Schema、六路径范围、34 历史范围、Python 69/69（43.243 秒）及空白检查。独立静态复核及错误传播修订复核均无 Critical／Important 发现。
- 证据：[任务范围](tasks/TASK-860.md)、[原失败 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45963402337)、[真实文件锁回归](../../apps/desktop/tests/main/package-fixture-cleanup.test.ts)、[夹具清理实现](../../apps/desktop/tests/native/package-fixture-cleanup.cjs)、[0b42555 文档 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45968881245)、[0b42555 应用 CI](https://github.com/ziyange/SuperAssistant/actions/runs/45968881356)。修复提交为 0b42555ef31ea22243522ebcda0c70cc85ea31ec，提交树 f82e8fa65baff5d27cd8c0b6b868e6cf161ac367 与独立验证副本一致，干净 SHA 范围门禁返回 0；两套 CI 的 headSha 已核对，Governance validators、Windows build and deterministic tests、PostgreSQL 16 disposable compatibility 均 success。实际 CI 输出为清理回归 11/11、单测 1204 通过／9 跳过、契约 50/50、数据库 13/13、桌面功能 2/2，打包 440 文件／启动／篡改拒绝／清理均通过。
- 遗留：本问题在所述修复提交上关闭，a17d733 的失败保留，不重跑成历史成功。9 项既定跳过不是本地通过；数据库已由独立 CI 执行。只验收夹具清理修复，不证明 H1/H3 或可以合并；[既有接线与信任／隔离缺口](#记录-dev-859) 仍在。原有 8 份 WIP 保留未提交，main 未更新，真实 Codex 与 Electron 沙箱继续延期。

首轮完整检查在 lint 停止，发现 6 项类型词汇／导入及 finally 显式重抛问题。修正了 Node performance 导入和类型标注；只对一个类型签名词汇使用仓库既有的窄 lint 注释，没有关闭运行逻辑规则。篡改验证标志改为全部断言及已有终止检查通过后才成立；失败时保留证据与原始错误，避免新清理覆盖它。随后从失败门禁起重验并完成后续所有检查。没有扩大 30 秒启动／读取期限或既有测试超时，持续锁的新用例使用独立的 10 秒预算验证 5 秒等待边界；底层正在进行的文件系统操作不属于硬实时保证。

## 记录 DEV-861

- 任务：TASK-861
- 日期：2026-11-28
- 类型：问题
- 结论：PASS
- 说明：默认迁移停在 032，受保护执行夹具自行安装 033。已正式登记既有 SQL；补上单独 033 升级的验证备份、独占事务、规范计划锁定和历史连续性检查，保留外键与旧授权边界，不开启生产执行。
- 验证状态：PASS
- 验证：Windows／Node 22.23.2／npm 10.9.8／Python 3.9.12，以 d997efd 为隔离基线。默认缺表、无备份直接升级、错误备份和同号替换均先复现再修复；独立审查的乱序 033 历史反例同样 RED→GREEN。`npm run build`、`npm run lint`、`npm run typecheck` 返回 0；迁移 14 项和执行事务 36 项定向通过。最终 `vitest run --project unit --maxWorkers=1` 为 189 文件、1218 通过及既定 9 项跳过，480.742 秒；严格 JSON 汇总检查通过。contract 50/50、真实 Electron 功能 2/2、浏览器投影 9/9。治理按序通过 420 文档、208 Pack、99 REQ 追踪、五份 Schema、12 路径范围、34 历史范围及 Python 69/69（46.867 秒）；空白检查通过。只证明本次迁移前置，不冒充完整执行验收。
- 证据：[批准范围](tasks/TASK-861.md)、[迁移回归](../../packages/persistence/tests/protected-execution-migration.test.ts)、[执行事务拒绝回归](../../packages/persistence/tests/execution-transaction.test.ts)、[原迁移 SQL](../../packages/persistence/src/sqlite/migrations/033-protected-execution.sql)、[c4661fb 文档 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46106376674)、[c4661fb 应用 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46106376631)。代码提交为 c4661fb4ae12491930449aba382bcb12ce3d6f56，完整提交树 b01fd02efd0cb073fd6e330a67b89eadcf38e254 与独立验证副本一致，干净 SHA 范围检查返回 0；两套 CI 的 headSha 已核对，治理、Windows 和 PostgreSQL 16 三个 job 均 success。实际日志为新迁移 14/14、单测 1218 通过／9 项既定跳过、契约 50/50、数据库 13/13、桌面功能 2/2；打包 440 文件、启动／篡改拒绝／清理、合成凭据和进程树验证均通过。
- 遗留：只关闭正式迁移前置缺口，不证明 H1/H3 或可以合并。9 项既定跳过不是本地通过，数据库已由独立 CI 执行。独立进程原 Attempt 恢复、正式桌面接线与可信安装／效果约束仍须独立验证；原 8 份 WIP 经排除本次已验收安全说明后的字节指纹逐项保全，未纳入提交，main 未更新。真实 Codex 和 Electron 沙箱继续延期。

本地执行目录为 `C:\Users\ZZY\AppData\Local\Temp\sa-task858-final-b92d84043b034c918412d9403686598f`；原始完整单测 JSON 保存在 `C:\Users\ZZY\AppData\Local\Temp` 的 `sa-task861-unit.json`（首轮）及 `sa-task861-unit-final.json`，契约为 `sa-task861-contract-final.json`。首轮完整单测 1217 通过、1 失败及 9 跳过，根因为旧故障注入仍删除 032 触发器；已先修订精确范围，再适配新名称，保留拒绝断言。安全文档清单项一度误落在必读区，范围门禁真实拒绝；修正到 Allowed Files 后从第一项重验，未在拒绝状态提交。上述历史结果保留，不用最终通过覆盖失败事实。

收尾时临时副本的 Git pack 缺少索引，严格重建该索引后，完整连通性检查仍发现其他历史对象缺失；没有继续提交。原候选仓库的同一提交连通性检查通过，随后仅从该健康本地 origin 使用 `fetch --refetch` 补全临时缓存，HEAD 和暂存文档不变，临时副本完整连通性与提交树检查通过。缺失的外部原因未证明，不归因于 GC、安全软件或其他会话；不清理现场、不改系统策略、不重写原仓库历史。

## 记录 DEV-862

- 任务：TASK-862
- 日期：2026-11-28
- 类型：问题
- 结论：PASS
- 说明：进程可能在领取或写回执后直接退出，留下 DISPATCH_PENDING／RUNNING；现有观察器只接受已是 UNKNOWN 的记录，同进程用同 vault 重开数据库也不是独立恢复证明。本任务补认证隔离和真实新进程只读对账，不启用生产执行。独立审查发现认证期间新 claim／ACK 被误隔离、Project 暂停未复核、离线短路及清理清单可替换四项风险，均建立实际失败反例后修复。
- 验证状态：PASS
- 验证：Windows／Node 22.23.2／npm 10.9.8／Python 3.9.12，以 b168c6b 为基线。第 2 轮审查修复后，authority 165/165（含三项竞态）；独立进程与安全清理 9/9（真实测试 WinCred、强制退出、原回执、主体改变、缺密钥、篡改、离线和关闭客户端）。清单／目录替换两项及离线两项反例均观察 RED→GREEN；独立复核关闭原四项 Important 及 Windows guard 发现，无新增 Critical／Important。`npm run build`、`npm run lint`、`npm run typecheck` 返回 0；`vitest run --project unit --maxWorkers=1` 为 190 文件、1245 通过及既定 9 项跳过，452.56 秒，严格汇总通过；contract 50/50、真实 Electron 功能 2/2、浏览器投影 9/9。治理按序通过 421 文档、209 Pack、99 REQ、五份 Schema、11 路径范围、34 历史范围、Python 69/69（53.453 秒）及空白检查。提交 52b8fbe7e749998d91f27d0f042c1b2b57be917c；2026-11-29 重新查询两套 Run，headSha 均为该提交，治理、Windows 和 PostgreSQL 16 三项 job 均 completed／success。只验收 TASK-862 的既定恢复子集。
- 证据：[批准范围](tasks/TASK-862.md)、[中断隔离实现](../../apps/desktop/src/main/protected-proposal-authority.ts)、[独立进程回归](../../apps/desktop/tests/main/protected-process-recovery.test.ts)、[恢复观察器](../../apps/desktop/src/main/protected-attempt-observer.ts)。原始完整输出在本机临时目录 `sa-task862-unit-final.json` 和 `sa-task862-contract-final.json`；实际 CI：[治理](https://github.com/ziyange/SuperAssistant/actions/runs/46114396505)、[应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46114396503)。本轮已核对 Run／job 元数据；追加获取原始日志遇 TLS 握手超时，不虚构其明细，继续本地开发。
- 遗留：正式桌面确认／取消接线、可信安装、效果约束及终态租约事务仍需独立验收；原 WIP 保留，真实 Codex 和 Electron 沙箱继续延期。

原临时副本的 workspace 链接缺失，保留现场，改用项目内忽略目录 `.superpowers/task862-verify` 的无对象共享克隆；原锁文件 `npm ci` 成功，不改依赖。首轮 lint 因类型词汇和 finally 显式抛错停止；修正后从 lint 重验并完成完整门禁。测试使用受控 consent 替身及假 App Server，不证明原生用户确认、生产启动、沙箱、终态或租约释放；Windows 的 9 项既定跳过不是本地通过，数据库兼容性仍由独立 CI 证明。

## 记录 DEV-863

- 任务：TASK-863
- 日期：2026-12-02
- 类型：问题
- 结论：PASS
- 说明：第3轮沿原7路径继续修复启动Owner边界：8921d5d有效FK内存库证明驱动将坏字节Workspace键解码后重绑到另一Owner，两个外部Attempt被改为UNKNOWN且旧claim被清除；共享解析器已拒绝，但启动重复查询未复用。现于两段更新前复用原共享解析器，保留无Owner／锁定／歧义零操作策略。本轮MAX3不变，不改TASK-880／871／872，不新开任务绕过。历史第2轮问题及修复：通用 Attempt 更新最初未筛选来源；首轮过滤仍仅看 Task 当前关联，不能阻止原 Protected Task 改挂合法 Legacy Proposal／Grant。最新 claimed／acknowledged 两例已复现未抛 RECOVERY_AUTHORITY_CONFLICT。第 2 轮在同一 immediate 事务、两段通用恢复前核对不可变绑定与当前身份，矛盾时整批拒绝；不加载 vault、不新增状态源，不放宽外键和历史约束。
- 验证状态：PASS
- 验证：当前原文件新增8项对照，RED为4拒绝失败／12通过，外键和触发器保持；修复后目标192/192零skip，真实Electron启动坏身份／合法Unicode两项通过，整库或Grant／Lease按各场景不变。一次独立只读审查0 Critical／0 Important／0 Minor通过，无集中修正；两种真实场景各补二次启动，第二次全库字节不变。唯一完整本地应用门禁已通过：生产build／lint／全部typecheck，unit204文件1723通过／9既定skip共1732项及严格汇总、contract50/50零skip，Codex15源／16测试和DSH9源／12测试非零扫描，真实Electron18/18、浏览器13/13，443文件临时包完整性／启动／篡改拒绝／清理及合成WinCred、自有进程树／假App Server／有界I/O原生检查。543应用输入SHA一致；1万任务全部可达且数据库不变，目录p95=72.1303ms、详情p95=1.1068ms，原200ms预算不变。精确6路径代码ecf31ea9561020d34bb6645835f0c3ae1ed95206已推送；干净既有副本依序通过436文档、224份Pack、99REQ、5份Schema、6路径／7路径允许范围、第3轮检查、34段冻结历史、Python69/69及空白／范围门禁。两套实际CI完整SHA和首次运行已核对，治理／Windows／PG16三个job全部success；Windows严格汇总204文件1723通过／9既定skip共1732项、contract50/50零skip、真实Electron18/18、443文件临时包及原生检查，PG16严格汇总13/13零skip。以下保留原第2轮验证：Windows／Node 22.23.2／npm 10.9.8／Python 3.9.12，基线 52b8fbe 加七文件补丁。原始两例 RED 后，当前完整目标集 184/184、零跳过；加入同批合法 Legacy claim／运行中 Attempt 并比较整库快照，Grant／Lease／加密回执不变。独立只读安全审查及独立目标集 184/184 无 Critical／Important 发现。生产 build、lint、typecheck 返回 0，Codex／DSH 编译扫描分别含 15／9 个源码和 16／12 个测试文件。完整 unit 为 190 文件、1261 通过及既定 9 项跳过（470.39 秒），严格 JSON 汇总通过；contract 50/50，真实 Electron 功能 2/2、浏览器投影 9/9。合成 WinCred 精确清理、受控进程树和阻塞 I/O 通过；unsigned 打包 440 文件、启动、篡改拒绝及清理通过。治理依序通过 422 文档、210 Pack、99 REQ、五份 Schema、七路径范围、34 个冻结历史范围、Python 69/69（52.980 秒）及空白检查。不沿用新增两例前的 182 项结论；9 项既定跳过不是本地通过；6d1915b9c913f50405bf7fd8ac0d728dc20e2792 两套实际 CI 的 headSha 已核对，治理、Windows 和 PG16 三项 job 均 success。
- 证据：[批准范围](tasks/TASK-863.md)、[启动恢复](../../apps/desktop/src/main/recovery-service.ts)、[原 Protected 降级反例](../../apps/desktop/tests/main/protected-proposal-authority.test.ts)、[来源与回滚回归](../../apps/desktop/tests/main/recovery-service.test.ts)。原始 JSON 在本机临时目录 sa-task863-target.json、sa-task863-unit.json、sa-task863-contract.json；Python 输出为 sa-task863-python.log。代码提交 6d1915b 的实际 CI：[治理](https://github.com/ziyange/SuperAssistant/actions/runs/46225682846)、[应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46225682891)。干净验证副本整树 d1da782d01f82d59234ff57ca23d427caa53c820 与精确七文件提交一致，SHA 范围门禁通过。
- 遗留：当前第3轮／MAX3，完整门禁失败即停，不追加轮次；原第2轮失败及成功证据保留。可信安装、独立终态及TASK-880原WAL未知仍未解决，main未合并。以下为历史遗留：正式确认／取消接线、可信安装、效果约束及终态租约事务未由本任务证明；真实 Codex 和 Electron 沙箱继续延期，原 WIP 保留。MAX_ITERATIONS=3，保持第 2 轮，不重置迭代。

补强批次夹具首次复用 Task 唯一 Grant，因 UNIQUE 约束失败；使用独立合法 Grant 后目标集通过，未改生产约束或减弱断言。默认 npm 启动脚本解析到全局 12.2.0，后续显式采用本机已有 10.9.8 CLI，依赖与锁文件不变。失败运行不作为通过证据。

额外打包检查首次使用非规范临时目录名，被既有 UNSAFE_OUTPUT_PATH 规则拒绝；确认尚未打包后，按现有 sa-package-output 前缀重新建立独占目录，实际检查通过，未放宽校验。

第3轮当前证据：忽略目录.superpowers/task863-owner-evidence/diagnosis.json记录有效FK内存库的跨Owner实际写入，red.json／red.log保存4失败／12通过的行为反例；green.json／green.log证明192/192；native-startup.json／native-startup-valid.log证明真实main的两项启动结果。首次native-startup.log因测试脚本漏建临时profile父目录，在SQLite打开前失败且Electron未启动；补建自身目录后原断言通过，不算产品修复或放宽门限。只更新本条，不追加操作流水。原7路径与原轮次不重置，TASK-880／871／872不改；未导入旧Buffer／loader／registerHooks／原生点击夹具修改。

第3轮本地完整证据：.superpowers/task863-owner-evidence/full保留源输入SHA、严格unit／contract汇总、全部原始日志和PASS.json；review.json为唯一独立审查0/0/0；native-startup.json及native-restart.log为两种真实启动／二次启动对照。原WAL失败原因仍未知，不用本轮测试成功清除TASK-880及Daybreak阻断。本轮代码实际CI现已通过，见下方SHA及链接；main未合并。

第3轮收尾：精确6路径代码ecf31ea9561020d34bb6645835f0c3ae1ed95206已推送；干净既有副本依序通过436文档、224份Pack、99REQ、5份Schema、6路径／7路径允许范围、第3轮检查、34段冻结历史、Python69/69及空白／范围门禁。两套实际CI完整SHA和首次运行已核对，治理／Windows／PG16三个job全部success；Windows严格汇总204文件1723通过／9既定skip共1732项、contract50/50零skip、真实Electron18/18、443文件临时包及原生检查，PG16严格汇总13/13零skip。[本轮实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46894234127)、[本轮实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46894233976)。忽略目录ci-source-evidence.json记录精确job和严格计数，governance保留原始顺序结果。只回填本Task和本条，543应用输入不变；回填自身实际CI另核对。第3轮／MAX3及原第2轮证据不重置，TASK-880的WAL未知／Daybreak和TASK-871／872阻断及上限保持。main未合并，可信安装、独立终态／Lease释放、真实Codex／Electron沙箱及H1–H3不由本轮证明。

## 记录 DEV-865

- 任务：TASK-865
- 日期：2026-11-29
- 类型：阶段成果
- 结论：PASS
- 说明：Agent Center 原传入恒定空 Function 数组，已有内置目录没有通过正式入口显示。复用现有目录验证器，在同一 SQLite 读事务中取得规范登记名／版本，经原 codex:registration 投影接到页面；发现后重读并使旧请求失效，区分加载、空与错误。目录明确不授权执行，不改变健康或权限，不把缓存冒充实时能力。
- 验证状态：PASS
- 验证：Windows／Node 22.23.2／npm 10.9.8／Python 3.9.12，基线 6d1915b。首轮十项来源／页面断言实际 RED，稀疏数组拒绝也实际 RED；最终目标 38/38。生产 build、lint、typecheck 通过，最后 IPC 修订重建 main，真实重启断言另经类型及 lint 检查。完整 unit 为 190 文件、1272 通过及既定 9 跳过（448.45 秒），严格 JSON 汇总通过；contract 50/50，真实 Electron 2/2（含正式目录显示及关闭重启后重新检查）、浏览器 9/9。独立只读复核及重启断言复核均无 Critical／Important。治理依序通过 423 文档、211 Pack、99 REQ、五份 Schema、16 路径范围、34 历史范围及 Python 69/69（50.095 秒），空白检查通过。9 项既定跳过不是本地通过，44721d7d2f971e20abeb9d135ed61df3d105ed12 两套实际 CI 的 headSha 已核对，治理、Windows 和 PG16 job 均 success。实际日志为单测 1272 通过／9 项既定跳过、契约 50/50、PG16 13/13、桌面 2/2；440 文件打包、启动、篡改拒绝、清理、合成凭据与进程树均通过。本任务只验证 REQ-014、015、017、019 的登记展示子集，不是完整 Function 执行契约或 H1 验收。
- 证据：[批准范围与计划](tasks/TASK-865.md)、[登记投影](../../apps/desktop/src/main/local-codex-registration.ts)、[页面与竞态回归](../../apps/desktop/tests/renderer/agent-center.test.tsx)、[正式 Electron 回归](../../apps/desktop/tests/real-desktop/project-registration.spec.ts)。本机临时目录 sa-task865-red.json、sa-task865-sparse-red.json 保留实际失败，sa-task865-target.json、sa-task865-unit.json、sa-task865-contract.json 与 sa-task865-python.log 为实际回归输出；实际 CI：[44721d7 治理](https://github.com/ziyange/SuperAssistant/actions/runs/46227740754)、[44721d7 应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46227740757)。干净副本整树 4f9666965f3a1594a1eef08a767b0b3b16e391b3 与提交一致，修订后的 17 文件总范围与当次三路径 SHA 门禁通过。
- 遗留：生产安装信任、每 Attempt 效果约束、完整确认／运行中取消／终态租约事务及 H2／H3 尚待验收；U1–U4 集中 UI/UX 阶段继续保留，本任务没有冻结视觉风格或启用执行。

序列化初稿的 every 会跳过稀疏数组空位，新增拒绝反例失败后改为直接检查唯一索引，不放宽数据校验。首次 lint 因测试回调类型参数停止，只以该类型签名的窄注释修正，运行规则保持开启。原 WIP、冻结记录与 main 保留；本任务在旧 CI 运行期间独立推进，不以网络查询阻断本地功能开发。

代码提交 e328279f50b03bc17b6c6f83b8d7275a4bc1af69 的[治理 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46227081634) 与 PG16 job 成功，但[Windows CI](https://github.com/ziyange/SuperAssistant/actions/runs/46227081686) 在打包阶段真实失败：清单仍引用旧 index-Ceh9Kgcr.js；后续单测、桌面和契约步骤未执行，不能当作远程通过。CI 的 build 日志和本地生产 index.html 都指向 index-fVME35-V.js，本地相同 ENOENT 已复现。第 2 轮先修订并独立复核精确范围，仅新增 runtime-manifest.json，随后只改同一 JS 条目的 from／to；依赖哈希、打包脚本及门限不变。既有打包拒绝测试 9/9；修正后本地真实打包止于 fetch failed，未计通过，不更改系统网络或降低门限。应用实现未变，前述本地完整回归按 e328279 对应代码复用，新候选 44721d7 的全量 CI 后续已成功；旧 ENOENT 和本地 fetch failed 仍保留，不改写为历史通过。


## 记录 DEV-866

- 任务：TASK-866
- 日期：2026-11-29
- 类型：阶段成果
- 结论：PASS
- 说明：正式 Task 页原始历史始终未加载，旧 IPC 依赖 Renderer 提供 Workspace／Project。新增主进程一致读事务，仅凭 Task 推导本地作用域，校验原 Attempt 关联并限定最近记录，接通按需加载、空／错误／重试和旧响应失效。完整历史分页及执行／恢复不属于本次展示范围。
- 验证状态：PASS
- 验证：基线 62760b5，主进程和页面回归实际 RED 后目标集 6/6。build、lint、typecheck 通过；真实 Electron 2/2，第一例已通过正式 preload／main 展示重启后的合成 Task 历史且原 UNKNOWN Attempt 不变；浏览器 9/9，契约 50/50。首版完整 unit 为 1276 通过／9 项既定跳过（437.10 秒）；最终关联修订后重新运行 190 文件、1276 通过／9 项既定跳过（420.61 秒），严格 JSON 汇总通过；最终真实 Electron 再次 2/2，契约 50/50，renderer 重建后的 index-BzPhNH3z.js 与显式清单一致。9 项既定跳过不算本地通过。独立复核发现漏 Decision ID 与 Proposal 夹带无效 Decision 关联，两项均已建立真实 RED 后修复；最终目标 6/6，最后独立复核无剩余 Critical／Important。治理前六项通过 424 文档、212 Pack、99 REQ、五份 Schema、16 文件范围、34 历史范围及 Python 69/69（48.051 秒）；末尾空行被 Git 门禁拒绝后仅规范化 EOF，当前仍保留第 3 轮，MAX_ITERATIONS=3 不重置。
- 证据：[任务与范围](tasks/TASK-866.md)、[主进程读取](../../apps/desktop/src/main/history-ipc.ts)、[身份与关联回归](../../apps/desktop/tests/main/history-ipc.test.ts)、[按需历史组件](../../apps/desktop/src/renderer/task-history.tsx)、[真实 Electron 流程](../../apps/desktop/tests/real-desktop/project-registration.spec.ts)。完整输出保留在本机临时目录 sa-task866-unit.log／json、sa-task866-contract.json；本地治理与空白门禁已通过；99b042e1103a6597e0ae50263606c3b0b5af424c 两套实际 CI 已核对 headSha，治理、Windows 和 PG16 三项 job 均 success；实际日志为单测 1276 通过／9 项既定跳过、契约 50/50、PG16 13/13、桌面 2/2，440 文件打包、启动、篡改拒绝、清理、合成凭据与进程树检查均通过；完整最终单测另见 sa-task866-unit-final.log／json，不沿用首版通过覆盖修订。实际 CI：[99b042e 治理](https://github.com/ziyange/SuperAssistant/actions/runs/46235791832)、[99b042e 应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46235791760)。独立干净副本整树 b329486b46d1758df7c7863bc0de1a61af97e2b9 与候选提交一致，16 路径 SHA 范围门禁通过；保留文件与旧工作树逐项核对。
- 遗留：已独立提交并推送候选；主目录及原八份 WIP 保留。正式授权执行、运行中取消／终态租约、完整历史分页与其他前端绑定仍待独立验收；真实 Codex 与 Electron 沙箱延期不变。

初始合成夹具复用了跨 Workspace 的 Proposal digest，被既有不可替换约束拒绝；修正为不同合法摘要后，用原源码回放获得真实缺失读取功能的 RED，没有修改数据库约束。审批历史的错误来源版本随后也已观察失败再修复。当前历史表没有完整外键，不能把旧记录中的任意 Decision ID 投影为合法关联。


## 记录 DEV-867

- 任务：TASK-867
- 日期：2026-11-29
- 类型：阶段成果
- 结论：PASS
- 说明：正式 Task 卡片由固定空数组改为经主进程 Task 归属校验的按需元数据列表。原 Protected 来源关联同时覆盖 Task、WorkItem、Attempt 和 Grant；独立版本保留，内容不打开，记录摘要不冒充完整性验证。
- 验证状态：PASS
- 验证：基线 af3a185，第 2 轮。初始主进程与页面十一项反例实际失败；独立复核发现只按 Task 查询原绑定仍会遗漏不同 Task 的生产身份，三个合法数据库约束下的 WorkItem／Attempt／Grant 独立反例实际 RED 后修复，目标 20/20。生产 build、最后主进程重建、lint、typecheck 通过；目标 20/20，契约 50/50，真实 Electron 首轮 2/2（13.7 秒）、最终 2/2（12.2 秒），浏览器 9/9。首轮完整 unit 为 190 文件、1290 通过／9 项既定跳过（465.21 秒）；因运行期间修订过代码，固定源码后再次运行最终完整 unit，仍为 190 文件、1290 通过／9 项既定跳过（444.76 秒），严格 JSON 汇总通过。跳过项不计本地通过。第二轮独立复核无剩余 Critical／Important。治理依序通过 425 文档、213 Pack、99 REQ、五份 Schema、18 文件范围、34 冻结历史及 Python 69/69（50.258 秒），空白及保全核对通过。1c5a14c9e68ddb2aecfe7e553411ab586b315d76 的两套实际 CI 已核对 headSha，治理、Windows 和 PG16 job 均 success；实际日志为单测 1290 通过／9 项既定跳过、契约 50/50、PG16 13/13、桌面 2/2；440 文件打包、启动、篡改拒绝、清理、合成凭据及进程树／I/O 检查均通过。
- 证据：[任务与精确范围](tasks/TASK-867.md)、[主进程读取](../../apps/desktop/src/main/artifact-ipc.ts)、[生产关联回归](../../apps/desktop/tests/main/artifact-ipc.test.ts)、[正式 Electron 回归](../../apps/desktop/tests/real-desktop/project-registration.spec.ts)。本机临时目录 sa-task867-red.json、sa-task867-binding-red.json 保留真实失败，sa-task867-target.json 保留目标检查；sa-task867-unit-final.log／json、sa-task867-contract.json、sa-task867-electron-final.log、sa-task867-browser.log、sa-task867-governance.log 为本地完整输出。当前生产 renderer 为 index-DRbB9kEO.js，显式清单仅更新对应 from／to，未改依赖摘要或打包门限。
独立干净副本整树 347fed506d5cb0ed5f6eb7b1f311380b96e7b97e 与代码提交一致，18 路径 SHA 范围门禁通过；原 61 份文件哈希与未提交路径逐项保全。实际 CI：[1c5a14c 治理](https://github.com/ziyange/SuperAssistant/actions/runs/46241300275)、[1c5a14c 应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46241300273)。
- 遗留：元数据读取不等于产物采集、内容验证、预览／下载或验收修复闭环；完整授权执行与 UI/UX 集中阶段继续保留，原 WIP 和冻结证据不变。

初稿的 SQL 多余右括号及控制字符正则分别被目标测试和 lint 拒绝，已修正 SQL 与文本字符校验。受保护重新关联反例首次复用 Task 唯一 Grant，被既有约束拒绝；改为独立合法 Grant 后验证拒绝行为，未修改约束或断言。失败运行均保留，不计通过。


## 记录 DEV-868

- 任务：TASK-868
- 日期：2026-11-29
- 类型：阶段成果
- 结论：PASS
- 说明：正式 Project 页原以固定空数组显示无变更，旧 IPC 依赖 Renderer 提供 Workspace。现改 Project-only 主进程一致读校验，在每张 Project 卡片按需展示真实最近变更、登记状态与原记录／补偿关联。公共 Task 来源规则从 Artifact 读取中抽取复用；原 Protected 身份否决保留，整批错误拒绝。
- 验证状态：PASS
- 验证：基线 eba743b，第 2 轮。首批 27 项反例实际 RED，补偿状态与 Change ID 展示分别观察失败后修复。最终目标 55/55，含原 Artifact 全部来源回归；100 节点接受、101 节点经缓存命中仍拒绝，第 101 候选未被最近 100 条截断掩盖，窗口外错误原记录也拒绝。生产 build、最终 renderer 重建、lint、typecheck 通过；真实 Electron 首轮 2/2（13.8 秒）、最终 2/2（17.0 秒）。第二轮独立复核无剩余 Critical／Important。最终完整 unit 为 191 文件、1323 通过／9 项既定跳过（536.86 秒），严格 JSON 汇总通过，跳过项不计本地通过；契约 50/50、浏览器 9/9。治理依序通过 426 文档、214 Pack、99 REQ、五份 Schema、18 路径、34 段冻结历史及 Python 69/69（51.364 秒），空白与保全核对通过。b1a5ee4c4d1a1a2a249bf4740be153bd77938da9 两套实际 CI 已核对 headSha，治理、Windows 和 PG16 job 均 success；实际日志为单测 1323 通过／9 项既定跳过、契约 50/50、PG16 13/13、桌面 2/2；440 文件打包、启动、篡改拒绝、清理、合成凭据及进程树／I/O 检查均通过。
- 证据：[任务与精确范围](tasks/TASK-868.md)、[公共 Task 归属](../../apps/desktop/src/main/local-workspace.ts)、[Project 读取](../../apps/desktop/src/main/history-ipc.ts)、[身份及补偿回归](../../apps/desktop/tests/main/project-change-ipc.test.ts)、[正式 Electron 流程](../../apps/desktop/tests/real-desktop/project-registration.spec.ts)。本机临时目录 sa-task868-red.json、sa-task868-status-red.json、sa-task868-id-red.json 保留真实失败，sa-task868-target-final.json 为最终目标输出；sa-task868-unit.log／json、sa-task868-contract.json、sa-task868-electron-final.log、sa-task868-browser.log、sa-task868-governance.log 为实际本地完整输出；当前 renderer 资产 index-C1gK1LWa.js 与显式清单一致，只有对应 from／to 更新，依赖摘要及打包规则保持原值。独立干净副本整树 55df330ec2fa073d2aade2c676391799fe050adb 与代码提交一致，18 路径 SHA 范围及原 61 份文件保全核对通过。实际 CI：[b1a5ee4 治理](https://github.com/ziyange/SuperAssistant/actions/runs/46248603043)、[b1a5ee4 应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46248603006)。
- 遗留：读取登记记录不代表已经执行回滚或复验当前工作区；变更采集、完整筛选、正式授权执行／取消／终态事务及集中 UI/UX 阶段继续保留。真实 Codex 与 Electron 沙箱延期不变，原 WIP 和冻结证据保全，未合并 main。

Function 错配夹具首次把两个相同名／版本目录放到同一 Agent，触发既有唯一约束；改为独立合法名称后验证来源拒绝，未改约束或减弱断言。独立复核要求补齐链深边界、缓存与窗口外错误记录，并建议每行展示自身 ID；在同一第 2 轮补强。最终 renderer 重建改变资产名，清单随实际构建同步后复核一致，不把旧 bundle 当最终证据。


## 记录 DEV-869

- 任务：TASK-869
- 日期：2026-11-29
- 类型：阶段成果
- 结论：PASS
- 说明：正式 Project 页原无真实审计绑定，旧创建 IPC 信任 Renderer Workspace、返回原始记录并直接写库。现收紧为 Project-only 主进程作用域及原 Task／Attempt 身份校验，仅返回元数据；原生确认安全活动投影后即时事务重读，确认记录与活动一起保存到既有不可变快照，内容 ID 幂等。旧格式明确标注，覆盖仅限本地活动快照。
- 验证状态：PASS
- 验证：基线 8e5e5a1，第 2 轮。主进程首批 23 项及页面 9 项缺失反例实际 RED；重复 JSON 键与回调引用改变重放创建意图两例也实际 RED 后修复。独立审查发现合法旧快照误套用新建上限，1002 条旧格式读取反例实际失败后修复，新建及 V1 的 1000 活动门限不变。目标集曾 82/82；追加时钟重放和保存后刷新失败回归后的目标集 83 通过／1 超时，已定位为 Buffer 深比较，改用完整原生字节比较后审计模块 33/33、零跳过。生产 build、最终 main 重建、lint／typecheck 通过；真实 Electron 首轮 2/2（15.6 秒）、最终 2/2（15.4 秒），含取消、同 URL 真重载拒绝、保存／重复、重启及原 UNKNOWN 不变。第二轮只读复核无剩余 Critical／Important。完整 unit 为 192 文件、1366 通过／9 项既定跳过（573.40 秒），严格 JSON 汇总通过；该轮使用旧字节比较写法，修改仅涉及测试比较实现，随后最新审计文件完整 33/33、零跳过另经严格汇总，不将早先目标集超时改写为通过。契约 50/50、浏览器 9/9；治理依序通过 427 文档、215 Pack、99 REQ、五份 Schema、18 文件、34 段冻结历史及 Python 69/69，空白与 61 份文件保全通过。最新 lint 与桌面 typecheck 通过，生产代码未在完整单测期间改变。c2c151c72323374310f867de131b7ad85e5afc6b 两套实际 CI 已核对 headSha，治理、Windows 和 PG16 job 均 success；实际日志为最新比较实现的单测 1366 通过／9 项既定跳过、契约 50/50、PG16 13/13、桌面 2/2；440 文件打包、启动、篡改拒绝、清理、合成凭据及进程树／I/O 检查均通过。
- 证据：[任务与范围](tasks/TASK-869.md)、[主进程快照流程](../../apps/desktop/src/main/audit-export-ipc.ts)、[来源／确认／原子性回归](../../apps/desktop/tests/main/audit-export-ipc.test.ts)、[页面意图与状态](../../apps/desktop/tests/renderer/audit-export.test.tsx)、[正式 Electron 流程](../../apps/desktop/tests/real-desktop/project-registration.spec.ts)。本机临时目录 sa-task869-red.json、sa-task869-renderer-red.json、sa-task869-edge-red.json、sa-task869-legacy-red.json 保留失败；定向旧格式 RED 的 31 未运行项不算通过。sa-task869-target-final.json 保留实际超时，sa-task869-audit-final.json 为修订后的审计回归；sa-task869-unit.log／json、sa-task869-contract.json、sa-task869-electron-final.log、sa-task869-browser.log、sa-task869-governance.log 为实际完整输出。最终 renderer index-Cmo0SX6J.js 与显式清单一致，只更新对应 from／to，依赖摘要和打包门限不变。独立干净副本整树 7404c24f99124ba838aaa055ac0815e46ce82e8e 与代码提交一致，18 路径 SHA 范围及原 61 份文件保全核对通过。实际 CI：[c2c151c 治理](https://github.com/ziyange/SuperAssistant/actions/runs/46260833337)、[c2c151c 应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46260833349)。
- 遗留：该流程只保存活动元数据及本地 Owner 确认，不是完整 REQ-085 企业包；完整审批／授权／凭据／产物／变更／保留审计、文件导出及 Team 权限仍待集成。正式执行／取消闭环、可信安装与集中 UI/UX 阶段未由本任务验收，真实 Codex 和 Electron 沙箱延期不变；原 WIP 与冻结证据保全，未合并 main。

超大 JSON 拒绝用例耗时 5.186 秒触发既定 5 秒门禁；Vitest runner 的同步耗时检查产生 STACK_TRACE_ERROR。本机 1.5 MB Buffer 实测深比较 4441.85 毫秒，原生完整字节比较 1.43 毫秒；换用 Buffer.equals 保留每个字节的相等检查，不提高超时、不缩小数据或删除断言。同期完整单测中的旧比较用例实际通过，最终更改后的文件另行完整回归。早期 lint／typecheck 指出测试回调类型名及可选元数据／数组元素的类型问题，均以窄注释、明确类型及保留失败语义的空值检查修正，规则保持开启。

## 记录 DEV-870

- 任务：TASK-870
- 日期：2026-11-29
- 类型：阶段成果
- 结论：PASS
- 说明：Settings 原直接回落 Onboarding，没有显示偏好读写。当前按独立范围补齐正式设置页、当前桌面用户显示时区、版本比较及不可变审计、统一时间显示和首次引导移位。
- 验证状态：PASS
- 验证：基线 1c83512，当前第 2 轮。主进程及页面缺失用例已实际 RED，首批 12 项通过；独立复核要求将迟到读取测试改为真实竞争，迁移／导航首轮定向 79/79，真实 Electron 首轮 2/2，增强既有 Grant／Attempt 后 2/2（16.8 秒），浏览器 9/9，契约 50/50，build／lint／typecheck 和适配器实际文件覆盖通过。本地完整 unit 首轮 1380 通过／1 失败／9 项既定跳过（524.80 秒），失败为 protected-execution-migration 的最新版本断言仍写死 33。先扩入该精确路径，再同步为 34，历史夹具和保全／恢复断言原样保留；同时补生产 async opener 的 33→34 在线备份证据，受影响回归 23/23 后完整 unit 重跑通过：194 文件、1381 通过／9 项既定跳过（554.37 秒），严格 JSON 汇总确认总计 1390 且仅允许既定九项。生产实现未因旧头断言改变。本机打包命名首试被既有 UNSAFE_OUTPUT_PATH 守卫拒绝；按现行前缀修正后，Electron ZIP 超过七分钟仍为零字节，停止已核实身份的本次自建下载进程，保留原日志，不更改网络／系统策略；本地打包／启动／篡改项保持未验证，由实际候选 CI 独立补足，不将下载停止改写成本地通过。迁移夹具初用 PRAGMA user_version，已按项目真实 schema_migrations 版本机制修正，未更改生产版本规则。治理依序首轮通过 428 文档、216 Pack、99 REQ、五份 Schema、30 路径、34 段冻结历史及 Python 69/69（51.508 秒），新增一项测试路径后完整治理再按序通过：428 文档、216 Pack、99 REQ、五份 Schema、31 路径、34 段冻结历史、Python 69/69（49.572 秒）及空白检查；原 61 份文件保全核对通过。a876f89ec62142264fa18be866bd69e4d4fe3b02 两套实际 CI 已核对 headSha，治理、Windows 与 PG16 job 均 success；实际日志为完整单测 1381 通过／9 项既定跳过、契约 50/50、PG16 13/13、真实桌面 2/2；442 文件显式打包、启动、篡改拒绝、清理、合成凭据及进程树／I/O 检查全部通过。
- 证据：[任务与精确范围](tasks/TASK-870.md)、[设置主进程](../../apps/desktop/src/main/display-settings-ipc.ts)、[页面与时间](../../apps/desktop/src/renderer/settings.tsx)、[设置回归](../../apps/desktop/tests/main/display-settings-ipc.test.ts)。本机临时目录 sa-task870-red.json、sa-task870-renderer-red.json 保留缺失证据；sa-task870-unit.log／json 保留首次完整失败，sa-task870-unit-final.log／json 保留最终完整通过。sa-task870-migration-final.json、sa-task870-contract.json、sa-task870-electron-final.log、sa-task870-browser.log、sa-task870-governance.log、sa-task870-native.log 和 sa-task870-package-download-stopped.log 为对应实际证据；renderer index-Bjw2Z-tp.js 与新增 main／034 SQL 显式清单一致，依赖摘要和打包规则保持原值。独立干净副本整树 52a55c101f030a095879ce86f6c26d92d93f9ea2 与代码提交一致；31 文件范围与原 61 份材料保全通过。实际 CI：[a876f89 治理](https://github.com/ziyange/SuperAssistant/actions/runs/46267054327)、[a876f89 应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46267054314)。
- 遗留：仅完成显示偏好，不声明完整 REQ-089、权限／通知设置、H1–H3 或 UI/UX 集中优化验收；原 WIP 保全，未合并 main。

## 记录 DEV-873

- 任务：TASK-873
- 日期：2026-11-30
- 类型：阶段成果
- 结论：BLOCKED
- 说明：正式Task页面未加载验收记录，旧IPC直接使用无范围仓库。独立接入有本地范围及原生产血缘校验的历史元数据读取，支持按需加载／刷新，不增加验收动作或执行授权。
- 验证状态：BLOCKED
- 验证：从70f0f13独立开发，当前第2轮。基线2/2，首批32项缺失反例实际RED；目标33/33后，第1轮独立审查发现Legacy原Agent／Function及不可见字符缺口，六项新增反例实际失败后修正，并拆分注册表与Protected反例以避免其他坏记录遮蔽。第2轮目标43/43、零跳过，独立只读复核通过；生产build、lint、typecheck及Codex15源／16测试、DSH9源／12测试文件覆盖通过；真实Electron3/3（36.1秒）、浏览器10/10（11.8秒），实际截图已复核。完整unit只运行一次：195文件、1431项，1418通过／4失败／9项既定跳过，另有1条onTaskUpdate runner RPC超时（667.98秒）；本任务43项在完整集中全部通过，严格JSON汇总实际拒绝。失败均在未改动的artifact-ipc.test.ts：跨Project、跨Grant、无效checksum及Protected原身份重关联四项，触发原5秒门限，实际耗时12.811／22.065／15.673／21.598秒。该测试及Artifact生产模块与70f0基线无差异，保留其整库Buffer深比较，尚无证据证明唯一根因；不修改旧断言／超时或追加重跑。契约50/50、零跳过，合成WinCred创建／读取／重复拒绝／精确清理、自建进程树／假App Server和阻塞I/O有界停止均通过。顺序治理依次通过429文档、217份Task Pack、99REQ、五份Schema、18文件范围、34段冻结历史、Python69/69及空白检查；代码提交30dce09ac6ce751ae9f83bcb68119d95b61a5604（整树b14079c8232059b9d44eeb9f9b19dd0bde874d04）的两套实际CI已核对headSha，治理、Windows及PG16 job均success；日志为195文件、1431项，1422通过／9项既定跳过，contract50/50、真实Electron3/3（21.2秒）、PG16为13/13零跳过；442文件临时包完整性／启动／篡改拒绝／清理、合成凭据、自建进程树及I/O检查通过。即使远端成功也不清除本地四项失败和runner错误，不提升正式候选或main。f54e525已核对完整SHA，两套实际CI均success：Windows1403通过／9项既定跳过、contract50/50、桌面2/2、PG16为13/13，442文件打包及启动／篡改／清理、合成凭据、进程树／I/O检查通过；该结果不清除TASK-871／872本地阻断。
- 证据：[精确范围与验收](tasks/TASK-873.md)、[f54e525治理](https://github.com/ziyange/SuperAssistant/actions/runs/46362471819)、[f54e525应用与PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46362471837)。新证据统一保留项目忽略目录.superpowers/task873-evidence：red-final.json、review-red.json、target-round2-final.json、unit.log／json及unit-summary-check.json、contract.json、build-final.log、静态检查与两个适配器文件列表、真实Electron／浏览器日志和acceptance-history.png截图；夹具唯一性／合法插入顺序及类型修正期间的实际失败输出保留，不计为通过。显式437条来源均存在，renderer index-BkKWFfqz.js与生产构建一致；本地未重试旧打包下载，完整临时包／启动／篡改证据来自本分支实际CI，不等同可信安装或沙箱安全验收。原61份材料、各索引和正式分支指针保全通过。实际代码CI：[30dce09治理](https://github.com/ziyange/SuperAssistant/actions/runs/46371810592)、[30dce09应用及PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46371810586)。后续仅证据回填，不追加产品或测试代码修复；该代码SHA的CI不冒充回填提交的CI。
- 遗留：TASK-871保持a99b451、REQUEST_CHANGES和第3轮耗尽，TASK-872保持f54e525、BLOCKED及第3轮耗尽；不转入其代码或测试修正。正式执行／取消、完整验收修复和H1–H3及集中UI/UX仍未完成。

## 记录 DEV-874

- 任务：TASK-874
- 日期：2026-11-30
- 类型：阶段成果
- 结论：PASS
- 说明：仅验收本次仓库维护。按用户授权删除旧外部目录，后续开发使用主项目.git分支，分支切换及编辑串行，旧脏工作树留待收敛。main仍不合并，TASK-871／872第3轮耗尽及TASK-873本地四项超时／一条runner错误全部保留；维护通过不代表应用验收。首轮治理的最后空白检查发现DEV-874新增段末行混入CR，只规范化新增段，原记录前缀逐字节保留。
- 验证状态：PASS
- 验证：当前第1轮。旧目录42个残留子目录、65301个普通文件（1313964626字节）、7275个目录、192个重解析点已完整清点；普通文件全部进入435703360字节ZIP，ZIP每项SHA256及删除前现场完整二次比对通过，零普通文件排除。归档SHA256为b84f6ed730b4130d0db17ed0cb87c5c14a2edf5f166df065ed860c9340313514。原绝对目标及父目录无重解析，确认无已登记Git工作树占用；先用自建junction验证仅unlink而目标sentinel保留，再移除192个链接本身，最终原目录不存在。原61份资料SHA、三处旧工作树内容与指针、空暂存区及根八份用户资料保全通过。12个验证副本分支尖端均可从主项目.git分支到达，三个未合并成果分别保持a99b451／f54e525／f675747。干净验证副本已依序通过430文档、218份Pack、99REQ、五Schema、精确3文件、34段冻结历史及Python69/69（60.458秒）；规范化后受影响文档／范围／空白检查再次复核。产品、测试和全部冻结输入与f675747相同，本地main及已核对远程main均为8b9f710。
- 证据：[精确范围与操作边界](tasks/TASK-874.md)、[既有应用阻断](tasks/TASK-873.md)、[开发规则](../../AGENTS.md)。项目忽略目录.superpowers/git-cleanup-20261130保留external-worktrees.zip、external-manifest.json、archive-verification.json、deletion-result.json、git-ref-preservation.json、完整治理及末行CR原输出、最终复核和61份资料保全依据；完整校验完成后仅结束本次自建的冗余只读校验进程，未终止未知进程。
- 遗留：未满足当前应用合并门禁，未合并或推送main；TASK-716／720脏工作树、TASK-789原WIP和根八份用户资料保留，后者仍未跟踪且未暂存。已有验证环境只用于核验，不作为后续开发主目录。本次没有产品或测试变更，没有重跑旧应用失败，也没有本次维护提交的远程CI或新H1–H3证据；正式用户闭环、真实可信安装、H2／H3与集中UI/UX仍待完成。

## 记录 DEV-875

- 任务：TASK-875
- 日期：2026-11-30
- 类型：阶段成果
- 结论：PASS
- 说明：正式Task目录原本跨Owner且漏掉Protected任务。现从唯一local-owner Workspace派生范围，同一只读事务批量验证原Proposal／Grant／WorkItem／Attempt关联，按用户明确批准的固定100项分页遍历全部任务，进度通过原getTask按需加载。所有页之外的本地身份仍先整批校验，目标与凭据未读取；登记取消保持对账，登记成功不代表验收。Protected Decision不自动读取，不提供排队撤回。
- 验证状态：PASS
- 验证：当前第3轮，MAX_ITERATIONS=3不重置，原第1／2轮、旧TASK阻断及真实失败均保留。用户明确同意分页与按需加载后先修订精确25文件范围，再观察8项首次失败。最终独立审查发现分页遗漏待决、首读无重试、迟到Decision释放后页锁、进度失败误显示无活动四项Important；按executing-plans仅进行同轮一次集中修正，5项反例实际RED后103项目标GREEN，不追加审查轮次或再次派发。追加四项Decision父身份反例后，最终完整unit为197文件1490项：1481通过、9项既定跳过、零失败，515.15秒；严格JSON汇总确认全部逐项一致，无额外skip，旧Artifact、恢复和DSH断言／门限未改。contract50/50、零跳过；生产build、lint、全部typecheck及Codex15源／16测试、DSH9源／12测试实际文件覆盖通过。首轮最终lint曾拒绝测试中的HTMLButtonElement环境名，仅补齐jsdom全局声明，原失败保留，未关闭规则或改断言。真实Electron4/4（33.1秒）、浏览器12/12（11.0秒），正式preload分页、按需进度、原Lease／回执／数据库字节与重启均经验证，两个Protected截图已复核。合成WinCred、自有进程树／假App Server及阻塞I/O压力检查通过。版本化benchmark独占遍历100页全部10000个Task及100000 Activity，目录p95为134.7104ms、详情p95为20.2291ms，均满足原200ms预算；最大页217.8653ms如实保留，门限是p95。读取前后数据库字节不变；该规模数据仍非完整REQ-091／COMPLETED分布验收。只将重建测试legacy helper既有<=31初始化和相同seed包进外层事务，保留持久数据库、全部40项断言、外键和原超时；31次同步提交降为1次的独立诊断支持减少夹具I/O，不据此认定旧CI唯一根因。完整顺序治理在f59c0dd干净副本通过431文档、219份Pack、99REQ、五Schema、23路径、34段冻结历史、Python69/69及空白检查。f59c0dd340ecc239927a0a4748353f3cf12a21b9的两套实际CI已核对完整SHA，治理、Windows和PG16三个job均success；Windows197文件1490项为1481通过／9既定跳过，contract50/50，真实Electron4/4（20.0秒），442文件临时包完整性／启动／篡改拒绝／清理及合成凭据／自有进程树／I/O检查通过，PG16为13/13零跳过。只验收本项独立目录功能，不提升其他Task或H1–H3，不合并main。
- 第2轮保留验证：从d207bed主目录分支开始，当时第2轮。基线9/9；有效SQLite夹具首轮22项真实失败、3项对照通过，正式App撤回反例失败。目标及共享守卫114项通过后，独立审查发现非法状态透传、已登记Attempt为NULL身份和平局断言盲点；新增3项失败／3项对照通过后修正，121/121、零跳过，第2轮独立只读复核未见新问题。最终完整unit只运行一次：197文件、1469项，1458通过／2失败／9项既定跳过，1083.90秒；本任务及共享守卫121项均通过，严格汇总实际拒绝。失败为未改动的dsh-loader-guard.test.ts公共Loader挂载（原15000ms，实际21404ms）和dsh-public-server-lifecycle.test.ts初始化关闭（原5000ms，实际5078ms），分别包含同步tsc与Loader等待、SDK子进程退出等待；未证明唯一根因，不把超时解释成网络故障，不改夹具／门限或追加重跑。原Artifact13项在本次完整集中通过，但不据此消除TASK-873四项历史超时及runner错误或其阻断。contract50/50、零跳过；最终生产build、lint、全部工作区typecheck及Codex15源／16测试、DSH9源／12测试文件覆盖通过。最终正式Electron4/4（46.1秒）、浏览器11/11（11.8秒），完整截图复核；读前后数据库字节、原Lease／回执保持。合成WinCred、自建进程树、假App Server及有界I/O检查通过。10k Task／100k Activity初测p95为6008ms；最后独占10次为433.505–521.914ms，p95为521.914ms，仍未达200ms，保留失败。参考数据为100 Project／100 Agent、QUEUED Task和SUCCEEDED Attempt，未覆盖大量COMPLETED证据分布，不能冒充完整REQ-091或参考机验收。顺序治理通过431文档、219 Pack、99REQ、五Schema、20文件范围、34段冻结历史、Python69/69及空白检查。代码提交ec09aba55a312fcf690298e1a5ec5f7c1237d5a6已推送，其实际治理CI success，应用CI failure：Windows197文件1469项为1459通过／1失败／9既定跳过，失败是未改动proposal-authority-rebuild.test.ts的missing mode（原5000ms，实际11665ms）；完整保留其拒绝断言／迁移／外键测试，不在本项修复或重试。远端contract及后置真实凭据汇总步骤因前序失败未运行，不能计为通过。远端生产build／lint／typecheck、Electron4/4、442文件临时包完整性／启动／篡改拒绝／清理、合成凭据和自有进程树检查通过；PG16为13/13、零跳过，仅兼容性，不是PG17证据。
- 证据：[精确范围与验收](tasks/TASK-875.md)、[f59c0dd实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46420309518)、[f59c0dd实际应用与PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46420309527)、[ec09aba治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46396760052)、[ec09aba应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46396760177)。忽略目录.superpowers/task875-evidence归并保留基线／RED／review-red、目标及完整unit／contract原报告与严格汇总、review.json、实际SQL计时／独占规模失败、最终构建／静态检查／适配器列表、Electron及浏览器完整截图、原生功能与按顺序治理输出、ci-code-evidence.json；源码与测试20文件精确提交，无额外skip。后续仅在同一记录补记实际结果，不追加产品或测试修复；代码SHA的CI不冒充后续证据补记提交的CI。临时unsigned包和Job检查不构成可信安装／效果约束／沙箱安全证明。原61份资料、三处旧脏工作树及指针、根八份用户文件、锁文件和三份冻结输入保全。
- 第2轮保留遗留：用户随后明确先完成应用内部内容并满足合并门禁，DSH及其他真实外部连通后置至可合并后；本次不访问或升级外部项目、不调用真实模型／服务／凭据，也不把现有离线Guard回归删除或新增skip。当前先收敛内部目录性能与数据库／恢复、桌面流程及测试稳定性；独立内存诊断未支持单纯增加索引即可达标，未据此改生产代码、放宽200ms或消费第3轮。目录性能、本地两项与远端一项超时均保留BLOCKED，main未合并。TASK-871／872第3轮耗尽、TASK-873第2轮及原失败不改、不借本项解锁；TASK-875保持第2轮、上限3，不重置。正式可信执行／整树取消／原Attempt恢复与同Task验收修复、H2多Agent／DAG质量监测、领域／DSH、Team身份与审批凭据、通知深链、审计保留恢复及99REQ／19生命周期验收仍待完成；功能闭环后集中执行U1–U4的前端UI/UX阶段保留。本次只读核对DSH外部工作区为0010283的hotel-ops开发分支及0.1.7-alpha.2，含大量未提交资料，未改动或当作稳定集成证据；其预稳定API与profile启动契约须在独立集成范围核定，当前固定SDK0.1.1-rc.2兼容检查不能替代该门禁。

- 第3轮当前证据：项目忽略目录.superpowers/task875-evidence/round3保留build、初始lint失败、最后lint／typecheck、完整unit／contract及严格汇总、真实桌面／浏览器、Adapter非零文件列表、三个原生检查和最终benchmark；round3-red、round3-review-red及round3-review-green保留首次失败和集中修正结果。精确范围及当前契约仍见同一TASK-875；冻结输入、旧WIP、根八份资料和锁文件不变。
- 遗留：最终f59c0dd候选已独立验收本项功能。本轮最初d1ba498应用CI成功而治理因必需“遗留”字段名被误改而失败，历史／Python步骤未运行；只恢复规范字段名后，完整本地治理和f59c0dd实际CI成功。原失败保留，不改门禁或追加源码修复轮次；本项仍为第3轮、MAX_ITERATIONS=3。此次仅回填已发生结果，本回填提交自己的CI在推送前仍为planned，不能冒充f59c0dd的运行。TASK-871／872第3轮耗尽、TASK-873历史失败及其阻断不变，未合并main。正式可信执行、整树取消、原Attempt恢复、Decision与同Task验收修复及H2／Team等内部闭环仍未验收；DSH与其他真实外部连通继续暂缓，集中UI/UX阶段保留在内部功能之后。

## 记录 DEV-876

- 任务：TASK-876
- 日期：2026-11-30
- 类型：阶段成果
- 结论：PASS
- 说明：正式Decision内容原直接从无范围仓库返回，App跳过Protected不是IPC授权；原生审阅也遗漏不可变来源否决。现由主进程在一致只读事务先验证本地Owner、Task原Proposal／Grant来源、Decision父关联与Agent／Function目录，再读取问题，原生审阅复用同一边界。Protected及合法Legacy重关联矛盾不读取问题、不提示或写答案。合法Legacy多WorkItem／历史记录与完整问题保持。
- 验证状态：PASS
- 验证：当前第2轮，MAX_ITERATIONS=3不重置；实现基线5392610只有TASK-875的两文件实际CI结果回填，应用字节与f59c0dd一致，本项不修改其实现或上限。首轮有效SQLite反例17失败／5对照通过；非法状态和直接改绑定被既有数据库约束拒绝，保留约束及原输出，再以注册表先于生产行的合法保留身份布局验证否决。目标44/44、旧正式Electron构建的跨Owner get／list反例实际失败；首次事务返回字面量类型推断编译失败，补明确返回类型后通过。唯一独立只读审查无可操作发现；首轮完整unit为198文件、1509通过／9既定skip（583.84秒），contract50/50，桌面5/5。随后自查用实际domain createDecision发现多行、长问题及组合emoji误套原生限制，三项真实RED后归入同项一次集中修正，不重派审查。只读保留完整合法问题，原生确认原1000字符／控制符规则不变。最终目标47/47，完整unit198文件1521项为1512通过／9既定skip、零失败（598.07秒），contract50/50、零skip，严格逐项JSON汇总通过；生产build、lint、全部typecheck及Codex15源／16测试、DSH9源／12测试实际文件覆盖通过。最终真实Electron5/5（39.6秒）、浏览器12/12，正式preload完整长篇中文／换行／组合字符、外部拒绝、两次重启与读前后数据库字节一致；最终截图已复核。合成WinCred、自有进程树／假App Server及阻塞I/O压力检查通过。完整顺序治理在干净副本通过432文档、220份Pack、99REQ、五Schema、10路径、34段冻结历史、Python69/69及空白检查，明确使用第2轮。代码afb8defa355d98332c5828c10dfae13bd57bb052已独立提交并推送；其两套实际CI已核对SHA，治理、Windows和PG16 job均success。实际Windows严格汇总为198文件1521项、1512通过／9既定skip、contract50/50、真实Electron5/5（19.4秒）；442文件临时包完整性／启动／篡改拒绝／清理、合成凭据、自有进程树／假App Server与有界I/O检查通过，PG16为13/13零skip。只验收本项独立功能，不提升旧Task或H1–H3，不合并main。
- 证据：[精确范围与验收](tasks/TASK-876.md)、[afb8def实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46428849570)、[afb8def实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46428849201)、[正式内容守卫](../../apps/desktop/src/main/decision-ipc.ts)、[原生审阅复用](../../apps/desktop/src/main/native-decision-resolution.ts)、[SQLite反例与兼容性](../../apps/desktop/tests/main/decision-scope.test.ts)、[正式Electron流程](../../apps/desktop/tests/real-desktop/decision-scope.spec.ts)。项目忽略目录.superpowers/task876-evidence保留red／red-valid、数据库约束拒绝、首轮目标与完整unit／contract、旧构建Electron RED、唯一审查及实际domain兼容性探针；round2保留三项兼容性RED、47项目标和最终build／lint／typecheck、完整报告与严格汇总、桌面／浏览器截图、Adapter文件列表、原生结果、完整治理及ci-code-evidence.json。首轮通过不冒充修正后最终源码结果，源码修改后才运行第二次完整门禁，未提高超时／删除断言／增加skip。
- 遗留：本项已验收代码候选afb8def；当前仅回填已发生结果，本回填提交自己的CI在推送前仍为planned，不冒充代码SHA的CI，不追加本项实现修复或重新执行已耗尽旧任务。TASK-871／872第3轮耗尽、TASK-873原失败及阻断保留，TASK-875已验收f59c0dd且保持其第3轮。正式可信执行／整树取消／原Attempt恢复、结构化上游Decision恢复与同Task验收修复、H2／Team等内部闭环尚未完成；本项不是全局RBAC或H1–H3验收。DSH和其他真实外部连通继续暂缓，集中UI/UX阶段保留，main未合并。八份用户资料、旧工作树、锁文件和三份冻结输入保持，不自动暂存。

## 记录 DEV-877

- 任务：TASK-877
- 日期：2026-12-01
- 类型：阶段成果
- 结论：PASS
- 说明：通用排队撤回只按当前Legacy父关联和当前Attempt开始证据判断，原Protected合法改关联Legacy后可在模块内写CANCELLED并释放Lease。正式main初次确认已有Task读取保护，但确认期间新增矛盾仍能越过原writer。现两次snapshot复用原不可变来源守卫，仅允许合法Legacy，补Agent／Function目录与Protected回执否决；释放前还按Lease ID独立否决任何Protected绑定占用，不依赖当前Attempt回执。复用原事务、幂等与释放方法，不新增状态源或执行能力。
- 验证状态：PASS
- 验证：基线de899a6，第2轮，MAX_ITERATIONS=3不重置。外键开启的合成内存库先实际观察允许确认返回CANCELLED、五类状态变为取消／释放，原回执仍在；未访问真实产品库或进程。有效SQLite目标9失败／9对照通过后目标21/21。正式Electron旧构建初次矛盾已有主进程保护，为通过对照；提示期间插入绑定及Protected回执的真实IPC反例实际RED，修复后桌面7/7。唯一独立审查发现1项Important：另一Protected绑定仅保留同一Lease ID，其他身份和回执独立时仍可释放。按同项一次集中修正，SQLite两项RED／13对照通过、正式Electron两项Lease冲突RED／两项身份冲突对照通过后补资源ID否决；不重派审查、不改共用守卫／迁移／旧测试。最终目标24/24，生产build、lint、全部typecheck通过；完整unit199文件1536项、1527通过／9既定skip、零失败（509.48秒），contract50/50零skip，严格逐项汇总通过。最终真实Electron9/9（38.7秒）覆盖身份及Lease冲突的初读／提示期间四个正式IPC变体，合法Legacy成功／重复、claim、上游证据、栅栏及回滚原断言保持；浏览器12/12、Codex15源／16测试及DSH9源／12测试实际文件覆盖、合成WinCred、自有进程树／假App Server及有界I/O检查通过。未改门限或增加skip；完整顺序治理在干净副本通过433文档、221份Pack、99REQ、五Schema、7路径、34段冻结历史、Python69/69及空白检查，明确使用第2轮。代码e8632a794e0b3fe349bae0380e8ac76ea94aa786独立提交／推送，其两套实际CI已核对SHA，治理／Windows／PG16全部success；实际Windows199文件1536项为1527通过／9既定skip、contract50/50、真实Electron9/9（26.6秒），442文件临时包完整性／启动／篡改拒绝／清理、合成凭据、自有进程树及有界I/O均通过，PG16为13/13零skip。只验收本项通用撤回来源与资源资格修复，不等同Protected／运行中取消或H1–H3，不合并main。
- 证据：[精确范围与验收](tasks/TASK-877.md)、[e8632a7实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46456838817)、[e8632a7实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46456838673)、[双快照来源与Lease否决](../../apps/desktop/src/main/queued-task-cancellation.ts)、[SQLite来源／资源／竞争反例](../../apps/desktop/tests/main/queued-cancellation-authority.test.ts)、[正式Electron竞争](../../apps/desktop/tests/real-desktop/queued-cancellation-authority.spec.ts)。忽略目录.superpowers/task877-evidence保留最初RED／21项目标、初读桌面通过对照、原身份竞争RED及首轮7项桌面；round2保留Lease两项SQLite及两项正式Electron RED、24项目标、最终构建／静态／完整unit与contract及严格汇总、9项桌面／12项浏览器、Adapter非零文件列表、原生结果、完整治理及ci-code-evidence.json。最初内存探针在task876-evidence/queued-authority-probe.json保留，后续结果归并本条，不覆盖旧失败或重复创建人工报告。
- 遗留：已验收代码候选e8632a7，当前仅回填真实结果，不追加源码修复或重置第2轮；回填提交自己的CI在推送前仍为planned，不冒充代码SHA的CI。Protected／运行中取消仍须认证原Attempt及确认整棵进程树终止，不以本项或只读观察替代；可信安装／效果边界、正式执行恢复、同Task验收修复和H2／Team等内部闭环仍未完成。TASK-871／872第3轮耗尽及原阻断、TASK-873历史失败和TASK-875／876原轮次保留；此前提出的两项只读功能重新集成仍待明确授权，普通“继续”沿当前修复执行，不解除旧停止边界。DSH及真实外部连通继续暂缓，集中UI/UX顺序保持；main未合并。旧61份资料、八份用户文件、旧工作树、锁文件和冻结输入不改、不自动暂存。


## 记录 DEV-878

- 任务：TASK-878
- 日期：2026-12-01
- 类型：阶段成果
- 结论：PASS
- 说明：Project监测和首页概况集成保留当前分页／Decision／不可变来源守卫。原第2轮监测浏览器契约遗漏已在第3轮协调；第3轮完整unit的三项5000ms超时及onTaskUpdate错误保留。按用户明确要求先诊断并解决根因，本轮测量当前原fixture／原生产reader／原Vitest比较器：610304–626688字节映像查询2–6ms，通用Buffer深比较每次1.86–2.86秒；实际worker原28次快照断言累计56.678秒、事件循环最大停顿58.520秒。已在原Project Change测试文件九处快照断言改用Node内置deepStrictEqual完整Buffer比较，原业务断言／数据／外键／门限不变；新增首／中／末字节和截短／加长五种独立篡改拒绝对照。未导入旧分支Buffer.equals或loader修复，未改生产查询、依赖、RPC门限或skip。
- 验证状态：PASS
- 验证：第4轮仅按本次根因修复指令执行，旧轮不重置。原未改测试的worker27/27耗时58.55秒；修后同工况32/32，原业务Buffer比较累计5.613ms、单次最大2.069ms，含新增五种负对照的事件循环最大停顿4.836秒；根因修复独立审查无Critical／Important／Minor。修后唯一完整验证：生产build／lint／全部typecheck通过，unit201文件1568项为1559通过／9既定skip、零失败，进程520.565秒；原失败Project Change文件32/32为3604ms，原三项超时及runner错误在本轮均未再现，严格汇总通过。contract50/50零skip、Codex15源／16测试和DSH9源／12测试实际类型扫描、完整Electron10/10、浏览器13/13、合成WinCred及自有进程树／假App Server／有界I/O检查通过，固定输入537源文件SHA前后相同。长同步批次对RPC消息处理的阻塞与原错误一致，但不宣称已独立证明唯一RPC原因。完整顺序治理在干净副本通过434文档、222份Pack、99REQ、五Schema、精确20路径、34段冻结历史、Python69/69及空白检查，明确使用第4轮。代码1cfecd54c073a9768b997ad134cef0236c6cfebf已独立提交／推送，两套实际CI核对完整headSha，治理／Windows／PG16 job均success；实际Windows严格汇总1559通过／9既定skip、contract50/50、真实Electron10/10，PG16为13/13零skip，442文件临时包完整性／启动／篡改拒绝／清理及原生合成检查通过。本项独立验收PASS，不等同H1–H3或可信安装／效果约束验证。
- 证据：[本次批准与停止边界](tasks/TASK-878.md)、[正式读取控制器](../../apps/desktop/src/main/monitoring-status-ipc.ts)、[新增SQLite反例](../../apps/desktop/tests/main/overview-monitoring-authority.test.ts)、[新增界面回归](../../apps/desktop/tests/renderer/readonly-overviews.test.tsx)、[正式Electron及重启](../../apps/desktop/tests/real-desktop/readonly-overviews.spec.ts)、[本次失败既有用例](../../apps/desktop/tests/e2e/monitoring-bounds.spec.ts)。项目忽略目录.superpowers/task878-evidence保留原RED JSON、目标及扩展结果、首轮专属桌面／浏览器、唯一review.json和final固定源码SHA、build／lint／typecheck、完整unit／contract及严格汇总、Adapter文件列表、Electron截图／结果、浏览器原始日志／error-context／trace.zip、STOPPED.json及progress.json。先前Python辅助脚本换行参数及读取编码错误也保留，不把辅助脚本退出当作功能测试结论。 [代码实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46567500612)、[代码实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46567500697)。round4另保留governance/result.json及ci-code-evidence.json，明确绑定上述代码SHA，不用旧分支或基线CI代替。
- 遗留：已验收代码候选1cfecd5，本次只回填真实治理及CI结果，不追加实现修复或重置第4轮；回填提交自己的CI与代码SHA证据分开保存。TASK-871／872原失败、状态及第3轮上限保持，TASK-873旧阻断与本项第2／3轮失败保留。正式可信执行／整树取消／原Attempt恢复、Decision幂等继续、同Task验收修复、H2／Team和历史IPC来源一致性等内部闭环仍未完成；本次修复完成后才能恢复这些独立功能工作。DSH等外部连通继续暂缓，集中UI/UX顺序保持，main未合并。61份资料及八份用户文件、旧工作树、锁文件与冻结审计保全，旧外部目录未重建。

- 本次续授权：用户允许有界修订TASK-878范围和轮次上限；本次精确修订仅增加监测浏览器契约测试路径及第3轮，不解除旧TASK-871／872停止边界。
- 原第2轮说明：用户明确批准Project监测与首页概况在6e1212c当前分页／Decision／撤回守卫基线上有界集成，并要求完整门禁任一失败即停止。已实现本地Owner推导的监测一致读、字面前缀／lineage校验、Project卡片独立按需加载，以及首页真实登记／历史检查／分页恢复概况。完整浏览器出现1项契约兼容失败，立即停止：既有monitoring-bounds.spec.ts只提供getMonitoringStatus，没有Project目录，仍预期进入Project Center即自动显示全局Monitoring status；本次正式入口已移至实际Project卡片，故无区域可显示。根因是本次重新规划遗漏此既有用例与按需卡片契约的协调，不归因于网络或旧原生夹具；本次清单明确禁止修改所有既有测试，未临时扩范围或恢复default-project绕过真实绑定。
- 原第2轮验证：第2轮，MAX_ITERATIONS=2已到上限，且完整门禁失败即停条件已触发。原实现新增19项反例为16失败／3合法空登记对照，集成后19/19；扩展和旧目录回归37/37。唯一最终独立审查无Critical／Important，一项Minor是lineage Project反例同时跨Workspace；同项一次补强为同Workspace不同Project，最终新增目标27/27，不重派审查。固定源码生产build／lint／完整typecheck通过；完整unit201文件1563项，1554通过／9既定skip、零失败（583.202秒），严格汇总通过；contract50/50零skip及严格汇总通过，Codex15源／16测试和DSH9源／12测试实际文件覆盖通过。完整真实Electron10/10（43.2秒），新用例通过原生登记两个Project后的正式IPC不同计数、未知Project拒绝、数据库字节不变及重启后同一UNKNOWN Attempt／活动Lease保留。完整浏览器13项为12通过／1失败（15.1秒），失败正是既有monitoring-bounds区域缺失；新增浏览器用例在专属与完整运行均通过，但不能替代全量验收。失败后未重跑、未修源码／夹具、未放宽断言／超时／skip。后续三项原生检查、完整顺序治理和当前代码CI未执行，均不计通过。完整检查前后537个源文件SHA相同。失败包装器打印Unicode字符又遇本机GBK输出错误，原始browser.log、STOPPED.json与逐项输出已先保存；该包装错误不覆盖真实浏览器exit 1。
- 原第2轮遗留：本次有界集成未验收、未提交、未推送、未合并main；实现留在根目录codex/phase-007-readonly-overview-integration工作区，HEAD仍6e1212c，不能作为通过候选。停止后仅记录真实失败与保全，不借新任务或重置本项上限继续修复。原TASK-871保持REQUEST_CHANGES、TASK-872保持BLOCKED，原失败及第3轮耗尽原样保留，未导入旧Buffer／loader／registerHooks／原生点击夹具修复。其余正式可信执行／整树取消／原Attempt恢复、Decision上游幂等继续、同Task产物验收修复、H2／Team内部闭环尚未完成；本项不替代监测采集或follow-up授权。DSH等外部连通继续暂缓，集中UI/UX顺序保持；main仍8b9f710。61份既有资料、八份用户文件、三处旧工作树、依赖锁和冻结输入保全，旧外部目录未重建。
- 第3轮证据：忽略目录.superpowers/task878-evidence/round3保留target-browser.log、目标结果、完整build／lint／typecheck、unit.json／unit.log、progress.json、STOPPED.json、537源文件SHA及blocked-result.json；原final目录的浏览器失败trace与所有第2轮日志未覆盖。历史来源差异的合成探针仅在内存执行，结果保存在history-authority-probe.json及history-authority-probe-protected.json；删除注册表的尝试先被不可变触发器拒绝，对照保留，未关闭外键或修改生产数据库。

- 根因修复授权：用户要求先查清导致反复失败的原因并解决后再继续，TASK-878同项第4轮只增加当前Project Change断言根因修复；不重置旧轮或旧任务上限。
- 原第3轮说明：原第2轮因监测浏览器用例缺少Project目录且期待全局自动读取而停止；用户本次明确允许有界修订TASK-878范围和上限，仅增加monitoring-bounds.spec.ts并把本项上限2提高到3，旧计数不重置。现用例走实际非default Project卡片按需读取，原背压／计数／无follow-up断言与超时完整保留，并补零自动查询、真实ID及聚合／阻断计数，专属1/1通过。第3轮固定输入完整unit出现三项既有Project Change测试5000ms超时及一条runner错误，立即停止，不修改旧失败用例、源码或门限，不导入旧夹具修复。原第2轮失败证据完整保留；TASK-871／872原失败、状态和第3轮上限均未改变。
- 原第3轮验证：第3轮已到新MAX_ITERATIONS=3。生产build、lint及全部typecheck通过；完整unit201文件1563项为1551通过／3失败／9既定skip，另有1条未处理runner错误，Vitest时长914.01秒（进程916.785秒）。三个失败都在未改动的project-change-ipc.test.ts：workspace_id=foreign的身份拒绝、self／deep补偿祖先拒绝、100／101祖先边界，均达到原5000ms超时；runner错误为Timeout calling onTaskUpdate。三处包含整库serialize Buffer深比较，但本轮日志未完成耗时归因，不用旧测量替代根因证明。完整集中本项新增SQLite15项和Renderer12项全部通过；监测浏览器目标1/1通过不等同完整浏览器通过。失败发生在unit步骤，严格unit汇总、contract、Adapter覆盖复核、Electron、完整浏览器、三项原生、治理和本轮CI均未执行，不沿用第2轮或基线旧通过。固定检查前后537源文件SHA相同。未定向复跑旧失败、未完整重跑、未改断言／超时／skip。
- 原第3轮遗留：第3轮完整门禁失败，TASK-878保持BLOCKED且MAX_ITERATIONS=3已耗尽；本次监测契约修复已实现但未验收，19路径改动留在根目录codex/phase-007-readonly-overview-integration，HEAD仍6e1212c，未提交、未推送、未合并main。停止后只读检查和记录，不自行扩范围、提高上限或另开任务绕过。TASK-871仍REQUEST_CHANGES、TASK-872仍BLOCKED，原第3轮上限和失败不改，TASK-873原阻断保留。后续内存只读探针已识别history:list与Task目录来源资格不一致：注册表不可用或另一Protected绑定预留当前WorkItem时，目录拒绝但历史仍返回一项活动；外键开启且foreign_key_check为空，读取零写入，该独立问题尚未修复，也未因本轮失败另开任务执行。正式可信执行／整树取消／原Attempt恢复、Decision幂等继续、同Task验收修复、H2／Team等内部闭环仍未完成。DSH等外部连通继续暂缓，集中UI/UX顺序保持，远端main实际仍8b9f710；61份资料、八份用户文件、旧工作树、锁文件与冻结审计保全，旧外部目录未重建。
- 根因证据：忽略目录.superpowers/task878-evidence/diagnosis保留原分段phases.json、原worker-phases.jsonl及27项报告、修后32项worker／各阶段与事件循环记录、cause-summary.json、负对照测量和唯一根因review.json；round4保留固定源码、完整报告／严格汇总、Adapter扫描、桌面／浏览器及原生结果。原final及round3完整失败日志未覆盖。新增负对照的失败消息生成也做过测量，五种变异分别验证，未提高原测试超时。

## 记录 DEV-879

- 任务：TASK-879
- 日期：2026-12-01
- 类型：阶段成果
- 结论：PASS
- 说明：正式history:list已在同一读事务内复用Task目录的不可变来源与生产身份资格，缓存卡片不能绕过原绑定／注册表／Agent／Function校验；资格失败先于任何历史SQL并统一拒绝。共享身份SQL保留全目录扫描及原Map／原Attempt规则，只返回五字段关系位；035两条非唯一覆盖索引替代反复临时索引，旧表、数据、约束和迁移不改。前两轮性能失败、第三轮执行环境／遗漏末版本断言及第四轮打包调用安全中止均保留，同问题归并本条，不放宽门限或旧失败夹具。
- 验证状态：PASS
- 验证：第4轮完整应用门禁已补齐，源码541固定输入SHA一致。生产build／lint／全部typecheck通过；目录100页p95=83.0919ms、max=87.7123ms、详情20次p95=1.7953ms，1万Task全可达且读取字节不变。完整unit203文件1676项为1667通过／9既定skip、零失败，严格汇总通过；contract50/50零skip，Codex15源／16测试和DSH9源／12测试实际扫描通过。完整真实Electron13/13、浏览器13/13及当前截图核对；按用户对具体调用更正方案的“继续”续跑，443文件临时包完整性／启动／篡改拒绝／清理、合成WinCred及自有进程树／假App Server／有界I/O三项原生检查通过。复用第4轮已通过步骤，没有重跑成功测试或新增第5轮修复，原UNSAFE_OUTPUT_PATH及前三轮失败保留。独立最终审查与用户特批第3轮针对性审查均无阻断；242项目标、冻结原规则及差分控制证据保留。完整顺序治理在干净副本按第4轮通过435文档、223份Pack、99REQ、五Schema、精确18路径、34段冻结历史及Python69/69和空白检查。代码0f26228adcc5662abd6dd1407854b3b3f9a103f2独立提交／推送，两套实际CI已核对完整headSha及首次运行，治理／Windows／PG16三个job均success；实际Windows严格汇总1667通过／9既定skip、contract50/50、真实Electron13/13，443文件临时包与原生合成检查通过，PG16为13/13零skip。本项代码独立验收PASS，不等同H1–H3或完整REQ-091／可信安装／效果约束验收。
- 证据：[精确范围及停止边界](tasks/TASK-879.md)、[共享身份校验](../../apps/desktop/src/main/local-workspace.ts)、[正式历史接线](../../apps/desktop/src/main/history-ipc.ts)、[来源反例](../../apps/desktop/tests/main/history-authority.test.ts)、[真实Electron缓存与重启](../../apps/desktop/tests/real-desktop/history-authority.spec.ts)、[035索引](../../packages/persistence/src/sqlite/migrations/035-task-identity-indexes.sql)、[迁移升级与回滚](../../packages/persistence/tests/task-identity-indexes.test.ts)。忽略目录.superpowers/task879-evidence保留历史原RED及分类、抽取比对、目标83项、新旧Electron与截图、原始性能失败、固定ABBA／同库分段／查询计划及内存索引实验、迁移原失败及最终30项、备份文件头探针、full/build.log／catalog-benchmark.log／progress.json／STOPPED.json和固定源码SHA；错误夹具和诊断不覆盖为成功记录。 [代码实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46634594714)、[代码实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46634594589)。round4另保存governance/result.json及ci-code-evidence.json，绑定完整代码SHA。
- 遗留：代码候选0f26228已独立验收，本次仅回填其真实治理与CI结果，不追加源码修复或重置MAX_ITERATIONS=4；回填提交自己的CI另行核对，不以代码SHA结果替代，机器证据分开保存。main未合并，已证实的Artifact单条读取归属缺口、正式可信执行／整树取消／原Attempt恢复、Decision幂等继续、同Task验收修复、H2／Team等内部闭环仍待完成；DSH与真实外部连通继续暂缓，集中UI/UX顺序保持。旧TASK-871／872原失败、状态和第3轮上限、TASK-873旧阻断及本项前三轮失败／第四轮调用中止保留。八份用户文件、61份旧资料／WIP、锁文件和冻结输入保全；旧外部目录不重建。
- 本地收尾证据：忽略目录.superpowers/task879-evidence/round4/package-resume的PASS.json归并原第4轮已成功步骤及五项续跑；invocation.json记录规范唯一输出目录、源码541 SHA不变和原中止保留。用户仅对明确调用续跑答复“继续”，18路径和MAX4未扩大。后续治理及CI结果写回本条，不另开重复报告。


- 原问题及第1／2轮说明：正式history:list原仅验证Task／Project的Workspace，与目录的不可变来源及生产身份资格不一致。有效外键库中来源注册表不可用、或另一Protected绑定预留Legacy原WorkItem时，目录拒绝但历史返回活动；已将目录原元数据SQL和逐行谓词等价抽至既有local-workspace模块，历史在同一读事务先验证原来源及生产身份，再准备历史SQL。没有新增状态源、读取Protected内容或授予执行权限。第1轮性能失败后，分段和索引实验识别每次读取构建WorkItem／Attempt临时连接索引的成本；经精确范围修订及修改前范围审查，第2轮仅新增035两条非唯一覆盖索引、已有启动迁移登记及包资源登记。第2轮正式重建后目录p95仍超标，不能把临时索引认作唯一完整根因或把实验改善当验收。
- 原第1／2轮验证：原历史新增24项中13个有效行为RED、9项对照通过、2项被数据库不可变触发器拒绝，后两项改为约束对照后目标83/83；旧构建真实Electron为2个有效RED及1个重启对照通过，新构建第1轮3/3。唯一最终独立审查Critical／Important／Minor均0，抽取比对确认旧SQL／状态集合／谓词逐项等价。第1轮正式分页基准p95=218.9313ms失败；固定ABBA基线p95为210.0135–236.4542ms，当前为245.8335–282.2368ms；同库分段定位元数据SQL占主要耗时，EXPLAIN显示两个临时索引，内存普通／覆盖索引实验p95为157.6143／121.9881ms，1万任务可达且读取字节不变，但只属诊断。新增迁移5项最初3个有效RED、2项旧库建立方式触发现有备份保护而非有效升级反例，原输出保留；修正夹具后，在线备份文件头schema cookie差异经独立探针确认，备份核对实际恢复的完整结构／业务行／迁移历史／关键rowid，源库仍逐字节不变。第2轮扩展目标首跑162通过、2项上述夹具失败；修正后受影响2文件30/30，覆盖实际034异步升级、备份恢复、非唯一兼容、第一条索引确已创建后的故障回滚及正式查询覆盖索引／无读取DDL。随后唯一完整流水线生产build通过，168.839秒；原版本化基准目录100页p50=150.0535ms、p95=201.7779ms、max=231.1559ms，详情20次p95=2.6717ms；1万任务全部可达，读取全库字节不变，但200ms预算失败，exit1并立即STOPPED。之后lint／全部typecheck、完整unit／contract、Adapter扫描、当前Electron／浏览器、临时包／原生及顺序治理未执行，实际CI未运行，不引用基线结果为本轮通过。61份旧资料与八份用户文件、旧工作树、锁文件、旧Task上限和冻结审计保全检查通过。
- 第2轮遗留（当时停止边界，随后获第3轮明确续授权）：TASK-879第2轮BLOCKED；唯一最终审查及一次集中修正已用，不自动追加第3轮、提高MAX_ITERATIONS=3、重跑刷绿或新开任务绕过。工作保留在根目录codex/phase-007-history-authority，HEAD仍6d25ae6，未暂存、未提交、未推送、未合并main，当前17路径属本项允许范围。正式基准失败仍须进一步有界诊断，现有证据未充分解释实验与正式运行的尾延迟差异。TASK-871／872原失败、状态及第3轮上限，TASK-873旧阻断和TASK-878旧失败不变；正式可信执行／整树取消／原Attempt恢复、Decision幂等继续、同Task验收修复、H2／Team内部闭环仍待完成。DSH与真实外部连通继续暂缓，集中UI/UX顺序保持；本项局部实现不是H1–H3验收或main合并依据。
- 第3轮前只读诊断：用户要求继续后只做固定24页分段和九次返回容器对照，未修改源码或重跑完整门禁。当前生产查询已用035覆盖索引，每页仍向JavaScript传约1万条来源、1万条身份和1万个排序ID；本次来源／身份SQL中位数为26.959／46.504ms、页面投影0.948ms，GC最大7.915ms，不足以单独解释原尾延迟。object／raw／raw-iterate对照为46.517／54.283／57.611ms，拒绝仅换容器的无证据修复。诊断在忽略目录readonly-diagnosis保留，原正式201.7779ms失败仍有效。TASK-879已列出第3轮最小SQL元数据／原规则差分／一次针对性审查及一次完整验证的候选方案，现有17路径及MAX_ITERATIONS=3不变；该例外仍待明确续授权，不把普通“继续”当成解除单次集中修正与失败停止边界。main未合并。

- 第3轮授权及结果：用户已通过结构化答复明确批准本项第3轮，现有17路径、MAX_ITERATIONS=3和全部旧失败保留。共享SQL由19字段改为五字段关系位，原Task规范、authority Map、Attempt类型／状态、Protected原WI／Attempt及全目录扫描保留；原JS规则逐字符冻结为oracle。原实现100项控制通过，成对BLOB筛选控制3项通过（另100项未选），新目标8文件242/242零skip，一次针对性审查Critical／Important／Minor均0。随后唯一完整验证的生产构建／lint／全部typecheck通过，目录100页p95=179.9383ms、max=200.7064ms，详情20次p95=2.3608ms；门限为p95≤200ms，1万任务可达且读取字节不变，仅属批准分页范围。完整unit203文件1676项为1627通过、40失败、9既定skip，759.683秒后exit1并停止；后续contract／Adapter文件扫描／Electron／浏览器／临时包／原生及顺序治理未执行，实际CI未运行。固定输入541文件SHA前后相同，不能用局部结果替代完整验收。
- 第3轮根因：执行器误将整套Windows功能测试放入受限沙箱，本机连接、进程树终止、junction、Git shell及原生凭据测试前置能力遭拒绝。相同最小脚本内外对照证明自身127.0.0.1／taskkill及上述平台能力的环境差异；两侧PowerShell均FullLanguage，拒绝原因为AuthorizationManager等实际限制，未更改任何系统策略、审计、信任或防火墙。随机不存在的TestAddon引用只读查询没有创建凭据；所有探针自有进程及junction清理确认。恢复fixture在原生create前先写digest未定预留，失败导致没有FIXTURE_KEY回传，后续cleanup保全拒绝不能被删或绕过。另有独立真实断言遗漏：新增035后display-settings-ipc.test.ts第75行仍期待当前完整链停在034；沙箱外固定两项诊断中fixture normal通过、该断言仍失败，1通过／1失败／11筛选未运行。不能把40项全归环境或用局部诊断报绿，保留不确定fixture资料及凭据身份。
- 原第3轮停止遗留：TASK-879第3轮BLOCKED且MAX3已耗尽，未提交／推送／合并main，HEAD仍6d25ae6；旧TASK-871／872和其他旧阻断不改。本Pack已列出尚未授权的第4轮最小收尾：MAX3→4保留原轮，精确增加display-settings-ipc.test.ts为第18路径，仅修对应标题及当前链末版本34→35，其他断言／fixture／超时／生产源码不改；在正常Windows环境只跑一次完整门禁，再失败即停。源代码不因候选文字而获准修改，现有17路径／八份用户文件及旧WIP保全。main另仍有未完成内部闭环；只读内存探针还确认正式Artifact列表拒绝其他Workspace，但单条get仍返回其元数据，尚未另开任务或混入当前修复。DSH及真实外部连通继续暂缓，集中UI/UX顺序保持。
- 第3轮证据：忽略目录.superpowers/task879-evidence/round3保留原规则SHA／差分控制／242项目标／针对性review.json、full的构建／基准／静态／完整unit.json与STOPPED.json及541输入SHA；environment-sandbox.json与environment-outside-sandbox.json、platform-sandbox.json与platform-outside-sandbox.json为相同脚本的内外对照，selected-diagnosis-summary.json保留1通过／1失败／11未选的真实分类。旧第1／2轮日志未覆盖。Artifact独立内存探针在readonly-diagnosis/artifact-port-probe.json，外键开启、foreign_key_check为空、读取字节不变，只属后续问题证据。

- 第4轮授权与实际结果：用户明确同意本项MAX3→4及新增第18路径display-settings-ipc.test.ts，仅修对应标题／当前链末版本34→35，并在正常Windows环境进行一次完整验证，旧轮不重置。目标Settings9/9；与第3轮541输入相比仅该测试文件变化，生产源码不变。本轮生产build／lint／全部typecheck通过；正式目录100页p95=83.0919ms／max=87.7123ms、详情20次p95=1.7953ms，1万任务全部可达且读取字节不变。完整unit203文件1676项为1667通过／9既定skip、零失败，532.22秒，严格汇总通过；原第3轮40项本轮均未再现。contract50/50零skip、Codex15源／16测试与DSH9源／12测试扫描、完整Electron13/13及浏览器13/13通过。实际截图已核对缓存Task显示历史不可用，原UNKNOWN／Lease不因读取改变。上述仅本项功能和批准分页读取证据，不是完整REQ-091／H1–H3验收。
- 第4轮调用中止：执行器新增的临时包门禁调用错误地传runtime/package-fixture，未创建输出目录且名称不符合既有打包器约束，被UNSAFE_OUTPUT_PATH在0.141秒内拒绝，流水线立即停止；包制作／完整性冒烟／独立原生三项／治理及实际CI尚未执行。package-fixture.mjs的输出目录校验先于任何复制／制作，未生成包，也未修改守卫／产品源码。541固定输入SHA仍相同，原full/progress.json及STOPPED.json保留；不把此调用拒绝描述为产品测试失败或已打包成功。
- 原第4轮中止遗留：当前TASK-879第4轮BLOCKED，MAX_ITERATIONS=4保留，未暂存／提交／推送／合并main，HEAD仍6d25ae6。只在同一Pack准备尚未授权的调用更正：规范临时根下唯一sa-package-output-<UUID十六进制>既存空目录，随后只补齐尚未开始的打包／原生及顺序治理；不重跑已通过的完整测试、不改18路径源码、不第5轮修复，任一后续失败即停。此方案尚不能执行，须明确解除当前“再失败即停”边界。前三轮失败及旧TASK-871／872上限和阻断保留，八份用户资料与旧WIP保全。Artifact独立读取缺口及正式执行／恢复／Team等仍待后续，不以本项已执行测试代替main合并条件。
- 第4轮证据：忽略目录.superpowers/task879-evidence/round4保留input-change.json、Settings9项、full的541输入SHA／生产构建／83.0919ms原基准／lint／typecheck／unit.json及严格汇总／contract／非零Adapter文件列表／Electron13项及真实截图／浏览器13项、package-fixture.log与STOPPED.json。只准备了有显式授权标记保护的package-resume.py，尚未执行；之前各轮原始证据未覆盖。

## 记录 DEV-880

- 任务：TASK-880
- 日期：2026-12-02
- 类型：阶段成果
- 结论：BLOCKED
- 说明：当前第3轮已按用户明确批准补上共享findLocalWorkspace的精确Owner守卫；原第2轮c677b44的WAL超时及原因未知、诊断未复现、Daybreak独立安全阻断全部保留，不能用后来的诊断CI成功宣称修复。正式Artifact单条get此前继承内部仓库的无范围查询，只比较调用方声明的Grant和checksum，其他Owner有效登记版本可绕过。现于原模块的一致读事务中先复核本地Owner、解析Task最小身份、复用不可变来源及生产身份资格，再校验所选版本血缘；列表同源资格，保留100／101窗口及旧版本单条可达。独立审查还发现不同原始TEXT键经驱动解码后混同，第2轮唯一集中修正在SQLite内复核重绑Owner，并按原列TEXT／BINARY比较Project／Grant。无公共接口、依赖、迁移、低层仓库或旧夹具修改。
- 验证状态：BLOCKED
- 验证：当前第3轮共享Owner修复已完成有效RED→GREEN，新48及原13项共61/61，初修六组回归255/255；旧正式构建get／page均越权成功的反例及最新主进程两项拒绝／合法重启对照2/2保存，初修生产build／lint／桌面typecheck及五项桌面对照5/5通过。一次针对审查代码通过，Critical0／Important1／Minor0；Important为本条及原Pack把当前已授权／已实施仍写成未应用，已在冻结前集中修正文档并保留历史，不增加产品修改或重审。第3轮唯一完整应用门禁、精确7路径提交18b42bd、完整顺序治理及该完整SHA实际CI均已通过，具体证据见本条末尾；共享Owner范围已完整验证，整项仍BLOCKED，原WAL根因及Daybreak未修复，本次两份结果文档回填自身CI另核对。原第2轮收尾提交c677b443ca330a2f7678dccaf9a44d558befc060仅两份文档，543应用输入与已通过代码完全相同。两套实际CI已核对完整SHA及首次运行；治理和PG16成功，但Windows unit为203文件通过／1文件失败，1706通过／1失败／9既定skip，共1716项；失败为migration runner的an existing WAL database migrates with a consistent backup，migration-runner.test.ts第266行，5024ms超过原5000ms。后续contract未执行，不能报本候选全绿。Vitest原实现对同步函数返回后的总耗时再次检查，说明没有业务断言或SQLite异常，但失败日志无分段时间，具体SQL／文件系统慢点未证实；不归因网络，也不宣称已解决。原代码和本地证据如下：第1轮有效单元RED为27拒绝失败／9对照通过，旧生产构建真实Electron为三种绕过失败／合法重启通过；最初14项不可变更新夹具拒绝和非支持MIME夹具错误另行分类保留，不算行为反例。初修49/49及正式桌面4/4。唯一独立审查原报告0 Critical／3 Important／1 Minor；原始TEXT的Owner／Project／Grant三项新增有效RED及Unicode对照通过，集中修正后新40及旧13合计53/53；旧构建正式raw-owner反例亦返回外部描述符并失败。第2轮唯一完整应用门禁全部通过：生产build／lint／全部typecheck；unit204文件1716项为1707通过／9既定skip、零失败及严格汇总；contract50/50零skip；非零Codex15源／16测试、DSH9源／12测试扫描；真实Electron18/18、浏览器13/13；临时包制作／完整性／启动／篡改拒绝／清理和合成WinCred／自有进程树／假App Server／有界I/O原生检查。543应用输入SHA前后一致；1万任务全部可达且数据库不变，目录p95=122.6548ms、详情p95=1.1901ms，满足原200ms预算，仅属已批准分页范围。完整顺序治理在干净副本按第2轮通过436文档、224份Pack、99REQ、五Schema、精确7路径、34段冻结历史及Python69/69和空白检查。代码c5e58cb401269b9a72f8f48b04b8f808bbc939bc独立提交并推送，两套实际CI已核对完整SHA及首次运行，治理／Windows／PG16三个job均success；实际Windows严格汇总1707通过／9既定skip、contract50/50、真实Electron18/18及443文件临时包和原生检查通过，PG16为13/13零skip。本项登记元数据读取资格独立验收PASS。
- 证据：[收尾实际应用CI失败](https://github.com/ziyange/SuperAssistant/actions/runs/46851856270)、[收尾实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46851856002)。忽略目录保留ci-writeback-runs.json、ci-writeback-evidence.json、STOPPED.json及本次失败原行。[本次范围](tasks/TASK-880.md)、[正式读取边界](../../apps/desktop/src/main/artifact-ipc.ts)、[有效SQLite反例](../../apps/desktop/tests/main/artifact-authority.test.ts)、[真实桌面及重启](../../apps/desktop/tests/real-desktop/artifact-authority.spec.ts)。忽略目录.superpowers/task880-evidence保留原RED／夹具分类、review.json与裁定、review-red／green、旧／新构建Electron及raw-owner反例、完整full原始报告及PASS.json、543输入SHA、Adapter清单与保全校验。 [代码实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46848951152)、[代码实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46848951247)，均绑定完整代码SHA；原报告及逐项证据分别保存。
- 遗留：当前TASK-880第3轮共享Owner有界修复获准推进，MAX_ITERATIONS=3不变；原第2轮WAL失败及原因未知、两次诊断例外和旧Task停止边界保留。第3轮仅按明确批准执行一次针对审查及一次完整验证，再失败即停，不加轮次或新开任务绕过；共享Owner范围已有完整本地及实际代码CI验证，整项仍BLOCKED。原第2轮停止时仅准备失败写回；本轮已独立提交共享Owner守卫，main未合并。Daybreak按用户明确选择gpt-5.6-sol／medium对c677b44运行独立安全扫描，现已completed，但扫描完成不等于安全通过。审查建议将已知状态BLOB改为拒绝，与TASK-879明确批准并差分验证的String(state)语义冲突，保留原共享只读规则；未知状态继续拒绝，不授予执行或恢复许可。审查Minor为旧SQL探针不覆盖所有显式描述符列、错误断言只匹配码子串，暂缓强化，不将其描述为已覆盖；生产失败仍统一为无数据常量。文件内容／摘要真实性、可信安装及效果约束、执行／取消／恢复和通用IPC语法各有独立门禁，本项只证明登记元数据资格；若边界裁定错误，元数据可见仍不能作为内容访问或执行许可。正式执行、原Attempt恢复／整树取消、Decision继续、同Task验收修复及H2／Team等内部闭环另待完成；DSH和外部连通暂缓，UI/UX集中阶段后置，main未合并。MAX3及第1／2轮记录、TASK-871／872阻断和第3轮上限、TASK-879旧失败保留；八份用户资料、旧工作树、锁文件及冻结审计保持。 本次仅两份结果文档回填，回填提交自己的CI另核对，不以代码SHA结果冒充；生产输入保持。

- 后续只读诊断：一次独立本地WAL分段探针保留全部原行／版本／备份断言，总540.7014ms，备份及升级363.4544ms、建立18版旧库68.9265ms，未复现CI超时，不能据此清除失败或认定具体慢点。另在有效FK内存库确认共享Workspace解码／重绑仍使正式Task目录get／page返回另一Owner目标，固定Artifact端口已拒绝，数据库字节不变；这仅是独立缺口诊断，清单外shared模块未改，不能把局部修复当作全局Owner验收。计时补丁仅准备在忽略目录，尚未应用，完整门禁和CI未重跑。

- Daybreak复核：用户明确选择gpt-5.6-sol／medium，完整扫描固定SHA c677b443ca330a2f7678dccaf9a44d558befc060已completed，无输出校验警告。全部分页读取到末尾，报告SHA256 a5d33ebb9393887dabea876d5a8e6d74d63f2090d1858aba9c86923313b6cef3与本地副本一致。共1项high、1项medium，均为静态源码追踪，未执行恶意EXE或真实App Server：选择未经可信安装验证的Codex可执行文件会以桌面用户权限运行；同一App Server可自行提供身份和终态声称并影响原Attempt终态。它们细化现有可信安装／效果约束及独立恢复证据缺口，未自动提fix、关闭发现或修改源代码；不能用延期真实Codex执行来忽略已接通的发现／恢复路径。报告和manifest保留于.superpowers/task880-evidence。 [高风险发现](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_390e52fe35985a87af46a2a7950c2652)、[中风险发现](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_5dfd59a00c5a6e34c561fdf5351facbb)。

- 获准定向诊断结果：用户明确允许一次停止后的临时计时例外，允许清单7→8仅增加migration-runner.test.ts，第2轮BLOCKED与MAX3不变，不开启新修复轮次。该次只运行WAL用例1项，549.2113ms通过，阶段总533ms，其中备份升级359ms、18版旧库建立39ms；其余20项按范围未运行，不是验收skip或全量通过。未复现CI的5024ms，具体失败环境慢点仍无证据，不宣称修复；原测试已按SHA逐字节恢复，543应用输入一致，临时目录清理。无新CI／完整门禁重跑，计时补丁只保留提案及原始日志；Task仍BLOCKED。

- 同环境CI计时授权：本地一次诊断未复现后，用户另行明确允许提交同一分段补丁并执行一次完整CI，仅收集失败环境慢点。沿TASK-880原第2轮BLOCKED／MAX3，原WAL失败、TASK-871／872上限及全部旧证据保持；不改产品逻辑、原数据／断言／外键或5000ms。仅重新应用此前已lint及定向执行的计时补丁，应用输入543份仅migration-runner.test.ts一份变化；本次CI即使成功也不算修复或验收，不自动重跑、不解除停止边界。

- 同环境CI计时结果：唯一诊断提交0ca75e07e68c66f5f3eb31172c2743814a6199ad的治理／Windows／PG16三个实际job首次运行均success，完整SHA已核对；unit204文件1707通过／9既定skip、contract50/50、Electron18/18及443文件临时包／原生检查通过，PG16为13/13零skip。WAL_MIGRATION_PHASES仅1条，阶段总209ms：备份升级83ms、关闭升级库60ms、关闭原库36ms、开启WAL16ms、建立18版旧库11ms。该次没有复现原5024ms，不能定位原失败具体环节，不能据此宣称已修复或清除BLOCKED。当前第2轮BLOCKED／MAX3保持，原c677b44失败及源码c5e58cb成功均保留；诊断例外已耗尽，无额外重跑或新修复授权。 [计时诊断实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/46861140083)、[计时诊断实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46861140338)，忽略目录ci-timing-evidence.json保存阶段原行及严格汇总。
- 第3轮授权前共享Owner提案记录（历史）：当时仅在忽略目录准备workspace-guard-proposed.patch，复核解码后重绑的精确Workspace仍属于活动local-owner；5个隔离控制验证拒绝坏身份／锁定／歧义并保留Unicode与无Owner语义，提案lint通过。当时未应用到local-workspace.ts或获得实现／额外审查／完整验证授权；随后用户明确批准第3轮9路径及一次针对审查／完整验证，当前守卫已实施并通过定向结果，完整验证待执行。旧探针不冒充集成证明，WAL与Daybreak阻断不清除。

- 第3轮实施与审查：允许清单9路径，仅新增共享local-workspace.ts；最小守卫拒绝NULL／空串／BLOB，并在SQLite BINARY查询复核重绑的TEXT键仍属于活动local-owner，无Owner与Unicode语义保留。新有效unit RED为5失败／42对照通过；Native初次新增get误传对象被schema正确拒绝，仅page越权有效，修为真实getTask(string)后旧构建两入口均ok:true的有效RED另存，原输出未覆盖。空串补充反例1失败／2类型拒绝对照通过／45未选后加入非空检查，最终61/61；原315计数前后的差异以各报告为准，不把定向筛选当全量。首轮主进程增量编译误用不存在的tsconfig.build.json返回TS5058且未输出，查package.json后用实际tsconfig.main.json通过；不算产品或完整门禁失败。唯一针对审查及上述文档集中修正后不重派审查，下一步为批准的一次完整验证；WAL原超时及Daybreak两项静态风险仍未修复。

- 第3轮完整本地结果：同一冻结输入唯一运行，build／lint／全部typecheck成功，unit204文件1715通过／9既定skip共1724项、严格汇总成功，contract50/50零skip；Codex15源／16测试、DSH9源／12测试全部进入扫描；真实Electron18/18、浏览器13/13；443文件临时包完整性／启动／篡改拒绝／清理，合成WinCred／自有进程树／假App Server／有界I/O原生检查成功。543应用输入SHA一致；1万任务全部可达、数据库未改，目录p95=110.4342ms、详情p95=2.7806ms，满足原200ms预算。WAL阶段203ms，其中备份升级158ms，仍未复现原5024ms，不能推导原根因或宣称修复。忽略目录.superpowers/task880-evidence/round3/full保留原始报告、严格汇总、输入哈希及PASS.json；本轮顺序治理／实际代码SHA CI尚未完成，原BLOCKED、MAX3和两项Daybreak安全发现仍保留，main未合并。

- 第3轮代码CI与收尾：精确7路径提交18b42bdb4b18ae5d69aa237d360d7d727e3dc1d5已推送现有候选。干净现有验证副本依序通过436文档、224份Pack、99REQ、5份Schema、精确7路径／9路径允许范围、第3轮检查、34段冻结历史、Python69/69及空白检查。两套实际CI已核对完整SHA及首次运行，治理143433477718／Windows143433478246／PG16 143433478046三个job全部success；Windows严格汇总204文件1715通过／9既定skip共1724项、contract50/50零skip、真实Electron18/18、443文件临时包及原生检查，PG16严格汇总13/13零skip。WAL分段仅1条、总167ms，备份升级74ms，未复现原5024ms，根因仍未知，不能称已修复。Owner范围已有完整验证，TASK-880整体BLOCKED、第3轮／MAX3和TASK-871／872阻断及上限保留；Daybreak两项发现未修复或关闭。此提交只回填两份结果文档，应用543输入不改，回填自己的实际CI另核对；不再运行本地应用全量、不追加轮次或导入旧夹具，main未合并。 [第3轮实际应用及PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/46873475661)、[第3轮实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/46873475645)；忽略目录round3/ci-source-evidence.json保留精确job、严格计数及WAL原行，round3/governance保留全部原始顺序结果。

## 记录 DEV-881

2026-12-05已查明替代实现的批量拒绝根因：3a0914b9e08763b8d725d31aebe56a6b5eca50d4的[同环境提前探针](https://github.com/ziyange/SuperAssistant/actions/runs/47476538113)在完整套件前失败；原生Promise版规范路径与旧同步／回调版表示不同，文件类型、全部身份字段、读取及Git退出均正常，原同步基线成功而新异步基线和指纹拒绝。该证据解释dc5a151的48项新失败，未证明具体别名类型，更不解释历史单例ACK或SQLite5928ms。最小兼容修复先用native读取；仅成功但表示不同才用旧classic回调语义，native错误／权限拒绝直接失败，精确匹配时保持最小文件权限快速路径，不放宽大小写、元数据、身份、容量、时限或最终Git两侧native等价检查。两项永久反例在修复前有效RED，三项原生权限拒绝／真实别名控制保持通过；修复后同一三文件22/22零skip，实际宿主允许／拒绝文件读取均验证。类型、受影响lint及Pack静态检查通过；一次独立规范路径只读审查0 Critical／0 Important／0 Minor，未运行测试或修改文件。固定输入完整本地与实际代码SHA CI随后通过，局部替代实现已验收，结果见下段。原生探针失败提前停止，没有再跑48项；原失败、BLOCKED及全部旧MAX3保持，不合并main。原始证据统一在root-cause-20261205的ci-3a0914b-windows、canonical-policy-red／green及canonical-denial-controls文件，同一诊断提交治理实际success且检出SHA已核对。

本轮最终代码fcf14cf65c99a3a4e89dd39d280376a49b5b7529已推送候选，[实际Windows／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47478484427)及[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47478484472)均completed／success，三个job检出日志均核对该完整SHA。同环境native与classic路径差异依旧，而新异步基线等于旧同步基线、指纹摘要及完整旧身份均正确，说明修复针对已复现共同拒绝点，未靠环境差异或偶然绿替代因果证据。远端206文件unit1824通过加原9延期（1833）、严格摘要及必需同一Attempt凭据／只读Lease观察汇总通过，contract50/50零skip、Electron20/20、PG16 13/13零skip，444文件打包和原生检查成功；治理69单测通过。本地同一固定应用输入完整门禁亦通过：生产build、原生预检、目录p95=69.9850ms与详情p95=1.2311ms（200ms预算，1万任务全部可达、数据库不变）、lint／全部typecheck、同样206文件unit1824加原9延期及严格摘要、contract50/50、Codex15源16测试与DSH9源12测试非零全覆盖、真实Electron20/20、浏览器13/13、444文件打包完整性／启动／篡改拒绝／清理、合成WinCred、自有进程树及阻塞I/O有界终止；源码SHA保持，必需两项均恰好一次通过。顺序治理226包、99REQ、5份Schema、34段冻结历史、69单测及17精确路径通过；61份用户／旧工作树资料、主目录main和三份冻结审计保持。当前ACK5840.7564ms、双SQLite连接恢复116.8744ms、WAL一致备份迁移180.7506ms只记录本次结果，历史首因仍未知；新机制不再依赖预检Worker，但不是SQLite引擎重写或旧失败已获解释。此次局部预检替代已实现、验证并验收；dc5a151的48失败、3a0914b的探针失败、原ACK／WAL／5928ms、所有BLOCKED与MAX3保留。可信安装、每Attempt文件／命令／网络效果约束、完整取消／终态／Lease和Decision同Attempt闭环仍未验收，main未合并，DSH外部连通继续暂缓，集中UI/UX仍在功能闭环之后。原始证据统一在root-cause-20261205的full-canonical-fix/PASS.json、governance-canonical-fix/PASS.json、ci-fcf14cf-result.json及三个完整job日志；保留既有Vitest提示，不称零警告。收尾只回填本Pack与同一条目、本地提交并检查受影响治理，不追加应用测试、推送或第二次CI。

本轮新实现实际CI失败已停止推进：dc5a151c73383c4ddb761d9bced1c2a9c1554b58的[Windows／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47473042112)中PG16 13/13零skip成功，[治理](https://github.com/ziyange/SuperAssistant/actions/runs/47473042047)成功且14路径、34段冻结历史及69单测通过，三个检出SHA均核对；Windows unit为4失败文件／202通过、48失败／1771通过／原9延期（1828）。失败集中在真实异步Git基线返回null及Goal／授权前置拒绝，七个生产者模式均在确认阶段拒绝，不能把此新回归混作旧单例ACK首因；SQLite目标28项仍通过，文件1619ms不作单项duration。unit严格摘要、必需凭据集成汇总及contract未运行，先前build／包／原生／Electron／lint／typecheck成功不覆盖失败。本地相同Node22.19非系统盘原生API对照全部正常，未复现CI差异。[Node维护者说明](https://github.com/nodejs/node/issues/37737)确认fs.promises.realpath使用native语义，与旧同步／回调版在Windows逻辑盘映射上可能不同；当前仅作为待证假设，不据文献猜改生产守卫。原Pack精确范围扩至27，加入build后的同环境原生只读夹具校验，以及原失败Git用例仅在拒绝时输出规范路径等价布尔值；不记录原始路径、payload或密钥，不改变原断言／时限／权限。下一次仅为定位该共同拒绝点；若原生夹具不通过则提前停止CI，不重复运行48项刷绿，仍不合并main。

2026-12-05用户明确放开本轮预算，随后授权“如果还是解决不了就直接重新做不要以前版本了”。原失败、BLOCKED与MAX3不重置，不新开Task规避。正常用户、无外层Job四文件100项基线全过，原ACK8391ms；8ab41f480ca686e830cd4f48ab5f1e05a557bc00的实际Windows／PG16／治理CI均success且检出SHA核对，unit1813通过加原9延期（1822）、contract50/50、Electron20/20、治理69通过；原ACK及5928ms仍未复现，成功不证明首因。因原日志缺失阶段，按授权转入故障预检机制重做，原始新证据统一在.superpowers/root-cause-20261205，旧证据不覆盖。

本轮替代实现删除临时预检Worker机制，保留公开API、身份／授权与回执／恢复业务逻辑，改为宿主异步FileHandle及异步Git。指纹128MiB／256KiB、规范路径与完整元数据、关闭后发布、每类双容量及5000／4000／6000ms保持；I/O未完成或关闭不明不释放槽，晚到结果无效。旧Worker特有构造／消息／exit测试迁移为等效I/O拒绝与资源测试，真实进程恢复业务段及LocalGoalDraft审批逻辑逐字核对不变。两个新契约有效RED后12项GREEN，随后固定源码八文件160/160零skip；独立只读审查0 Critical／1 Important／0 Minor发现execFile错误回调可早于进程close，Node实际内置源码支持该边界。永久反例实测第三个未关闭对象被放行（3而非2），修正为回调与正常close均确认后才发布／释放；原永久反例及基础组17/17、独立源码探针3→2完成有效RED／GREEN，未追加审查。实际Node权限对照核实旧规范路径读取仍需Worker权限，新实现允许文件读取即可成功，未授权文件仍拒绝，不增加Worker许可；首次探针的非规范输入拒绝保留。新夹具hoisted初始化、Python3.9写入准备与新计时器提前捕获引出的两项假时钟失败分别保留；后者恢复原可替换计时器边界后，精确两项通过，未增加时限。同一固定应用输入的完整本地门禁已通过：生产build、目录200ms预算（1万任务全部可达且数据库不变，目录p95=93.5070ms、详情p95=1.6027ms）、lint／全部typecheck、206文件unit1819通过加原9延期（共1828）及严格摘要、contract50/50零skip、Codex15源16测试与DSH9源12测试非零全覆盖、真实Electron20/20、浏览器13/13、444文件临时包完整性／启动／篡改拒绝／清理、合成WinCred及自有进程树／阻塞I/O有界终止。必需合成凭据同一Attempt及只读Lease观察两项均恰好一次通过，应用输入SHA不变；原始结果在full-replacement/PASS.json，不把本地绿延伸为实际CI、原历史首因或main可合并，顺序治理和新代码CI仍待完成。

2026-12-04用户要求“修复”后，按原Pack22路径／第3轮MAX3内停止后有界例外，已关闭诊断夹具默认Owner假设错误：完整CI令牌证据显示默认TokenOwner为Administrators组，而原夹具要求目录Owner等于具体用户SID。Windows新目录改用CreateDirectoryW与显式SECURITY_ATTRIBUTES，在原子独占创建时指定当前用户Owner及原三主体FullControl私有DACL；不认领既有对象、不修改TokenOwner或启用权限，原Owner／DACL脚本、产品源码、49项旧断言和时限保持，规范路径及dev／ino安全清理保持。四项新增回归覆盖普通／中文路径的显式Owner和私有DACL，以及已有文件／目录拒绝采用且身份／内容／SDDL不变；唯一RED为2项预期失败加2项控制通过（旧49项仅筛选未运行），唯一GREEN为53/53零skip。一次只读安全审查0 Critical／0 Important／0 Minor，受影响lint／类型和静态编译通过。唯一完整本地应用门禁通过：生产build、目录200ms预算、lint／typecheck、unit205文件1818项中1809通过加原9项精确延期、contract50/50零skip、Codex15源16测试及DSH9源12测试非零扫描、真实Electron20/20、浏览器13/13、444文件打包启动／篡改拒绝／清理、测试命名空间WinCred和自有进程树／阻塞I/O有界终止检查；应用输入SHA保持。顺序治理225包、99REQ、5份Schema、34段冻结历史、69单测及精确22路径通过。实现161bb04e0c64f33bf923b34388fc55d28844e614已推送候选，唯一[实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47296315347)及[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47296315379)均completed／success，Windows、PG16、治理三个job的检出日志均核对该完整SHA；Windows诊断53/53实际执行，unit1809通过加原9延期、contract50/50零skip、必需真实合成凭据汇总、Electron20/20、444文件打包和原生检查成功；PG16 13/13零skip，治理69单测通过。保留既有Vitest提示，不称零警告；PG16兼容不代替PG17目标，unsigned打包／Job对象不代替可信安装或效果约束。此次已实现、验证并验收窄范围Owner夹具修复；原ACK首因仍未知，TASK-871／872／880及本Pack旧失败／阻断和全部MAX3不变，未合并main，DSH等外部连通继续暂缓。原始红绿、静态准备、审查、full/PASS.json、governance/result.json及实际CI日志／ci-result.json统一在忽略目录fixture-owner-fix。收尾只在本地提交两份事实记录，不追加应用测试或第二次CI；61份用户／旧工作树资料和三份冻结审计继续保全。

2026-12-04用户批准一次采集器有界修正及一次CI采证，保持22路径、原第3轮／全部MAX3与旧失败／BLOCKED。仅临时修正诊断文件内采集器：固定结构按4字节读取，变长SID／Groups用65536字节实缓冲，不再零长度探测且只接受122；七字段分别保留成功值与失败信息类／错误码／容量／返回长度，两个进程独立查询。Nullable字段不把未知当false／0，查询仍仅PROCESS_QUERY_LIMITED_INFORMATION／TOKEN_QUERY，所有新增Native句柄／缓冲均finally／using释放，无权限启用或Owner／令牌／ACL写入；原Owner／DACL脚本、5000ms及49项测试正文逐字保持。仅作PowerShell文本解析、C#编译不加载、TypeScript／lint准备，单条输出保守上界3690字符低于4096，本地令牌查询／测试／完整门禁均零。唯一采证提交a0010b3cc0f6bb23f7215dc00e7bc5ad30b8657f在[实际CI](https://github.com/ziyange/SuperAssistant/actions/runs/47287183845)检出日志核对一致，两次日志呈现同一Node PID7628／PowerShell PID6720与相同JSON，去重1组。两份Native快照均COMPLETE、错误数组为空，compileError／nodeError／powerShellError均0；本次24未再出现。Node与PowerShell的User SID均为S-1-5-21-3699051342-101845505-2735656583-500，TokenOwner均为S-1-5-32-544；TokenType=1(Primary)，ElevationType=1(Default)，elevated=true，Integrity SID=S-1-16-12288(High)，管理员组属性15=0xF，包含Enabled／Owner而非DenyOnly。有效身份模拟级别None，目录DACL仍继承；目录Owner=S-1-5-32-544，与两TokenOwner一致、不同于User SID。Windows TOKEN_OWNER文档明确默认对象Owner可来自令牌内用户或组SID，因此本次上下文解释了夹具默认创建后要求Owner等于具体用户SID的前提不成立；不能把ElevationType Default误解成未提升，其含义是没有链接令牌，提升标记true为独立实测。原Owner／DACL守卫继续正确拒绝，未用TokenOwner替代安全判定，未修产品或夹具Owner。伴随CI仍为204文件通过／1文件失败、1756项通过／58未运行（原9延期加49前置阻断），严格摘要及contract未执行；数据完整不等于整体门禁或修复验收。旧24具体失败信息类未记录，当前成功不补造其历史字段；逐字段失败留存已实现并静态核对，本次没有新增故障注入或本地API采样。采证后按4f3a09bd88766204ecde44ea789850273ed695f0逐字节恢复测试文件，apps／packages／services与采证前一致，恢复后零测试／零CI；原始Windows日志、完整JSON、静态准备、输出边界与SHA恢复证据统一在owner-context-probe-v2。原ACK根因未知、旧失败／BLOCKED及所有MAX3保持，main未合并；本次采证额度已耗尽，恢复及事实回填仅本地提交，不触发第二次CI。[微软TokenOwner规则](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-token_owner)、[提升类型定义](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ne-winnt-token_elevation_type)。

2026-12-04用户批准一次有界Owner／用户SID及令牌上下文采证，保持22路径、旧失败／BLOCKED和全部MAX3，不重置原第3轮。仅临时在原beforeAll读取目录及当前Node／自有PowerShell进程元数据，原Owner／私有DACL脚本、5000ms与49项测试正文均保持；PROCESS_QUERY_LIMITED_INFORMATION／TOKEN_QUERY，无权限启用、Owner／令牌／ACL修改，不输出账户名、路径、完整权限列表或凭据。本地.ps1执行被AuthorizationManager拒绝，未执行；未改策略或再次执行该文件，仅解析脚本文本、直接编译C#库且未加载，再作类型／lint静态准备，本地令牌查询／测试／完整门禁均零。唯一采证提交bb5b7edf120bfea9f6d88c459ab668cc4f5a7746复用现有CI自动流程，实际检出SHA一致；[采证CI](https://github.com/ziyange/SuperAssistant/actions/runs/47281832005)仍因原Fixture owner mismatch失败。完整JSON单条不足4096字符，两次日志呈现同一Node PID7136／PowerShell PID7724及相同内容，去重仅1组：目录Owner=S-1-5-32-544（内置Administrators组），有效检查用户=S-1-5-21-3699051342-101845505-2735656583-500，模拟级别None、directoryRulesProtected=false。Owner与有效用户SID确实不同，直接导致原守卫拒绝；这是本次复现的实测差异，旧运行未记录的SID不反填。Native快照在NODE_TOKEN阶段返回24，nodeToken及powerShellToken均空；具体失败信息类和ReturnLength未记录，当前实现又在全部子查询成功后才返回快照，且Node查询失败后未尝试PowerShell快照。因此TokenOwner、提升类型／状态、完整性及管理员组属性均未取得，不能把目录Owner推断成已实测TokenOwner、把None推成未提升，或宣称全部令牌原因已查清；采集器这项观测缺陷及错误原样保留，未修正或再跑。伴随unit为204文件通过／1文件失败、1756通过／58未运行（原9延期加49前置阻断），严格摘要及contract未执行；其余job结果不作验收。采证后已核对临时文件没有外来改动，并按c6db8e62b4ccc65934ecc4e7033e849b5dc228cb逐字节恢复该测试文件，整个apps／packages／services差异为空，原守卫及全部原用例恢复；恢复后零测试／零CI。原日志、静态准备阻断与结果、单次启动标记、采证JSON、原始Windows job日志和SHA恢复证据统一在owner-context-probe。原ACK根因未知、旧失败／BLOCKED及所有MAX3保持，main未合并；本次只取得部分证据，采证额度已耗尽，不作权限调整、猜改、刷绿或新Task／第4轮。

2026-12-04用户明确批准停止后22路径有界夹具修复，原第3轮及所有MAX3保持。只改诊断测试内的父目录创建／生命周期：规范系统TEMP下mkdtemp原子独占创建，记录目录身份和规范父路径；初始化失败只清理由自身确认的目录，分配失败清理无副作用，身份变化或非目录保留现场。Windows原Owner及私有DACL脚本、原43项测试正文逐字保持，产品源码未改。6个新反例唯一RED为3预期失败／3控制通过，43项仅筛选未运行；集中修复后唯一GREEN49/49零skip，受影响lint及类型检查通过。唯一完整本地门禁通过：unit205文件1814项中1805通过加原9项精确延期、contract50/50零skip、Electron20/20、浏览器13/13、生产build／目录性能／全局静态检查、Codex15源16测试及DSH9源12测试、444文件打包和原生凭据／进程树／阻塞I/O检查；顺序治理225包、99REQ、5份Schema、34段冻结历史、69单测及精确22路径全部通过。实际候选570991152bbc06915103471416f29ef33aceceb3在三个job的检出日志核对一致，治理success及PG16 13/13零skip；Windows unit仍失败并按约定停止。失败已推进到新目录私有DACL前置的Fixture owner mismatch，Owner SID与WindowsIdentity当前用户SID不等，实际SID和令牌默认Owner未记录，不能把具体Owner或宿主配置猜成已证实原因。49项诊断测试在beforeAll被阻断，CI为204文件通过／1文件失败、1756项通过／58未运行（原9延期加49前置阻断），unit严格摘要、凭据集成汇总及contract未执行；远端build、444文件打包、原生检查、Electron20/20、lint／typecheck通过，不能代替全绿。此次消除了旧父目录ENOENT且未再报次级清理异常，但未完成CI验收；未放宽Owner／DACL、增加允许SID或自动更改Owner，失败后无源码修正／测试或CI重跑。原ACK首因未知、TASK-871／872／880及本Pack旧失败／阻断／MAX3保持，main未合并，DSH等外部连通继续暂缓。证据统一在fixture-parent-repair的red／green、full/PASS.json、governance/result.json、ci-result.json及原始Windows job日志；[实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47277805256)、[实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47277805205)。本次例外已耗尽，事实回填仅本地提交，避免再触发完整CI。

2026-12-04用户明确批准第3轮及精确清单20→22后，补齐生产包遗漏的protected-start-diagnostics.js，新增通用静态相对ESM依赖闭包回归。唯一RED确实检出5处必需导入缺少同一模块；报告读取器误从JSON寻找被省略的差异数组，已核对同次原日志修正读取，未重跑RED。单项清单修复后唯一GREEN通过，最终只读审查0/0/0，Worker保持宿主默认execArgv继承。唯一完整应用门禁全部通过：生产build／目录性能／lint／typecheck、unit205文件1808项中1799通过加原9项精确延期、contract50/50零skip、Codex15源16测试及DSH9源12测试覆盖、真实Electron20/20、浏览器13/13；临时生产包444文件精确核对及正常启动／篡改拒绝／清理通过，原生合成凭据、自有进程树及阻塞I/O有界终止压力检查通过，应用源码SHA保持。控制器准备阶段一次PowerShell命令引号错误未执行Python，改用UTF-8文件准备后才独占启动完整门禁，未重跑应用测试。完整顺序治理随后通过：225份Task Pack、99REQ、5份Schema、34段冻结历史及69项治理单测，精确22路径。实现提交3c1a77d417281d41db25f8aceb555f6595659611已推送候选，两条实际CI检出SHA与之相同；治理success、PG16 13/13零skip，Windows应用在unit失败并停止：诊断测试:84依赖被Git忽略的本地.superpowers/task881-evidence，:99非递归mkdir在干净检出中因父目录不存在报ENOENT，43项用例尚未执行，:129清理lstat再报次级ENOENT。CI为204文件通过／1文件失败、1756项通过／52项未运行（原9延期加43前置阻断），unit严格摘要、凭据集成汇总及contract因exit1未执行，不能报额外skip绿；远端build、444文件打包烟测、原生检查、Electron20/20、lint／typecheck及进程恢复19项／runtime-package3项已通过。直接日志和源码共同定位为测试夹具对未跟踪父目录的隐式依赖，与原ACK未复现分开；未猜改产品、mkdir或清理逻辑，未重跑／新开Task或第4轮。第3轮MAX3已达、整体仍BLOCKED，main未合并；[实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47271300974)、[实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47271300959)，原始Windows job日志及严格结果在task881-round3/ci-windows-job.json、ci-result.json。此后只作本地两份事实记录回填，不触发额外CI。本次证明打包遗漏已修复，不证明原ACK首因或清除TASK-871／872／880阻断。所有旧失败及MAX3保留，第3轮不追加完整门禁，DSH等外部连通继续暂缓。证据集中在同一忽略目录task881-round3的red／green原报告、review.json、full/PASS.json及逐项原日志。

2026-12-04用户要求根据经验修复后，原Pack第2轮在原20路径内集中修正预检结果边界：指纹关闭描述符后才发布唯一结果，关闭失败不能先发成功；指纹／基线父线程拒绝多份结果，仍需有效结果及正常exit0，槽位仅在exit释放。新9项首次RED为6个预期行为失败／3个控制通过，初版GREEN9/9；3项既有超时／基线／Goal回归、类型及受影响lint通过，初审0/0/0。首个RED报告读取器误认筛选状态和rejects错误类型，已从同次原报告核实，未重跑RED；10项旧用例仅筛选未运行，不报完整套件。初版曾显式清空execArgv；自查用仅内建模块的实际Node22.23.2权限对照观察到默认Worker保留权限模型、空execArgv不保留，已作安全撤回，恢复宿主默认继承，同步两项新策略断言并仅重编译主进程以移除风险；没有追加应用测试或复用初审为最终源码背书。唯一完整应用门禁记录为build／目录性能／lint／typecheck通过、unit1798通过加原9跳过（总1807）、contract50/50、Codex15源16测试及DSH9源12测试全覆盖、Electron20/20、浏览器13/13；在package-smoke的正常启动断言失败（code1、ready=false、integrity=false、输出仅空行、0.793秒）即停止。原打包现场、初版产物与回滚后源码区分保留，之后独立Native检查、完整治理与CI未运行，不能把初版门禁通过项沿用为撤回后最终版全绿。静态现场找到具体打包缺项：主进程经local-goal-draft等模块强制导入protected-start-diagnostics.js，但438项运行时清单未含该文件，烟测已先核对ASAR精确等于清单、解包仅三项Native；bootstrap又统一捕获导入失败并exit1。故已准备原TASK-881第3轮精确新增runtime-manifest.json及runtime-package.test.ts（20→22）的依赖闭包回归／单项清单修复／一次完整最终验证提案，尚未授权、改动或执行；未导入旧夹具修复，不改旧失败、断言、时限、外键或skip。旧ACK根因仍未知，TASK-871／872／880原第3轮MAX3、本Pack历史及当前阻断保留，main未合并。证据集中在同一忽略目录preflight-boundary-fix的red／green／regression原报告、权限对照、full/STOPPED.json与round3-proposal.json；受限系统事件查询不可用，不据此排除系统因素。

2026-12-04用户指出短轮只读排查未推进根因，在完整连续方案后要求继续；同一Pack将该分支诊断限额有界修订为60分钟／12批，普通准备问题自行修正、首个产品失败即停止重复采集并分析，原任务失败／阻断／轮次和MAX3不重置。实际到12批先触顶，累计1278.6977秒（21分19秒）、12次独占启动、708/708且零筛选／零skip；原ACK十二次8243.9432–12515.2590ms均通过，未复现并停止，不能称修复。第3批有一个生产者诊断未启用，测试仍59/59；根身份及当前私有DACL只读复查通过，但首次禁用原因未保留，不能猜定2秒检查超时，不计为完整采证，也未重跑；其余11批完整。实录936文件／8995条、83个生产者上下文、1195次Worker结果及正常退出、721次Git校验、59份回执、354次非空／4次空Buffer读取，缺失上下文不补造。自第3批起209次只读主机采样记录CPU峰值100%、内存占用峰值90%；既有成功路径和负载峰值均不证明或排除原故障首因。为预算清理而增加的诊断父进程生命周期Job保留为历史上下文差异，不冒充产品安全／取消／Lease释放证明；每批Job最终活跃进程0，原夹具清理断言通过。控制器常量兼容、采证覆盖分类和收尾字段读取错误在原预算内自行修正并保留，未重复任何已启动批次或改应用断言／时限。553项快照文件、608份构建产物和Node文件SHA保持；源码未改，不猜补丁，不因通过启动完整应用门禁或CI，原失败／BLOCKED／MAX3、DSH等延期和main条件保持。证据集中在本忽略目录continuous-ack-20261204的summary.json、各批原始报告／有界日志、独占记次、host-metrics.jsonl及controller-errors.jsonl；本连续采集额度已耗尽。

2026-12-04同机Node预检对照已按另行批准的续行执行一次并停止：实际CI的c677b443在Node22.19.0下ACK为3716ms通过，12个关键源码blob与本地22.23.2失败检查点一致，但该CI另有WAL失败，版本差异本身不是根因证明。首次准备经PowerShell标准输入传入Python时被非UTF-8编码拒绝、两个对照均未启动，原STOPPED和同批生成的未执行驱动保留；用户随后明确“运行 批准 确认”，仅允许改为UTF-8文件方式及原两个进程各一次。静态核对后，两版本按固定顺序各完成17/17预检阶段（11次fingerprint／6次baseline），链内分别4745.5495ms／5772.9623ms；单次fingerprint最大182.49ms／211.06ms，baseline最大576.06ms／1048.00ms，未触发原4000／5000／6000ms。各7条既有experimental-loader警告保留，不称无警告；553项应用／冻结文件、608份构建产物、两运行时及同一合成仓库内容均未变。原ACK、Native／Vault、完整门禁和CI均未运行，不切换全局Node；固定顺序单次通过仅为未复现，不能认定或排除间歇性版本问题，也不是ACK修复。证据见忽略目录ack-runtime-comparison-proposal/authorized-continuation-1的result.json、各版本jsonl／stderr及独占记次。对照授权已耗尽，按约定停止，不换序或原样重跑；仅回填同一问题，原失败、BLOCKED、轮次／MAX3保持，main未合并。

本轮首次治理保留失败：Task Pack的Interfaces段使用类型泛型尖括号，被现有占位符正则匹配；本地预检查退出1后，编排未拦住后续本地提交，ddca12b代码检查点及首次顺序治理均未推送。治理在pack-TASK-881退出1后停止，后续各项未运行，不报完整治理通过。仅将相同返回契约改为明确中文，未改校验器、应用／测试或任何时限；双Pack预检查与严格空白复查通过，原始失败在governance-replacement。修正文档的新提交须重新顺序治理；完整应用输入不变，因此不重跑已通过的应用门禁，原错误及编排失误不删除。

- 任务：TASK-881
- 日期：2026-12-03
- 类型：问题
- 结论：BLOCKED
- 说明：正式Codex重连把同一上游认证后的COMPLETED／FAILED直接写为原Attempt终态，不能由路径／哈希／账户自证独立结果。第1轮在原模块收敛为只读原Attempt观察，保持UNKNOWN／RECONCILING和原Lease；这不是完整终态／取消交付，不清除旧阻断。
- 验证状态：BLOCKED
- 验证：有效FK及原触发器开启时，四种原状态／上游结果反例均复现错误终态；正式旧构建两项也在实际thread/read后错误写为SUCCEEDED／FAILED。新夹具最初因历史Agent未置可用，被EXECUTION_SNAPSHOT_STALE正确拒绝；只补齐本任务合成历史可用状态，原输出保留，旧夹具／生产守卫不变。一次独立审查发现1 Important批量等待导致早先观察过期及1 Minor锁定结果未断言；双回执三项有效RED后，在唯一集中修正中增加最终同步事务复核及空结果断言。首次修正的最终锁定异常未被归一为拒绝，30通过／1失败保留；按原失败关闭契约补回catch后，自身31/31零skip及严格汇总通过。正式Electron修正后两项均通过（每项重复检查及重启，真实preload／IPC／自有假App Server，回执／Grant／Lease／Outbox等八表不变，无start／resume）。主进程编译、桌面typecheck和受影响lint通过。
- 证据：[精确范围](tasks/TASK-881.md)、[原恢复入口](../../apps/desktop/src/main/codex-attempt-recovery.ts)、[观察反例](../../apps/desktop/tests/main/codex-attempt-recovery.test.ts)、[正式桌面入口](../../apps/desktop/tests/real-desktop/codex-recovery-observation.spec.ts)。原始输出在本机忽略目录.superpowers/task881-evidence，red.json及native-red.log保留真实失败，不能作通过证据。
- 遗留：扩大回归误用受限上下文导致10项原生失败，保留现场与输出；正常上下文55项54通过／1旧protected-process-recovery ack失败，生产者就绪前报FIXTURE_OUTCOME_UNKNOWN。只读现场无开始回执、原Attempt UNKNOWN、Outbox RECONCILING、Lease ACTIVE且integrity ok；精确TestAddon合成键已不存在，仓库自有假进程无残留。该类ack已有TASK-871第3轮耗尽记录，根因未证明，不借本项修旧夹具或重跑刷绿；完整应用门禁／本提交实际CI未运行，尚未验收。TASK-880的WAL未知／BLOCKED／第3轮MAX3及TASK-871／872原失败、状态和上限保持；可信安装、完整效果边界、独立终态／Lease释放及正式用户闭环仍未由本项证明。真实Codex／Electron沙箱延期，DSH外部连通暂缓，main未合并。仅保全独立checkpoint，必要治理成功也不能替代缺失的应用门禁。

本窄范围检查点934b2a3a8d9571a557d6b714b3ff178359e44588已在主项目.git的独立codex/phase-007-recovery-observation分支提交，未推送；原候选91ac47b及main 8b9f710不动。干净既有验证副本顺序治理通过437文档、225份Pack、99REQ、五Schema、8路径／第1轮、34段冻结历史、Python69/69（92.032秒）及空白检查。61份资料和空暂存区保全，完整应用门禁及实际CI仍未运行，整体BLOCKED不变。

用户随后明确批准原TASK-871 ack的一次停止后诊断例外，只临时记录两文件阶段／耗时及I/O类型／字节数。该单项通过，另8项仅因筛选未运行；未复现原失败，不能当作修复或放行完整套件。30条无内容元数据未截断、6次非空Native读取均为Buffer，仅为成功路径事实，不证明旧失败由Buffer、loader或调度造成。两源码及三构建产物按原SHA恢复，544应用输入与934b2a3一致，临时路径已撤出普通允许清单，例外已耗尽。原54/55失败及TASK-871／872、TASK-880状态与MAX3保留；日志及恢复校验见本忽略目录ack-diagnostic，不追加正常轮次、不运行CI、不合并main。

用户另行批准一次原三文件组合上下文诊断，临时仅增加owned-execution-wrapper.mjs及上述两源码的阶段／I/O元数据记录。正常用户、单worker执行一次当前58项，58/58零skip，ack为10605.712ms；未复现原失败。实际顺序为通用恢复31项→受保护进程9项→发现18项，与原失败顺序不同，不能推断顺序／预热或Buffer／loader是根因，不调整顺序再次运行。12份日志175条（每份至多32条，未达256条上限），五份包装进程均进入App Server导入、30次非空Native读取均为Buffer，无失败／空读取或控制器失败记录，只有成功路径证据；原失败具体阶段及根因仍未知。准备时目录创建参数错误发生在Vitest和一次性标记之前，修正后只执行一次组合。三源码及三构建产物按原SHA恢复，544应用输入和61份资料保全；证据见忽略目录ack-context-diagnostic。组合例外已耗尽、三临时路径撤出，普通8路径／第1轮BLOCKED及TASK-871／872／880原失败和第3轮MAX3不变；未运行完整门禁或CI，未合并main，不能以本次全绿清除原阻断。

随后仅用已有现场重建提交镜像并校验WAL：当前原失败62帧／13次提交包含UNKNOWN／RECONCILING隔离，旧TASK-871保留现场56帧／12次提交仍为DISPATCH_PENDING／DISPATCHING，均无开始回执且Lease ACTIVE；WAL头及全部帧、镜像integrity／FK有效，原DB／WAL／SHM读取前后SHA不变。旧ack自身45465.4783ms就绪超时，134.98秒为两文件整次时长，原记录保留；当前是producer错误退出，不能据共同症状认定同一根因。Git／Worker／派发各层归一化原异常，原失败缺少阶段、退出原因和超时分类。用户据精确提案另行批准六文件一次采证，正常用户／单worker原58项为58/58零skip（95.86秒，ack11272.8053ms），顺序受保护9→通用31→发现18。104份日志764条、每份至多33条且未截断；101次Worker创建／消息／退出、61次有效Git返回、30次非空及2次空Native Buffer读取均成功，无失败／拒绝／超时／空指针或非零Worker退出事件。未复现，根因仍未知，不把通过当修复；按用户停止条件结束，不追加诊断或产品修复。六源码、12项构建产物及544应用输入按原SHA恢复，61份资料、冻结审计保全；例外耗尽，六临时路径撤回，普通8路径／第1轮BLOCKED及TASK-871／872／880原失败和第3轮MAX3保持。原始只读与采证证据分别见忽略目录ack-existing-forensics和ack-worker-diagnostic；完整门禁／CI未运行，main未合并。


用户批准原Pack内17路径有界重规划后，默认关闭的共用去敏／私有根／独占／容量／描述符身份诊断及六调用点已实现，原Git4000ms、fingerprint5000ms、baseline6000ms和Worker数据保持；未接真实Codex／凭据或引入旧Buffer／loader修复。新夹具先因Set-Acl模块自动加载失败、随后因不必要Owner重设权限被拒而各37项未执行，输出均保留；只核对既有Owner并设置自有新目录DACL后得到11通过／26失败／零skip，其中25项证明诊断缺失、1项为首次大模块导入与全局假时钟冲突，已只在两项watchdog用例启用假时钟，原5000ms测试门限不变。Owner与DACL需要不同访问权，见[Win32定义](https://learn.microsoft.com/en-us/windows/win32/secauthz/security-information)；未提权或修改系统／用户既有目录权限。一次审查0 Critical／1 Important／0 Minor发现FD复用清理可能关闭替代业务资源，集中修正为身份仍匹配才关闭，不追加审查。静态编译、桌面typecheck、受影响lint及mjs语法通过。唯一目标42项为41通过／1失败／零skip（19.87秒），含中文私有根、真实Node Worker继承、去敏／边界／原时限和两项FD复用断言通过；失败为Windows renameSync前置EPERM，目录未替换，身份变更拒写分支尚未验证，不推断OS底层拒绝机制、不算目标验收。按明确停止条件冻结当前代码，不再修后重跑；仅准备新增测试文件的确定性lstat身份注入提案，尚未应用或获续跑许可。原始结果及提案在同一忽略目录persistent-diagnostics。整体BLOCKED，ack原始根因仍未知，原失败及TASK-871／872／880第3轮MAX3、本Pack第1轮MAX3保持；未运行原58项／完整门禁／CI，未推送或合并main，只保全可审查代码检查点。


用户在精确单文件提案后明确“批准 继续”，允许停止后一次新增夹具修正及同42项再验证。仅在新测试的OS元数据边界注入根目录inode变化，保留拒写／原日志一条不变，并增加旧记录器停用、拒绝新记录器和不新增日志检查；不依赖Windows真实rename，未放宽原断言、时限或skip。静态typecheck及该文件lint通过；唯一获批续验证为42/42、零skip（11.81秒），全部测试名与原42项相同，七份生产／原夹具输入SHA不变。原41/42及前置EPERM、准备／RED失败原样保留；确定性身份注入不是实际OS替换竞态或原ack复现。输出的一条rejects等待提示也存在于先前失败运行：本地Vitest 3.2.4的recordAsyncExpect仅在包装then置显式等待标记，finally返回原生Promise未置标记，而测试实际await checked、runner也等待登记断言；原因已只读定位，未扩当前单文件修正内容或追加测试，保留提示及workspace弃用提示，不称零警告质量通过。结果及库源码hash在同一忽略目录root-identity-repair-result.json和root-identity-repair-warning-analysis.json。例外已耗尽；仅完成诊断夹具的定向验证，完整门禁／CI仍未运行、原ack根因仍未知，原失败／BLOCKED／MAX3保留，未合并main。


用户明确授权一次停止后受控采证，不改源码、正常用户只运行原ack一项；实际1项通过（12749.8721ms）、其余8项仅因筛选未运行，整次13.65秒，不称完整套件或修复。此前只读重建的执行身份摘要与原Attempt不可变context_digest完全相同，原Grant／Lease在夹具固定时钟下未过期；两者不排除瞬时故障。此次12份日志137条、每份最多33条／4138字节，六个预期组件均存在且未达容量上限；6个baseline及11个fingerprint Worker均返回有效结果并正常退出，11次Git校验成功，6次非空Native读取均为Buffer，无失败／拒绝／超时／非零退出事件。包装进程进入App Server导入，派发到原回执记录；随后按原测试强制终止，因此未完成的第7次read及无import_end不作为失败或完整退出证明。未复现原失败，根因仍未知，按授权立即停止，不追加运行或推测修复。主进程编译与现有507项构建产物字节一致，546项应用输入、61份资料及冻结审计保全；workspace弃用提示原样保留，不称零警告。证据在同一忽略目录controlled-ack-once（started.json、run.log、unit.json、analysis.json）及ack-existing-forensics；本次例外已耗尽，原失败、BLOCKED、本Pack第1轮MAX3和TASK-871／872／880第3轮MAX3保持。未运行原58项、完整门禁或CI，未推送或合并main。


本次获批的18路径采证修正尚未进入RED：已应用仅新增进程内事件反例及可注入spawn接缝的RED准备补丁，原exit监听仍保持。桌面typecheck通过；受影响lint报告新增模拟对象的NodeJS.Signals类型断言触发no-undef（第179行），未通过。该工具命令随后读取配置使组合shell最终退出0，不据此把lint报绿；保留原输出与静态失败。按“任一非预期结果即停”冻结当前准备代码，新增RED／GREEN均零次、原ack零次，未调用真实子进程、Git项目、数据库或凭据，原8192字符／45000ms／断言／Buffer／loader不改。只在忽略目录stderr-close-proposal准备移除该多余类型断言的单点补丁，尚未应用或获停止后续行许可；其余新增反例、最小close修正与原一次RED／GREEN预算保持，未重置或消耗普通轮次。此为新增夹具静态错误，不是原ack复现或根因；整体BLOCKED及原失败／MAX3保持，不运行完整门禁或CI，不合并main。


用户随后明确允许单点移除模拟对象signalCode的多余类型断言及剩余验证；静态lint失败记录原样保留，复查与最终桌面typecheck／受影响lint均通过。新增进程内事件反例唯一RED为1失败、9项仅筛选未运行（用例12.7332ms）：完整默认报告明确Expected含BEFORE_EXITAFTER_EXIT而Received只有BEFORE_EXIT，复现exit后close前stderr丢尾。忽略目录采证脚本因JSON失败摘要被Vitest截短而先误分类UNEXPECTED_STOP，该分类及原JSON／日志均保留；仅据同一次默认报告的精确Expected／Received核实并以SHA绑定派生记录，不重跑RED、不改断言或错误报告。唯一最小修正将失败文本取样从exit移到close，同用例唯一GREEN为1通过、9项筛选未运行（4.092ms，整次530ms）。测试仅用EventEmitter注入原本地produce helper，不启动真实执行子进程、Git项目、数据库或凭据；所有原调用者保留默认spawn，原九项、断言、8192字符尾限、45000ms及强制终止／清理路径保持。此次只改一份测试文件，另545项应用输入与507项构建产物SHA未变，61份资料及冻结审计保全。该确定性缺陷已修正并定向验证，但不能证明原失败曾丢尾或解释原ack启动失败；workspace弃用提示保留，不称完整门禁／零警告／main可合并。一次RED／一次GREEN预算已耗尽，不追加原ack、58项、完整门禁或CI，不追加审查；原失败、BLOCKED、本Pack第1轮MAX3及TASK-871／872／880第3轮MAX3保持。证据归同一忽略目录ack-existing-forensics/stderr-close-proposal，原静态失败、误分类及红绿原始输出分别保留。


用户明确批准原Pack精确20路径有界修订后，复用现有受控sink新增authority组件与22个固定检查点，仅在confirmAndQueueOnce及prepareReceipt失败时保留有限分类。原更内层失败先记录，再走原通用异常包装；不记录raw message／stack、路径、payload、账户、密钥或业务ID，不增加IPC／数据库状态。新增八项内存SQLite／合成Vault故障注入覆盖初指纹、基线、复核指纹、载荷、MAC、claim、回执证明及codec，第九项用真实受控sink核对全部新检查点和私有字段丢弃。唯一RED为9失败／218项仅筛选未运行，九项均在原返回、持久记录及外键前置断言后因诊断缺失失败；未引入真实执行子进程或调用凭据。一次集中实现后桌面typecheck、受影响四文件lint及主进程编译通过；唯一针对性只读安全审查Critical／Important／Minor均0，无需集中修正，不重派审查。静态语法树比对确认两方法原19个await表达式顺序、29个返回表达式和24段SQL均保持，该静态比对不替代运行行为证明。唯一GREEN为9通过／零失败，另218项仍仅筛选未运行，不称完整测试通过；与RED为同九项。相对本轮23cd361基线只改四份应用／测试输入，另542项保持，主进程仅两模块的四份js／map产物变化，其余503份产物保持，GREEN后输入未变，自有夹具目录已清理，61份资料及冻结审计保全。workspace弃用提示保留。实际原始结果、输入SHA、编译产物、一次审查及静态分析在忽略目录authority-classification。原ACK运行次数0，根因仍未知，本项只完成失败分类的定向证据；原失败、BLOCKED、本Pack第1轮MAX3及TASK-871／872／880第3轮MAX3不变，本次RED／GREEN／审查预算已耗尽。未运行原58项、完整门禁或CI，未推送或合并main。


用户明确授权一次10项上下文采集后，在原TEMP父目录新建自有私有根，仅设置该新根DACL，使用当前ecdf6d0源码／编译产物及已验证内部分类与stderr留存；正常用户、单worker、不加名称筛选，完整执行当前protected-process-recovery.test.ts一次。结果10/10、零失败／零筛选／零skip，整次53.74秒，ACK用例8002.7827ms；保留清理／claimed前序及已批准stderr回归，没有改顺序、清缓存或声明历史环境／OS缓存等同。79份日志761条，每份至多33条／4137字节，未触及容量；7个生产者、36个基线及65个指纹Worker、61次有效Git返回均与预定覆盖吻合，所有101个Worker带结果正常退出，30次非空Native读取均为Buffer，无失败／拒绝／超时或非零退出事件。7份空日志没有组件／PID头，authority只记录失败，因此不把空文件当成功阶段轨迹或原故障分类已触发的证明。未复现原ACK失败，没有首个失败检查点可分析；根因仍未知，通过不算修复。546项应用输入及507份构建产物SHA未变，自有测试目录已由原清理检查清理，61份资料及冻结审计保全；workspace弃用提示保留。原始日志与严格汇总在同一忽略目录authority-classification/ack-context-capture，独占preparation-started与started标记保留唯一执行。按授权立即停止，采集例外已耗尽，不再原样追加或请求相同采集，不自动修复或复验。原失败、BLOCKED、本Pack第1轮MAX3及TASK-871／872／880第3轮MAX3不变；未运行原58项、完整门禁或CI，未推送或合并main。


## 记录 DEV-882

2026-12-05用户随后明确“预算放开”，允许本轮实际诊断、因果修复及必要本地／实际CI；此前仅准备许可和全部旧失败保留，原Pack记载此次续行，不重置第2轮／MAX3。诊断8ab41f480ca686e830cd4f48ab5f1e05a557bc00的[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47467417565)及[治理](https://github.com/ziyange/SuperAssistant/actions/runs/47467417509)均success，三个job检出SHA已核对；205文件unit1813通过加原9延期（1822）、contract50/50零skip、Electron20/20、治理69通过。目标文件28项全过，文件总1687ms不是单项duration，没有失败阶段输出；旧5928ms仍未复现，不以成功当首因修复，不更改数据库格式、外键、5000ms、断言或skip。日志与ci-8ab41f4-result.json在同一root-cause-20261205证据根；随后TASK-881按用户授权重做预检层并独立验证，以上CI不覆盖新实现，main条件及全部历史阻断／上限保持。

2026-12-05用户明确批准“仅准备留痕，不运行”，本次仅修改原测试、TASK-882及本条记录。已在原双连接恢复用例加入13个固定阶段、相对单调／墙钟、函数退出标志和abort当时的快照；仅本仓库／本候选分支首次CI attempt的失败hook输出一行有界JSON，成功时不输出，至多20条阶段且整行含换行不超过4096字节，容量异常显式标记截断，不含路径、SQL、payload、密钥、账户或原始错误。收尾移除abort监听，诊断异常不替换原错误。桌面typecheck及受影响lint通过；静态语法树去除纯留痕与外层退出标志后，原断言／await／业务调用／清理完全一致，其他用例字节不变，原5000ms及所有生产逻辑保持。原测试SHA256 3fba76e177581a548d0ea3392861e55709130c796be001cb7ed8ccdcab16df83已核对，准备后为07c0cc256a645bcf45584d8d646d098273952f921d1abd76313b3dc3abc31c8e；草案及静态比对保存在同一忽略证据根failure-only-preparation。运行器静态分析确认外层超时不保证内层函数停止，原日志无法据此定位超时发生在业务函数、异步等待或收尾；本次未运行hook、测试、完整门禁或CI，不声称采证行为已验证、原5928ms或ACK／WAL根因已证实。只本地提交、不推送，未来仅搭载另行获准的正常验证；第2轮BLOCKED／MAX3及全部旧失败／上限保持，不自动第3轮，不合并main。下文已耗尽的即时计时例外及“不授权继续编辑”仍保留历史事实，本次新许可仅覆盖上述三路径准备，不增加执行预算。

本次静态收尾补充：两份文档链接、Task Pack结构及严格空白通过；整仓check_delivery_records.py因8份原用户未跟踪文件不在TASK-882范围内退出1，原失败保留，不移动／暂存这些文件，不放宽范围或称完整门禁通过。独立调用原validate_materials确认中文记录与冻结材料无问题，受跟踪差异精确三路径；另545项应用输入和61份保全资料不变。本地提交仅包含准备及原问题记录，失败hook运行行为仍未验证，测试／完整门禁／推送／CI均0。

- 任务：TASK-882
- 日期：2026-12-04
- 类型：问题
- 结论：BLOCKED
- 说明：独立复核发现createVersionProbe在launch成功后遇到缺失stdout直接拒绝，绕过原终止回调和监听／清理期限。四项进程内反例均有效RED，调用次数实测为0；已改为先建立原监听与计时再复用原abort。缺流时等齐close及终止回调，任意完成顺序只终止一次；回调失败或原10000ms界限到达只拒绝，不声称进程已终止。正常5000ms、4096字节输出边界、成功版本格式、原测试及产品权限保持。正式main始终配置pipe，尚无缺流自然发生证据；本项不是原ACK、WAL或未可信EXE发现执行的根因修复。
- 验证状态：BLOCKED
- 验证：新增四项唯一RED均为terminate零次，旧18项仅筛选未运行；最小修复后同文件唯一GREEN22/22零skip，含原有真实自有进程树回归。受影响lint及桌面typecheck通过；一次针对性只读审查0 Critical／0 Important／0 Minor，未独立重跑测试。唯一完整本地应用门禁全部通过：生产build、目录200ms预算、lint／typecheck、205文件unit1813通过加原9延期（共1822）、contract50/50零skip、Codex15源16测试及DSH9源12测试非零扫描、Electron20/20、浏览器13/13、444文件打包启动／篡改拒绝／清理、合成WinCred、自有进程树及阻塞I/O有界终止；应用输入SHA不变。官方Electron下载等待后自行完成，打包阶段455.817秒，无重启下载／测试。WAL本次总234ms、备份升级185ms，未复现原5024ms，不认定已修复。第1轮治理在438文档、226 Pack、99REQ、5份Schema、五路径范围及推送六路径范围、34段冻结历史、69测试通过后，最后空白检查退出2并停止；代码检查点20f09f4当时未推送。根因为记录生成器以显式字节追加12处CRLF到原LF文档，主仓库core.whitespace=cr-at-eol接受末回车，干净副本默认规则拒绝；实测没有CRCRLF。第2轮在原5路径／MAX3内仅规范新增记录段为LF并同步事实，原文档此前字节、应用输入及Git规则保持；严格空白及完整顺序治理通过（438文档、226 Pack、99REQ、5份Schema、5路径、34段历史、69/69测试）。首次实际候选319f412a6de82682be4d14e8e755d1a209bfd1e3已推送并在三个job检出日志核对完整SHA；治理success、PG16 13/13零skip，Windows在unit失败并停止。未修改的reserved-payload-service.test.ts:415双连接重开恢复用例5928ms超过原5000ms；总1822项为1812通过／1失败／9原延期，205文件为204通过／1失败，版本探针22/22通过。unit严格摘要、必需凭据集成汇总及远端contract因exit1未执行，不能按完整CI绿报告；先前远端build／444文件打包／原生检查／Electron20/20／lint／typecheck通过只属局部证据。日志仅有总时长，没有初始化／恢复／清理分段；本地同一用例125.5751ms通过不能证明修复，具体慢点未知，不猜为锁、磁盘、反病毒或本次探针所致，亦不等同TASK-880旧WAL失败。失败后仅只读核对源码和Vitest原5000ms总时长判定，未改断言、数据库或测试文件；不重跑本地测试／完整门禁／CI，不自动追加第3轮，保留全部旧失败及MAX3。
- 证据：[本次五路径范围](tasks/TASK-882.md)、[版本探针](../../apps/desktop/src/main/codex-discovery-ipc.ts)、[缺流与原进程回归](../../apps/desktop/tests/main/codex-discovery-ipc.test.ts)、[Adapter错误清理契约](../adapters/codex.md#task-882-version-probe-failure-cleanup)、[319f412实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47308077847)、[319f412实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47308077861)。忽略目录.superpowers/task882-evidence保存red／green原报告、单次标记、review.json、full/PASS.json及逐项输出；governance/summary.json和whitespace.log保留首轮真实失败，record-line-ending-correction.json固定字节根因，governance-round2/result.json保存本轮完整治理。ci-result.json及三个原始job日志保存真实SHA／结果／缺失检查；recovery-timing-proposal只准备尚未授权、未应用的单文件固定阶段计时补丁，不计为修复或允许范围扩展。
- 遗留：当前TASK-882第2轮BLOCKED／MAX3，原实际CI额度及本次用户另行批准的单次计时采证例外均已耗尽，禁止自动第3轮。现行6路径只记录本次临时采证及恢复的历史精确范围，不授予继续编辑该文件、测试或CI权限；原NOT_AUTHORIZED提案只属批准前快照。原5928ms失败未复现、具体慢点仍未知；不把本次诊断CI成功当作修复，不追加本地业务测试／完整门禁、产品修正或刷绿，源文件已按SHA恢复。旧TASK-871／872／880／881失败、BLOCKED、全部MAX3及原ACK／WAL未知保留，不借本项解除上限。可信安装、每Attempt效果约束、完整取消／终态／Lease事务及正式执行闭环仍未验收，Daybreak高风险不关闭。用户资料、旧脏工作树、冻结审计保全；恢复和事实回填只在本地提交，不触发第二次CI，main未合并，DSH及外部连通继续暂缓，集中UI/UX后置。

2026-12-04用户批准一次停止后CI计时采证后，精确允许清单5→6，仅临时修改原reserved-payload-service.test.ts失败用例。批准时原文件SHA及补丁SHA均核对一致；静态语法树去除纯计时后与原断言／await／清理完全一致，其他测试文本保持，受影响lint／桌面typecheck及材料检查通过。没有运行本地业务测试或完整门禁。唯一诊断提交fcd91b370282d585cdfddf98c0535ff41f09d893的[应用与PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/47313487728)及[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47313487768)均completed／success，三个job检出完整SHA逐一核对。13条固定阶段JSON齐全、唯一且未触及20条上限，只含阶段／elapsed／delta数字；捕获函数体总164ms，其中规范临时根后持久库初始化126ms、幂等迁移复查2ms、seed8ms、payload创建2ms、双连接恢复3ms、原文读取／断言1ms、首连接关闭18ms、目录清理2ms。整数四舍五入有毫秒舍入差，不强造总和一致；second-open及second-close区间分别包含原mock恢复操作，0ms表示低于舍入精度，不表示未执行。默认报告未给出该快速通过单项的独立duration，164ms只属于本次函数体计时；目标文件28项全过。伴随unit205文件1813通过加原9延期（总1822）、必需合成凭据集成汇总、contract50/50、PG16 13/13零skip及治理69单测均成功，只记诊断上下文，不算修复验收。原5928ms超时没有复现，旧日志缺分段，不能用当前成功路径解释原慢点或归因锁／磁盘／反病毒，按批准条件停止。临时测试文件已按原SHA256 3fba76e177581a548d0ea3392861e55709130c796be001cb7ed8ccdcab16df83逐字节恢复，全部应用输入与采证前一致，恢复后零测试／零额外CI；原首轮空白及319f412失败、BLOCKED、轮次／MAX3保持，main未合并。原始job日志、13阶段、静态比对、唯一启动标记及恢复证据统一在recovery-timing-capture，ci-analysis.json／restore.json固定结果；未新开任务／报告或追加采集。
## 记录 DEV-883

- 任务：TASK-883
- 日期：2026-12-05
- 类型：阶段成果
- 结论：PASS
- 说明：首次本地／远端治理均因本条类型误写为“成果”而在材料检查拒绝，允许枚举为“阶段成果／问题”；已定位并仅修正记录类型，不改校验器。原始7d1396b的治理拒绝及后续未执行项保留；其应用CI因记录修正推送按既有concurrency取消，不计为通过。第2轮只修记录类型及本Pack，应用源码保持，随后完整验收通过。首页和Task Detail已接到同一Decision原生审阅；共享跨导航待处理锁，只提交原ID。记录后按原ID重新读取主进程记录，核对Task／question／level及RESOLVED后更新两个投影；读失败明确提示并只读重试，不重放答案、不重置分页、不宣称执行恢复。主进程、IPC、原数据库事务及授权规则不改，原Protected metadata-only拒绝保留。用户已要求基于当前可运行版本继续独立功能，旧失败／BLOCKED／MAX3仍保留，不再以未复现旧首因阻止本项接线；DSH外部连通及集中UI/UX继续后置。
- 验证状态：PASS
- 验证：初始14项13个有效RED及1个拒绝控制通过；卸载后多余读取另1项有效RED后，以active守卫最小修复。最终16新项加原13项29/29零skip；原生权限／跨Workspace等既有主进程断言未改。真实Electron原范围及首页ALLOW／Task入口DENY两条新链3/3，通过正式preload、实际原生审阅窗口及原SQLite事务核对同一Decision／原Attempt、一条PENDING resume、Lease归属／fence／状态和重启同一记录；合成答案由测试替换最终系统对话返回，不冒称人工原生验收或resume已执行。浏览器实际App两入口2/2。一次只读审查0 Critical／0 Important／1 Minor；为避免本地提示掩盖原投影未更新，新增两处直接canonical status断言，两次有界缺陷注入均有效RED，App按原SHA恢复后同组GREEN，不追加审查。新测试ByRole选项及参数类型lint准备错误已修正，未改变项目规则／原断言／时限。renderer生产构建及受影响lint／类型检查通过，打包清单只同步实际新资产名。同一固定应用输入完整本地门禁通过：生产build、原生只读预检、目录p95=102.7801ms与详情p95=1.5931ms（200ms预算、1万任务全部可达且数据库不变）、lint／全部typecheck、207文件unit1840通过加原9项精确延期（共1849）及严格摘要、contract50/50零skip、Codex15源16测试与DSH9源12测试非零全覆盖、真实Electron22/22、浏览器15/15、444文件打包完整性／启动／篡改拒绝／清理、合成WinCred及自有进程树／有界I/O；551应用输入SHA保持，两项必需同一Attempt凭据／只读Lease观察均恰好一次通过。第2轮完整顺序治理227 Pack、99REQ、5份Schema、34段冻结历史、69单测及12精确路径通过。c4d4f0419ff8ad398af5038d1725955ad9dd42b1的实际应用／PG16及治理CI均completed／success，三个job检出日志均核对该完整SHA；远端unit同为1840通过加原9延期，contract50/50零skip、真实Electron22/22（两新增入口实际执行）、PG16 13/13零skip、444文件打包与原生检查、必需凭据集成汇总及治理69单测通过。原应用源码与7d1396b完全相同，当前独立双入口／权威同步功能已实现、验证并验收；保留既有Vitest提示，不称零警告。
- 证据：[本任务范围与计划](tasks/TASK-883.md)、[共享审阅控制与显示](../../apps/desktop/src/renderer/decision-center.tsx)、[正式App接线](../../apps/desktop/src/renderer/App.tsx)、[真实桌面双入口](../../apps/desktop/tests/real-desktop/decision-surfaces.spec.ts)。原始red、unmount-red、projection-proof、final-target及electron-target／browser-target日志和截图统一在忽略目录.superpowers/task883-evidence；full/PASS.json、governance-round2/PASS.json、ci-round2-result.json及三个完整job日志保存最终结果，[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47489525411)及[实际治理](https://github.com/ziyange/SuperAssistant/actions/runs/47489525409)直接可核对；不另建重复报告。
- 遗留：本项只验收双入口与状态同步子集；完整Decision版本／选项、结构化上游问题、授权内恢复及终态／Lease仍有独立门禁，不声称REQ-043／044全量、H1–H3或发布完成，main未合并。当前第2轮／MAX3、所有旧失败／阻断及上限保持；61份用户／旧工作树资料与冻结审计保全。收尾只本地提交本Pack及原条目、执行受影响治理，不追加应用测试、推送或额外应用CI。

## 记录 DEV-884

- 任务：TASK-884
- 日期：2026-12-05
- 类型：阶段成果
- 结论：PASS
- 说明：沿用户明确授权完成现有Legacy Decision的原App Server二选请求答复子集，当前第3轮／MAX3；所有旧失败／BLOCKED及上限保留，不续跑旧采证。0.121.0单个非secret／非other且选项为Allow／Deny的问题只在内存和原生只读审阅中保留，SQLite仅存通用提示与会话HMAC。迁移036以不可变身份元数据绑定原Attempt、会话、请求和授权，Decision／Outbox／Attempt仍是唯一业务状态源；原Protected身份持续否决通用路径。主进程复用完整Proposal、原Grant／启动claim／回执、Owner、当前版本和Lease校验；原事务保存后只领取该Decision的resume，异步账户及约束检查后、写流前再复核，按原JSON-RPC ID答复。精确serverRequest/resolved才确认投递，不据此写RUNNING／终态或释放Lease；断线和重启不重发。原生展示完整问题与选项，正式IPC两入口及主窗口ID通知重新读取权威投影，区分排队／投递中／已投递／待对账。main只安装空连接索引，不创建生产进程或权限。构建类型边界问题按原授权精确增加Adapter类型出口，清单35→36；其余既有普通修订均在原范围。
- 验证状态：PASS
- 验证：缺请求接收、绑定表、定向领取及续期固化均有有效RED；初始新夹具的外键插入顺序、Task入口目录未刷新及新类型／参数准备错误均已定位修正；ACK后重复投递的幂等返回和已解决独立卡片的状态缺口也由反例修复，外键与原断言／时限始终保留。一次只读安全审查发现2 Important／0 Critical：Lease观察水位因异常回滚、旧通知覆盖新正式投影；新增反例确认后集中修复，在外层报告拒绝前提交水位，保存回调只做身份校验并由原事务观察时间，正常续期保持身份，晚到结果／错误按请求起点、目录代次和身份拒绝。原生及事务边界53项、后续54项受影响回归均通过，两项通知／原生重读交错反例有效RED后修正。首轮unit四项拒绝确认为三处版本数组未追加36及main的共享运行依赖缺失；后续升级快照明确加入036的一张空表、五触发器、两自动索引，原schema／业务行和精确新增集合均完整比较。第二轮完整unit／contract／桌面／浏览器通过后，严格打包因dist/shared不在允许目录而拒绝；第三轮用类型约束的main事件字面量和preload规范常量消除多余运行依赖，打包器目录策略、原关闭逻辑、断言、时限和延期保持。原始两轮拒绝及有效反例均保留。最终固定c6616ff3cc27811c4d3c370ca73d53adb39b17ed完整本地门禁通过：生产build、原生只读预检、1万任务全部可达且数据库不变、目录／详情p95为69.7993／1.2526ms（200ms预算）、lint／全部typecheck、210文件unit1888通过加原9项精确延期（共1897）、contract50/50零skip、Codex16源17测试与DSH9源12测试非零全覆盖、真实Electron25/25、浏览器17/17、447文件未签名临时包的完整性／实际启动／篡改拒绝／安全清理、合成WinCred及自有进程树／有界I/O。560个应用输入保持，原同一Attempt真实测试命名空间凭据集成和只读Lease观察均恰好一次通过。顺序治理228 Pack、99REQ、5 Schema、34段冻结历史、69单测及35精确路径通过。实际应用／PG16及治理CI均completed／success，三个job的git log -1 --format=%H均核对该完整SHA；远端unit同为1888通过加原9延期、contract50/50、真实Electron25/25、447文件打包、必需凭据集成、原生检查及PG16 13/13零skip通过，治理69单测通过。保留已有Vitest等提示，不称零警告。
- 证据：[范围与计划](tasks/TASK-884.md)、[原请求桥接](../../apps/desktop/src/main/decision-resume.ts)、[固定协议](../../packages/codex-adapter/src/app-server-execution-client.ts)、[绑定迁移](../../packages/persistence/src/sqlite/migrations/036-decision-request-bindings.sql)、[正式桌面链路](../../apps/desktop/tests/real-desktop/decision-resume.spec.ts)。原始RED、审查、两轮拒绝、目标日志与截图统一在忽略目录.superpowers/task884-evidence；full-round3/PASS.json、governance-round3/PASS.json、ci-result.json及三个原始job日志保留直接证据，[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47501906028)及[实际治理](https://github.com/ziyange/SuperAssistant/actions/runs/47501905883)可核对，不另建重复报告。
- 遗留：仅验收当前Legacy原请求二选答复投递，不代表完整选项／多问题／自由文本／Protected原生确认、已验证进度与终态／运行中取消及整棵树终止后Lease释放、可信安装／效果约束、完整用户闭环或H1–H3完成。DSH等外部连通、真实Codex执行及Electron沙箱安全仍延期，集中UI/UX后置；99REQ和19生命周期仍需各项独立验收。当前第3轮／MAX3及旧阻断保持，main未合并；61份原资料及原8份用户未跟踪、旧脏工作树和冻结审计保全。收尾只本地提交本Pack、原条目及追踪矩阵并执行受影响治理，应用输入与实际CI代码相同，不追加应用测试、推送或额外CI。

## 记录 DEV-885

- 任务：TASK-885
- 日期：2026-12-06
- 类型：阶段成果
- 结论：PASS
- 说明：沿内部闭环授权接通正式运行中停止请求，复用原活连接与事务，不创建平行状态或生产启动权限。只对当前可认证Legacy原Attempt原生确认；提交UNKNOWN隔离及固定请求活动后才中断原Thread／Turn并等待原Owner停止。所有停止报告仍未认证，Lease保全，不称取消完成。旧TASK-871／872／881／882失败、BLOCKED和全部MAX3不变。历史定位与修订：第一组15项因缺少服务入口有效RED；后续正式IPC／界面两项有效RED，其余20项通过。最小实现后22项通过；新增真实原生Owner整棵树用例后23项通过，根及后代退出、无关自有进程仍可写、Lease不变。初次静态检查发现新测试Promise返回及完整TaskCard类型错误，已按真实接口修正；首次构建漏用现有头文件缓存而出现nodejs.org ENOTFOUND，已明确原因并使用既有devdir，无产品猜改或网络权限扩张。扩展目标33项、实际Electron与浏览器各1项通过；首个Electron失败已确认数据库正确UNKNOWN，而正式投影为RUNNING / RECONCILING，新提示只识别底层状态。补有效RED后修正正式契约；数据库、Lease和进程退出断言不放宽。浏览器受限上下文连接127.0.0.1实测10013拒绝，停止该自有运行后在既有正常用户权限下目标通过。一次独立只读审查0 Critical／3 Important／2 Minor；8项新增反例证实原连接未固定点击前Grant／Lease、Protected Lease／Request预留遗漏，以及回执分支缺重读／代次守卫。原21路径集中修正，连接索引仅固化原身份作否决，仍验证SQLite实时权限，正常续期保留；全部结果重读，旧目录／任务或卸载后的迟到反馈不改新视图。通用待对账文案误报资源必定未释放，按实际影响重评为事实准确性Important并修正为未确认；直接deliver异步领取交错覆盖建议为Minor延期。受影响59项（新增43加原Decision投递16）通过。第1轮固定03424c7完整应用在lint拒绝：新增renderer测试回调类型参数value触发no-unused-vars；此前构建、原生只读预检及目录预算通过，后续typecheck／unit／contract／Electron／浏览器／打包均未执行。第2轮／MAX3只拆分该类型声明，并按项目既有方式添加单行类型参数规则说明，无运行时代码或断言／时限／skip变化；原始完整拒绝保留。第2轮固定8974435构建／原生预检／目录预算／lint／typecheck均通过，目录／详情p95为73.173／1.207ms；完整212文件unit为1930通过加原9延期、1失败，原运行闭包测试因清单保留index-B8YaM40o.js而ENOENT，实际构建为index-DTPML7Kq.js。其后contract／桌面／浏览器／打包未运行，不计通过。两轮顺序治理均通过229 Pack、99REQ、5 Schema、34段冻结历史、69单测及原21路径。按既有精确范围修订授权，先明确21→22只增加runtime-manifest.json，再只更新实际JS资产的from／to，CSS及目录政策不变，原闭包3项通过；产品源码、原断言／时限／skip不改。第3轮／MAX3最后一次固定验证已完成，保留两次实际拒绝和旧BLOCKED。
- 验证状态：PASS
- 验证：最终固定18261874fcfaed83b954d1c228e70ab94d7e98c1完整本地应用及顺序治理通过：生产build、原生只读预检、1万任务全部可达且数据库不变，目录／按需详情p95为74.0283／1.3466ms（200ms预算）；lint／全部typecheck、212文件unit1931通过加原9项精确延期（共1940）、contract50/50零skip、Codex16源17测试及DSH9源12测试非零扫描、真实Electron26/26、浏览器18/18、447文件未签名临时包完整性／实际启动／篡改拒绝／清理、合成WinCred、自有进程树及有界I/O均通过。565个应用输入保持，原同一Attempt测试命名空间凭据集成和只读Lease观察恰好一次通过。顺序治理229 Pack、99REQ、5 Schema、34段冻结历史、69单测及22路径通过。实际应用／PG16及治理Run均completed／success，三个job的git log -1 --format=%H均核对该完整SHA；远端unit1931通过加原9延期、contract50/50、真实Electron26/26、447文件打包、必需凭据集成、原生检查及PG16 13/13零skip通过，治理69单测通过。保留既有提示，不称零警告。
- 证据：[范围与计划](tasks/TASK-885.md)、[原连接与停止请求](../../apps/desktop/src/main/decision-resume.ts)、[正式桌面用例](../../apps/desktop/tests/real-desktop/running-task-cancellation.spec.ts)。原始RED和目标日志保留在忽略目录.superpowers，full-round3/PASS.json、governance-round3/PASS.json、review.json及ci-result.json保存本轮直接证据，三个原始job日志同存；[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47608659999)及[实际治理](https://github.com/ziyange/SuperAssistant/actions/runs/47608659940)已核对实际SHA，不另建重复报告。
- 遗留：本项只到用户停止请求及真实自有树的受控功能证据；可信终止／效果约束、Lease释放和完整取消仍未完成。DSH等外部连通、真实Codex及Electron沙箱安全延期，集中UI/UX后置，main未合并，旧失败／BLOCKED及全部MAX3保留；Minor延期为直接deliver异步领取与取消交错的专门回归，既有未领取回复隔离及原最终写流守卫已完整回归。61份资料及原8份用户未跟踪、旧脏工作树和冻结审计保全。收尾只本地提交本Pack、原条目及追踪矩阵，并复核顺序治理；应用输入与实际CI代码相同，不追加应用测试、推送或额外CI。

## 记录 DEV-886

- 任务：TASK-886
- 日期：2026-12-07
- 类型：阶段成果
- 结论：PASS
- 说明：继续合并前内部修复时，真实SQLite与原假App Server证实：原启动回执成功后、首问题到达前，换绑另一合法Consumed Grant或同Attempt新Lease／fence仍会错误创建Decision。停止入口已有connect原身份否决，通用问题authority缺失该比较；现以已有owners同一原对象及origin作共同否决，保留实时权限、完整Proposal、原回执、正常续期和最终写流检查。仅修会话授权连续性，不新增状态源或生产权限。旧失败／BLOCKED及全部MAX3不变。用户所报7d1396b治理报错确认为DEV-883类型“成果”不在枚举；原c4d4f04已修为“阶段成果”，当前材料检查无错误，其与1826187实际应用／治理均success，本项不重复修改记录类型或校验器。历史验证与诊断：两项有效RED均实测Decision为1而预期0；其余5项控制通过，覆盖原身份答复、实际Lease续期窗口、捕获后换绑拒绝及过期观察后时钟回退拒绝。最小源修复后新7项通过；受影响组合53通过、2个旧用例在5000ms超时（dismissal 5512ms、directed resume claim 5981ms），另有Vitest onTaskUpdate通信超时。directed claim不调用本次共同authority，尚无证据归因新增守卫；原始失败保留，不重复跑旧例刷绿。单次上下文微探针中相同空库初始化约93–97ms、634880字节serialize约5ms；与Vitest toEqual同一路径的equals／iterableEquality单次比较为2083.114ms，而Buffer.equals为0.114ms，证实快照逐项比较有CPU成本，但不能据此宣称两个旧超时的全部触发原因已解决，也不猜测SQLite锁／磁盘／反病毒。CIM资源读取被受限上下文拒绝，没有采到有效内存指标，不把缺失读数当0。源测试／原Buffer断言／时限保持。全仓lint及全部typecheck通过；一次独立只读审查0 Critical／0 Important／1 Minor，原生答案保存后最终异步约束返回前合法换绑的专门链路覆盖建议延期，原写流前同步守卫保留。当前第1轮，固定代码按既有正常用户／私有Temp验证，不与全仓静态检查并行；后续完整验收结果见本条验证，不将未复现旧超时冒称修复。
- 验证状态：PASS
- 验证：固定296053067605a1c7ff6598ba0de95536820dd353的完整本地门禁通过：生产build、原生只读预检、1万任务可达且DB不变，目录／详情p95为91.7028／1.3277ms（200ms预算）、lint／全部typecheck、213文件unit1938通过加原9项精确延期（共1947）、contract50/50零skip、Codex16源17测试及DSH9源12测试非零扫描、真实Electron26/26、浏览器18/18、447文件未签名临时包完整性／启动／篡改拒绝／清理、合成WinCred、自有进程树及有界I/O；566个应用输入保持，两项必需同一Attempt凭据／只读Lease观察均恰好一次通过。顺序治理230 Pack、99REQ、5 Schema、34段冻结历史、69单测及8路径通过。实际应用／PG16与治理CI均completed／success，三个job检出完整SHA核对一致；远端unit1938通过加原9延期、新7项实际执行、contract50/50、Electron26/26、447文件打包及原生检查、PG16 13/13零skip、治理69单测通过。保留既有提示，不称零警告。原组合两个旧5000ms超时本次未复现，不计为其根因修复或解除旧阻断。
- 证据：[精确范围与计划](tasks/TASK-886.md)、[原共同权限入口](../../apps/desktop/src/main/decision-resume.ts)、[真实协议反例与控制](../../apps/desktop/tests/main/decision-session-authority.test.ts)。原始RED及目标日志保留在忽略目录.superpowers/task886-evidence，full-round1/PASS.json、governance-round1/PASS.json、review.json、reported-ci-analysis.json及ci-result.json保存直接证据，三个原始job日志同存；[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47734629314)与[实际治理](https://github.com/ziyange/SuperAssistant/actions/runs/47734629422)已核对，不另建重复报告。
- 遗留：原会话连续性修复不证明可信安装／效果约束、正式授权执行、终态或Lease释放；H1–H3仍未验收，main未合并。DSH等外部连通、真实Codex及Electron沙箱安全延期，集中UI/UX后置。用户资料和脏工作树保全，旧阻断／原失败／所有MAX3不重开。第1轮／MAX3仅验收本项原会话授权连续性；Minor延期为原生保存后最后异步约束前合法换绑的专门回归，原写流前同步守卫完整回归。61份资料、原8份用户未跟踪及冻结历史保全。收尾仅本地提交本Pack、同一条目及追踪矩阵并复核顺序治理，应用输入与实际CI完全相同，不追加应用测试、推送或CI。


## 记录 DEV-887

- 任务：TASK-887
- 日期：2026-12-07
- 类型：阶段成果
- 结论：PASS
- 说明：继续正式授权执行及可信终态前置集成。实际确认现有ProtectedGoalAuthorization在原生同意前stage密文及密钥，且无正式IPC；新反例已确认取消后DB变化、确认期间基线／Owner／Function／草稿变化仍提前创建密钥。先前两次新夹具分别因内部文件读取未被export mock替代、误用项目path_key列在准备阶段失败，不是有效RED；已改真实临时文件及Git项目，所有原输出保留。当前改为主进程原生完整确认后stage，私有审阅上下文只允许同一完整Proposal及执行身份进入原授权事务；重复同草稿保留同Attempt。受保护从未领取撤回独立验证MAC及完整血缘，终态及原Lease释放在同一事务；不接纳已领取或运行态。第一组GREEN为14/15，额外WorkItem的坏数据注入被原触发器提前拒绝，随后仅在新隔离夹具中移除该单一触发器以构造损坏关系，外键保持；后续原29项目标全通过。新增两个类型回调名称lint错误已用项目既有类型边界注释修正。正式IPC／桌面／浏览器及完整门禁仍待验证，原失败／BLOCKED及所有MAX3不变。 历史验证与修订：第2轮固定106cd2275db4b44afcb842d269dd9d465064d3fd的build、原生只读预检、1万任务预算、lint／全typecheck、215文件unit1978通过加原9项精确延期（共1987）、contract50/50、Codex16源17测试／DSH9源12测试非零覆盖、真实Electron28/28和浏览器19/19通过；随后package-fixture在官方固定Electron下载阶段fetch failed，完整门禁停止，包烟测、后续原生、治理及实际CI未执行。原日志没有底层错误码；一次同URL无凭据HEAD为200，仅证明当前连通，不将网络首因或旧ACK／WinCred判为已修复。原官方源、校验、熔丝及打包器不改，不复制旧包冒充新包。原MAX3内当前第3轮仅补未完成的检查，应用输入逐份绑定106cd22，不重跑上述已通过测试；本地将如实标为分批补齐，任何后续失败即停。第1轮固定2e87ec0148c72ec7f018c593610042468ddee3ea完整应用的构建、原生预检、1万任务预算、lint和全部typecheck通过；unit先完成protected-approval-execution原41项（含正常用户合成WinCred真实集成），随后原恢复producer在加载阶段确定性报错：新增命名导入presentProtectedQueuedCancellation不在旧两导出原生夹具中。已按唯一runner命令及创建时间／父子关系停止自有测试树，退出4294967295；unit无完整汇总，contract／桌面／浏览器／打包／治理／CI未执行，不计通过。它不是原ACK首因或旧故障修复；较早受限上下文WinCred失败也仍保留，正常上下文未复现不称根因解决。当前第2轮／MAX3仅修新调用方的模块命名空间访问，缺新撤回函数仍拒绝，不回退批准。新增纯模块加载测试有效RED后一次GREEN、提供者异常零释放控制通过（合计2项，另31项筛选未运行）；只编译main，未跑原ACK／58项。原loader、consent和恢复用例三份原始SHA保持，未改变Buffer、断言、时限或任何旧上限。一次独立只读审查6 Important／1 Minor；新增定向反例7项有效RED（另1项通过、38项筛选未执行，不计完整结果），集中修正后62/62目标全部通过且零skip。修正包括只读CHECKED观察同事务登记、启动撤销旧健康、ECMAScript私有提交、首次stage前重验资格、原注册payload／key绑定、授权刷新目录、Protected禁用Legacy乐观终态及同表单复用原草稿。较早受影响组合290通过、1项真实合成WinCred集成在受限上下文GOAL_AUTHORIZATION_UNAVAILABLE，原输出task887-affected.json保留，未分类首因，不原样重跑或称修复。正常用户桌面准备的build、lint及全部typecheck通过；初次新增Electron两项在夹具evaluate动态import报缺回调，授权前即失败，浏览器未执行。已明确移到测试进程预置合成登记，无产品逻辑／原断言／时限变更，静态复查及真实Electron2/2、浏览器1/1通过，使用TestAddon合成密钥并精确清理。正式用户Codex发现的回调已接DB观察，但该桌面用例只证明合成已检查目录下的授权／撤回，不冒称真实Codex或安装信任。完整固定提交门禁及实际CI尚未运行，原失败、BLOCKED及所有MAX3保持。
- 验证状态：PASS
- 验证：固定9e028a50f13cef0091a02a931b46b06d146f25b5（应用代码106cd22、570输入一致）的本地18项必需应用检查分两批齐备：build、原生只读预检、1万任务全部可达且DB不变，目录／详情p95为118.3977／4.3275ms（200ms预算）、lint／全部typecheck、215文件unit1978通过加原9项精确延期（共1987）、contract50/50零skip、Codex16源17测试及DSH9源12测试非零覆盖、真实Electron28/28、浏览器19/19、447文件未签名临时包的完整性／实际启动／篡改拒绝／安全清理、合成WinCred、自有进程树及有界I/O；570输入全程保持。第2批后只补剩余检查，原失败保存，不重复已过测试。顺序治理231 Pack、99REQ、5 Schema、34段冻结历史、69单测及28精确路径通过。实际应用／PG16及文档CI均completed／success，三个原始job日志的git log -1 --format=%H均核对该完整SHA。远端unit同为1978通过加原9延期，新授权25项及IPC8项实际执行；contract50/50、真实Electron28/28、447文件打包、原生检查、必需合成凭据／只读Lease观察恰好一次、PG16 13/13零skip、治理69单测通过。保留既有提示，不称零警告。
- 证据：[范围与轮次](tasks/TASK-887.md)、[正式原生授权组合](../../apps/desktop/src/main/protected-goal-authorization.ts)、[原MAC及撤回事务](../../apps/desktop/src/main/protected-proposal-authority.ts)、[正式桌面链路](../../apps/desktop/tests/real-desktop/protected-authorization.spec.ts)。忽略目录.superpowers/task887-evidence保留原失败、审查、570输入、full-round2／remainder-round3分批直接证据、顺序治理及三个原始CI job日志；ci-result.json记录实际结果，[应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47749676689)与[文档治理](https://github.com/ziyange/SuperAssistant/actions/runs/47749676617)可核对，不另建重复报告。
- 遗留：仅验收正式授权队列及受保护从未领取撤回；正式运行、可信安装／完整每Attempt效果约束、运行中终态／Lease释放、Protected Decision与产物／历史／验收及同Task修复、H2／领域／Team／通知审计恢复仍须集成，H1–H3尚未验收，main未合并。运行停止报告仍未认证，不能从Job、App Server观察或原状态推断释放；原ACK／WinCred等未解释失败、TASK-871／872／881／882的BLOCKED及全部MAX3保留。DSH与外部连通、真实Codex及Electron沙箱安全继续延期，集中UI/UX后置。本项当前第3轮／MAX3，保全61份资料、8份用户未跟踪、旧脏工作树及冻结历史；收尾只本地更新本Pack、同条目及追踪矩阵并做治理，570应用输入与实际CI保持一致，不追加应用测试、推送或CI。


## 记录 DEV-888

- 任务：TASK-888
- 日期：2026-12-07
- 类型：问题
- 结论：BLOCKED
- 说明：第1轮沿原Owner实施隔离及安装验证，原生能力／文件固定／签名清单取得有效RED。保留PSModulePath准备失败（不算有效RED）、HANDLE/HWND与TS编译错误、复制误把atime视为身份变化（stage36位4）、漏独立LOCALAPPDATA导致203、Token class46查询87等现场及针对修正，不据此解释旧ACK。普通AppContainer对照拒绝，应用签名正向改用实际内嵌签名Node副本，Catalog系统cmd不充作原内嵌合同。第1轮审查4项Important及目录scratch同类窗口均有RED/GREEN；新夹具finally覆盖原错误的11处lint失败也保留并集中修正。零capability网络／Child仍失败，先后两项获批一次采集定位：精确registryRead使初始化及Child恢复、直连仍拒绝10013；额外两成员是同SHA且Valid/Catalog签名的System32/conhost.exe，原4≠2断言失败均保留，两次各104文件按SHA恢复。用户随后明确批准第2轮／MAX3的原14路径生产基础能力与完整成员身份合同修订。当前原生严格验证单一registryRead实际SID／enabled／低IL／LPAC／Job；系统宿主只认固定原文件、真实Catalog成员、正常链／缓存撤销及独立Microsoft根公钥，应用安装内嵌合同不回退。全Job成员逐个认证角色，未知镜像拒绝。第2轮一次独立只读审查0 Critical／2 Important／1 Minor，发现最终pin失败的INVALID_HANDLE_VALUE永久占槽，以及关闭故障注入位置没有覆盖真实上下文留存。三项新增反例有效RED后，在本轮唯一集中修正中归一无效句柄并保留原错误，把故障移至关闭前，原retainedOwner及原生容量保持到同实例真实清理完成；旧工程事实标明第1轮历史。正式IPC／Broker／业务终态及Lease未接通。
- 验证状态：BLOCKED
- 验证：第4轮当前验证：用户明确批准仅本Task MAX3→4、15→19路径及REQ-091。正式page合并传输有效RED为1失败／47筛选未跑；应用后目标静态通过但48通过／1失败、117因bail未执行，旧索引测试误选History带taskId SQL后仅绑定Workspace，EXPLAIN报缺参数。原失败保留，在尚未使用的已批准一次独立审查和集中修正内一并处理，没有重置轮次或另开Task。唯一只读审查0 Critical／3 Important／1 Minor，确认BLOB扇出键数、索引定位器和重复Proposal平方放大；Map值形状按实际兼容性并入I1修正。三项审查反例有效RED后（0通过／3失败、118筛选未跑），同一次集中修正让非字符串键保留原分离读取、组合路径原七字段Map及单Proposal别名，并强化全目录索引选择。最终两文件169/169、零skip，目标lint及Desktop typecheck通过；冻结19字段oracle未改，不改外键、原断言／时限／skip或旧fixture。完整本地及实际同SHA CI尚未启动，仍为planned；不以目标结果宣称原230ms尾延迟或旧ACK／WAL已修复。以下为前3轮及一次诊断历史：第3轮当前验证：用户明确批准15路径最后一轮，原同步用例仅修订两次完整快照比较。定向6/6通过（原失败340.25ms、首中末字节及长短变化五种拒绝控制），42项筛选未运行；目标lint及Desktop typecheck通过，原5000ms及其他断言保持。最终完整门禁固定42d1ad97c645bc529d5d9820087c04ccd999143b后执行一次并失败停止：生产build及原生只读预检通过，1万任务目录p95为230.0847ms超过原200ms，详情p95为4.0091ms；全部任务可达、数据库不变仍不能通过性能门禁。此后全lint／typecheck、完整unit／contract、Adapter文件列表、真实Electron／浏览器、包装／原生回归、顺序治理及实际CI均未运行；575应用输入不变、clone干净，未push或合并main。第2轮同路径目录p95为135.632ms，读取实现与基准脚本在两候选间未变，缺少本轮分段及资源指标，不能猜测环境负载或原生回归为根因。定向通过不等于完整unit或旧ACK／WAL修复。以下第2轮历史失败保留：第2轮新策略单项有效RED后GREEN（各1项，19项筛选未跑）；完整新目标第一次44/44零skip。独立审查后的3项定向RED为0通过3失败27筛选未跑，集中修正后完整目标45/45、零skip；生产／测试addon构建、main编译、目标lint及Desktop typecheck通过。固定14路径候选bd9747cff2d13a105887396f92e5b7cf29147f6f后，在既有干净验证副本执行唯一一次完整门禁：生产build、原生只读预检、1万任务／200ms预算、全lint及全部workspace typecheck通过；完整unit在decision-resume.test.ts的directed resume claim同步用例报告8981.77ms，超过原5000ms后bail停止。实际22文件执行断言，801通过／1失败；该文件15项及195个后续空容器未执行，不能以汇总容器数或2032项目标报完整通过。575应用输入保持、验证副本干净；其后contract、Adapter覆盖列表、真实Electron／浏览器、包装／原生、顺序治理及实际CI均未执行，没有push或main合并。真实OS目标证据不能替代这些未执行门禁。只读源码分析确认同步回调不启动ACK子进程，Vitest正常返回后按总时长判超时；两次完整Buffer的toEqual存在逐字节通用迭代及Object.entries额外开销。既有DEV-886微探针也记录此比较成本，但本次没有分段耗时，不能宣称它独占8982ms或旧ACK／WAL已修复。原第1轮、两次采集及全部旧失败保留；此前9e028a50 CI及Daybreak旧c677b443扫描不覆盖本项，远端发现未关闭或重扫。 停止后获批一次24页／20详情分段采证已完成，10.182秒、44条记录共48617字节；575源及459构建SHA前后不变、数据库不变。目录p95 153.0852ms、max156.2563ms，未复现原230.0847ms超标，不计修复或验收通过。权限／身份元数据查询和原生传输分别中位44.2369／59.787ms，合计占24页总wall time的80.991%；排序约7.783%，100项投影约1.257%。24页wall合计3042.2092ms、自身CPU合计2954ms，只能描述本次路径，不能归因原失败时系统负载。计时不能拆开SQL和原生对象转换，详情惰性活动迭代列入其他。一次采证预算耗尽，未复现后按约定停止，未修改产品、追加采集、运行测试／CI或推送／合并；旧失败／BLOCKED及全部MAX3保持。
- 证据：[批准范围](tasks/TASK-888.md)、[架构、采集结果及第2轮待批修订](../superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md#单元一兼容性比较提案待批准尚未实施或运行)、[原生Owner扩展](../../apps/desktop/native/process-owner-addon.cc)、[原生反例](../../apps/desktop/tests/main/native-confined-owner.test.ts)、[安装正反控制](../../apps/desktop/tests/main/trusted-runtime-installation.test.ts)。忽略目录.superpowers/task888-evidence保存review-red／review-green、scratch-red、root-custody-green、installation-controls、native-prerequisites-controls、unaffected-targets、cleanup-fixed-targets原始JSON及构建／lint／typecheck日志，不覆盖旧失败；daybreak-receipt.json保存run／output／finding原始身份及状态。[Daybreak高危：Selecting an untrusted Codex executable grants it desktop-user authority during discovery](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_390e52fe35985a87af46a2a7950c2652)、[Daybreak中危：A malicious Codex App Server can turn uncertain attempts into fabricated terminal states](https://chatgpt.com/mcp-app/connector_openai_defense_factory/open_defense_factory#/findings/acf_5dfd59a00c5a6e34c561fdf5351facbb)。 registry-comparison-*保留临时两文件补丁、输入SHA、构建／静态日志、一次失败JSON、固定状态元数据和104文件恢复回执；两次采集结果及第2轮待批修订见原计划。 member-identity-result.json／run.log／metadata.json保留一次失败、原句柄成员镜像分类与固定元数据、finally停止清理；member-identity-catalog.json记录同SHA的只读Catalog结果，member-identity-temporary.patch／baseline.json／restoration.json及原生／静态日志保留完整输入与恢复证据。
- 遗留：当前第4轮／MAX4、19路径在明确续授权后执行，唯一审查及集中修正完成；下一步只冻结候选并运行一次完整本地／顺序治理，成功后实际同SHA CI。unit至少2051（原2032＋本轮16＋审查3），原9精确延期、200ms及其他门限不减；任一完整门禁／CI失败即停，不第5轮。正式可信安装bootstrap、逐效果Broker、Protected启动、业务终态／Lease仍缺失，main不能仅凭本性能修复合并。原8用户资料、3脏树和冻结证据保全，DSH继续暂缓、UI/UX后置。以下是第3轮耗尽时的历史遗留，保留而非当前重新禁止获批第4轮：TASK-888第3轮／MAX3最后一次完整门禁已失败停止，状态BLOCKED，现有测试／修复轮次预算耗尽；不继续修改产品、不重跑基准／测试、推送或触发CI，不另开Task绕过。原两轮、两次采集及TASK-871／872／881／882全部旧失败／BLOCKED／MAX3保留。r3-target保存6项定向和42项筛选结果；full-round3/STOPPED.json、catalog-benchmark.log、progress.json及round3-stop-analysis.json保留本轮真实失败与归因限制。主目录代码已本地固定但未合并main；unsigned可信安装bootstrap、逐效果Broker、正式Protected启动、业务终态／Lease和用户闭环仍缺失，不能宣称H1–H3完成或main可合并。无系统信任／防火墙／审计／既有DACL或真实凭据变更；DSH、真实Codex及Electron沙箱安全继续延期，UI/UX后置。原8用户资料、3脏树、冻结历史及旧Task原SHA保全，不自动暂存。后续必须先对现有目录性能及验证方案重新评估，不能将相同代码重跑通过当修复。 一次诊断例外已使用并结束，未复现超标；不再采集或执行，仅保留主要成本定位和证据不足结论。
