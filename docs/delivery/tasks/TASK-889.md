# TASK-889: 原Attempt文件效果Broker与收束凭据

## Status
IN_PROGRESS
PHASE: PHASE-007
MAX_ITERATIONS: 7
user_confirmed: true
2026-12-08按用户继续合并前内部功能的要求细化原架构单元二。基线21f904798efe1de24583caeafbb9221e8dca5938，主目录codex/phase-007-confined-runtime。用户已明确批准20精确路径、新功能MAX3及新建自有私有IPC对象的必要权限；第5轮／MAX5已停止，原第1／2／3／4轮失败保留。此项实现新的效果边界，不重开TASK-888或旧ACK／WAL；原失败、BLOCKED及原MAX3／MAX4不变。本项三轮只属于新Broker功能，不授予任何旧诊断或修复预算。

## Requirement IDs
REQ-021, REQ-025, REQ-037, REQ-094, REQ-095, REQ-099

## Objective
让已批准的原Protected Attempt通过受控本地通道完成真正的FILE_WRITE，并在授权撤销、输入冲突、通道失败和停止交错时拒绝新效果，形成不可伪造的排空凭据。该凭据只证明本Broker已接纳效果收束，不能独自授权业务终态或释放Lease；后续正式启动与可信终态事务必须同时认证安装、原Owner及其他独立证据。

## Context Pack
[原批准架构](../../superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md)单元二。当前正式授权只创建队列；NativeConfinedOwner.stop仍为TERMINATED_UNVERIFIED，main没有正式执行器。固定0.121.0的dynamicTools／item/tool/call为experimental，ADR-002禁止生产采用。拟用标准MCP stdio桥接到main私有Broker，不改App Server基础stdio协议。当前活Proposal只批准codex-file-write／FILE_WRITE／project WRITE，明确禁止COMMAND、NETWORK、EXTERNAL_WRITE、CREDENTIAL；本项不扩大原Grant，也不全局删除Shell／网络／插件能力。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/requirement-traceability-matrix.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/adapters/codex.md
- docs/api/sai.md
- docs/delivery/phase-007-integration-recovery.md
- docs/delivery/tasks/TASK-887.md
- docs/delivery/tasks/TASK-888.md
- docs/superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-002-codex-app-server-stdio.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- apps/desktop/tests/main/recovery-service.test.ts
- apps/desktop/native/process-owner-addon.cc
- apps/desktop/native/binding.gyp
- apps/desktop/native/protected-mcp-bridge.cc
- apps/desktop/src/main/native-confined-owner.ts
- apps/desktop/src/main/trusted-runtime-installation.ts
- apps/desktop/src/main/protected-proposal-authority.ts
- apps/desktop/src/main/protected-effect-broker.ts
- apps/desktop/src/main/protected-broker-transport.ts
- apps/desktop/tests/main/protected-effect-broker.test.ts
- apps/desktop/tests/main/protected-broker-transport.test.ts
- apps/desktop/tests/native/protected-mcp-bridge-test.cjs
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/scripts/package-fixture.mjs
- apps/desktop/tests/native/package-fixture-smoke.cjs
- docs/delivery/tasks/TASK-889.md
- docs/delivery/tasks/TASK-888.md
- docs/delivery/development-log.md
- docs/security.md
- docs/architecture.md
- docs/adapters/codex.md
- docs/requirement-traceability-matrix.md
- docs/superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md

## Forbidden Files
清单外路径；全部旧SQL和冻结审计；旧耗尽任务／原ACK、WAL、Buffer或loader夹具；三个旧脏树及8个用户资料。TASK-888只接纳既有实际CI结果回写，不改变其范围、状态、轮次或执行预算。不改系统证书、信任、审计、防火墙、已有目录Owner／DACL，不安装服务，不运行真实Codex／DSH或使用真实凭据。不把本项用于取消旧阻断或main合并。

## Interfaces / Contracts
原生Owner只向main交付本实例的本地Broker通道capsule；不可由路径、PID、JSON、调用方布尔或普通JS对象构造。私有端点创建后不可接管，连接时核对实际客户端进程句柄、原LPAC包SID、Job成员资格及固定桥接镜像；端点名称只是定位符，不作为认证秘密。固定桥接程序只转发有界UTF-8换行MCP消息，不执行命令、不读平台DB／WinCred。

main的ProtectedEffectBroker消费原scope／claim以及受验证安装、Owner与审核基线worktree的原实例绑定，不能接受renderer提交的授权快照。安装或归属缺失时零通道、零文件效果。复用ProtectedProposalAuthority的独立MAC／当前身份验证，新增主进程私有同步最终守卫；不能把verifyClaimedContext布尔当持续授权。协议只暴露本Grant实际支持的sa_file_write，参数为相对目标、内容及请求标识，不允许调用方替换Attempt／Grant／fence／根路径。

每次效果在主进程最终即时事务中重读原绑定、Claim、Grant、Lease／fence、有效期、注册和worktree；同步受控文件操作期间不让出JS执行，不在事务中await。request ID与完整参数摘要绑定，同ID同内容只返回原结果，同ID不同内容拒绝；容量满拒绝而不驱逐未收束请求。文件操作或事务提交不确定时保持原Attempt隔离及Lease，不重发、不假报未发生副作用。重启丢失内存记录时原Attempt只能对账，不能依此自动重放。

stopAccepting立即拒绝新请求，等待全部已经接纳的文件句柄／操作明确结束后才形成main-only opaque排空凭据；失败、断连、超时、未知句柄或清理不确定不能形成完整凭据。凭据固定原Attempt／claim／Lease fence／worktree／安装／Owner身份，调用方不能自行补造。此凭据不是终态证明或第二套Task状态源。

## Data Constraints
不新增SQLite迁移，不改原Task生命周期、旧终态约束、审批MAC域或回执。Broker在途索引仅是有界IO记账，不成为持久任务状态。平台状态仍由原DB决定。文件效果可能已发生而事务失败，必须如实隔离并保留Lease，不声称SQLite回滚能撤销文件写入；没有可认证持久结果不得重启重派。路径与正文不进入普通日志，不存储密钥或真实凭据。

## UI Constraints
本项不修改renderer、导航、正式确认内容或现有IPC，不开展集中UI/UX。后续接入正式proposal:authorize及task:cancel-running前必须另有完整启动和可信终态方案；本项结果不能被界面展示为完整执行或取消完成。

## Implementation Requirements
1. 先验证私有管道跨主进程／本Attempt LPAC的真实访问边界；只为本次新建对象设置显式DACL及必要低完整性标签，不授予通用网络能力、ALL APPLICATION PACKAGES或其他Attempt访问。使用唯一名称、首次实例及拒绝远程连接，任何命名空间／访问不确定保持关闭，不回落localhost TCP或改系统策略。
2. 在既有原生Owner中加入原实例通道及桥接镜像角色，实际进程／Token／Job／镜像固定不放宽。桥接文件必须属于独立认证运行闭包；unsigned打包选择清单不代替可信安装。缺少真实生产签名／bootstrap材料仍阻止正式启用。
3. MCP遵循2025-06-18 stdio换行JSON-RPC及初始化／tools/list／tools/call，不使用experimental App Server方法；main私有管道是桥接内部细节，不冒充upstream扩展。消息最大1MiB、最多8个在途文件效果、每Attempt最多256个去重请求，不接受取消请求来自动宣称文件效果已终止。
4. 只写本Attempt已审核worktree内的普通文件。以既有原生句柄／相对打开／身份固定能力扩展安全写入，拒绝路径穿越、绝对路径、ADS、设备名、重解析点、硬链接别名及.git元数据；不以先lstat再按字符串重开替代最终句柄校验。原项目、平台数据及相邻文件始终不在本项写入范围。
5. 给当前FILE_WRITE Grant提供真实成功效果；COMMAND／NETWORK／插件请求在该Grant下因未批准拒绝。保留这些能力的后续扩展边界及现有模块，不以全局禁用工具取得通过。不得把仅文件子集宣称为全部能力围控完成。
6. 内联TDD、一次独立安全审查、最多一次集中修正。允许清单22精确路径，修改前固定已有WIP／用户资料／旧树及生产输入指纹。原TASK-888原生／安装既有断言保持；不通过改旧失败用例、加skip或延时消除问题。

## Test Requirements
真实自有LPAC桥接完成合法连接及一次获准文件写入；其他Attempt SID／Job、伪造capsule、错误镜像、名称抢占、远程／未知客户端均拒绝且不写文件。完整原Proposal／MAC／Grant／Lease／fence／注册／基线替换、过期和跨Workspace反例必须保留原DB与Lease；直接子进程越界文件／网络仍拒绝。

覆盖同ID同内容幂等、同ID改内容冲突、8／256有界容量、非法MCP／超长帧、断连、文件身份替换、停止与在途写入交错、失败提交、原句柄关闭不确定以及重启不重放。至少一个正例必须来自真实受限进程经桥接到主进程实际写文件，不能只有解析器或注入布尔测试。源码中新增每一有效拒绝控制各一次RED／GREEN；审查发现只允许一次集中修正，三轮不得重置。

目标及必要静态通过后固定提交，只运行一次完整生产build、lint、全部非零typecheck、完整unit／contract、真实Electron与浏览器、包装／原生／数据库／安全／恢复检查，再按quality-gate顺序治理及同SHA实际CI。完整门禁失败即停；不增加旧9精确延期、不降低原200ms或其他门限，零扫描／零测试／额外skip不能报绿。原ACK不作定向重跑，完整套件中的历史结果如实区分。

## Acceptance Criteria
原MAC与当前数据库门禁下，一个真实本Attempt受限进程能经认证的私有MCP通道完成合法文件效果；越权、换绑、重复冲突和停止交错失败关闭。停止后只有全部已接纳操作明确结束才取得不可伪造排空凭据，原Task／Lease不因本凭据自行终结。生产bootstrap及正式启动条件缺失仍明确拒绝；不能以本项宣称完整用户闭环或可合并main。

## Done Definition
当前明确批准的22路径内可运行Broker文件子集、真实OS正反证据、一次安全审查与集中修正、完整本地和实际CI、同一DEV-889一次成果记录。DEV-888仅保留既有实际比较结论和旧失败；本项验收不改变TASK-888／871／872／881／882阻断。后续正式IPC启动及可信终态／Lease事务继续按原架构推进。

## Risks
LPAC命名空间／私有管道兼容性尚未实测，不能先验承诺可用；失败不得增加通用能力或放宽DACL。句柄固定、客户端身份和桥接镜像都须独立验证，名称／路径／Job单项均不足。文件和SQLite不是分布式事务，故障可能保留已授权但结果未知的文件效果；此时隔离及不重放优先。可信安装材料与真实Codex兼容性仍是独立门禁，DSH和UI/UX继续延期。

## Output Required
有真实受限进程正例的原Attempt文件效果Broker、认证通道及保守排空能力，准确的失败／未知结果和后续终态前置条件；不能只有文档、解析单测或全部工具禁用。按独立成果一次更新原DEV-889，保留所有旧证据及原MAX3／MAX4。

## Execution Plan
- [x] 私有通道、跨Attempt否决与原实例能力控制RED／GREEN。
- [x] 原审批与当前fence下文件效果、幂等、停止／排空及未知结果RED／GREEN。
- [ ] 一次安全审查与集中修正，完整门禁、同SHA实际CI及同条目收尾。

## Current Gate

用户批准第7轮／MAX7，仅新增恢复服务测试至23路径。两处完整数据库快照改用原生逐字节相等比较，保留5000ms和全部恢复断言。针对性验证后一次完整门禁及实际CI，旧任务上限和阻断保留。以下为历史。

第6轮／MAX6完整门禁在950274b停止，BLOCKED。构建、原生预检、目录性能、lint、typecheck通过。unit中Broker 29项通过，恢复服务缺注册表用例8488ms超过5000ms，734通过、1失败后提前停止。无分段计时，未确定慢点。后续contract、桌面、浏览器、包装、原生全回归、顺序治理和实际CI未执行，未推送或合并。保留旧失败及上限，日志见.superpowers/task889-evidence/full-round6/unit.log。

以下为此前授权和执行记录。

第6轮／MAX6已获批准，保持22路径和所有旧失败与上限。恢复默认在线清单先验顺序，原包装9/9通过。自有TEMP短名与长名经同目录核对，原真实LPAC正例在resolved-name阶段复现同栈拒绝（其余28项筛选未运行）。仅在本任务夹具创建前解析TEMP长名，撤掉临时原生标记后，原生产模块短名环境29/29通过。原CI未记录路径，不能反推其实际TEMP。完整门禁和实际CI待验证，正式启动及可信终态仍未完成。

用户批准本任务第6轮／MAX6，保留原22路径和前五轮失败。恢复默认包装校验顺序，按固定阶段采证原生目录拒绝，有证据后针对性修正。目标通过后一次完整本地门禁及同提交实际CI，失败即停。其他任务阻断和上限不变。以下为第5轮历史。

2026-12-10获准UTF-8续行已执行，固定69500d2f5b2a318a76b4c14a0018a171ff59084c、22路径、第5轮／MAX5。应用和测试源码零修改，未重跑已通过套件；原解码失败及所有旧失败保留。本地剩余检查实际通过：离线包装及452文件smoke／启动／篡改拒绝／清理，合成WinCred、自有进程树与有界IO，MCP原生18/18零skip；依quality-gate顺序完成文档、233份Task Pack、99REQ追踪、5份schema、交付记录、34段历史范围、69项Python与diff检查。

随后仅一次推送69500d2并执行实际CI。[应用／PG16 Run](https://github.com/ziyange/SuperAssistant/actions/runs/48513195047)中Windows job149036431972 completed／failure，PG16 job149036432493 completed／success（13/13零skip）；[治理Run](https://github.com/ziyange/SuperAssistant/actions/runs/48513195053)的job149036431719 completed／success（34段历史范围、69项Python等）。三个job均从实际checkout日志核对完整69500d2 SHA。Windows的build、原生预检、包装、合成凭据、自有树／IO、真实Electron功能、lint和typecheck通过；unit219文件中217通过／2失败，2046通过／31失败／原9延期＝2086，后续必需凭据汇总及contract未运行。末次workflow列表查询连接器传输失败，结论依据已完成job元数据与原始日志，不把该查询错误报作CI状态。

31项分为两组。包装4项已确认是本次回归：默认在线路径把electronVersion(source)前移至stageInputs之前，原有故障输入不含根package.json，提前ENOENT遮盖原INVALID_RUNTIME_MANIFEST／UNSAFE_RUNTIME_INPUT／RUNTIME_DEPENDENCY_MISMATCH；不能导入旧夹具修复或降低断言。另27项全部在brokerFixture初始化的原生binding.pinEffectRoot处PROTECTED_EFFECT_DENIED，尚未到预期授权／文件／故障断言；现有日志未区分原生内部拒绝点，不能认定Owner／DACL、超时或路径根因。

纠正本轮证据复用错误：package-fixture.test.ts会复制并调用改动后的包装脚本，不能因测试文件未改而复用其旧unit结果。a3ae7ef的2077通过＋9延期仍是原SHA历史证据，不能宣称69500d2已完整本地unit通过；忽略目录原PASS.json保留，ci-round5/invalidated-reuse.json明确撤销整套本地门禁通过解释。新增6项离线控制没有覆盖默认在线拒绝顺序。本次未把原ACK／签名等未复现当修复。

已按“再失败即停”停止；仅只读分析及同一原记录回写，没有继续修源码、测试、探针、CI重跑、提交或main合并。当前BLOCKED，第5轮／MAX5及本次执行预算耗尽，原TASK-871／872／881／882等失败、阻断及全部上限保持。原始日志／实际元数据、result.json及STOP-AFTER-CI.json保存在.superpowers/task889-evidence/ci-round5；本次3份收尾记录仅本地未提交，不触发第二次CI。正式受保护启动、可信业务终态／Lease释放及既有安全门禁仍未完成，DSH暂缓、UI/UX后置。

以下为此前授权及原始失败历史，不恢复任何预算。

2026-12-10用户明确批准这一次UTF-8执行器修正续行：固定69500d2、22路径及第5轮／MAX5，不改应用或测试源码，不重跑已通过套件；仅显式UTF-8读取并以python -X utf8启动已准备执行器，保留原解码失败目录。只运行尚未启动的包装／原生／完整顺序治理，全部通过后一次实际CI；再失败即停，全部旧失败和阻断保留。本次不是第6轮，不恢复其他耗尽预算，尚未执行或报绿。

以下为原失败与既有授权历史。

2026-12-10第5轮剩余门禁执行器在启动任何包装／原生／治理命令前失败并停止：Path.read_text默认GBK读取UTF-8 unit.json，在字节9286处UnicodeDecodeError。旧报告按UTF-8解析有效，原2077通过＋9延期不变；581份输入及验证副本保持。根因为本次执行器漏显式编码，不是应用、归档摘要或测试断言故障。新增6项控制RED／GREEN及目标语法／lint／Pack／diff已通过，当前固定69500d2f5b2a318a76b4c14a0018a171ff59084c；包装、原生、顺序治理和实际CI本次调用均零执行，未推送／main。当前BLOCKED、第5轮／MAX5，保留全部旧失败及其他上限；不自行重启。

以下为此前目标与第5轮授权历史。

2026-12-10本轮目标状态：第5轮新增离线输入控制6项均有效RED后一次GREEN，原12项原生断言及包装清单／fuse／启动篡改断言逐段保留；两文件语法、目标lint、活动Pack与diff通过。实际离线成包正例、剩余原生／顺序治理和同SHA实际CI待执行。

2026-12-10当前：用户在第5轮离线包装具体提案后答复“继续”，本次按该提案执行。仅本Task MAX4→5，22路径不变；只改包装工具、原生测试及原3份记录。新增控制各一次RED／GREEN，任何非预期失败即停。按原验证副本581份原始输入SHA复用a3ae7ef第4轮已通过项，主目录LF与副本CRLF只作Git规范化核对，不改换行设置。只补未完成包装／原生／顺序治理和一次实际CI，不重跑旧ACK或已通过套件；前四轮及其他旧BLOCKED／上限保留。下述停止信息为历史。

2026-12-08第4轮唯一完整门禁已执行并在package-fixture失败停止，当前BLOCKED，第4轮／MAX4及完整预算0。候选a3ae7ef1b9eed3d536a1fc009e5a4728b51531f3：生产build、原生只读预检、目录性能（p95 160.0807ms／200ms、详情2.3407ms，10000任务可达且DB不变）、全lint、全部workspace typecheck通过；unit219文件，2077通过＋原9精确延期＝2086，汇总及两项必需合成凭据／原Attempt观察校验通过，未增加skip或出现Unhandled Error；contract50/50，Codex16源17测试／DSH9源12测试非零；真实Electron28/28、浏览器19/19零skip与flaky。包装命令104.4秒后fetch failed，之后包装smoke、WinCred／自有树／有界IO／新MCP原生全回归、顺序治理及实际CI均未执行，未推送或合并main。新CJS显式导入缺陷已由本轮同一完整lint通过验证修正；旧ACK本轮未复现不算根因修复。

只读分析确认包装器每次使用新建私有下载cache，实际依赖为packager内嵌@electron/get5.1.0 FetchDownloader；现有catch只保存error.message，不能从fetch failed确定DNS、TLS、代理或具体下载请求，不猜测网络根因。已发现本机现有37.10.3 win32-x64 ZIP（133848303字节），SHA256 af69b8a4326432a8bf655eb23f808dcff02bcb2555cac9667e72e943f53542e4，与锁定Electron npm包checksums.json一致；只读核对没有新网络请求或执行，也不构成生产信任。当前包装器不会自动使用该全局缓存；没有改下载器、代理、系统信任或包装源码。

以下为第4轮批准及此前历史，不恢复已耗尽预算。

2026-12-08最新明确授权：仅本TASK MAX3→4、22路径保持；应用已准备的两行Buffer／process显式导入，目标lint明确包含新增CJS。本轮含新增CJS的目标lint、Desktop typecheck、活动Pack和diff全部通过；随后固定新SHA，只执行一次完整本地门禁及实际CI，任一失败即停。前3轮失败、原完整门禁lint21处no-undef及全部旧任务BLOCKED／上限保持；没有产品、断言、时限、skip或Owner／DACL变更。下述第3轮耗尽信息为历史，仅本节明确第4轮新增一次预算，不重置旧任务。

2026-12-08最终完整门禁已执行一次并在lint失败停止，当前BLOCKED，第3轮／MAX3及本轮完整预算0。固定候选250c1c1586a0127c42f11233d65ce03ad8d30f12：生产build、原生只读预检、原200ms目录性能门禁通过（目录p95 101.1311ms、详情1.5427ms，10000任务全可达、DB不变）；全lint报新增protected-mcp-bridge-test.cjs中21处no-undef，全部来自漏显式导入node:buffer的Buffer和node:process。根因已对照现行ESLint推荐规则及既有原生CJS文件确认；此前目标lint清单漏掉本次新CJS，是本次验证遗漏，不是产品授权或旧ACK／WAL根因。已准备但未应用两行导入补丁，严格断言、超时、skip、Owner／DACL和产品逻辑均不改变。完整typecheck、unit／contract、Adapter覆盖、真实Electron／浏览器、包装／原生全回归、顺序治理及实际CI均未运行；没有推送或main合并。当前35/35主进程和12/12原生目标通过仅为局部证据。原22路径、第1／2轮及本轮全部失败、旧BLOCKED／MAX3／MAX4保留，不自动续修或重跑。

以下为此前执行中事实及批准历史，不恢复本轮预算。

2026-12-08当前：范围已明确批准为22路径，第3轮／MAX3、唯一一次独立审查及唯一集中修正不重置。审查C0／I6／M0的六项均已有对应修正；基线固定和源分支独立推进5项目标集成通过，重启不重放／真实MCP协议／关闭不确定保留Lease3项目标通过。原生元数据固定、短名、真实peer故障与自有关闭竞态、时间消耗及未知关闭保留句柄已取得目标证据；完整当前主进程目标35/35、原生12/12零skip通过。新观察器曾把归零句柄槽误计为持有、metadata RED的清理覆盖主错误及no-control-regex静态失败均保留，集中修正不改生产Owner／DACL、断言或时限。精确EXE物理解包已获批并应用，真实ASAR／原生固定探针通过；不是生产签名证明。完整项目门禁和实际CI仍未运行，唯一完整预算剩余1次。下段为此前20路径阶段历史，未完成措辞不覆盖本段事实。

第3轮／MAX3执行中，20路径及全部旧失败／BLOCKED／上限不变。真实LPAC私有通道、原Token跨Attempt拒绝、陌生静默客户端拒绝、连续消息及原MAC文件效果正例已各有目标证据。命名空间错误2、隐式FILE_READ_ATTRIBUTES导致错误5、同步管道双向串行阻塞均保留原失败；修正使用原子进程命名空间、原0x00100003数据DACL下的NtCreateFile及独立重叠IO，未增加能力或时限。过期许可准备会提交canWrite观察时间的原子性缺口已有有效RED，改为事务内抛出后GREEN。真实链路已验证文件写入／替换、同ID幂等、改内容冲突及排空后Attempt RUNNING／Lease ACTIVE；并非正式启动、可信终态或Lease释放。新夹具的额外Proposal字段和非规范Node注册路径失败原样保留，修正仅限本任务新夹具；原ACK／WAL／签名故障不据此宣称修复。身份／撤销等反例验证进行中，容量、停止／故障反例、独立审查、完整门禁和实际CI尚未完成。

以下第1轮启动及DRAFT段保存历史。

APPROVED — 用户明确批准本Pack及私有IPC必要权限；当前第1轮／MAX3，先做真实OS通道TDD。原DRAFT段保存为批准前历史，不作为新的权限限制。

DRAFT — 等待批准本20路径范围及仅对新建自有私有IPC对象授予本Attempt LPAC SID必要访问的权限。不修改系统ACL／证书／审计／防火墙，不创建真实凭据或外部服务；当前未改应用、未运行Broker测试或探针。本项不解除任何旧停止边界，也不授予正式业务终态／Lease释放或main合并许可。

## 2026-12-08 明确批准的有界修订

用户批准20→21，仅新增apps/desktop/scripts/package-fixture.mjs，精确桥接EXE来源／目标与物理解包；不扩大其他EXE。用户同时明确批准运行期按原Proposal批准的审核worktree、Git元数据与commit固定基线，启动前原项目HEAD仍必须一致；运行期该基线、登记／快照／授权改变均拒绝新效果。源分支移动不替换已审定基线，后续验收／合并必须重新核对和审阅。此为ADR-004隔离基线的明确实施边界，不以多次读取或目录监听假装原子固定。仍为第3轮／MAX3，一次审查已使用，原一次集中修正继续，完整门禁预算仍只有一次且尚未运行。原20路径批准及第1／2轮失败保留为历史，不解除任何旧阻断。

## 2026-12-08 包装验证范围明确修订

用户明确批准21→22，仅新增apps/desktop/tests/native/package-fixture-smoke.cjs，将严格解包集合增加已批准的固定桥接EXE；保留原三个成员及启动／篡改拒绝／清理断言。此为新桥接布局契约同步，不导入旧故障夹具，不放宽超时或skip。第3轮／MAX3、一次审查与集中修正、完整门禁剩余1次及全部旧失败／BLOCKED／上限保持。此前21路径段保留为批准历史。

## 2026-12-08 用户明确批准的第4轮有界收尾

用户批准原计划中的第4轮方案，仅本Task MAX_ITERATIONS从3增至4、精确22路径不变。只应用已准备的两行显式Node导入；目标lint必须包含新增CJS，静态通过后固定新SHA，一次完整本地门禁及实际CI，任一失败即停。保留前三轮失败及全部旧任务BLOCKED／轮次／MAX3／MAX4，不新增功能或重开旧ACK。此前“原三轮不得重置”保持为历史限制，此明确一次收尾不授予其他修复预算。

## 2026-12-10 第5轮离线包装方案续行授权

用户对上一轮唯一待决定的第5轮具体提案指示“继续”，本次按该有界方案将本Task MAX_ITERATIONS从4增至5，保持22路径。修改仅package-fixture.mjs、protected-mcp-bridge-test.cjs、本Pack、原DEV-889与原计划。新增可选--electron-zip，固定版本／平台／文件名与普通独立有界文件，独占复制到自有根后校验完整摘要，才交给官方electronZipDir；默认在线路径不变，未授予生产信任。目标控制RED／GREEN、静态后固定新SHA；其他应用／单元／桌面输入逐项验证不变后复用第4轮证据，只补包装／smoke、原生、完整顺序治理及一次同SHA实际CI，任一非预期失败即停。全部原断言／时限／fuse和其他旧任务上限不变。
