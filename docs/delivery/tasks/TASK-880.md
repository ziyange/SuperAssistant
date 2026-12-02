# TASK-880: 正式 Artifact 单条读取继承 Task 资格

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户要求持续完成UI/UX之前的内部功能及main合并前剩余项，普通已授权修复不重复确认；2026-12-02“继续”沿此目标推进。当前基线00dc2d0ac655e4d2c757a8f0075eeb16338515ed的本地及实际CI已通过；主目录隔离分支codex/phase-007-artifact-authority，第1轮。本项是已在开启外键的有效内存库复现的独立正式artifact:get鉴权缺口，不续用或重置TASK-871／872／879轮次。TASK-879已独立验收，原失败保留。

停止后定向诊断例外（2026-12-02用户明确批准）：当前第2轮BLOCKED和MAX3保持；清单仅增加migration-runner.test.ts，临时增加WAL失败用例分段日志，只运行一次该用例，结束后按哈希恢复原测试。原数据建立步骤、断言、外键、5000ms与旧失败不改；不重跑完整门禁／CI，不启动新修复轮次，不以诊断通过清除停止边界或宣称修复。已准备补丁位于忽略目录wal-timing-proposed.patch。

同环境CI计时例外（上述本地诊断结束后另获用户明确批准）：将同一补丁提交到现有候选分支，只触发一次完整CI用于收集失败环境分段数据。此为对前述“不重跑CI”的单次精确例外；第2轮BLOCKED／MAX3及全部旧失败和TASK-871／872上限不变，不改产品逻辑、原数据／断言／外键或5000ms。即使CI通过也不能据此宣称已修复，必须先分析阶段数据，不自动重跑或新开修复轮次。

## Requirement IDs
REQ-024, REQ-037, REQ-046, REQ-047, REQ-090, REQ-094, REQ-099

## Objective
正式artifact:get必须由主进程推导本地Owner、Task不可变来源及生产身份，并验证所选Artifact的Task／Project／Grant／WorkItem／Attempt血缘；调用方持有Artifact ID、Grant ID及checksum不构成读取权限。合法登记版本包括列表窗口之外的旧版本仍可读取相同元数据投影。

## Context Pack
LocalTaskArtifacts当前继承SqliteArtifactRepository未限定范围的get；projectArtifactForRenderer仅比较请求提供的Grant ID及checksum。基线内存探针中其他Owner的真实有效Proposal／Grant／Task／Artifact满足FK，列表拒绝但单条投影返回其名称／类型。使用现有模块及一致读事务补齐正式边界，低层内部仓库语义不变，列表和单条复用Task来源／生产元数据资格与原Artifact行级规则。DSH及真实外部连通仍暂缓。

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
- docs/delivery/tasks/TASK-879.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-880.md
- docs/delivery/development-log.md
- docs/architecture.md
- docs/security.md
- apps/desktop/src/main/artifact-ipc.ts
- apps/desktop/tests/main/artifact-authority.test.ts
- apps/desktop/tests/real-desktop/artifact-authority.spec.ts
- packages/persistence/tests/migration-runner.test.ts

## Forbidden Files
清单外文件，除上述一次WAL分段计时例外外的既有测试／fixture／超时／依赖／迁移／manifest／其他IPC及Renderer，所有旧Task／上限／失败记录、冻结审计、八份用户文件及旧工作树。不得导入旧Buffer／loader／registerHooks／原生点击夹具修复，不放宽断言、扩大skip或重跑刷绿，不改执行／取消／恢复／Team策略，不以本项绕过旧阻断。不得改存储位置或打开／下载／执行文件、连接外部服务或凭据。

## Interfaces / Contracts
保留ArtifactReadPort、artifact:get三字段输入、现有返回形状及AVAILABLE／DOWNLOAD_ONLY的MIME分类；它们仍不是文件内容／完整性或执行授权。正式主进程覆盖LocalTaskArtifacts.get；先查询当前本地Workspace内所选ID的最小Task身份，再在同一事务验证该Task与Artifact血缘后读取并投影描述符。未知及外部身份不返回描述符，所有错误统一ARTIFACT_ACCESS_DENIED；列表保持100／101窗口，错误统一原ARTIFACT_METADATA_UNAVAILABLE。单条不借列表分页查找，不改变底层内部SqliteArtifactRepository。

## Data Constraints
复用findLocalWorkspace、requireLocalTaskAuthority及validateLocalTaskMetadata，无缓存或平行状态源；锁定／歧义／无Owner及来源／目录矛盾均拒绝。原Protected重关联Legacy或另一绑定预留Grant／WI／Attempt仍否决，合法Protected登记元数据不解密。复用列表现有Project／Grant／WorkItem父Task／Attempt父WI及Protected原WI／Attempt和字段类型／摘要／大小规则。最小身份查询不读取名称、位置或payload；失败在描述符查询之前或行级验证时拒绝。读取零写入，原Attempt／回执／Grant／Lease／Outbox保留；MIME、历史窗口及版本独立性不变。

## UI Constraints
不修改五导航、布局／文案／组件或preload。正式桌面用已有Artifact列表及直接IPC证明：旧卡片／旧成功结果不授权后续读取；拒绝不显示新元数据，合法列表和重启可用。UI/UX集中阶段保持在内部闭环之后。

## Implementation Requirements
先新增有效SQLite与正式旧构建反例并观察RED，FK及不可变触发器开启。只在现有artifact-ipc模块抽取原行校验、复用Task共享资格并覆盖正式get。未知与外部ID不能通过Caller的Grant／checksum“声明”授权；元数据读取不证明内容已验证。只同步变化的工程事实，人工结果归并唯一DEV-880。

## Test Requirements
覆盖合法Legacy／Protected、空／未知／其他Owner／锁定／歧义，缺注册表、Agent／Function及Task来源冲突；原Protected合法Legacy重关联，其他绑定预留Grant／WI／Attempt；跨Task／Project／Grant／WorkItem／Attempt和非法字段，旧版本超过101窗口、重复读取、MIME回退及数据库故障。断言零写入及原回执／Lease不变，作用域或来源拒绝前不查询完整Artifact描述符，不读取protected_payloads／执行输出或文件。新快照用Node严格字节比较，旧测试原样保留。真实Electron覆盖未信任的匹配三字段跨Owner调用、缓存期间来源改变的再校验和合法重启。一次最终独立审查，至多一次集中修正；正常Windows环境运行生产build／lint／全typecheck、非零Adapter扫描、完整unit／contract、Electron／浏览器、规范唯一临时目录的443资源包及原生检查，依序治理、精确提交及实际SHA CI。门禁失败先定位并停止，不原样刷绿；编排须使用既有安全参数契约，不改产品守卫。

## Acceptance Criteria
匹配ID／Grant／checksum不能跨Owner或绕过原不可变身份／Artifact血缘。合法新旧登记版本保留原投影，单条不受列表截断影响；列表和单条同源资格，无新持久状态／内容解密／文件效果。真实桌面及完整门禁直接证明，不用纯模块测试宣称用户闭环完成。

## Done Definition
有效RED→GREEN，一次独立审查及有界修正；所需本地和实际CI成功、DEV-880真实写回后才验收。MAX_ITERATIONS=3不重置；完整门禁任何失败停止，不借新任务继续同一问题。本项不是完整Artifact内容收集／验收／修复或H1–H3交付；main仅在全部适用条件满足后处理。

## Risks
继承内部仓库的未限定get不能充当IPC授权；请求的Grant／checksum是未信任声明。只修Renderer或只验证列表会保留直读绕过。共用资格不能截断未显示版本或把历史状态误当执行许可，低层字段转换不能掩盖错误血缘。

## Output Required
正式Artifact单条及列表的Task继承资格、当前反例／真实桌面、完整检查及同一中文成果记录；旧WIP／资料／失败／上限保全。

## Execution Plan
- [x] 有效数据库及旧正式入口RED，保留合法／列表拒绝对照。
- [x] 共享既有资格与行规则、目标及新构建正式桌面GREEN。
- [x] 唯一最终审查、一次集中修正、完整门禁与顺序治理、精确提交和实际代码CI。

## Current Gate
BLOCKED — 第2轮收尾候选c677b443ca330a2f7678dccaf9a44d558befc060的Windows实际CI在完整unit失败：WAL迁移测试5024ms超过原5000ms，1706通过／1失败／9既定skip，后续contract未执行。代码c5e58cb的完整本地及实际CI成功保留，但不能覆盖本次失败；收尾本地治理、远程治理及PG16成功。543应用输入不变，尚无失败CI分段时序证明具体慢点；停止实现和main合并，不重跑刷绿、不改夹具或门限。MAX3及原轮次保留，当前仅记录失败；见同一[DEV-880](../development-log.md#记录-dev-880)。Daybreak对c677b44的独立静态扫描已完成，报告1项high／1项medium，可信发现执行及独立恢复证明仍有缺口，不能报安全通过或合并main。

获准一次本地定向诊断已执行并耗尽该例外：仅1项549.2113ms通过、20项未选，阶段总533ms、备份升级359ms；CI超时未复现。原测试逐字节恢复，543输入相同，不清除BLOCKED。后续仅允许Status中另获授权的单次同环境CI计时诊断，不启动新修复或额外重跑。
