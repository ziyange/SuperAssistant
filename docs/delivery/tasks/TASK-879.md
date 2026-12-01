# TASK-879: 正式历史 IPC 与 Task 目录的同源资格校验

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 4
user_confirmed: true
授权依据：用户要求继续完成main合并前的剩余内部功能，普通范围内修复不重复确认。基线6d25ae61c0f8f74f4f84cd8edd00fb1a42407365的完整本地及实际CI通过；根目录分支codex/phase-007-history-authority。第1轮实现及第2轮正式性能失败保留。2026-12-01用户通过结构化答复明确“授权 TASK-879 第3轮（推荐）”：允许现有17路径内减少身份元数据传输、原规则差分及一次针对性审查，只运行一次完整验证，再失败即停；MAX_ITERATIONS=3、旧TASK-871／872阻断和上限不变。此为本项单次集中修正停止边界的明确续授权例外，不重置第1／2轮。本项修复已在外键开启且foreign_key_check为空的当前内存库复现的历史直读资格绕过，不属于旧任务耗尽修复或旧夹具补丁。

第4轮明确续授权：2026-12-01用户结构化答复“授权这次有界收尾（推荐）”，同意本项MAX_ITERATIONS从3改为4，保留前三轮失败，允许清单仅增加display-settings-ipc.test.ts，修正迁移标题及当前链末版本期望34→35，在沙箱外按既有权限执行一次完整门禁，再失败即停。生产逻辑、旧夹具、超时／skip及TASK-871／872阻断和上限均不变；不新增审查循环、不重置计数或新开任务绕过。

## Requirement IDs
REQ-024, REQ-037, REQ-045, REQ-049, REQ-090, REQ-091, REQ-094, REQ-098, REQ-099

## Objective
history:list在读取任何活动／人工历史前，与正式Task目录使用同一套本地Owner、不可变来源和生产身份资格。旧卡片缓存、当前Proposal合法重新关联或缺来源注册表不能绕过；合法历史继续按需读取。

## Context Pack
LocalTaskHistory目前只检查Task／Project的Workspace归属，Task目录已采用不可变来源及生产目录验证。当前合成库中注册表不可用、或另一Protected绑定预留当前WorkItem时，Task目录拒绝而历史仍返回活动。复用已有模块及同一一致读事务，将Task目录现有生产元数据校验抽为共享函数，避免两份资格逻辑；不读取Protected内容、不增加状态源或执行权限。DSH及真实外部连通仍暂缓。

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
- docs/delivery/tasks/TASK-879.md
- docs/delivery/development-log.md
- docs/architecture.md
- docs/security.md
- apps/desktop/src/main/local-workspace.ts
- apps/desktop/src/main/task-ipc.ts
- apps/desktop/src/main/history-ipc.ts
- apps/desktop/tests/main/history-authority.test.ts
- apps/desktop/tests/real-desktop/history-authority.spec.ts
- docs/data-model.md
- packages/persistence/src/sqlite/migration-runner.ts
- packages/persistence/src/sqlite/migrations/035-task-identity-indexes.sql
- packages/persistence/tests/task-identity-indexes.test.ts
- packages/persistence/tests/migration-runner.test.ts
- packages/persistence/tests/proposal-authority-rebuild.test.ts
- packages/persistence/tests/protected-execution-migration.test.ts
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/tests/main/display-settings-ipc.test.ts

## Forbidden Files
清单外文件、所有既有超时／fixture／依赖／001–034迁移、旧Task与迭代状态、冻结审计、八份用户资料及旧工作树。上述三份持久化迁移测试只允许把“完整当前迁移链”的精确末版本34更新为35、连续历史长度34更新为35；第4轮新增display-settings-ipc.test.ts仅改对应迁移标题及当前链末版本期望34→35。旧034故障注入、033回滚及其他断言原样保留。不得导入旧Buffer／loader／registerHooks／原生点击夹具修复，不全局覆盖matcher，不降低断言或增加skip，不改Task分页、Decision／取消／恢复／执行／Team策略。main合并须全部适用条件满足后单独处理，不能以本项局部通过代替。

## Interfaces / Contracts
保留history:list的Task-only输入、HistoryRendererProjection及preload形状，仍返回每类最近100项及truncated。共享校验函数放在现有local-workspace模块，保留目录原资格语义；第3轮共享SQL返回五字段及关系位，逐项原规则用差分oracle校验，目录分页／状态／Protected元数据投影保持。历史主进程在一致读内先requireLocalTaskAuthority再调用同一生产元数据校验；任一资格不明统一TASK_HISTORY_UNAVAILABLE，不能将缺表原始错误或伪造空历史返回Renderer。

## Data Constraints
本地Owner唯一活动未锁定Workspace；来源注册表、当前Proposal／Grant及原不可变Protected Task／Grant／WorkItem／Attempt绑定必须一致，原Protected合法重挂Legacy也须拒绝。复用目录原生产身份规则：WorkItem Agent Workspace、Function Agent、Legacy根Agent／Function归属、Protected envelope绑定profile／版本／原WI／Attempt及登记状态。资格失败在任何历史SQL之前拒绝；零持久写入，Grant／Attempt／Outbox／Lease／回执保留。合法暂停／归档与过期历史仍可读，不授权执行。保留既有活动关联过滤、人工历史来源匹配和101候选窗口，不借本项改变旧记录语义。

## UI Constraints
不改五导航、布局或历史组件。正式桌面旧Task卡片上的加载按钮仍须重新校验主进程资格，失败展示既有错误状态；不从卡片缓存或旧成功结果推断权限，不增加恢复／重派动作。

## Implementation Requirements
先在当前实现新增有效SQLite反例并观察RED，所有外键开启，不关闭不可变触发器。目录元数据校验由共享模块的两端调用，第3轮只按末节具体设计压缩字段，保留原SQL／JS规则作为测试oracle；性能RED为第2轮原版本化基准的201.7779ms失败。不得调用目录投影额外读取目标内容，不新增持久字段或平行状态，只同步发生变化的工程事实。

## Test Requirements
覆盖合法Legacy／Protected原身份、空历史、暂停归档、未知／其他Owner／锁定／歧义、缺注册表、生产Agent／Function错配、Protected合法Legacy重关联、另一绑定占Grant／WI／Attempt、Protected绑定／额外Attempt矛盾及数据库故障。断言失败前零历史SQL、全库字节和原回执／Lease不变；同时验证Task目录等价拒绝。真实Electron正式IPC验证旧卡片缓存期间插入合法数据库允许的矛盾、直接调用与加载按钮均拒绝、零写入；合法原Attempt历史重启可读。新快照使用内置严格字节／Buffer断言，保留旧测试。一次最终独立审查，最多一次集中修正；生产build／lint／全部typecheck及非零Adapter覆盖、完整unit／contract、Electron／浏览器、适用原生检查及顺序治理、精确提交和实际SHA CI。完整门禁出现失败先诊断根因，不原样刷绿或扩大旧夹具范围。

## Acceptance Criteria
来源或生产身份矛盾不能通过正式历史IPC获得活动／人工历史，Renderer旧卡片不构成权限；合法历史与100／101窗口兼容。Task目录和历史共用同一资格逻辑，读取零写入，实际桌面和完整门禁证明结果。

## Done Definition
有效RED→GREEN，保留第1轮唯一最终审查及第2轮一次集中修正；用户明确续授权第3轮一次针对性审查及有界修复，其唯一完整验证已失败并保留。随后明确授权第4轮仅修正遗漏的末版本／标题及执行环境，只有一次完整本地验证，再失败即停；所需本地和实际CI成功才验收本项，事实与唯一DEV-879同步。MAX_ITERATIONS=4，不重置前三轮，旧任务原阻断不变；本项不是正式执行／恢复／Team或H1–H3完成。

## Risks
Task父Proposal可变，单查Workspace不足以证明原不可变来源。抽取共享代码须逐行保持目录原规则，不能在历史读取中加载Protected目标／凭据。历史读取不等于原Attempt已对账、终止或验收。

## Output Required
正式历史同源校验、共享元数据验证、当前反例及真实桌面证据、完整门禁与同一中文记录。

## Execution Plan
- [x] 有效SQLite与正式旧入口复现，保留目录拒绝对照。
- [x] 共享校验等价抽取、历史接入、第1轮目标与正式桌面验证。
- [x] 完整门禁及顺序治理、精确提交和实际代码CI回填；保留第2／3轮及第4轮调用中止。

## Current Gate
PASS — 已验收代码候选0f26228adcc5662abd6dd1407854b3b3f9a103f2：第4轮完整应用门禁、获准调用续跑、干净副本依序治理及实际SHA的治理／Windows／PG16 CI均成功。代码CI证据绑定首次实际运行，不借用基线结果；见同一[DEV-879](../development-log.md#记录-dev-879)。本次仅回填真实结果，回填提交自己的CI另行核对；MAX4及所有原失败保留，main未合并，不等同H1–H3或完整REQ-091验收。

## 第2轮精确范围修订（集中修正，范围审查通过）
第1轮历史资格目标83/83、正式Electron3/3及唯一最终审查通过，但当前版本化目录基准p95为218.931ms，未满足200ms；完整门禁未启动。固定ABBA对照中基线同样超标，同库分段测量表明主要耗时来自身份元数据SQL；EXPLAIN显示每次读取临时构建work_items(task_id)及execution_attempts(work_item_id)覆盖索引。仅内存库的预先固定两种索引实验保持所有1万任务可达、详情断言及读取字节不变，普通索引p95为157.614ms，覆盖索引121.988ms。证据在忽略目录.superpowers/task879-evidence，原始失败和基线对照保留。

沿现有内部修复授权精确增加以上八路径，不提升MAX_ITERATIONS=3，不重置第1轮。集中修正仅新增035两条非唯一覆盖索引：work_items(task_id,work_item_id,agent_id,function_id)、execution_attempts(work_item_id,attempt_id,state)，在已有启动迁移及备份事务中安装；读取中不建索引，不修改表、行、外键、触发器或旧迁移。运行时manifest仅增加035的build资源登记，不改既有项或依赖哈希。补已有034持久库升级、备份可恢复、重复启动无迁移、两条索引中途故障整批回滚及身份查询无临时索引证据；三份既有测试仅同步当前链末版本常量。先新测试RED，再实现并运行不改门限的正式目录基准、受影响目标、完整门禁及顺序治理。范围审查只判断本次迁移修订，不重开已完成的唯一最终代码审查，不追加第二次最终审查或扩散修复；若失败先定位并保留，不能刷绿或无限扩大。

原独立审查者只读范围审查通过，要求证明第二条失败前第一条已创建、034备份实际恢复、重开不追加备份及零读取DDL。035为向前升级；旧程序不直接打开035，回退使用保留的034备份。此修订不是新的重大架构或执行权限；未改变旧上限或扩大执行能力。

## 后续只读诊断与第3轮方案（用户已明确续授权）
用户“继续”后仅核对现场并做固定24页的只读诊断，不重跑完整基准或门禁、不修改源码。当前正式生产查询计划确实使用035两条覆盖索引；每页仍向JavaScript返回约1万条authority、1万条metadata和1万个排序ID。此次诊断authority／metadata查询中位数约26.959／46.504ms，100项页面投影0.948ms，JavaScript其余阶段约5.482ms；测得26次GC共119.300ms、最大7.915ms，不能据此证明原尾延迟的唯一原因。预先固定九次读取模式对照中object／raw／raw-iterate中位数为46.517／54.283／57.611ms，换返回容器没有改善证据，拒绝该猜测。上述仅是定位资料，原201.7779ms失败及BLOCKED保持。证据追加在.superpowers/task879-evidence/readonly-diagnosis，不覆盖旧结果。

候选第3轮仅限已有17路径，MAX_ITERATIONS=3及第1／2轮保留：研究把共享元数据资格判定留在SQLite同一一致读中，减少对JavaScript重复传输与分配，只返回必要的矛盾／Protected原状态等最小元数据。不改变全目录验证、传入authority Map对应关系、原绑定否决、合法Legacy／Protected结果、分页、状态或200ms预算；不新增缓存／状态源，不做读取DDL，不再添加迁移或索引。实现前以原JS资格规则为差分对照，覆盖合法／错误身份、空值／类型、未知状态／缺失关联／额外Attempt／保留键和故障，证明失败原子性、零内容读取及零写入；新SQL的逻辑等价性须一次有针对性的独立审查。只有差分与原反例通过才允许一次固定输入完整验证；失败立即停止，不再次追加集中修正、审查或重跑。第三轮具体最小SQL方案须由只读证据和差分验证支持，不能仅凭本候选文字判定已批准、实现或通过。

上文诊断时尚未获准执行；随后用户明确批准第3轮及针对性审查例外，依据见本Pack授权段。现在仅执行第3轮，不把旧“继续”倒记为批准，旧TASK-871／872上限及阻断不变。

第3轮最小设计：保留原连接范围及全部Task扫描，只把重复目录／绑定头关系比较计算为SQL布尔位，逐行返回Task／WorkItem／Attempt／state及关系位五字段。JavaScript继续验证规范Task ID、原authority Map存在与分支、WorkItem真实性、Attempt类型／状态和原Protected WI／Attempt精确关系，返回原Protected状态Map。SQL以显式text类型和BINARY比较保留原JS严格字符串相等；数字绑定版本及NULL使用明确CASE，不能将SQL UNKNOWN当作通过。既有模块、同步读事务、Map和调用签名保留，不修改分页／来源守卫／Proposal／Grant／Lease／回执／状态、不改变035或新增索引。原19字段SQL及JS谓词仅冻结在新增测试文件中作为差分oracle，覆盖合法FK库及不同参数／Map输入；不得依赖Git历史或改生产状态来通过测试。

## 第3轮实际停止与根因对照
第3轮目标8文件242/242零skip；原实现控制100/100、成对BLOB三项筛选控制3/3（另100项未选，不是完整结果），一次针对性审查Critical／Important／Minor均0。完整固定输入541文件的生产构建81.195秒、lint／全部typecheck通过，正式目录100页p95=179.9383ms／max=200.7064ms，详情20次p95=2.3608ms；1万任务可达且读取字节不变。随后完整unit759.683秒、40失败，流水线立即于该命令结束后停止，未重跑。源码541文件SHA前后相同。

确定的问题一：本轮执行器误将整套Windows功能测试启动在受限沙箱内。相同最小脚本在沙箱内自身127.0.0.1连接EACCES／taskkill自有树exit1，在沙箱外两者成功；另一相同平台探针在沙箱内junction为EPERM、Git shell非零退出、既有WinCred纯命名空间验证被AuthorizationManager拒绝、随机不存在的TestAddon引用只读查询失败，在沙箱外均成功。两边PowerShell LanguageMode均为FullLanguage，不能错误归因于ConstrainedLanguage。没有改变系统审计／防火墙／执行策略／证书，没有创建凭据或访问真实凭据；只读查询的随机测试引用不存在，所有自有进程树及探针junction确认清理。原恢复fixture在原生凭据创建前先写预留manifest，创建失败时没有FIXTURE_KEY回传；父进程cleanup的“manifest changed”是保全不确定身份的次级拒绝，不能移除守卫或清理其保留资料／未知凭据。

确定的问题二：新增035后，apps/desktop/tests/main/display-settings-ipc.test.ts仍有一处完整当前迁移链的精确末版本{version:34}，此前只扫描了带空格格式而遗漏该紧凑写法。它不在现有17路径，尚未修改。沙箱外一次固定最小诊断只选原fixture normal及该末版本用例：normal通过，末版本仍因35≠34失败（1通过／1失败／11明确筛选未运行），不能将全部40项笼统当环境失败或把这次诊断当验收。所有证据在.superpowers/task879-evidence/round3，原unit完整报告及STOPPED保留。

## 第4轮收尾范围（候选后获用户明确授权）
若用户明确续授权，才将MAX_ITERATIONS从3提高为4，保留第1–3轮原计数及失败；精确增加第18路径apps/desktop/tests/main/display-settings-ipc.test.ts，仅把“forward 33 to 34”标题改为“forward 33 to 35”、当前完整迁移链末版本断言{version:34}改为{version:35}。不改该文件旧034故障注入、033回滚、字节／业务数据／备份／CAS断言、fixture或超时，不改任何生产逻辑、迁移或其他测试，不导入旧夹具修复。对上述同一源码／断言修正后的固定输入，仅在正常Windows执行环境运行一次完整本地门禁及按顺序治理；适用本机临时连接、自有进程及测试命名空间操作沿既有授权，无真实外部服务或敏感凭据。不新增审查循环或再修生产代码；任一失败立即停止，不第5轮、不刷绿；实际SHA CI仍须真实执行后判断。该候选本身不构成批准，main合并条件及旧TASK-871／872上限／阻断不变。

上段为请求批准时的候选原文；随后用户明确批准，依据见本Pack第4轮授权段。现在只实施该范围，不倒改当时的阻断证据。

## 第4轮打包调用安全中止与待批准的续跑
第4轮修正Settings标题／末版本后目标9/9；与第3轮541个固定输入相比只有该测试文件变化，生产源码不变。正常Windows环境完整unit203文件1676项为1667通过／9既定skip、零失败，严格汇总通过；原40项本轮均未再现。contract50/50零skip、Codex15源／16测试与DSH9源／12测试、完整Electron13/13、浏览器13/13通过；目录p95=83.0919ms／max=87.7123ms、详情p95=1.7953ms，全部任务可达及读取字节不变。

辅助脚本错误地传入runtime/package-fixture，既未创建输出目录，名称也不符合打包器既有约束。package-fixture.mjs第107–113行在任何暂存／复制／制作前验证：输出必须是当前os.tmpdir()的直接子目录、已存在的空普通目录，且名为sa-package-output-[a-z0-9]+。此次0.141秒即UNSAFE_OUTPUT_PATH拒绝，属于调用参数安全中止，未生成包，不是应用断言或完整性检查通过。执行器承担该调用错误，不修改打包守卫、已通过的测试、源码或门限。

待明确批准的最小方案：保持MAX_ITERATIONS=4及18路径，不增加第5轮源码修复；只纠正忽略目录中的门禁辅助调用，使用Node解析的规范临时根，创建唯一sa-package-output-<UUID十六进制>空普通目录，按原命令制作／验证临时包，然后执行此前尚未开始的三项原生检查及顺序治理。先核对541输入SHA不变，保留原progress.json／STOPPED.json；已通过的build／lint／typecheck／性能／完整unit／contract／Adapter／Electron／浏览器不重跑。只续跑这一回，任一后续失败立即停止；此文字是待批准方案，不自动解除“再失败即停”。实际SHA CI及main合并条件保持，旧TASK-871／872上限及阻断不变。

调用更正续授权：2026-12-01用户在上述具体续跑问题和未合并状态说明后答复“继续”，授权执行这一已明确限定的方案（PACKAGE_INVOCATION_RESUME_APPROVED）。只对调用安全中止作一次续跑，不扩18路径、不改产品源码、不提高MAX4或删除既有失败；任何后续失败立即停，实际CI仍以实际SHA结果判断。此批准不倒改前三轮或原中止发生时的状态。
