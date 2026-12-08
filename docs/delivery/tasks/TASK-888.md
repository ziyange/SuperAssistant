# TASK-888: 原生 LPAC 隔离与签名运行清单验证

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 4
user_confirmed: true
用户明确批准原计划“第4轮目录查询合并修复提案”：仅本Task MAX3→4、精确范围15→19，并补REQ-091关联。当前第4轮／MAX4，新增两个源文件与两个既有测试路径；一次目标RED／GREEN、一次独立审查及最多一次集中修正，通过后一次完整本地门禁和同SHA实际CI，失败即停、不第5轮。原第1–3轮、诊断结果及TASK-871／872等旧失败／BLOCKED和原上限不变，不导入旧夹具或把未复现当修复。以下第3轮授权段为历史。
用户随后明确批准第3轮最后一次有界修复：MAX3不变，允许清单14→15，唯一新增decision-resume.test.ts，仅将原同步用例两次完整SQLite Buffer比较切换为仓库既有node:assert deepStrictEqual；保留类型／长度／全部字节、5000ms及其他断言。先一次定向验证该用例与既有五种快照变异控制，必要静态检查通过后一次完整本地门禁及实际同SHA CI；任意失败即停，不追加轮次／测试预算。当前第3轮／MAX3，第2轮失败及全部旧失败／BLOCKED／MAX3保持。下段保存第2轮批准时基线。
用户2026-12-07明确批准运行架构、自有临时隔离身份及新建测试目录必要权限，并随后明确批准原14路径的第2轮兼容性修订。基线401af2b027ab411058f512e27c26b00f579c4590，主目录codex/phase-007-confined-runtime，当前第2轮／MAX3。原第1轮失败及两项一次采集保留。此独立原生边界单元不重开TASK-871／872／881／882，原失败、BLOCKED、轮次及全部MAX3不变，不增加原ACK采证预算。

## Requirement IDs
REQ-021, REQ-025, REQ-037, REQ-091, REQ-094, REQ-095, REQ-099

## Objective
第4轮只合并目录authority／identity metadata的原事务查询和传输，复用原SQL谓词及JavaScript判定；完整身份／Protected保留键否决、排序分页及200ms不变，须以差分、安全审查和最终完整门禁判断，不预报性能改善或旧超时根因已解决。
在既有原生Owner内新增每实例LPAC／Job边界及main-only opaque实例验证，并提供独立签名者／认证清单验证。用真实Windows合成探针证明受限正反效果及自有树停止；不将原生观察、unsigned包或模拟验证器当作正式运行许可。

## Context Pack
[已批准方案](../../superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md)的单元一。原Job只约束自有进程生命周期，不约束文件／网络／COM，也不认证安装。TASK-887正式授权队列及从未领取撤回已验收；正式执行、运行中终态／Lease释放仍缺独立证据。本项只实现首个安全前置单元，不替代后续Broker及终态事务。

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
- docs/superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- apps/desktop/src/main/local-workspace.ts
- apps/desktop/src/main/task-ipc.ts
- apps/desktop/tests/main/task-catalog.test.ts
- apps/desktop/tests/main/history-authority.test.ts
- apps/desktop/tests/main/decision-resume.test.ts
- apps/desktop/native/process-owner-addon.cc
- apps/desktop/native/binding.gyp
- apps/desktop/native/confined-runtime-probe.cc
- apps/desktop/src/main/native-confined-owner.ts
- apps/desktop/src/main/trusted-runtime-installation.ts
- apps/desktop/tests/main/native-confined-owner.test.ts
- apps/desktop/tests/main/trusted-runtime-installation.test.ts
- apps/desktop/packaging/runtime-manifest.json
- docs/security.md
- docs/architecture.md
- docs/delivery/tasks/TASK-888.md
- docs/delivery/development-log.md
- docs/requirement-traceability-matrix.md
- docs/superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md

## Forbidden Files
清单外文件、旧耗尽Task及原ACK／WAL／Buffer／loader、历史SQL／冻结审计／归档、旧脏工作树、原8份用户未跟踪资料、用户数据库和真实凭据。不得改系统证书信任、防火墙、审计或安装服务；不得终止未知进程。不得以本项启用生产运行、写业务终态、释放Lease或自行合并main，不运行真实Codex／DSH。

## Interfaces / Contracts
main-only native.startConfined(executable,newRoot,attemptIdentity)只创建全新自有根及唯一profile，返回原生type-tagged Owner；沿既有write／read／stop异步IO，新增inspect／cleanup及verifyConfined(owner,attemptIdentity)。验证只能检查真实原实例，普通对象、旧Owner和其他Attempt均拒绝。原start／stop返回不变。安装验证要求主进程固定的独立公钥及预期PE签名者，签名认证完整清单后逐文件锁定／校验；缺配置、unsigned／未知签名者、路径逃逸或闭包遗漏均拒绝。测试故障注入仅在SA_OWNER_TEST构建中存在，生产不能接受该参数。

第2轮已批准契约：原生基础能力由零修订为精确一个系统解析的registryRead SID（实际enabled、非deny-only），不新增网络／COM／凭据能力，也不接受调用方能力集合。registryRead访问依Windows既有ACL，不限于两个诊断key。inspect只在真实全成员资格通过后返回policyId、capabilitySid及同一PID快照的members（WORKLOAD／SYSTEM_CONSOLE及冻结镜像摘要）；原工作负载只认固定原镜像，系统成员只认固定SystemRoot/System32/conhost.exe的真实Catalog＋正常Authenticode链／撤销缓存＋独立Microsoft根公钥策略及冻结完整身份。未知成员一律拒绝；原应用安装内嵌签名合同不增加Catalog回退。

## Data Constraints
不迁移SQLite、不创建Grant／Attempt／Lease或第二套状态源。原生实例只持有内核句柄、身份和创建资源的生命周期。句柄／停止／清理不确定不能报告可用或完整清理；未知进程、既有同名profile、原目录均不得处理。新建根显式限定访问，保留其身份句柄，拒绝重解析点及替换。签名公钥不是来自待验证清单自身，不使用真实签名私钥或改变系统根证书。

## UI Constraints
不更改五导航、正式授权文案或IPC，不开展视觉优化。不能把本项测试Owner显示为生产可执行Function；正式Protected运行仍须后续独立提供者。

## Implementation Requirements
内联TDD，先有效RED再实现；复用原Owner／Job及有界IO，不更改旧fixture。profile随机唯一，碰撞拒绝复用；只对新建自有测试根授予LPAC SID必要访问，挂起创建后检查真实Token、低完整性、精确registryRead能力及Job归属，再恢复主线程。System32/conhost.exe只读认证／固定，不改系统Owner／DACL／信任或防火墙；Catalog须校验真实成员且所有trust／close／链策略结果明确成功，禁用测试根及忽略撤销回退。完整Job成员均验证原Token与原／严格OS镜像身份，原固定数量判断经本次明确授权改为完整身份判断，不能直接2→4。无网络能力的直接访问限制不是网络工具被全局禁用，后续合法效果由Broker承接。本项不实现该Broker或声称全部工具正向完成。原生应用安装检查只读系统信任且失败关闭；签名清单还需完整文件身份／内容和加载闭包，不把WinVerifyTrust独立当全部证明。第2轮一次独立只读安全审查及一次集中修正。目标全绿后一次完整本地门禁及实际同SHA CI，失败即停，不重复刷绿，不重置MAX3。

## Test Requirements
第4轮按原计划唯一目标RED仅选正式page合并传输控制；然后一次目标GREEN覆盖两个测试文件全部旧例、新16项和冻结19字段SQL／JS oracle。一次独立安全／性能审查及最多一次集中修正，保持19路径；新增审查反例允许一次RED／GREEN，目标仍未通过即停。固定候选后一次原100页／200ms基准及完整本地／顺序治理，成功后同SHA实际CI；任一完整门禁或CI失败即停，不第5轮。unit至少2048项（2032＋新16，审查新增另加），原9精确延期、contract50、Electron28、browser19及非零Adapter覆盖不减。不改原oracle、外键、断言、时限、skip、fixture／Buffer／loader，不重复原失败基准制造RED。
第3轮仅一次定向运行directed resume claim原失败用例及project-change-ipc中既有首／中／末字节、缩短／增长五种快照控制；筛选未运行项如实计数，不计完整测试通过。使用已保存的第2轮真实超时及既有比较成本证据，不重跑原代码制造RED。目标及必要静态检查通过后只执行一次完整本地门禁及同SHA实际CI，任意失败即停。生产实现、原Buffer／loader、数据库及其他测试不改；原5000ms、断言强度和skip保持。
真实OS正反控制：自有scratch可写、原始私有目录／相邻文件不可写，直接网络和COM调用受限；继承的自有后代仍同LPAC／Job，自有整树停止后无关自有进程保持。原实例／错误Attempt／伪造或旧Owner拒绝，启动前各固定故障不恢复子线程，清理故障不假报profile已删除。安装验证覆盖独立签名清单、真实PE签名检查、内容变化、遗漏、非规范／重解析路径和错误传播；不提供产品可信签名安装材料的正向验收。完整build／lint／typecheck、非零Adapter扫描、unit／contract、真实Electron／浏览器及适用安全／包装／治理／实际CI仍按现行门禁；零扫描、额外skip不能通过。

第2轮保留原网络初始化／10013、文件／COM负向、显式Child、全树停止及无关进程正例；将本项固定总数断言修订为完整PID覆盖、两个预期工作负载及全部额外成员的严格OS身份。新增零／错能力、错路径／内容、Catalog／链／根／关闭失败、未知额外镜像及清理不确定反例；不改探针为GUI／detached，不调整时限、门限或增加skip。测试故障注入只覆盖错误，不替代真实OS正例。

## Acceptance Criteria
真实OS控制证明本项隔离原语、实例连续性和保守清理；原接口回归保持。安装验证拒绝未认证或不完整运行闭包，真实生产签名安装材料缺失如实标为未验收。本项成果不能作为正式启动／终态／Lease释放或main合并的充分条件；原阻断保持。

## Done Definition
现行19精确路径内实现；前3轮及诊断保留，第4轮只合并已批准的目录读取路径；一次本轮独立审查及必要集中修正，适用完整本地及顺序治理／实际同SHA CI，证据回写同一DEV-888。安装正向生产证据及后续效果／终态门禁缺失时保留阻断，不假报闭环完成。

## Risks
LPAC兼容性、默认系统资源能力、外部broker及句柄继承须实测；仅进程树归属不足以证明围控。当前unsigned构建不能自举成可信安装，受信main／安装配置是外部前提。测试签名材料不进入生产配置，profile清理失败保留自有资源并报告。

## Output Required
有真实Windows证据的原生隔离边界、失败关闭的安装验证、原接口保全，同一中文记录；明确未实现Broker／正式执行／运行终态与Lease释放。

## Execution Plan
- [x] 固定范围、保存原资料指纹，新增隔离及安装反例RED。
- [ ] 原生／main最小实现及新正反控制GREEN，保留故障现场。
- [ ] 一次独立审查与集中修正，固定提交完整门禁及实际CI。
- [ ] 同一DEV-888收尾，按实际条件继续后续集成。

## Review Focus
新profile与目录归属／碰撞、Token及Job检查在Resume前、全部句柄及副作用收束、外部broker路径、伪造native capsule、源镜像／清单TOCTOU、错误清理不删除既有资源、安装bootstrap限制，旧阻断及MAX3不被绕过。

## Current Gate
本次模块分界诊断比较的实际CI全通过：三个job checkout均核对完整21f904798efe1de24583caeafbb9221e8dca5938。Windows生产build、原生预检、unsigned包、WinCred／自有树／有界IO、真实Electron28/28、lint／typecheck通过；unit217文件全部通过，2042通过＋原9精确延期＝2051，安装测试15/15、文件3852ms；必需合成凭据及只读Lease观察结果检查通过，contract50/50零skip。PG16为13/13零skip，治理4精确路径、34段冻结历史、69单测通过。无onTaskUpdate或Unhandled Error日志。这是显式Import-Module后的比较结果，不将未复现当作原故障修复：此前两次失败保留；成功时按设计不输出阶段，因此没有成功路径的模块／签名分段时长，不能确定内部原根因或排除环境差异／预热影响。本次一次执行预算已耗尽，按授权停止，不追加测试、修复、提交／推送或CI；TASK-888整体BLOCKED、第4轮／MAX4、19路径及全部旧失败／BLOCKED／MAX3保持。正式可信安装bootstrap、效果Broker、Protected启动和可信业务终态／Lease释放仍未接通，main不合并。

下述planned、未运行和原失败段为历史；本次实际比较结论以上述同SHA直接证据为准。

本次模块／签名分界补丁必要静态全部通过：测试文件lint、Desktop noEmit typecheck、文档链接、活动Pack、diff及精确范围／用户与旧工作树保全。没有运行本地测试／探针；原63b758c／382f933 CI失败及漏导入lint失败保持。当前仅固定4个既有路径候选，随后现有干净验证副本核对提交范围，再一次候选推送／实际CI，远端仍planned。本次是采证而非签名超时修复，第4轮／MAX4、19路径及旧BLOCKED／MAX3不变，CI任何结果均停止。

2026-12-08用户明确“确认并授权”模块／签名分段采证修订：只应用原固定SHA补丁及3份原记录，必要静态检查通过后一次候选提交／推送及原workflow实际CI。保持第4轮／MAX4、19路径、旧失败／BLOCKED及全部MAX3；不新增本地测试／探针，不改签名判定、env、断言、15000／30000ms、skip、同步调用或缓存。显式模块导入的时序／预热差异必须披露，成功不等于原问题修复。任何静态非预期失败即停，CI任何结果也停止分析，不自动续修、重跑或main合并。下述待批准／零预算段为历史，唯一新预算来自本次明确授权。

只读续查：本次用户所贴为同一63b758c失败，未新增运行。锁定Vitest源码证实onTaskUpdate需reply且默认60000ms，同步安装文件180276ms存在阻塞回复处理的机制；尚缺本次RPC收发时序，不能倒记唯一根因。原计划已准备4个既有路径的模块加载／签名调用分界及双时钟7阶段未应用补丁；显式导入会改变原autoload，成功不算修复。当前19路径／第4轮／MAX4、停止及零执行预算不变，须单独批准一次诊断修订才可静态后一次原CI，不自动应用或运行。

BLOCKED — 本次唯一诊断CI已完成并复现，三个job checkout均核对完整63b758caf1a43d4beb729670651f71a0b6205f95。文档治理success（4路径、34段冻结历史、69单测），PG16为13/13零skip；Windows unit仍216文件通过／1失败，2030通过＋12失败＋原9延期＝2051，另1个onTaskUpdate通信超时。后续必需凭据集成结果检查及contract未运行。首次失败的白名单留痕为ETIMEDOUT、wall15027ms、ENTRY及AUTH_BEGIN，没有AUTH_RETURN或HASH阶段。已证明脚本进入且到达签名命令调用，超时时该命令尚未返回；不是始终未进入PowerShell脚本或指纹生成失败。但ENTRY／AUTH_BEGIN没有相对耗时，本次15027ms仍包含进程启动，不能把全部时长归给签名检查；命令范围包含自动加载及信任检查，内部根因仍未知，不能猜定撤销网络、证书无效、Node版本或精简env。12个对应产品断言仍未到达，不是产品安装验证已被证明失败；通信超时同因也未证实。执行预算已用完，按授权停止：不再修改产品／诊断代码、测试、提交、推送或CI，不自动续修／合并main。保持第4轮／MAX4、19路径、原382f933失败、漏导入lint失败及全部旧BLOCKED／MAX3。

以下授权、planned和未执行段均保存当时事实；本次实际CI结果以上述结论为准。

本次单点续行静态全部通过：既有安装测试lint、Desktop noEmit typecheck、449份文档链接、活动Pack结构、diff空白及19路径／8用户文件／3脏树保全均通过。没有运行本地测试或探针；此前漏导入lint失败及原382f933实际CI失败仍保留。当前只固定4个获批路径提交，现有验证副本核对范围后一次候选推送／实际CI仍为planned；不是原签名超时修复。保持第4轮／MAX4和全部旧BLOCKED／MAX3，任何新失败即停，CI任何结果均停止分析，不自动续修／合并main。

2026-12-08用户明确“确认”停止后单点导入修正及剩余静态续行：仅补原采证测试node:console显式导入，一次lint后续尚未运行静态检查，成功才使用未消耗的一次候选提交／推送和原workflow实际CI。保持19路径、第4轮／MAX4、旧失败／BLOCKED及全部MAX3；无本地测试／探针预算，任何新失败即停，CI任何结果均停止分析，不自动续修或合并main。原漏导入lint失败及原CI失败保留，以下待批准段为历史。

BLOCKED — 本次获批停止后采证在首项lint失败后停止：新增诊断console.error未显式导入node:console，89:7触发no-undef；这是采证补丁准备缺陷，不是原PowerShell超时根因。typecheck及其余静态检查未运行，本地测试／探针、提交、推送和实际CI均为零。原静态失败日志／STOPPED保存，不自行补导入或重跑。仅准备同文件一行显式导入的未应用补丁；需要明确停止后单点修订及续行授权，才可重新lint、续未运行静态检查，通过后使用尚未消耗的一次候选推送／CI预算。任何新失败即停，第4轮／MAX4、19路径及旧阻断／MAX3保持。

2026-12-08用户明确“确认”原计划停止后签名者准备阶段采证提案：允许应用已固定SHA的既有测试补丁及3份原记录，必要静态检查通过后只提交／推送一次候选并运行一次原workflow实际CI；不新增本地测试／探针、修复轮次或新Task。当前第4轮／MAX4、19路径、全部旧失败／BLOCKED／MAX3保持；静态非预期失败即停，CI无论通过或失败均停止分析，不自动修复、重跑或合并main。以下382f933失败及提案准备时限制作为历史保留，唯一新预算只来自本次明确确认。

BLOCKED — 2026-12-08已核对固定382f9333401558701df94b56c16d39b0ea935a82的实际CI。获批一次仅治理续行全部通过：显式活动Pack、34段冻结历史、69治理单测及最终diff／19路径；应用没有重跑，原调用失败保留。候选已推送；三个job的checkout日志均核对完整SHA。[文档治理](https://github.com/ziyange/SuperAssistant/actions/runs/47844788469)success，[应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47844788617)整体failure，其中PG16为13/13、零skip，Windows unit为217文件中216通过／1失败，2030通过＋12失败＋原9延期＝2051，另有1个onTaskUpdate通信超时。后续必需凭据集成结果检查和contract没有运行，不计通过。

12例均在trusted-runtime-installation.test.ts公共windowsSigner准备阶段的PowerShell子进程15000ms超时，尚未创建签名fixture或进入相应产品断言；失败后缓存未赋值，导致11个拒绝反例重复同一准备调用。现有日志不能区分PowerShell启动、模块自动加载或签名信任查询，也不能证明通信超时与之同因。没有修改签名／Owner／DACL规则、断言、时限或skip，不把本地15项通过、PG16成功或旧失败未复现当作修复。唯一实际CI预算已经使用，当前第4轮／MAX4、19路径和所有旧BLOCKED／MAX3保持；不追加第5轮、不重跑测试／CI，main不合并。

原计划已准备一份未应用的停止后固定阶段采证补丁，只涉及既有安装测试文件及本Pack／同DEV／原计划；没有新增执行授权。先取得明确一次诊断例外批准才可应用、静态检查、候选提交／推送并执行一次既有CI；任何结果均停止，不自动修复或追加重跑。阶段留痕仅收窄边界，不能预报根因已知。下述治理续行请求和此前状态均为历史，不是当前待执行授权。

用户明确确认一次停止后仅治理续行：第4轮／MAX4、19路径及冻结382f933不变；只补本地活动Pack参数并续开发记录／历史／治理单测／最终diff范围，成功后候选推送及实际同SHA CI。已通过应用与前四项治理不重跑，原失败保留；不第5轮，任一续行／CI失败即停。当前待执行该一次续行，下述失败提案段保存历史。
BLOCKED — 第4轮固定382f933唯一完整门禁在开发记录治理exit1后停止。应用全PASS：2051 unit为2042通过＋原9延期、contract50、Electron28、browser19、449文件包及全部原生检查；目录p95 72.7912ms，575应用输入未变。前四项顺序治理通过（链接／232 Pack／99REQ／5 Schema），错误helper未显式指定活动Pack，把全局iteration4用于自动选中的旧TASK-887／888，因旧TASK-887仍MAX3被拒绝。原887正文仅分隔空白变化，旧Pack／上限未改、未执行旧Task。后续历史／Python治理／最终diff未运行，未push／CI／main。原失败保留；已准备只补--task-pack并续未完治理的单次例外提案，尚未批准，不执行、不重跑应用、不第5轮。下述目标及旧轮次结果保留为历史。
BLOCKED — 第4轮集中修正后的两个目标文件169/169、零skip，目标lint／Desktop typecheck通过；原索引测试误选History SQL导致的48通过／1失败及117未运行保留。唯一独立审查0 Critical／3 Important／1 Minor（Map值形状并入I1兼容性修正），新增三项审查反例有效RED后在同一次集中修正解决：BLOB总数103→102、重复Proposal行18→6、Map原键／七字段值保持，完整目录索引控制恢复。冻结oracle、旧上限及原失败保留。19路径、当前第4轮／MAX4；下一步仅固定候选并执行尚未启动的唯一完整本地／顺序治理及同SHA实际CI，unit最低2051项（2032＋16＋审查3），原9延期不变。任一完整门禁／CI失败即停、不第5轮。下段授权及旧结果保存为历史。
BLOCKED — 整体验收尚未完成；第4轮／MAX4、19路径已获用户明确批准，现执行原计划。新目标、审查、最终完整门禁及实际CI均待执行。下述第3轮耗尽和诊断结论作为历史保留，不倒改失败或重置旧Task上限。
用户要求继续修复后，已在原计划准备“第4轮目录查询合并修复提案”及未应用4文件精确补丁，新增16项控制尚未执行。拟仅本Task MAX3→4、15→19路径，并补REQ-091；当前尚未批准，现行MAX3、15路径和BLOCKED保持，不得应用源修改或运行测试／基准／CI。候选复用原SQL谓词与JS判断体、原事务／保留键否决，不把未复现当修复；多WI／Attempt成本风险须审查。下列历史采证／失败结论保留。
最新停止后采证结果：停止后获批一次24页／20详情分段采证已完成，10.182秒、44条记录共48617字节；575源及459构建SHA前后不变、数据库不变。目录p95 153.0852ms、max156.2563ms，未复现原230.0847ms超标，不计修复或验收通过。权限／身份元数据查询和原生传输分别中位44.2369／59.787ms，合计占24页总wall time的80.991%；排序约7.783%，100项投影约1.257%。24页wall合计3042.2092ms、自身CPU合计2954ms，只能描述本次路径，不能归因原失败时系统负载。计时不能拆开SQL和原生对象转换，详情惰性活动迭代列入其他。一次采证预算耗尽，未复现后按约定停止，未修改产品、追加采集、运行测试／CI或推送／合并；旧失败／BLOCKED及全部MAX3保持。 原方案及此前状态段保留为历史。
用户明确“授权执行”原计划一次24页／20详情的停止后分段采证，15路径／第3轮／MAX3不变；仅该一次诊断获准，不能运行测试／完整门禁／CI或实施产品修复。执行前补齐采集器既有活动查询类别，原准备版本保留，源码及构建指纹不变。下段保存提案准备时事实，实际结果随后回写原DEV-888。
用户随后要求“继续修订”：当前仅准备原计划中的“停止后的分段采证修订提案”，未追加执行授权、修改15路径清单或MAX3。一次固定24页／20详情的忽略目录采集器已准备，575源／459构建指纹已固定，node --check通过；实际执行零次。新采集须明确批准停止后例外，当前仍不得运行。下述第3轮耗尽结论保持。
BLOCKED — 第3轮／MAX3最后一次完整门禁已失败停止，修复及测试预算耗尽。固定42d1ad97c645bc529d5d9820087c04ccd999143b，build／原生预检通过；1万任务目录p95 230.0847ms超过200ms，详情p95 4.0091ms，全部可达且数据库不变仍不满足门禁。此后全lint／typecheck、完整unit／contract、真实Electron／浏览器、包装／原生、顺序治理及实际CI未执行；未push或合并main。先前定向6/6（原失败340.25ms、五种完整快照变异控制）及目标静态通过保留，42筛选未跑，不冒充完整验证或旧ACK／WAL修复。575源输入不变，clone干净，旧资料及所有原失败／BLOCKED／MAX3保全。当前不再授权修改产品、测试重跑或CI；仅保存失败及只读分析。目录实现／基准未变化，缺分段及资源指标，未确认性能根因，不另开Task绕过。

第2轮历史：
BLOCKED — 第2轮／MAX3已按唯一完整门禁失败停止。实现、一次审查及集中修正后的目标45/45零skip，固定候选bd9747cff2d13a105887396f92e5b7cf29147f6f（14路径）。生产build、原生预检、1万任务预算、全lint及所有workspace typecheck通过；完整unit的decision-resume.test.ts原同步directed resume claim用例8981.77ms超过原5000ms，801通过／1失败后bail。实际仅22文件执行断言，15个当前文件用例及195后续空文件容器未执行，不能报完整unit通过。后续contract、Electron／浏览器、包装／原生、顺序治理及实际CI未运行，未push或合并main；575应用输入不变，所有原资料及旧BLOCKED／MAX3保全。停止后只读分析已记录原计划；第3轮15路径的等价完整字节严格比较修订仅为待批提案，未改允许清单、未应用补丁、未再测试或重置轮次。

第1轮历史 BLOCKED — 当时第1轮／MAX3。一次独立只读审查为0 Critical／4 Important／1 Minor，按原范围集中修正；回调类型、root／scratch目录custody、镜像同长篡改及启动失败清理责任反例均已验证。安装验证15/15；集中修正及新夹具错误保全后，两个文件共34项中33项通过、1项已知失败明确筛选未重跑，不能报告目标全绿。新夹具finally覆盖错误导致lint的11处失败保留，改为保留原错误及清理错误的集中收尾后lint及受影响验证通过；全部workspace typecheck及Desktop复查通过，Codex16源／17测试、DSH9源／12测试均非零。原生与main构建通过，不等于生产build、完整unit／contract、Electron／浏览器、包装、顺序治理或实际CI；这些当时未运行。

比较前零capability探针的WSAStartup10107、自有CreateProcess5未解释；原断言／45000ms及生产零能力不变，不以初始化失败证明网络围控。两处固定系统key访问拒绝最初仅支持假设。用户2026-12-07明确批准原计划“单元一兼容性比较提案”的一次测试专用registryRead比较：只临时修改原生SA_OWNER_TEST分支及现有原生测试文件，精确SID校验、一个探针、原测试不重跑，采集后按SHA恢复源码及产物；不授予生产能力或完整门禁／CI预算。本项不获得新轮次，TASK-871／872／881／882原失败、BLOCKED、轮次及全部MAX3保持。完整结果及Daybreak旧提交发现回写[同一DEV-888](../development-log.md#记录-dev-888)；当前候选未提交、未推送、未合并main，正式运行安全前提未验收。

一次获批比较已执行并停止：实际精确单一registryRead Token下固定key访问5→0、WSA10107→初始化成功／直接连接拒绝10013、自有CreateProcess5→成功，其他负向效果保持，定位当前合成探针初始化策略缺口，不解释旧ACK。比较仍失败（1失败、19筛选未跑）：Job实际4成员而原预期2，额外2个镜像来源未采集；不改数量断言。失败后的独立逐PID停止断言未执行，finally停止／清理未报错不冒称整树正向已验收。104文件恢复SHA全部一致，原生产零能力及原测试保持；原一次预算耗尽，不继续运行。下一步元数据分类建议仅准备在原计划中，尚未批准；正式能力策略、完整门禁／实际CI和main继续BLOCKED。

后续用户明确“批准”原计划比较后建议：只追加一次同两文件临时自有Job成员身份采集；真实包SID／capability／Job检查、原数量断言／45000ms保持，最多64成员中诊断只接受不超过8个，输出原句柄／PID、原probe匹配及SystemRoot内镜像只读签名／内容指纹，其他路径只给未知类别／摘要。finally独立记录停止与清理，随后源码及产物按SHA恢复。不更改生产能力、不运行原ACK／完整门禁／CI、不增加轮次。此预算只覆盖一次采集，结果另行分析并回写同一DEV-888。

该一次身份采集已执行并停止：1项仍因4≠2失败、19项筛选未跑。两个额外成员均为System32/conhost.exe，同一内容SHA及实际Token／Job匹配；后续同SHA只读签名查询为Valid／Catalog，原生内嵌检查的0x800B0100不能用作Catalog验收或应用签名回退。finally记录4个已观察PID全部退出、TERMINATED及profileCleaned true，仅证明本次观察实例收束。104文件恢复SHA一致、原8份用户／3脏树／旧Task及冻结保全；没有继续运行测试、完整门禁或CI。当前仍第1轮／MAX3和BLOCKED。第2轮最小registryRead及严格OS宿主身份合同修订仅在原计划形成具体提案、尚未批准，不实施或运行；不能直接将数量2改为4或放宽原断言。
