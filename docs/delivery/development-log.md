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
- 日期：2026-11-29
- 类型：问题
- 结论：PASS
- 说明：通用 Attempt 更新最初未筛选来源；首轮过滤仍仅看 Task 当前关联，不能阻止原 Protected Task 改挂合法 Legacy Proposal／Grant。最新 claimed／acknowledged 两例已复现未抛 RECOVERY_AUTHORITY_CONFLICT。第 2 轮在同一 immediate 事务、两段通用恢复前核对不可变绑定与当前身份，矛盾时整批拒绝；不加载 vault、不新增状态源，不放宽外键和历史约束。
- 验证状态：PASS
- 验证：Windows／Node 22.23.2／npm 10.9.8／Python 3.9.12，基线 52b8fbe 加七文件补丁。原始两例 RED 后，当前完整目标集 184/184、零跳过；加入同批合法 Legacy claim／运行中 Attempt 并比较整库快照，Grant／Lease／加密回执不变。独立只读安全审查及独立目标集 184/184 无 Critical／Important 发现。生产 build、lint、typecheck 返回 0，Codex／DSH 编译扫描分别含 15／9 个源码和 16／12 个测试文件。完整 unit 为 190 文件、1261 通过及既定 9 项跳过（470.39 秒），严格 JSON 汇总通过；contract 50/50，真实 Electron 功能 2/2、浏览器投影 9/9。合成 WinCred 精确清理、受控进程树和阻塞 I/O 通过；unsigned 打包 440 文件、启动、篡改拒绝及清理通过。治理依序通过 422 文档、210 Pack、99 REQ、五份 Schema、七路径范围、34 个冻结历史范围、Python 69/69（52.980 秒）及空白检查。不沿用新增两例前的 182 项结论；9 项既定跳过不是本地通过；6d1915b9c913f50405bf7fd8ac0d728dc20e2792 两套实际 CI 的 headSha 已核对，治理、Windows 和 PG16 三项 job 均 success。
- 证据：[批准范围](tasks/TASK-863.md)、[启动恢复](../../apps/desktop/src/main/recovery-service.ts)、[原 Protected 降级反例](../../apps/desktop/tests/main/protected-proposal-authority.test.ts)、[来源与回滚回归](../../apps/desktop/tests/main/recovery-service.test.ts)。原始 JSON 在本机临时目录 sa-task863-target.json、sa-task863-unit.json、sa-task863-contract.json；Python 输出为 sa-task863-python.log。代码提交 6d1915b 的实际 CI：[治理](https://github.com/ziyange/SuperAssistant/actions/runs/46225682846)、[应用与 PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46225682891)。干净验证副本整树 d1da782d01f82d59234ff57ca23d427caa53c820 与精确七文件提交一致，SHA 范围门禁通过。
- 遗留：正式确认／取消接线、可信安装、效果约束及终态租约事务未由本任务证明；真实 Codex 和 Electron 沙箱继续延期，原 WIP 保留。MAX_ITERATIONS=3，保持第 2 轮，不重置迭代。

补强批次夹具首次复用 Task 唯一 Grant，因 UNIQUE 约束失败；使用独立合法 Grant 后目标集通过，未改生产约束或减弱断言。默认 npm 启动脚本解析到全局 12.2.0，后续显式采用本机已有 10.9.8 CLI，依赖与锁文件不变。失败运行不作为通过证据。

额外打包检查首次使用非规范临时目录名，被既有 UNSAFE_OUTPUT_PATH 规则拒绝；确认尚未打包后，按现有 sa-package-output 前缀重新建立独占目录，实际检查通过，未放宽校验。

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

## 记录 DEV-872

- 任务：TASK-872
- 日期：2026-11-30
- 类型：阶段成果
- 结论：BLOCKED
- 说明：首页原永久声称等待对账，与真实登记、连接观察和任务读取无关。当前从正式候选70f0f13独立实现中文能力／恢复概况、只读刷新及Agent／Task核对入口；登记和历史检查分开，刷新／登记失败时不沿用旧成功；只统计本次Task投影，不推断全部Attempt已对账或取消完成。未增加IPC、数据库、派发、恢复或权限能力，不包含TASK-871实现。
- 验证状态：BLOCKED
- 验证：当前第3轮，已到MAX_ITERATIONS=3上限，不重置；本轮结束后不追加代码修复。基线页面7/7；首批18项缺失反例全部实际RED，首版目标25/25。独立审查发现旧CHECKED遮住登记刷新失败及原生刷新同值断言不足；4项交叉状态反例实际RED，首页重复Decision告警另有1项实际RED（其余21项未选中，不计通过），随后分开登记／历史、隐藏失效观察，补正式IPC成功返回计数及本轮页面LOADING→投影提交观察；最终目标29/29、零跳过。AUTH_REQUIRED夹具按正式可达的PAUSED修正；一个检查成功后仍返回NOT_REGISTERED的旧mock补齐正式登记持久化行为，原业务断言保留。首轮typecheck发现Testing Library不支持exact选项，移除多余选项后继续使用精确字符串名称；最终完整lint／root typecheck和适配器实际文件覆盖通过（Codex15源／16测试、DSH9源／12测试），最终测试调整后的定点lint及桌面tsc也通过。生产build通过，审查修复后重新生成renderer index-CACPjKlX.js，仅同步显式清单from／to。真实Electron首轮首页／字节保全用例通过，既有Proposal链接点击因will-navigate成功确认时同步关闭窗口而报Target page closed；保留trace，只收敛该页确已关闭的精确异常，同时要求close及父窗口REVIEWED_ONLY，完整字段、零Grant／Attempt和原超时均保留；最终2/2（17.0秒）。原UNKNOWN Attempt、活动Lease及整库字节在正式刷新后不变，重启恢复投影和登记待复查、假App Server检查后历史观察均实际通过。浏览器9/9（11.3秒），其中重启恢复从静态setContent改为实际App投影与只读刷新；契约50/50、零跳过。
完整本地unit只运行一次，来自未包含TASK-871代码的正式基线：195文件、总1412项、1385通过／18失败／9项既定跳过、另有2条runner RPC超时（1202.41秒），严格JSON检查实际拒绝；新增首页22项在该完整集中全通过。失败为project-change-ipc的10项、protected-approval-execution的5项、protected-proposal-authority的3项。部分旧用例保留整库Buffer深比较并超过既定门限；原生链另有PROTECTED_AUTHORITY_UNAVAILABLE及45／30秒超时，不能统一归因于比较或机器负载。失败原始断言／超时／生产安全规则不改，不移入TASK-871优化、不追加完整或原生定向重跑。该全量门禁阻断保留，不能以定向／桌面或将来的CI成功擦除本地失败；正式候选和main不提升。第2轮本地顺序治理已依次通过429文档、217份Task Pack、99REQ、五份Schema、10文件范围、34段冻结历史及Python69/69（241.434秒）和空白检查；61份原文件、各索引及分支指针保全核对通过。独立代码提交f8109bf8f9c95948c301dbd09c9edf59377e7d0a（整树28065c996b784a897d61ed1a88c9c83cc8201c98）的实际CI已核对：[治理成功](https://github.com/ziyange/SuperAssistant/actions/runs/46357259440)，[应用运行失败／PG16成功](https://github.com/ziyange/SuperAssistant/actions/runs/46357259346)。PG16为13/13、零跳过；Windows构建、包完整性、合成凭据、进程树／I/O通过，但真实桌面第一项90秒总超时、第二项通过，后续lint／typecheck／unit／contract均skipped，不能计通过。日志没有具体断言栈；本项新增观察器依赖瞬时回包期间必然单独提交LOADING，并以没有自带结束条件的裸Promise等待该观察，存在无法收敛的测试同步风险。第3轮仅在测试侧保留原处理器结果、暂缓本次task:list交付，实际观察加载中后放行，继续等待三个正式读取成功返回及最终投影，保留整库字节、原UNKNOWN／活动Lease、全部业务断言和原90秒／默认断言门限；未改生产逻辑或TASK-871。受影响lint／桌面typecheck通过，真实Electron2/2（1.7分钟）通过。相对f810只改真实桌面spec及本任务两份记录，产品源码和所有Vitest输入完全不变，因此不重复完整unit，原18项失败和2条runner错误继续有效。第3轮已为最后允许修复；最后代码提交10ce9dc7be7ee666f468021a76185b163bf990d2（整树0ae77310488beb8e2fb3f9cd8ef43219a9c4c423）的两套实际CI已核对headSha，治理、Windows和PG16 job均success；第3轮受影响记录／范围／保全检查也通过。Windows实际日志为195文件、总1412项，1403通过／9项既定跳过，契约50/50、真实桌面2/2（12.6秒），442文件打包／启动／篡改拒绝／清理、合成凭据精确清理、自建进程树和阻塞I/O停止检查通过；PG16为13/13、零跳过，最新治理实际扫描429文档、34段冻结历史和Python69项。代码CI成功不解除本地18项失败、2条runner错误及BLOCKED状态，不提升正式候选或main。此后仅证据回填提交不能冒充该代码SHA的CI，亦不允许追加代码修复。
- 证据：[TASK-872精确范围](tasks/TASK-872.md)、[正式首页](../../apps/desktop/src/renderer/degraded-state.tsx)、[真实接线回归](../../apps/desktop/tests/renderer/home-capability.test.tsx)、[原生IPC及零写入](../../apps/desktop/tests/real-desktop/project-registration.spec.ts)。项目忽略目录.superpowers/task872-evidence保存baseline.json、red.json、review-red.json、duplicate-alert-red.json、target.json／target-final.json／target-verified.json、build.log、renderer-final.log、lint-final.log、typecheck-final.log、desktop-types-verified.log、contract.json／log、browser.log、electron.log／electron-final.log、unit.json／log及实际桌面截图；electron-first-review-trace.zip保留预期关闭失败，ci-first.json和electron-round3.log保留首轮CI及最后原生复核结果，不补造成功。最后代码实际CI：[10ce9dc治理](https://github.com/ziyange/SuperAssistant/actions/runs/46360315763)、[10ce9dc应用与PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46360315636)。TASK-871证据提交a99b45136ee0a2caab193109c9427328de539f25已核对实际headSha：[治理成功](https://github.com/ziyange/SuperAssistant/actions/runs/46348710569)、[应用与PG16成功](https://github.com/ziyange/SuperAssistant/actions/runs/46348710610)，实际unit1402通过／9既定跳过、契约50/50、桌面3/3、PG16为13/13及442文件打包、合成凭据、进程树／I/O通过。该结果仅属TASK-871独立分支，不解除其本地ack producer失败、REQUEST_CHANGES或第3轮停止边界。
- 遗留：本项独立功能已实现并有功能证据，但全量本地门禁未通过，尚未验收、未提升正式候选或合并main。TASK-871分支保持a99b451，正式候选保持70f0f13，main保持8b9f710；原WIP和冻结证据保全。正式授权执行／取消、可信安装／效果约束、H2／H3及集中UI/UX仍待完成。
