# TASK-881: 上游终态回报仅作原 Attempt 的只读观察

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户持续要求修复内部bug直至满足main合并条件，普通已授权修复无需再次确认；2026-12-03继续要求修复。已批准的安全方案明确上游Turn只能提供观察，独立控制平面证据齐备后才处理终态。本任务落实该已有原则，不启动新权限或真实Codex。基线91ac47b231d5ef5459b52de0d464c6c95df0eb48，主目录现有codex分支，第1轮；真实OS探针第4轮通过只证明自有隔离样例，不能替代本任务应用证据。

TASK-880仅Artifact读取及Owner守卫，其WAL未知／BLOCKED／第3轮MAX3保持；TASK-871／872阻断及耗尽上限保持，TASK-863原第3轮验收不追加。本项是Daybreak已定位的独立通用Codex恢复终态信任缺口，不导入旧夹具修复、不改旧Task或把它们转为成功。完整门禁失败即停，不借新任务继续同一问题。

2026-12-03停止后明确诊断例外：用户对原TASK-871 ack阻断回答“允许一次原阻断诊断”。临时精确路径为apps/desktop/src/main/fixture-protected-dispatch.ts及apps/desktop/tests/fixtures/protected-process-runner.mjs，仅记录固定阶段／耗时及I/O类型／字节数，正常用户上下文只运行一次原ack用例，随后恢复两份源码及对应构建产物；不改逻辑、断言、超时、Buffer／loader，不记录payload或密钥，不运行完整门禁或CI。原失败、状态及MAX3全部保留，偶然通过不算修复。此例外不是把旧阻断转入新任务修复或追加原任务正常轮次；本Pack保持BLOCKED。诊断日志放在本次独占TEMP根，避免原成功清理删除producer子目录时丢失证据。该例外现已耗尽，两源码及三项构建产物已按原SHA恢复，这两个临时路径已撤出普通允许清单，禁止以本Pack继续修改或重跑。

2026-12-03用户另行明确批准一次原三文件组合诊断（当前58项、正常用户、单worker）。临时精确范围为fixture-protected-dispatch.ts、protected-process-runner.mjs、owned-execution-wrapper.mjs，采集固定阶段、耗时、I/O元数据和有限错误码；不改逻辑、断言、超时、Buffer／loader，不记录payload或密钥。此例外已执行一次并耗尽，三份源码及对应构建产物按SHA恢复，临时路径撤出普通允许清单；未运行完整门禁或CI，未复现不算修复。此前单项诊断耗尽记录保留，原TASK-871／872／880失败、阻断和第3轮MAX3保持，本Pack仍BLOCKED。

2026-12-03用户明确批准本次六文件有界采证：fixture-protected-dispatch.ts、async-project-baseline.ts、local-goal-draft.ts、project-git-baseline.ts（均在apps/desktop/src/main）、apps/desktop/tests/fixtures/protected-process-runner.mjs及apps/desktop/tests/native/owned-execution-wrapper.mjs，仅补采Git退出原因、Worker的message／error／exit／timeout与既有派发／I/O／包装进程元数据；正常用户、单worker，只运行一次当前58项原三文件组合。此停止后例外已耗尽，六源码及12项对应构建产物按SHA恢复，六路径撤出普通允许清单；不改逻辑、断言、超时、Buffer／loader，不记录payload或密钥，未运行完整门禁或CI。未复现就停止，不把通过当修复；此前两次例外及原失败保留，本Pack第1轮BLOCKED、原TASK-871／872／880阻断和第3轮MAX3保持。

2026-12-03用户批准原Pack内8→17路径有界重规划：保留默认关闭、受控留存的启动诊断，新增确定性故障注入；仅一次集中实现、一次针对此范围的安全审查、一次目标验证。既有观察修复及三次临时采证不重置，不追加58项组合、完整门禁或CI；本Pack原第1轮BLOCKED／MAX3和TASK-871／872／880第3轮耗尽原失败保持。预期RED只证明新诊断缺失，目标验证失败即停止；即使目标通过，也不算原ack修复或main合并许可。

2026-12-03用户明确回答“授权这一次受控采证”：停止后仅用已实现的受控诊断、正常用户上下文运行一次原ack用例，不改源码；其余8项明确为筛选未运行，不称完整套件。使用新建自有私有TEMP根及显式标记，启动前独占记次并核对源码／构建SHA。未复现或诊断不可用均停止，通过不算修复；不运行原58项、完整门禁或CI，不推送或合并main，不改断言、时限、Buffer、loader或外键。原失败、BLOCKED、所有已耗尽例外、本Pack第1轮MAX3及TASK-871／872／880第3轮MAX3保持。仅此一次采证授权，不含自动修复或续跑。

2026-12-03用户明确授权本次采证缺陷修正：原Pack精确允许清单17→18，仅新增apps/desktop/tests/main/protected-process-recovery.test.ts；只为该文件的错误留存增加本地可注入spawn测试接缝及进程内事件反例，把失败文本取样从exit移到close。新增用例只用EventEmitter，不启动真实子进程、Git、数据库或凭据；一次RED须确为缺少AFTER_EXIT，再作唯一最小修正及同用例一次GREEN，非预期结果即停。其余9项均筛选不运行，不运行原ack、58项组合、完整门禁或CI，不追加独立审查。保留原8192字符尾限（此前提问中的“字节”以此更正）、45000ms、旧断言、Buffer／loader及产品行为；原失败、BLOCKED、原轮次与所有MAX3不变。本项只修采证文本完整性，不证明原ack根因或解锁main合并。

2026-12-03用户明确允许这次单点修正及剩余验证：仅移除新增模拟对象signalCode上的多余NodeJS.Signals类型断言，保留静态lint失败记录，复查静态检查，再执行尚未消耗的一次RED／一次GREEN。18路径不扩，原事件反例、close修正、断言、8192字符／45000ms及所有旧失败／BLOCKED／轮次／MAX3保持；不运行原ack／58项／完整门禁／CI，再有非预期结果即停。此授权不重置迭代或追加采证预算。

2026-12-03用户明确批准20路径有界修订：原允许清单18→20，仅新增apps/desktop/src/main/protected-proposal-authority.ts及apps/desktop/tests/main/protected-proposal-authority.test.ts。复用现有默认关闭的受控诊断，在授权及回执准备原检查点记录固定phase与有限错误码；不改变授权判定、短路／await顺序、事务、返回／抛错或清理，不向IPC／数据库增加状态。仅新增9项确定性故障注入，用现有内存SQLite／合成Vault及既有指纹／基线／consent mock；一次RED组、一次集中实现、一次针对性只读安全审查及至多一次集中修正、一次GREEN组。受控诊断测试仍只为本次自有新目录准备私有DACL，不改系统或既有目录。原ACK、58项组合、完整门禁、CI及main合并预算均零；非预期失败即停。原失败、全部耗尽例外、BLOCKED、本Pack第1轮MAX3及TASK-871／872／880第3轮MAX3不变。本项只补首个失败分类，不证明原ACK根因或修复。

2026-12-03用户明确授权一次10项上下文采集：在正常用户上下文完整运行当前protected-process-recovery.test.ts一次，不加名称筛选，保留ACK前的清理／claimed前序及已批准的stderr回归；使用当前ecdf6d0已验证失败分类，在原TEMP父目录新建自有私有根和显式标记，仅设置该新根DACL，复用现有合成凭据／自有进程夹具。不改源码、断言、时限、Buffer／loader／外键，不清缓存或改顺序，不跑58项、完整门禁或CI；启动前独占记次并核对546项应用输入／507份产物。失败后只分析，未复现即停，不再原样追加采集，不自动修复／复验。精确20路径、原失败、所有耗尽例外、BLOCKED、本Pack第1轮MAX3及TASK-871／872／880第3轮MAX3保持；不推送或合并main。此为停止后一次采证例外，不重置原任务轮次。

2026-12-04用户对同机Node预检对照方案明确回答“批准”：两个已安装版本22.19.0／22.23.2，各一次独立进程，当前异步loader和同一构建产物、同一自有空提交Git仓库、同一22.23.2可执行文件载荷，执行11次fingerprint及6次baseline；原4000／5000／6000ms保持，进程外限45000ms。默认关闭受控诊断，不接触Native／Vault或运行ACK，不切换全局Node；两个版本均通过即未复现并停止，有差异也不自动修复或追加实验。非预期准备／执行失败立即停止，20路径及原失败、BLOCKED、本Pack第1轮MAX3和TASK-871／872／880第3轮MAX3不变，不运行10／58项、完整门禁或CI，不合并main或推送。本例外实际在准备阶段被PowerShell传递Python标准输入的编码错误阻断，Python未执行任何语句；两个对照进程均未启动。同一工具批次仍生成了未执行的忽略目录诊断驱动，保留采证并停止，未自动修正或续跑。源码和构建产物未变，真实结果归同一DEV-881；继续该对照需另行明确授权，原两进程尚未运行不构成自动续行许可。

2026-12-04准备编码失败停止后，用户另行明确回答“运行 批准 确认”，允许只将准备步骤改为UTF-8文件方式，静态核对后继续原来尚未执行的两个Node预检对照、各一次，再有非预期结果即停。保留上次标准输入编码失败与未执行驱动，使用同一忽略证据根内独占continuation目录及记次；不重置原失败、BLOCKED或任何轮次／MAX3，不增加ACK、应用门禁、CI、Native／Vault、全局Node变更或main合并权限。此为停止后原两进程的单次续行，不是重复ACK采集。

本次Node对照的获批续行已执行并耗尽：UTF-8文件准备及静态核对后，22.19.0与22.23.2按固定顺序各一次，均为17/17预检阶段成功（各11次fingerprint／6次baseline），链内耗时分别4745.5495ms／5772.9623ms；单次fingerprint最大182.49ms／211.06ms，baseline最大576.06ms／1048.00ms，未触发原门限。两进程各保留7条既有experimental-loader警告；553项应用／冻结文件及608份构建产物SHA、两个运行时与合成仓库内容保持。固定先后顺序的一次对照未复现失败，不能据此认定或排除间歇性版本问题，更不能认定ACK已修复；按约定停止，不换序、不重复、不升级／切换Node、不运行ACK或追加门禁。原标准输入编码准备失败保留；真实结果和边界统一回填同一DEV-881，原失败、BLOCKED和所有轮次／MAX3不变，main未合并。

2026-12-04用户要求停止碎片化排查并持续推进，在明确的连续诊断方案后回答“继续”，同意替换此前该诊断分支的“未复现即停／不得追加采集”规则：同一TASK-881内最多60分钟、最多12批原三文件组合（当前59项、单worker、无筛选、断言及原超时不变），首个真实失败即停止重复采集并在同轮继续分析；成功只记未复现，不算修复或旧任务验收。复用现有受控诊断、每批新建私有自有TEMP根，仅设置这些新根DACL，复用原TestAddon合成凭据与自有进程夹具。诊断控制器只为自身测试进程树使用生命周期Job，记录这一上下文差异，不据Job单独证明产品安全／取消／Lease释放。普通准备、脚本、编码或静态问题可在该预算内自行修正并保留证据，不重复启动已执行批次；真实安全阻断、范围扩大或完整门禁失败才停止。根因明确且修复落在原20路径与现有安全约束内时允许一次最小集中修复、针对验证及一次完整门禁；未定位则预算耗尽停止，不以通过冒充修复。原TASK-871／872／880失败、阻断及第3轮MAX3、本Pack原第1轮BLOCKED／MAX3、冻结材料、旧工作树与用户文件保持，不新开Task绕过，不导入旧Buffer／loader／registerHooks夹具修复，不放宽断言／时限／skip或关闭外键。未满足全部既有条件不得合并main或推送；DSH／真实Codex／Electron沙箱的原延期边界不变。

本次连续诊断已达到12批上限并停止：同一预算累计1278.6977秒（约21分19秒），12个独占启动标记对应12次、每批59项，累计708/708、零筛选／零skip，原ACK均通过（8243.9432–12515.2590ms）；原失败未复现，未证明修复。第3批产品测试通过但缺失一个生产者的诊断上下文，仅标记采证不完整；该批根身份及只读权限复查通过，首次禁用原因未保留，不能认定为2秒权限检查超时，其余11批完整。936份8995条有界日志实录83个生产者上下文、1195次Worker创建／结果／正常退出、721次Git校验、59份开始回执、354次非空及4次空Buffer读取；缺失上下文不补造，成功路径数据不替代原失败证明。只读主机采样从第3批开始共209条，CPU峰值100%／内存占用峰值90%，不据此归因或排除间歇性资源问题；诊断父进程生命周期Job亦作为与历史现场的上下文差异保留。553项快照文件、608份构建产物及Node可执行文件SHA未变，各批结束自有Job活跃进程数均为0，原夹具清理断言通过。控制器Windows常量兼容、完整采证分类及收尾读取字段问题均在原预算内修正、保留旧错误且未重启已执行批次；第3批不报完整采证绿，应用断言／时限不变。根因仍未知，因此没有猜改产品源码或消耗后续修复／完整门禁权限；不再追加采集，原BLOCKED、失败、轮次／MAX3保持，main未合并，未运行CI。详情统一归同一DEV-881及忽略证据目录continuous-ack-20261204。

2026-12-04连续诊断未复现后，用户另行要求“根据你的经验进行修复”，授权原Pack内一次保守集中修正；不把经验判断当原ACK首因证明，不追加旧采集或重置TASK-871／872／880第3轮MAX3。此次在原20路径中精确使用local-goal-draft.ts、async-project-baseline.ts、protected-process-recovery.test.ts、docs/security.md及本Pack／同一DEV-881共6路径：只读预检Worker显式execArgv空数组，主进程原测试同意loader不改；指纹资源关闭后只发布一次结果，父线程拒绝重复／矛盾结果，继续要求有效结果及正常exit0，原4000／5000／6000ms、并发槽、身份／授权／事务与隔离不变。以进程内Worker事件及实际指纹Worker脚本的内存fs反例先验证发布／关闭失败及多结果缺陷，并保留合法结果／非零退出反例；不调用真实凭据或新OS探针。执行一次新增反例RED、一次集中实现及GREEN／受影响检查、一次针对性只读审查及至多一次集中修正；随后只运行一次完整门禁，失败即停。此为保留原第1轮失败后的第2轮有界修正，MAX_ITERATIONS仍3，不借新Task修旧夹具，也不据局部通过解锁main；旧ACK未知及全部旧阻断保留至独立验收成立。

2026-12-04用户明确批准TASK-881第3轮：允许清单20→22，仅增加apps/desktop/packaging/runtime-manifest.json及apps/desktop/tests/main/runtime-package.test.ts，补齐已定位的生产打包遗漏并增加通用静态依赖闭包回归。保留第2轮完整门禁失败及空execArgv安全撤回，Worker继续默认继承宿主策略；新增闭包反例各一次RED／GREEN，一次最终针对性只读审查，随后执行唯一一次最终完整应用及顺序治理门禁，失败即停，不重跑刷绿。MAX_ITERATIONS仍3，旧TASK-871／872／880阻断和全部MAX3、原ACK首因未知、用户资料／旧工作树／冻结审计与main合并条件不变；不新增外部连通、旧夹具修复或系统权限。

2026-12-04用户明确批准停止后有界修复例外：保持原22路径，仅在protected-start-diagnostics.test.ts修复诊断夹具独占目录创建及初始化失败后的安全清理，并在本Pack／同一DEV-881回填结果。原第3轮、MAX_ITERATIONS=3、全部旧失败及TASK-871／872／880阻断和MAX3不重置。本次先验证确定性回归及原43项诊断用例：唯一预期RED只证明新夹具边界缺陷，集中修复后一次针对性GREEN；通过后仅一次完整应用／顺序治理及实际SHA CI，任何非预期失败即停，不重跑刷绿。不改产品逻辑、原断言、时限、skip、Buffer／loader或冻结证据，不新增外部连通及系统权限；Windows仅为本次新建自有临时目录设置原有私有DACL。设计为规范系统TEMP下原子独占创建，记录目录身份；只有规范路径、父目录及dev／ino均吻合才递归清理，创建失败无已确认所有权时不删除，保留原初始化错误和不确定现场。

2026-12-04用户明确批准一次停止后有界采证：保持22路径、原第3轮及全部MAX3、旧失败／BLOCKED，不猜改或放宽Owner／DACL。仅临时修改protected-start-diagnostics.test.ts，在原beforeAll的GetAccessControl与Owner判定之间读取目录Owner SID、实际Node及PowerShell进程的TokenUser／TokenOwner／TokenType／提升类型／完整性SID／管理员组有限属性及有效身份模拟级别；只用PROCESS_QUERY_LIMITED_INFORMATION与TOKEN_QUERY，不启用权限、不改Owner／令牌／ACL，不输出账户名、路径、完整组／权限列表、环境或凭据。固定前缀单条有界JSON，查询失败只记有限阶段和错误码，不改变原守卫、错误或5000ms；全部原测试和断言保持。先作编译／静态准备，不运行本地ACK、unit或完整门禁；现有工作流无单项入口且不扩大工作流路径，故仅推送一次采证提交复用原CI自动流程，伴随job及测试结果只记诊断，不用于修复验收或刷绿，不重跑。仅本仓库／本候选分支push首个attempt启用，beforeAll单次采样；未复现或字段不可用亦停止。采证后以c6db8e62b4ccc65934ecc4e7033e849b5dc228cb恢复测试文件SHA，只回填同一DEV-881，不触发第二次CI、不新开Task／第4轮，不合并main。Windows查询只针对当前测试进程及其自有PowerShell子进程；句柄和查询缓冲均finally释放。

2026-12-04用户明确批准一次采集器有界修正及一次CI采证：保持22路径、原第3轮／全部MAX3与旧失败／BLOCKED，仅临时修改protected-start-diagnostics.test.ts内采集器，不改产品逻辑、Owner／DACL脚本、49项测试正文或5000ms。固定长度TokenType／ElevationType／Elevation直接用4字节；变长SID／Groups只用65536字节有界实缓冲，不再以零长度探测且只接受122。逐字段独立留存成功值和失败信息类／错误码／容量／返回长度；Node与PowerShell独立采集，前者失败不跳过后者。仍只用PROCESS_QUERY_LIMITED_INFORMATION／TOKEN_QUERY，不启用权限、不修改Owner／令牌／ACL、不输出账户名、路径、完整令牌／组／权限或凭据。只作文本解析、编译／类型／lint准备，本地零令牌查询／零业务测试／零完整门禁；原工作流复用一次CI自动流程，只作采证，不重跑刷绿或作验收。字段不全或原Owner拒绝均按实记录，不追加CI；采证后按4f3a09bd88766204ecde44ea789850273ed695f0恢复测试文件SHA，只回填同一DEV-881，本地恢复记录不推送，main不合并。旧24没有记录具体失败信息类，保留该未知，不因当前修正补造旧证据。

2026-12-04用户在完整令牌采证及明确的夹具创建修复方向后要求“修复”，授权同Pack内停止后有界修复例外：保持22路径、原第3轮／全部MAX3及旧失败／BLOCKED，仅在protected-start-diagnostics.test.ts修正新建父目录、beforeEach诊断根及Unicode诊断根的Owner创建语义。Windows以CreateDirectoryW与显式SECURITY_ATTRIBUTES在独占创建时指定当前用户Owner及原三主体FullControl私有DACL；不认领或改写已有路径，不改进程TokenOwner、不启用权限或改系统策略。保留原Owner／DACL脚本、产品源码、旧断言和时限，仅替换夹具创建调用并增加新回归。已有实际Owner拒绝CI保留作Owner RED，新增显式私有DACL／Owner及占用文件／目录反例各一次针对性RED／GREEN；一次只读安全审查及至多一次集中修正，随后仅一次完整本地应用／顺序治理及实际SHA CI，非预期验证失败即停、不刷绿、不新开Task／第4轮。临时采证代码继续保持撤回；普通读取／编译准备不授权新增令牌探针。新创建目录的删除仍须原规范路径及dev／ino身份检查，旧未跟踪资料／脏工作树／冻结审计保全。

### 本次实施设计与步骤
2026-12-03用户在具体修正提案后回答“批准 继续”，明确允许一次停止后的单文件夹具修正及同一42项目标再验证：仅将新增测试中的Windows目录rename前置改为lstat身份变化的确定性注入，保留拒写／原日志不变并增加禁止新日志检查。不改生产逻辑、旧断言、时限或skip；仅此一次，再失败即停，不运行原58项、完整门禁或CI，不追加审查。原41/42失败、BLOCKED和本Pack／TASK-871／872／880原轮次及MAX3保持；通过也只证明受控诊断，不清除原ack未知或main阻断。

新增一个main-only模块统一去敏、默认关闭、故障隔离及容量边界，六处调用者只追加记录。启用需规范绝对自有目录sa-task881-diagnostics-加32位十六进制及显式version=1标记；POSIX核对当前用户／0700，Windows只读核对DACL仅向当前用户、SYSTEM及Administrators授予访问。主线程验证后使用Node现有Worker environment data传递纯诊断配置，不作为Task／授权／恢复状态源。普通TMP不触发文件或权限查询；捕获失败不改变原返回／隔离。每根最多256个独占日志，每文件最多96条／16384字节，仅固定事件、有限原因码和数值／布尔元数据，不含路径、payload、账户、密钥、raw message／stack。
- [x] 新文件已作行为RED；新夹具准备失败及导入／假时钟失败另行保留。
- [x] 共用模块与六调用者已实现；原4000／5000／6000ms及Worker数据保持，静态编译／类型／受影响lint通过。
- [x] 一次审查后唯一目标验证41通过／1失败／零skip，未通过并停止；勾选仅表示已执行，不是验收通过。
- [x] 同一DEV-881记录真实结果、BLOCKED和旧上限，不新增Task、追加运行或合并main。

2026-12-05用户对本轮明确指示“预算放开”，要求本轮查明根因并解决阻断，否则停止项目开发。本次在同一Pack继续，不新开任务规避旧记录；原第3轮／MAX3及TASK-871／872／880历史失败、状态、上限保留，另设本轮停止后诊断与因果修复授权，不重置旧轮次。解除此前本地采证／运行次数和时长额度，允许有目的的故障复现、最小因果实验、同范围修复及必要本地／实际CI验证；不以成功采样解除原阻断，不重复原样刷绿。先区分原ACK就绪超时、启动前拒绝及后续CI夹具失败，证实同一失败链后再修。初始范围沿现有22路径；需其他生产文件时先按本次授权记入精确范围及因果依据。不放宽断言、时限、skip、Owner／DACL、授权判定或外键，不导入旧Buffer／loader补丁，不调用真实凭据／Codex或延期外部连接；保全冻结材料与脏工作树。必要候选提交／推送仅用于实际验证，main仍须所有既定条件。完整门禁出现真实失败时停止该门禁并分析，不重复盲跑；本轮不能定位并解决阻断则停止开发，如实交接，不再新增独立功能。

### 用户授权的故障模块重做兜底（2026-12-05，设计／计划）
用户进一步要求“如果还是解决不了就直接重新做不要以前版本了”。采用局部替换方案：保留公开API、身份／基线／授权业务规则和数据库权威，替换预检所依赖的临时Worker执行机制；不重写整个产品、不回滚或清除用户数据。继续在原Pack内实施，不用新Task规避旧失败；旧根因若仍无证据，明确记为未知，新的替代实现须独立验收，不称旧失败已获解释。

设计：fingerprintExecutable改用宿主的有界异步只读FileHandle，单次最多128MiB、256KiB缓冲，保留完整dev／ino／size／mtimeNs／ctimeNs、规范路径复核和成功前确认关闭；不创建Worker或加载目标程序。Git基线用Node异步execFile复用现有Git环境、参数、路径及输出校验，不再经动态import的临时Worker。每类仍最多2项，指纹5000ms、Git调用4000ms、基线6000ms不变；超时后晚到结果不发布，底层I/O／进程未真正结束不释放容量。关闭失败、身份变化、额外输出、非零Git或宿主权限拒绝均失败关闭。Worker隔离本身不是文件／命令效果约束证明，替换不提供执行权或终止／Lease证明。

选择依据：只重复运行旧链路无法补回历史失败阶段；单纯统一旧Worker监督器仍保留线程／loader启动依赖。直接异步只读I/O消除该依赖并继续受宿主权限模型约束，能用真实拒绝权限、I/O故障及边界测试验证。最小权限实验已证明旧实现即使允许文件读取，缺少Worker许可仍返回不可用；该实验不是原ACK根因证明。

- [x] 获取当前8ab41f4实际CI结果；仍未解释旧失败，按用户授权采用替代实现，不再原样累计成功样本。
- [x] 新契约有效RED后完成替换；无需Worker权限的合法读取、关闭前不得发布、关闭失败／身份变化／读失败及双容量／超时拒绝均已验证，原真实恢复与业务断言保留。
- [x] 在现有模块实施替换并同步Adapter／安全／测试事实；旧机制专属测试迁移，独立审查1 Important已以有效RED→GREEN修正Git callback先于close时的容量释放，不追加审查。
- [x] 精确5000／6000ms、晚到与双容量、原生宿主文件权限、真实Git及原ACK／重启整组已实际验证；路径表示回归经同环境因果证据及有效RED修复后，固定fcf14cf完整本地、顺序治理及实际CI通过。旧首因仍未知，main条件不变，详见下方现行门禁及同一DEV-881。

## Requirement IDs
REQ-015, REQ-030, REQ-037, REQ-049, REQ-092, REQ-095, REQ-097, REQ-099
SCN-RECOVERY-RECONCILE及SCN-ATTEMPT-IDENTITY的上游观察非终态证明子集；本轮REQ-015仅覆盖只读预检可用性与宿主权限约束，不代表可信安装、执行或完整H1验收。

## Objective
阻止正式发现／重连路径仅凭同一App Server的COMPLETED／FAILED回报，把UNKNOWN／RECONCILING的原Attempt改为SUCCEEDED／FAILED。保留合法认证观察，返回原Attempt的main-only只读观察；缺少独立终止及效果／验收证据时保持隔离，不释放Lease、不重派。

## Context Pack
main.ts正式codex:check在二进制一致时调用CodexAttemptRecovery.reconcile；目前后者在认证上游回报后直接更新终态，路径、哈希及账户声明不构成独立证明。ProtectedAttemptObserver已有OBSERVED_COMPLETED／OBSERVED_FAILED且不写终态的原则。本项在原模块复用此语义，不迁移数据库或增加状态源。DSH／外部连通及集中UI/UX保持暂缓／后续。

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
- docs/delivery/tasks/TASK-880.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-881.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- docs/adapters/codex.md
- apps/desktop/src/main/codex-attempt-recovery.ts
- apps/desktop/tests/main/codex-attempt-recovery.test.ts
- apps/desktop/tests/real-desktop/codex-recovery-observation.spec.ts
- apps/desktop/src/main/fixture-protected-dispatch.ts
- apps/desktop/src/main/async-project-baseline.ts
- apps/desktop/src/main/local-goal-draft.ts
- apps/desktop/src/main/project-git-baseline.ts
- apps/desktop/tests/fixtures/protected-process-runner.mjs
- apps/desktop/tests/native/owned-execution-wrapper.mjs
- apps/desktop/src/main/protected-start-diagnostics.ts
- apps/desktop/tests/main/protected-start-diagnostics.test.ts
- docs/verification/test-strategy.md
- apps/desktop/tests/main/protected-process-recovery.test.ts
- apps/desktop/src/main/protected-proposal-authority.ts
- apps/desktop/tests/main/protected-proposal-authority.test.ts
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/tests/main/runtime-package.test.ts
- apps/desktop/tests/main/preflight-io.test.ts
- apps/desktop/tests/main/async-project-baseline-timeout.test.ts
- apps/desktop/tests/native/preflight-io-probe.mjs
- .github/workflows/application-gates.yml
- apps/desktop/tests/main/async-project-baseline.test.ts

## Forbidden Files
清单外应用／测试／迁移／依赖／配置／旧Task、冻结审计、用户八份资料及旧工作树。不得导入旧Buffer／loader／registerHooks／原生点击夹具修复，不增加skip、超时或放宽身份检查；不改生产发现执行、启动恢复、recordStart／markUnknown及取消事务，不调用真实Codex／凭据、DSH或新AppContainer探针，不更改系统设置。未通过完整门禁不得合并main。

## Interfaces / Contracts
本轮fingerprintExecutable(path)仍异步返回FileFingerprint或拒绝，readProjectHeadAsync(path)仍异步返回完整Git提交标识或null。替代机制不创建预检Worker，仍受宿主权限约束；关闭不明或超时仅返回不可用，晚到结果不能发布。Git须同时取得回调与正常close，不能把错误回调单独当作进程结束；底层未结束时保留每类2项容量。指纹5000ms、Git4000ms、基线6000ms保持，不触碰授权、回执、取消、终态或Lease事务。

reconcile保持原runtime及observe输入，新增只读返回数组；每项只有原attemptId及OBSERVED_COMPLETED／OBSERVED_FAILED。主进程现有await调用兼容，结果不进入Renderer、持久化或终态事务。输入runtime在入口捕获不可变值；原身份／回执资格和等待后状态／序列复核保留。未知、错配、锁定、额外resume、回执缺失或故障不产生终态／新Attempt。

## Data Constraints
数据库继续唯一权威。合法观察前后整库字节相同，原Attempt／Outbox／Grant／Lease／回执保留；UNKNOWN／RECONCILING均不重派。重复认证观察允许返回相同原Attempt结果，但不建立缓存、持久观察表或平行状态。并发变化不能让旧观察返回为当前证据；终态及额外投递历史不被覆盖。

## UI Constraints
不修改导航、组件、文案或preload；使用正式Electron／现有codex:check IPC与自有假EXE证明实际入口收到终态声明后仍保留原隔离Attempt。观察不是完整取消、结果验收或可执行的用户闭环，不以隐藏按钮或全部禁用能力通过。

## Implementation Requirements
先新增COMPLETED／FAILED及UNKNOWN／RECONCILING有效FK反例并观察RED。只在原reconcile移除观察直接写终态，保留原事务内新鲜资格复核及其他守卫。现有旧测试中将上游声明等同数据库终态的期望随安全契约修订为UNKNOWN及明确观察，原场景、身份、步骤和Lease断言保留，不删除测试。同步三份发生变化的工程事实，同一DEV-881归并问题与成果。

## Test Requirements
合法两种原状态／两种上游回报、重复观察、不可变runtime、观察期间锁定／序列／状态变化、未知／抛错观察、旧回执／错配二进制／账户、fixture及额外resume拒绝保持。增加全部表字节不变、Grant／Lease／回执不变及只返回原Attempt的断言。真实Electron启动正式主进程、实际preload IPC、自有合成假App Server验证COMPLETED／FAILED，断言真正thread/read已发生、没有start／resume、隔离和原回执不变；假EXE仅本用例输出目录，不接真实服务或凭据。

一次独立最终审查，至多一次集中修正；一次完整build／lint／typecheck、非零Codex及DSH文件扫描、完整unit及严格九项既定skip核对、contract零skip、真实Electron／浏览器、临时打包／原生凭据及自有进程树检查。依quality-gate顺序治理、精确提交及实际SHA CI。完整门禁任何失败停止，先保留真实失败，不原样重复刷绿。

## Acceptance Criteria
同一上游、路径、哈希和账户都吻合时，也只能产生非权威观察，原UNKNOWN／RECONCILING及全部数据库字节不因观察改变。正式IPC证明确实读取原Turn，原Attempt不被终态声明升级、Lease不释放、不重派。不得据本项声称独立终态／可信安装／H1–H3或main合并条件已经满足。

## Done Definition
本轮预检替代及失败采证按现行27路径允许范围验收（实际改动另逐项比对），须完成新契约有效RED／GREEN、审查修正、完整应用、顺序治理和实际SHA CI；旧8路径观察成果及后来22路径子项的历史证据不改写。不以替代实现的通过解释旧首因或关闭其他安全门禁，main仍须全部既定条件。

有效RED、定向GREEN、一次审查、一次完整应用门禁及顺序治理和实际CI后，才验收本窄范围缺口。保留旧失败和上限，当前MAX3不重置；本任务不关闭TASK-880的WAL、生产可信安装或原Attempt完整终态事务。

## Risks
认证上游只能证明同一主体的声明，不能独立证明整树已停或效果已验收。只改展示或单测会保留正式路径绕过。反过来，保留UNKNOWN是安全隔离而非完整功能完成；不得借本项取消后续控制平面证据与用户闭环交付。

## Output Required
原模块只读观察、有效反例及真实Electron正式IPC证据、完整门禁／实际CI与同一中文成果记录；旧WIP和用户资料保全。

## Current Gate
本轮替代预检局部验收PASS／整体仍BLOCKED — 用户授权的机制重做及其路径兼容修复已实现、验证并接受为局部成果，代码fcf14cf65c99a3a4e89dd39d280376a49b5b7529已推送候选。一次完整本地应用门禁通过：生产build、原生预检、目录／详情p95为69.9850／1.2311ms且1万任务全部可达／数据库不变、lint及全部typecheck、206文件unit1824通过加原9延期（1833）、contract50/50零skip、两适配器非零全扫描、Electron20/20、浏览器13/13、444文件打包启动／篡改拒绝／清理、合成WinCred和自有进程树／有界I/O；验证输入SHA保持，必需同一Attempt凭据与只读Lease观察均恰好一次通过。顺序治理226包、99REQ、5份Schema、34段冻结历史、69单测及17精确路径通过。[实际应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47478484427)与[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47478484472)均success，三个job检出完整SHA已逐一核对；远端unit同为1824加原9延期、contract50/50、Electron20/20、PG16 13/13零skip，必需凭据集成汇总通过。同环境仍存在classic／native表示差异，但两新API与原同步结果、完整指纹身份均正确，构成该新回归的修复证据。原ACK、5928ms及旧WAL首因仍未知；此次ACK5840.7564ms、双连接恢复116.8744ms及WAL180.7506ms只记本次执行。保留dc5a151的48失败、3a0914b探针失败、所有历史BLOCKED及MAX3；不清除TASK-871／872／880／882，不把unsigned／Job或PG16当可信安装／效果约束或PG17证据，不合并main。收尾仅回填本Pack及同一DEV-881、本地提交与受影响治理，不追加应用测试或第二次CI，DSH／外部连通继续暂缓。原始证据归root-cause-20261205的full-canonical-fix/PASS.json、governance-canonical-fix/PASS.json及ci-fcf14cf-result.json；61份用户／旧工作树资料和冻结审计保全。

BLOCKED／路径兼容修复已定向通过，完整验证进行中 — 同环境证据及两项永久有效RED后，已在既有模块实现共享规范路径兼容读取；新增两个native权限拒绝控制与真正非规范基线控制均保留。定向组22/22零skip（预检20项、原Git与6000ms容量各1项）通过，真正文件权限正反例不扩权。原始3a0914b失败、dc5a151的48失败及历史ACK／SQLite未知均保留。一次只读规范路径专项复核为0 Critical／0 Important／0 Minor，未修改或运行测试；本地完整应用和实际CI可在同一固定代码提交上独立并行，顺序治理仍逐项按quality-gate执行，任一完整门禁失败先停并分析，不盲重跑、不合并main。

BLOCKED／已取得本轮拒绝的同环境因果证据，进入定向修复 — 3a0914b9e08763b8d725d31aebe56a6b5eca50d4的原生CI探针在预定步骤拒绝并提前停止，未重复运行48项。原始记录确认同步／回调规范路径一致，Promise与native一致但不同于原输入；不是仅大小写／分隔符差异。目录／文件有效，完整dev／ino／size／mtimeNs／ctimeNs均一致且读取稳定，Git回调无错、两行输出合法、正常close0／null；旧同步基线成功，新异步基线及指纹均拒绝，恰好命中新增路径字符串守卫。此证据解释dc5a151的共同拒绝，是本轮重做引入的路径API语义回归，不冒称历史单个ACK或SQLite超时首因。

修复契约：共享只读规范路径辅助器保持旧调用方语义。native结果与输入精确相等时直接使用；仅当native成功但返回不同表示时，再调用经典回调realpath的异步形式，最终仍按原精确相等守卫判断，真实别名／符号链接未规范化输入仍拒绝。不在权限拒绝或其他native错误后尝试绕过式fallback，不做大小写折叠，不清空宿主权限。Git输出根目录与项目目录的最终等价核对继续使用双方native形式，与原同步策略一致。完整元数据、关闭／容量、4000／5000／6000ms及业务／授权／数据库事务不变。先新增路径表示分歧的指纹与基线两项RED，再最小修复、定向回归和必要完整验证，保留全部旧失败／MAX3。

BLOCKED／本轮实际CI失败，已停止门禁推进 — dc5a151c73383c4ddb761d9bced1c2a9c1554b58的[Windows／PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/47473042112)中Windows unit为4文件失败／202通过，48失败／1771通过／原9延期（1828）；严格unit摘要、必需凭据集成汇总及远端contract未运行。build、444文件打包、原生检查、真实Electron、lint／typecheck此前通过只属局部证据；PG16 13/13零skip及[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47473042047)成功，三个job检出SHA均已核对。本地完整绿不覆盖此次失败。失败集中在真实Git异步基线返回null、Goal／授权前置拒绝，七个生产者模式均在确认阶段拒绝，形态不同于历史单个ACK就绪前不确定。SQLite目标文件28项通过，旧5928ms未复现。原因暂未证实，不猜改路径或放宽权限。

本轮采证范围24→27，精确新增应用CI工作流的一项原生预检校验、apps/desktop/tests/native/preflight-io-probe.mjs及原真实Git测试的失败留痕。原build后、包／unit之前，在当前runner TEMP盘按旧调用方同步规范路径创建自有小文件和Git仓库，输出不超过4KiB的同步／回调／Promise路径等价、类型／元数据相等布尔值、有限Git状态及当前两API结果；不含原始路径／文件内容／payload／密钥，按父目录与dev／ino身份验证后只清理自己的夹具。若当前API拒绝该合法夹具则早停该次CI，原门禁不删、不改、不跳过为成功；若探针通过但原真实Git仍拒绝，仅在该测试失败时输出同路径语义布尔值，原断言／30000ms保持。作用是同环境定位共同拒绝点，不重复跑48项刷绿。保持生产拒绝规则／时限／Owner／DACL，未获失败因果证据前不改产品逻辑。旧失败／MAX3及main条件保留。

BLOCKED／治理文档修正中 — 替代实现完整应用门禁已通过；本地预检查及首次顺序治理均在Task Pack契约段失败，因为校验器将类型泛型的尖括号匹配为占位符。代码检查点ddca12b尚未推送，首次治理在pack-TASK-881退出1，后续追踪矩阵／Schema／材料／历史／治理单测未执行；不报治理绿。预检查失败后编排仍进入本地提交和治理的执行失误一并保留。现仅将原两种异步返回契约改为等义中文，双Pack预检查与严格空白已通过；生产及测试输入不变，不重跑已通过的应用门禁。后续必须对修正文档提交重新按序治理，再运行新实现实际CI；原失败及MAX3不改写。

BLOCKED／替代预检本地已验证，集成验收待完成 — 用户授权重做的有界宿主I/O已实现，新契约及独立审查修正均有有效RED／GREEN。固定源码八文件160/160后，Git容量反例1项有效RED及修正组17/17通过；同一最终输入的完整本地应用门禁通过：生产build、目录预算、lint／typecheck、206文件1828项（1819通过／原9延期）、contract50/50、非零Adapter全扫描、真实Electron20/20、浏览器13/13、444文件临时包及原生合成凭据／自有进程树／有界I/O检查。输入SHA不变，61份资料及冻结历史保全，原目标业务段与同步Git策略逐字保持。原ACK及SQLite历史首因仍未知，不把新实现通过反填为旧根因已查明；顺序治理与新实现实际SHA CI尚待完成，main未合并。证据在.superpowers/root-cause-20261205，结论归同一DEV-881，旧MAX3与失败保留。

BLOCKED／本轮诊断进行中 — 用户2026-12-05明确放开本轮诊断与必要验证预算，沿原Pack续行；既有第3轮／MAX3及旧失败不重置。无外层Job的正常用户四文件100项基线通过，仅记未复现，不能清除原ACK或其余阻断。下列历史成果和已耗尽例外原样保留；本轮证据在.superpowers/root-cause-20261205，结束后更新同一DEV-881，不追加独立功能。

本次显式Owner夹具修复已实现并通过独立验收；原第3轮／MAX3=3与22路径保持，历史整体BLOCKED及TASK-871／872／880阻断不清除，main未合并。实现提交161bb04e0c64f33bf923b34388fc55d28844e614的[实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47296315347)与[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47296315379)均success，三个job检出SHA已核对；诊断53/53零skip、unit205文件1809通过加原9延期（总1818）、contract50/50、PG16 13/13零skip、真实Electron20/20，打包444文件及原生凭据／进程检查通过。本地唯一完整应用门禁含浏览器13/13，顺序治理225包／99REQ／5份Schema／34段冻结历史／69单测及精确22路径通过。只在独占创建时指定当前用户Owner与原三主体私有DACL，不修改已有路径、令牌或产品判定；原Owner／DACL脚本、旧断言和时限保持。此次关闭已证明的夹具默认Owner假设错误，不证明原ACK首因或H1–H3验收，不追加CI／测试刷绿。收尾仅本地回填同一[DEV-881](../development-log.md#记录-dev-881)，不推送记录提交触发第二次CI；本例外预算已耗尽，旧失败及全部MAX3保留。

### 上次完整Owner采证（保留）
BLOCKED — 本次采集器有界修正及唯一CI采证目标已完成，原第3轮／全部MAX3与22路径不重置。[采证CI](https://github.com/ziyange/SuperAssistant/actions/runs/47287183845)实际检出a0010b3cc0f6bb23f7215dc00e7bc5ad30b8657f；两份令牌快照均COMPLETE、errors为空，compile／Node／PowerShell错误码均0，本次未再报24。Node与PowerShell实测User SID均为S-1-5-21-3699051342-101845505-2735656583-500，TokenOwner均为S-1-5-32-544，提升标记true、ElevationType=1(Default)、Integrity SID=S-1-16-12288(High)、TokenType=1(Primary)、管理员组属性15；目录Owner与TokenOwner一致而不同于User SID，直接解释原Owner前置拒绝。这符合Windows默认对象Owner可取令牌中组SID的规则；夹具不能把默认Owner等同User SID，不能据此放宽Owner／DACL。原Fixture owner mismatch仍发生，49项诊断测试未运行，CI整体未过，不是修复验收。临时采集器已按4f3a09bd88766204ecde44ea789850273ed695f0逐字节恢复，apps／packages／services与采证前一致；本地零令牌查询／零测试／零完整门禁，无追加CI、权限调整或产品修正。旧24具体失败信息类未记录，继续保留未知，不反填旧证据；原ACK根因、旧BLOCKED和MAX3保留，main未合并。详细字段、局限与结果归[同一DEV-881](../development-log.md#记录-dev-881)及忽略目录owner-context-probe-v2/result.json、restore.json，单次采证额度已耗尽。

### 上次部分Owner采证（保留）
BLOCKED — 本次一次有界采证已耗尽并停止，22路径／原第3轮／全部MAX3不变。采证SHA bb5b7edf120bfea9f6d88c459ab668cc4f5a7746在[实际CI](https://github.com/ziyange/SuperAssistant/actions/runs/47281832005)检出日志核对一致；原Owner拒绝再次发生。单次上下文实测目录Owner为S-1-5-32-544，执行检查的PowerShell有效用户为S-1-5-21-3699051342-101845505-2735656583-500，模拟级别None、目录DACL仍继承。两者确实不等，直接解释原比较拒绝；未放宽守卫。Native采集停在NODE_TOKEN错误24，Node／PowerShell TokenOwner、提升／完整性及组属性未取得；采集器未记录失败信息类／所需长度，且快照仅在全部子查询成功后返回、Node错误后跳过PowerShell查询，因此不能声称令牌默认Owner链路已完整查清或据此修改。日志两次呈现相同PID／JSON，去重1组，不是重跑。测试源码已按c6db8e62b4ccc65934ecc4e7033e849b5dc228cb逐字节恢复，apps／packages／services与采证前一致；本地零令牌查询／零测试／零完整门禁，未追加CI或修复，未改权限策略。伴随CI结果不是验收，原ACK根因、旧失败／BLOCKED及MAX3保留，main未合并。原始日志、result.json与restore.json归同一忽略目录owner-context-probe；结论归[同一DEV-881](../development-log.md#记录-dev-881)。

### 上次停止后夹具修复例外（保留）
BLOCKED — 本次停止后夹具例外的唯一实际CI失败，已停止；原第3轮／MAX3=3及22路径不重置。独占目录改用规范TEMP下mkdtemp原子创建，记录dev／ino及规范父路径后才允许递归清理；创建失败不删除未确认对象，原Owner／私有DACL守卫和43项测试正文保持。新增6项唯一RED为3预期失败／3控制通过，唯一GREEN连原43项为49/49零skip，受影响lint／类型检查及唯一完整本地门禁通过：205文件1814项中1805通过加原9延期、contract50/50、Electron20/20、浏览器13/13、444文件打包及原生检查；顺序治理225包、99REQ、5份Schema、34段历史、69单测及精确22路径通过。实现SHA 570991152bbc06915103471416f29ef33aceceb3已推送且三个CI job的checkout日志核对一致；实际治理success、PG16 13/13零skip，Windows unit在原DACL设置前置:129报Fixture owner mismatch，证明新目录Owner SID与当前进程用户SID不一致，但具体Owner与令牌／默认Owner分配原因未记录，不能猜为Administrators或其他主体。49项诊断测试未执行，CI为204文件通过／1文件失败、1756项通过／58项未运行（原9延期加49前置阻断）；严格unit摘要、凭据集成汇总及contract未执行，不能报绿。原缺父目录ENOENT已不再出现，日志亦未再报次级清理异常，但不代表当前49项已在CI验证。远端build／444文件烟测／原生检查／Electron20/20／lint／typecheck通过，仅属局部证据。[实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47277805256)、[实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47277805205)。失败后只读分析并回填同一[DEV-881](../development-log.md#记录-dev-881)，未改Owner、扩大SID、改生产逻辑、放宽断言／时限／skip、重跑测试／CI或新开Task／第4轮；原ACK首因未知，旧阻断及全部MAX3保留，main未合并。原始日志及ci-result.json在同一忽略目录fixture-parent-repair，例外预算已耗尽。

### 原第3轮CI失败（保留）
BLOCKED — 第3轮已达MAX3并停止。唯一完整本地应用及顺序治理门禁通过（225份Task Pack、99REQ、5份Schema、34段冻结历史、69项治理单测、精确22路径）；实际CI已核对检出SHA 3c1a77d417281d41db25f8aceb555f6595659611，治理与PG16 13/13零skip成功，Windows应用unit失败。protected-start-diagnostics.test.ts:84把夹具父目录绑定到被Git忽略的.superpowers/task881-evidence，:99以非递归mkdir创建子目录；干净CI没有这个本地父目录，beforeAll报ENOENT，43项用例未运行，afterAll :129再次lstat缺失目录产生次级ENOENT。CI实际为204文件通过／1文件失败、1756项通过／52项未运行（原9延期加43项前置阻断），不能按9项延期报绿；unit摘要、凭据集成汇总及contract未执行。此前远端生产build、444文件打包启动／篡改拒绝／清理、原生检查、Electron20/20、lint／typecheck均通过，原ACK所在进程恢复19项与runtime-package3项通过，但原ACK首因仍未知。此为已定位的测试环境隐式依赖，未改源码或追加测试／CI，不开第4轮、不改旧阻断，不合并main。[实际应用CI](https://github.com/ziyange/SuperAssistant/actions/runs/47271300974)、[实际治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47271300959)，原日志及ci-result.json保留在同一task881-round3证据目录。以下仅为本地已验证成果，不代表整体门禁成功。通用静态相对ESM依赖闭包新增反例首次RED检出5处导入指向同一缺失模块，单项清单补齐后唯一GREEN通过；最终只读审查0 Critical／0 Important／0 Minor，确认Worker默认继承宿主execArgv。重新生产build／目录性能／lint／typecheck通过；完整unit为205文件、1808项中1799通过及原9项精确延期，contract50/50零skip；Codex15源16测试、DSH9源12测试全覆盖，真实Electron20/20、浏览器13/13。打包烟测实际核对444文件、三项Native排除、启动／篡改拒绝／清理均通过；原生合成凭据、自有进程树及阻塞I/O有界终止压力检查通过，应用输入SHA不变。此前打包启动失败有可复现遗漏及实际修复证据，但原ACK首因仍未知；不据当前通过关闭TASK-871／872／880或修改它们的第3轮MAX3。原失败、已耗尽例外及本Pack MAX3=3均保留，不追加完整门禁。证据统一在忽略目录task881-round3，成果归同一[DEV-881](../development-log.md#记录-dev-881)。

### 原第2轮证据（保留）
BLOCKED — 第2轮有界修正已停止。六项有效行为RED（另三项控制通过）后，初版9项目标GREEN、三项既有预检回归、类型及受影响lint通过，初次只读审查0 Critical／0 Important／0 Minor；这些证据属于安全撤回前的候选，不能直接当最终源码验收。已保留指纹关闭后单次发布及多响应拒绝两项实修；自查实际Node22.23.2权限模型对照发现空execArgv会使受限宿主Worker失去CLI权限模型，已撤回该策略、恢复默认继承并同步两项新回归断言；主进程编译通过，但完整门禁失败后未重跑测试，不沿用初审结论覆盖这次撤回。唯一完整应用门禁在生产build、目录性能、lint／typecheck、unit1798通过加9项既定跳过（总1807）、contract50/50、非零Codex15源／16测试与DSH9源／12测试扫描、真实Electron20/20及浏览器13/13后，于package-smoke失败：normal.code=1、ready=false、integrity=false、输出仅空行，0.793秒。失败现场保留，不重跑；之后的独立Native检查、完整治理及CI未执行，main未合并。静态现场已发现足以阻断启动的具体缺项：main→local-goal-draft强制导入protected-start-diagnostics.js，而438项runtime-manifest与已核对等价的ASAR均未包含该模块；bootstrap统一捕获异常并exit1。该清单及runtime-package测试文件均不在原20路径内，只准备第3轮20→22的精确提案，尚未修改、授权或执行；原ACK首因依然未知。原第1轮和TASK-871／872／880失败、阻断及全部MAX3不变。

### 原第1轮证据（保留）
BLOCKED — 第1轮，窄范围修复已实现并通过31项自身unit（零skip）及正式Electron两项（重复检查／重启，实际thread/read），主进程编译、桌面typecheck及受影响lint通过。一次独立审查1 Important／1 Minor已按有效双回执RED三项完成唯一集中修正，最终同步事务复核整批候选，不再派发审查。首次修正暴露最终锁定异常未转换为空观察，保留30通过／1失败后，按同一根因补回失败关闭，最终31/31通过；没有改断言或门限。

扩大回归最初误在受限上下文运行，10项原生能力失败保留；正常用户上下文55项为54通过／1失败，原受保护ack生产者在就绪前报FIXTURE_OUTCOME_UNKNOWN。已核对该类ack阻断见原TASK-871第3轮耗尽记录，不在本任务修复范围，禁止借本项导入旧Buffer／loader／registerHooks修复或原样重跑。只读现场无开始回执、原Attempt UNKNOWN、Outbox RECONCILING、Lease ACTIVE、数据库完整；精确TestAddon合成键已由原测试清理，未发现仓库自有假进程残留，失败非秘密现场保留。更底层原因尚未证明。

代码检查点934b2a3a8d9571a557d6b714b3ff178359e44588仅提交主目录.git中的独立codex/phase-007-recovery-observation分支，未推送。干净既有验证副本按顺序通过437文档、225份Pack、99REQ、五Schema、精确8路径／第1轮、34段冻结历史、Python69/69及空白检查；该治理成功不能替代未运行的完整应用门禁和CI。旧候选codex/phase-007-artifact-authority仍为91ac47b，main仍为8b9f710，61份资料保全；不改旧工作树。

获批唯一ack诊断为1项通过、8项筛选未运行，不是完整测试通过；未复现原失败，根因仍未知。30条无payload元数据未截断，6次非空Native读取均为Buffer，仅证明本次成功路径；不推断旧失败原因。两份源码、三项构建产物以及全部544应用输入恢复为934b2a3字节，例外已耗尽。原正常回归54/55及TASK-871耗尽阻断、TASK-880 WAL未知均保留。本收尾只更新本Pack与同一DEV-881，应用／CI仍未验收，main未合并；不再执行旧ack、完整应用套件或CI。

后续另获批的原三文件组合诊断为58/58、零skip，仅诊断一次，不是完整应用门禁或修复证明。实际文件顺序为通用恢复31项→受保护进程9项→发现18项，与原失败时受保护进程→发现→通用恢复不同，不据此推断顺序或预热是根因，也不调整顺序追加运行。ack为10605.712ms通过；12份日志175条、每份至多32条未触及256条上限，五份包装进程均到达App Server导入，30次非空Native读取均为Buffer，无失败／空读取或控制器失败阶段记录。此次未复现就绪前失败，原失败具体阶段及根因仍未知。三份源码、三项构建产物及544项应用输入均按原SHA恢复，61份资料保全；证据在本忽略目录ack-context-diagnostic。启动准备曾因目录创建命令参数错误而停止，Vitest未启动且无一次性标记；修正准备后仅执行上述一次组合。两个诊断例外均耗尽，普通8路径、第1轮BLOCKED及旧MAX3不变；不执行新诊断、完整套件、CI或main合并。

现有失败现场的只读取证区分了不同表现：本次原失败WAL的62帧／13次提交包含UNKNOWN及RECONCILING隔离，旧TASK-871保留现场56帧／12次提交仍为DISPATCH_PENDING及DISPATCHING，均无开始回执、Lease ACTIVE。WAL头及所有帧校验有效，重建提交镜像的integrity／FK有效，原文件读取前后SHA不变；旧ack自身为45465.4783ms就绪超时，134.98秒为两文件整次运行时长，不改写旧记录。当前失败为producer错误退出，不能据共同就绪症状断定同一根因；Git／Worker／派发各层已归一化原错误，缺少失败阶段及退出／超时分类。证据见忽略目录ack-existing-forensics。

本次六文件例外仅执行一次：58/58零skip，ack为11272.8053ms，整次95.86秒；实际顺序受保护进程9项→通用恢复31项→发现18项。104份日志764条、每份至多33条，未触及96／256条上限，101次Worker创建／消息／退出均记录，61次Git调用均返回有效基线，30次非空及2次空Native读取均为Buffer，无失败／拒绝／超时／空指针或非零Worker退出事件。仅为成功路径证据，未复现原ack失败，根因仍未知；按用户停止条件不再追加运行或修复。六源码、12项产物和544项应用输入按原SHA恢复，61份资料保全、冻结审计未变；采证与恢复证据见忽略目录ack-worker-diagnostic，授权及补丁见ack-worker-proposal。本例外已耗尽并撤出六临时路径，普通8路径、第1轮BLOCKED及旧第3轮MAX3保持；完整门禁和CI未运行，main未合并。


本次17路径有界重规划仍BLOCKED：集中实现、一次审查及唯一42项目标均已执行并耗尽，结果41通过／1失败／零skip。审查1 Important FD复用关闭问题已修正，其两项验证通过；目录替换测试在renameSync前置收到Windows EPERM，替换未发生，拒写分支尚未验证，不能报绿。静态编译、桌面类型、受影响lint及mjs语法通过，不替代当前未执行的完整应用门禁。详细准备失败、RED及结果归并同一[DEV-881](../development-log.md#记录-dev-881)。停止后仅准备一个新增测试文件的lstat身份变化注入提案，未应用、未获续跑许可；不改生产逻辑／原时限或旧上限。原ack根因仍未知，未推送、未运行58项／完整门禁／CI、未合并main；原失败、原第1轮BLOCKED／MAX3及TASK-871／872／880第3轮MAX3保持。证据在忽略目录persistent-diagnostics。


2026-12-03用户明确批准的单文件夹具修正例外已执行并耗尽：同一42项42通过／零失败／零skip（11.81秒），测试名集合不变，七份生产／原夹具输入SHA保持。目录身份变化后原记录不追加、旧记录器停用且新记录器不分配日志的断言已执行；不以确定性注入替代真实OS目录替换或竞态证据。原41/42及Windows EPERM失败均保留，未改生产逻辑、时限、skip、旧夹具或轮次。输出有一条既有rejects断言等待提示：本地Vitest 3.2.4的recordAsyncExpect只在then置标记，finally未置标记；当前测试实际await checked且runner等待登记断言，警告仍原样保留，不宣称零警告通过，不额外修改或运行测试。workspace弃用提示也保留。详细结果归同一DEV-881及忽略目录root-identity-repair-result.json。当前诊断仅有定向证据，完整门禁／CI未运行，原ack根因仍未知，整体BLOCKED及旧MAX3不变，不合并main。


本次唯一受控采证已执行并耗尽：原ack 1项通过（12749.8721ms）、8项仅筛选未运行；12份137条日志未复现失败，不能作为修复证明。源码与构建输入未变，61份资料及冻结审计保全；根因仍未知，立即停止，不追加测试、完整门禁或CI，不推送或合并main。原失败、BLOCKED及本Pack／TASK-871／872／880轮次与MAX3保持。详细证据与限制统一见[同一DEV-881](../development-log.md#记录-dev-881)，本机原始输出在忽略目录controlled-ack-once。


本次18路径修订在RED准备阶段停止：桌面类型检查通过，新增模拟对象NodeJS.Signals类型断言触发lint no-undef，尚未运行一次RED或GREEN。原exit监听及45000ms／8192字符尾限未改；停止后仅准备移除该多余类型断言的提案，未应用，不追加执行。详细真实失败归[同一DEV-881](../development-log.md#记录-dev-881)。原ack未知、BLOCKED及所有旧失败／轮次／MAX3保持，未运行原ack、完整门禁或CI，main未合并。


停止后获批单点夹具修正及剩余验证已执行：唯一RED在完整默认输出明确复现缺少AFTER_EXIT，最小改为close时取样后唯一GREEN为1通过、9项仅筛选未运行。原静态lint失败及采证脚本对截短JSON摘要的误分类均保留；同次原始默认报告核实真实预期RED，未重跑或放宽断言。桌面typecheck和受影响lint通过，545项其他应用输入／507项构建产物及61份资料保全。范围仍18路径，只完成stderr留存缺陷的定向验证；原ack根因未知、BLOCKED和旧轮次／MAX3保持，例外耗尽，不追加原ack／完整门禁／CI或main合并。详细结果及限制见[同一DEV-881](../development-log.md#记录-dev-881)。


本次20路径失败分类修订已完成窄范围验证：九项有效RED后，一次集中实现、一次针对性安全审查0 Critical／0 Important／0 Minor、唯一GREEN九项全部通过；218项旧用例仅筛选未运行。类型检查、受影响lint及主进程编译通过，原判定、await／返回／SQL与持久记录保持；完整结果及限制见[同一DEV-881](../development-log.md#记录-dev-881)。原ACK未运行，根因未知，BLOCKED、原失败／轮次／MAX3及main条件不变；本次RED／GREEN／审查预算耗尽，不据此追加ACK、完整门禁或CI。


本次用户批准的唯一10项上下文采集已执行并耗尽：10/10、零筛选／零skip（整次53.74秒，ACK 8002.7827ms），79份761条有界日志未复现失败；输入与产物未变、61份资料及冻结审计保全。原ACK根因仍未知，按约定停止，不再原样追加或请求相同采集，不把通过当修复。证据与空日志等限制统一见[同一DEV-881](../development-log.md#记录-dev-881)。原失败、BLOCKED及所有原轮次／MAX3保持，不追加58项／完整门禁／CI，不推送或合并main。
