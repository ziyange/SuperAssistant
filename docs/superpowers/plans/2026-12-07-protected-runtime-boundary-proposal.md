# 正式受保护运行边界 Implementation Plan（架构已批准，实施中）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. 用户2026-12-07已批准架构及单元一自有资源权限；具体实施沿TASK-888精确范围，后续单元不得越界。

**Goal:** 正式原生授权后，使用有独立安装与效果约束证据的执行边界启动原 Attempt；停止时只有整棵自有树及全部获准效果均已收束，才能原子记录可信终态并释放原 Lease。

**Architecture:** 延续 Electron main、SQLite、不可变 Protected Proposal、原 Attempt 和 stdio Adapter。在现有原生 Owner 内增加 Windows LPAC 隔离及不可伪造的实例凭据；效果由主进程 Broker 按原 Attempt 权限执行。安装来源、效果围控和停止证明分别验收，任何一项缺失均不能启用正式运行。

**Tech Stack:** 现有 TypeScript／C++ N-API、Windows 安全令牌／LPAC／Job、SQLite 即时事务、现有 Electron Playwright。保留现有框架和 Adapter 稳定协议。

**Spec:** 本文件“设计与权限决定”及现行 security.md、adapters/codex.md、orchestration.md。用户关于原失败、BLOCKED、MAX3、延期和合并条件的指令优先。

## 现场与证据

- 2026-12-07 主目录 HEAD：401af2b027ab411058f512e27c26b00f579c4590，分支 codex/phase-007-session-authority。
- 该提交仅收尾文档；上轮应用代码为106cd2275db4b44afcb842d269dd9d465064d3fd，实际完整 CI 对应9e028a50f13cef0091a02a931b46b06d146f25b5。不把上轮 CI 当作本提案实现后的验证。
- 正式 proposal:authorize 已有；main.ts 尚未安装 Protected 执行器。正式授权只创建原队列。
- FixtureProtectedDispatch 是假传输组合；AppServerExecutionClient 的 verifyConfinement 布尔是测试注入缝。InProcessOwnerTransport 刻意把原生停止字符串降为 TERMINATED_UNVERIFIED；这些均不是缺少一行 wiring 就能取得的可信证明。
- 只读 Get-AuthenticodeSignature：当前 process_owner.node、wincred_native.node、node_modules/electron/dist/electron.exe 均为 NotSigned。没有修改这些文件，也没有查询／使用签名私钥。
- 当前033迁移明确禁止 UNKNOWN／RECONCILING 直接进入终态；必须先定义独立恢复证据及事务，不修改旧迁移来绕过它。

## 设计与权限决定

建议采用下列一体化边界，先验证 Windows 原语，再接正式运行；当前不是宣称已验证的安全实现。

1. **安装身份。** 正式入口要求独立认可的签名者及已认证的完整运行清单，覆盖 native addon、入口和全部可加载脚本；同时保持原文件身份／内容复核。签名者身份必须通过可信安装配置提供，不能来自 renderer、项目、Agent 输出或待验证包自身。Authenticode 验证只认可明确成功，并核对预期签名者；PE 签名不能替代脚本／资源的完整清单认证。目前没有项目可信签名安装材料，正式安装验收仍受阻；不自动生成受信证书、导入根证书或把临时测试密钥提升为生产信任。
2. **操作系统围控。** 在既有原生 Owner 内，以每 Attempt 独立 LPAC SID 和非 breakaway Job 创建挂起进程；恢复执行前检查实际 TokenIsAppContainer、SID、完整性级别、能力集合、Job 归属和原镜像身份。仅向全新自有测试资源授予所需访问。普通 AppContainer 默认可见部分系统／COM 资源，LPAC 的实际能力和兼容性须通过本机负向测试确认，不能凭名称验收。
3. **效果 Broker。** 子进程不取得原仓库写权限、平台 DB、WinCred 或通用网络能力。文件、Shell、网络及插件能力保留，由同一 Attempt 的不可变权限逐项准入。Broker 每次写入或连接前重验原 Grant／绑定／Lease fence／时间及精确目标，处理路径替换、重解析点、重定向和凭据范围。Shell 子树仍受同一 OS 边界；撤销和过期立即拒绝后续效果。不得通过允许 App Server 原生工具绕过 Broker，也不得以全部禁用工具代替正向验收。
4. **原实例凭据。** 原生 Owner 创建主进程持有的 opaque 对象，内部固定 OS 句柄、实例及策略摘要。验证器只认原生创建的同一实例；IPC、DB 字段、JSON、PID、调用方布尔和字符串均不能构造证明。此对象不成为第二个任务状态源。
5. **持久结果。** 启动回执继续使用原加密回执。Broker 效果及终止证据绑定原 Attempt／claim／Lease／fence／worktree 和安装／策略身份，按独立域认证并追加保存。只保存恢复必需的去敏元数据；路径／正文按现有加密边界保存。
6. **停止与终态。** 原生确认后停止接纳新效果，等待已接纳效果收束，再中断原 Turn 并终止全部自有进程。只有原 Owner、完整 Job 树、全部 Broker 操作以及 worktree 处置均有证据，才能在同一原 SQLite 事务记录终态、事件和释放／fence 原 Lease。协议完成事件不能自行产生 SUCCEEDED；产物及验收仍需独立业务证据。任何证明缺失、进程／效果未知、事务失败或重启丢失原句柄，保持 UNKNOWN／RECONCILING 及 Lease；重启只能消费此前已完整提交的可认证证据，不能从上游终态补造证明。

### 本次需要的新增授权

仅为第一个原生验证单元申请：

- 在当前用户下创建具有唯一名称的自有临时 LPAC/AppContainer profile；已存在则拒绝复用。
- 仅在该单元新建、确认归属的临时测试根及其子项增加相应 SID 的必要访问权限；不更改原项目、原工作树、现有诊断根的 Owner／DACL。
- 启动无真实凭据的合成原生探针，执行文件／网络／进程边界的正反控制；仅处理本单元创建的 profile、句柄和进程。
- 只有确认匹配本次创建身份且资源已收束后才删除自有 profile；清理失败保留并报告，不能删除同名既有资源。
- 不修改防火墙、系统审计、证书信任；不安装服务，不获取真实凭据，不运行真实 Codex／DSH。用户原有禁止项继续适用。

用户已明确授权以上单元一操作；不改变TASK-887和其他历史任务的权限、失败或轮次。系统证书信任、防火墙及既有目录权限仍禁止变更。

实施复核：本机Windows 10.0.26320.0的TokenIsLessPrivilegedAppContainer查询返回87。Win32公开枚举不定义其完整返回契约，不能把失败输出当LPAC。保持创建时OPT_OUT属性，并用实际Token的DuplicateToken／AccessCheck验证ALL APPLICATION PACKAGES授权不成立、本实例SID授权成立；任一API失败或控制不符合仍不恢复线程。另须以普通AppContainer创建的同等实例作拒绝对照。此方法验证具体访问语义，不宣称获得Windows未提供的独立全局attestation API；实际文件／网络／COM负向控制及安装／Broker门禁仍必需。

## Global Constraints

- 主目录串行修改 codex/*；不新建开发工作树，不使用旧外部目录。
- TASK-871／872／881／882 原失败、BLOCKED、轮次及所有 MAX3 保留；不导入旧夹具修复，不追加旧 ACK 采证预算。
- 新功能的 Task Pack 不能解除历史阻断。针对新隔离边界的合成探针不复跑原 ACK 用例。
- 确认前不创建业务执行资源。权限／基线变化必须拒绝；重复确认只有原 Attempt；UNKNOWN／RECONCILING 不重派。
- DSH、真实 Codex 及 Electron 沙箱安全验证继续延期；真实 Electron 功能不能延期。UI/UX 后置。
- 不使用 unsigned 包、路径哈希、模拟 verifier 或 Job 字符串充当生产安装／效果／终态证据。
- 未取得全部当前安全及功能门禁、完整本地门禁和实际同 SHA CI 前不合并 main。
- 所有旧断言、超时和精确延期保持；未知原因或未复现不得写成已修复。

## Review Focus

- 继承句柄、外部 COM／WMI broker 和 IPC 是否能逃离原实例效果约束。
- 全新 SID 的权限是否经父目录继承或重解析点扩大到已有用户资源。
- Child／Broker 在停止及 Grant 撤销交错时，是否仍有未收束效果。
- 终态提交期间 Lease／注册身份／worktree 被更换，是否仍拒绝旧证明。
- 同名 profile、PID 复用、晚到回调、重启及数据库回滚是否被误认成同一实例。

## 实施顺序及可验收结果

### 单元一：原生隔离与安装验证（本次决策后才编制批准 Pack）

这是实现首次生产启动的前置安全工作，不以该单元通过声明用户闭环完成。先做此单元，以实际 OS 行为验证方案是否可行；失败先定位，不能改用测试布尔放行。

**拟精确路径：**

- apps/desktop/native/process-owner-addon.cc：复用既有 Owner／Job，增加独立隔离启动及 opaque 验证入口，原 start／stop 契约保持。
- apps/desktop/native/binding.gyp：仅链接所需 Windows API 库及合成 probe target。
- apps/desktop/native/confined-runtime-probe.cc：新合成自有进程探针，正反效果和自有后代。
- apps/desktop/src/main/native-confined-owner.ts：main-only 原生实例封装及能力检查，不导出 renderer 权限入口。
- apps/desktop/src/main/trusted-runtime-installation.ts：签名者与认证清单验证，unsigned／未知 signer 明确拒绝。
- apps/desktop/tests/main/native-confined-owner.test.ts：真实 OS 边界、实例替换、失败清理、无关自有进程保全。
- apps/desktop/tests/main/trusted-runtime-installation.test.ts：签名／清单篡改／闭包遗漏及错误传播；测试信任材料不能进入生产配置。
- apps/desktop/packaging/runtime-manifest.json：只同步本单元新增 main 编译闭包，不借此认定安装可信。
- docs/security.md：仅写已实现及实际验证的隔离／信任边界。
- docs/architecture.md：同步新边界的责任与未接通部分。
- docs/delivery/tasks/TASK-888.md：仅在本方案获批后创建本单元精确 Pack；不得声明旧任务获得新轮次。
- docs/delivery/development-log.md：同一新问题及独立成果一次记录，旧条目不重写。
- docs/requirement-traceability-matrix.md：REQ-021／025／037／094／095／099 的真实证据链接。
- docs/superpowers/plans/2026-12-07-protected-runtime-boundary-proposal.md：保存本提案及决定。

**Interfaces：**
- 消费：可信 main 的原 Attempt 标识、精确认证安装清单、全新自有根、固定能力集合。
- 产生：不可通过普通 JS 对象构造的 confined Owner 实例；实际策略匹配检查及停止／清理结果。
- 不产生：Task／Attempt 状态、Grant、Lease 释放、正式启动 IPC 或生产 signer 默认值。具体 TypeScript／N-API 签名在批准 Pack 中固定后实施。

- [ ] 先新增原生断言：实际 token、SID 和 Job 不合格时不恢复主线程；正向允许的自有资源能访问，越界文件／网络／COM 不能访问。
- [ ] 新增失败矩阵：profile 碰撞、DACL／令牌／Job 配置失败、镜像变化、I/O 未收束、子树及清理故障均不能生成可信结果。
- [ ] 对新用例取得有意义 RED，再实现既有 Owner 的最小扩展；不修改旧测试／loader。
- [ ] 执行一次针对性安全审查，集中修正后验证全部新正反控制。mock 注入仅覆盖故障，不代替实际 OS 负向控制。
- [ ] 固定候选运行适用完整门禁和实际 CI，明确原生测试数量及真实 OS 控制；没有可信安装材料时，安装正向验收标 BLOCKED，不能报全部完成。

### 单元二：逐效果 Broker 与正式 Protected 启动

先确定并验证固定 Codex 版本可用的工具接入协议；不发明 App Server 方法，不把测试私有方法冒充 upstream 稳定 API。若固定版本不能保证所有效果均经过 Broker，则正式启动继续拒绝，记录兼容性阻断。

- [ ] 批准新精确范围后实现同一 Attempt 的冻结策略及受控效果 Broker；覆盖文件、Shell、网络、插件的获准正例、越权拒绝、撤销和正在进行效果收束。
- [ ] 复用 ProtectedProposalAuthority.claimQueuedContext／verifyClaimedContext／prepareReceipt、GitWorktreeService、LeaseRenewalSupervisor。安装及效果边界通过后才允许领取与创建执行资源，最后写流前再次复核。
- [ ] main 安装正式执行组合；沿既有 proposal:authorize 原队列触发，不另收 renderer 的 Proposal／批准布尔／PID／证明。
- [ ] 使用真实 Electron IPC、合成凭据及假 App Server 完成原生授权→唯一 Attempt→审核基线 worktree→原启动回执；原确认拒绝／权限变化必须零外部启动。
- [ ] 失去边界／续期或任何不确定性立即拒绝新效果并隔离原 Attempt；不自动创建替代 Attempt。

### 单元三：可信停止、终态／Lease 原子事务及重启消费

- [ ] 先固定证据模型；新增向前迁移，不编辑033或其他历史 SQL。新记录只附着原 Attempt，不创建第二套生命周期状态。
- [ ] 事务内认证原加密上下文、原回执、OS 实例及效果收束证明，并重读原 Task／Work／Request／Grant／Lease／fence／worktree。允许的结果必须与证据严格对应。
- [ ] 正式 task:cancel-running 按主进程派生来源接通 Protected 原实例；拒绝确认不 interrupt／stop，重复停止幂等，整树／Broker 仍活跃时不释放。
- [ ] 验证事务任意故障全回滚；UNKNOWN／RECONCILING 只有可认证的原完整证据才能终结，缺失／矛盾／晚到／重放／跨 Workspace／新 fence 均拒绝。
- [ ] 用真实 Electron 重启和真实自有进程树验证停止与消费；启动 ACK 和上游 COMPLETED 本身都不能触发释放。
- [ ] 完整 build、lint、全部非零 typecheck、完整 unit／contract、真实 Electron、浏览器、数据库／安全／恢复及包装检查，按 quality-gate 顺序治理；取得实际同 SHA CI 后再判断功能验收与 main 条件。

## 决策后的接续

当前仅请求批准上述架构方向及单元一的新增 OS 权限范围，不自动批准未定 signer、不自动批准后续尚未列明的文件，不改变现行安全目标。后续普通实现选择及已批准范围内的修复直接推进，不按每个命令请求确认。独立安装材料缺失不阻止已经获准的内部隔离与 Broker 开发，但确实阻止正式运行验收和不具备条件的 main 合并。

## 单元一兼容性比较提案（待批准，尚未实施或运行）

决定：用户2026-12-07明确选择“批准这一次测试专用比较”。仅本节的一次临时比较获准；原标题保存提案时点，执行及恢复结果回写同一TASK-888／DEV-888，不扩大生产权限或后续验证预算。

实际结果：一次比较已执行，20项中仅选定1项运行并失败，其余19项筛选未运行。精确单一registryRead SID的实际Token／LPAC／低完整性／Job检查通过；两固定key错误均5→0，WSAStartup失败10107→初始化成功，直接连接仍拒绝10013，自有Child从CreateProcess5→成功。scratch写、越界文件读写拒绝及COM构造拒绝保持。这定位了当前合成探针零能力初始化策略的兼容性缺口，不能延伸为旧ACK／WAL已修复，也不能证明这两个具体key各自是唯一依赖。

比较本身没有通过：Job实际4成员，预期root＋显式Child为2；原生inspect已逐成员复核相同包SID、低完整性、精确能力及Job资格，但没有记录额外2个进程的镜像来源，不能猜为合法系统helper。失败发生在数量断言，之后独立逐PID停止断言没有执行；finally停止／profile清理未报错，不能冒称完整树正向验收。没有放宽断言、重复运行或继续完整门禁／CI。

恢复结果：两个源码及102份构建产物（共104文件）全部SHA一致，临时registryRead模式和独立诊断用例已撤回；生产精确零能力、原测试及45000ms保持。原始临时补丁、输入SHA、失败JSON、固定元数据、构建日志和恢复回执保存在.superpowers/task888-evidence/registry-comparison-*，用户资料、旧Task／脏树及冻结历史复核无变化。一次比较预算已耗尽，第1轮／MAX3及全部旧阻断不变。

当前零capability LPAC合成探针的WSAStartup返回10107、自有同镜像CreateProcess返回5；两处固定HKLM初始化key的KEY_QUERY_VALUE均返回5，自身镜像read／execute及mswsock加载成功。普通用户正向控制成功。这支持注册表初始化访问不足的假设，但不能证明它是两项失败的唯一原因，也不能把初始化失败当作网络围控成功。[Microsoft的LPAC说明](https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer)明确区分registryRead能力；现有自有profile／全新测试目录授权没有包含此系统资源能力。

拟仅申请一次受控比较：保持TASK-888第1轮／MAX3及14路径，临时补丁仅涉及process-owner-addon.cc的SA_OWNER_TEST构建和native-confined-owner.test.ts中的独立诊断用例。生产入口仍精确三参数、精确零capability，不增加IPC、业务状态或生产默认能力。先保存这两个源码及生产／测试构建产物SHA；比较完成后按SHA恢复，不将临时能力补丁纳入候选提交。

- 仅一个全新自有LPAC实例取得由系统DeriveCapabilitySidsFromName解析的registryRead SID。恢复前及运行观察都须验证实际Token能力集合精确等于该一个SID，其他LPAC／低完整性／包SID／Job／镜像检查保留。不能用capability数量或测试布尔替代SID匹配，不授予internetClient、privateNetwork、lpacCom或凭据能力。
- 一次测试调用，仅使用已编译的自有合成探针及自有localhost控制端口。与保存的零能力失败元数据比较固定key访问状态、WSA初始化／连接错误码、同镜像子进程创建和Job全部成员；原网络用例、断言、45000ms和旧ACK预算保持不变，不原样重跑原失败。连接若意外成功即按安全失败停止，不放宽断言。
- 探针只主动打开既有两处固定系统初始化key的KEY_QUERY_VALUE，不读取值、不枚举注册表、不接触真实Codex／DSH／WinCred或用户数据。registryRead并不是这两处key的专用白名单，实际访问由Windows既有ACL决定；这正是需要新增敏感权限授权的原因。不得因此修改系统ACL、证书或防火墙。
- 只记录原有布尔、固定错误码、能力SID匹配结果和自有进程身份，保持有界IO及自有树停止／profile清理。创建、观察、停止或清理出现不确定即停止并保存现场，不终止未知进程。
- 本提案只增加一次诊断预算，不授权完整门禁、CI、原测试重复或生产能力。任何结果均先分析，不将偶然通过提升为根因解决；比较后仍须独立决定兼容性修复、最小生产策略及其安全审查。原TASK-871／872／881／882失败、BLOCKED和全部MAX3保持。

### 比较后建议（待批准，不执行）

决定：用户随后明确“批准”，仅授权本节的一次自有Job成员身份采集。同两文件临时补丁、一个LPAC／合成探针、原数量断言／45000ms、只读身份及签名／内容元数据、finally清理留痕和按SHA恢复均保持；不增加生产能力或原ACK／完整门禁／CI预算。原第1轮／MAX3及全部旧失败／BLOCKED／MAX3不变。下文为批准时的提案原文，执行结果写回同一记录。

先分类额外2个自有Job成员，再决定正式最小能力策略。现有源码只有原生root及探针Child两处显式创建，现存日志没有额外镜像身份，不能仅凭进程数量或猜测conhost来修改验收预期。拟在同两路径的临时测试分支增加有界逐成员元数据：实际原句柄／PID、root或原probe镜像匹配、仅限SystemRoot内镜像的分类及只读签名／内容指纹，其他路径只输出未知类别与摘要；不输出任意路径或正文。清理结果在finally独立留痕，原数量断言不改。若另行批准一次采集，仅一个自有LPAC及原探针，仍不运行原网络用例／ACK／完整门禁／CI，结束按SHA恢复。这个新预算当前未授权，不能沿已耗尽比较原样追加。生产registryRead、安装策略及正式授权变更均不在此建议中，须先依据完整身份与风险证据提出修订。

执行结果：获批的一次身份采集已完成并停止。20项仅1项运行且仍因4≠2失败，19项筛选未运行。启动前只观察原probe；启动后为原probe51456、显式Child50024、两个System32/conhost.exe（16500／14880）。四成员实际包SID／低完整性／精确单一能力／Job匹配，两个conhost的全字节SHA同为867408118c9b7204e01aca86ad25aa57301902ab0d22bfd2d72ab080db7fb2a5。句柄固定下的内嵌签名检查为TRUST_E_NOSIGNATURE（0x800B0100），不是Windows目录本身不可信的证明。对同一SHA文件的后续只读Get-AuthenticodeSignature返回Valid／Catalog、公开签名者Microsoft Windows；这解释当前内嵌检查的缺口，不把Catalog推成既有应用签名合同的通用回退。Microsoft文档将[conhost定义为控制台API宿主](https://learn.microsoft.com/en-us/windows/console/definitions)，本次没有采集父子边，不能另造每个helper与特定console的精确配对。

finally独立证据为TERMINATED、4个已记录PID全部退出、profileCleaned true；这证明本次已观察实例的收束，不是业务终态／Lease授权。源码与102份构建产物共104文件按SHA恢复，采集模式已撤回；原生构建、临时lint／Desktop typecheck通过，没有运行原网络用例、旧ACK、完整门禁或CI。两次不同目的的采集原始失败均保留，不报告目标集通过。当前第1轮／MAX3与全部旧失败／BLOCKED／MAX3不变；两项一次预算均已耗尽。

### 第2轮有界兼容性修订提案（未批准，不实施）

决定：用户2026-12-07明确“批准”本节完整方案，现进入TASK-888第2轮／MAX3。14路径、生产精确registryRead权限及严格成员验收合同修订、一轮针对审查／集中修正、目标全绿后一次完整门禁和实际CI均获准；失败即停，原第1轮、两次采集失败及全部旧阻断／MAX3保持。原标题及下文保存批准时提案，不作为当前未授权的事实。

已有实测支持两个具体修订点：零capability缺少Windows初始化访问，以及固定两个进程的假设漏掉实际控制台宿主。拟在原14路径内进入第2轮／MAX3，不新建Task或重置旧阻断；不更改探针为GUI／detached、不引入旧fixture修复，不以数量2→4或大于等于2代替身份验证。

1. **明确最小基础能力。** 原生实例内部只允许由系统解析的精确一个registryRead SID，恢复前及每次观察核对实际SID集合与enabled／deny-only属性；不接受renderer／调用方批准布尔或可配置能力数组。保持LPAC、低完整性、唯一包SID、非breakaway Job及镜像完整性。registryRead可访问Windows既有ACL允许的系统注册表资源，不能宣称仅两个key；此生产能力及原零能力合同的变更需要用户明确批准。无网络／COM／凭据新能力，正式IPC仍不接通。
2. **严格完整成员身份。** 原root及本测试显式Child须继续来自原已固定镜像；额外成员仅认可固定SystemRoot/System32/conhost.exe。该原文件须先取得只读固定句柄、拒绝路径替换／重解析、认证真实Catalog成员并冻结完整字节及身份，所有实际成员继续验证原Token／Job；同名、其他路径／镜像、修改、缺证明或新增未知成员均拒绝。不把本机观察到的SHA或证书Subject自动当生产根信任。Catalog成功须同时有WinVerifyTrust明确零返回及状态关闭成功、有效Authenticode链／撤销缓存证明和独立Microsoft根公钥策略；[Microsoft root policy](https://learn.microsoft.com/en-us/windows/win32/api/wincrypt/nf-wincrypt-certverifycertificatechainpolicy)本身不做其余链验证，BOOL成功也不能忽略dwError。禁止启用测试根、忽略撤销或导入证书；缓存缺失继续失败关闭。OS宿主合同与应用安装的原内嵌签名合同分开，不放宽后者。
3. **经批准后才更新本项验收合同。** 原网络初始化／10013拒绝、文件／COM负向、显式Child、自有整树停止及无关自有进程保持的断言不变。固定总数断言拟改为逐个验证全部实际成员、明确两个工作负载以及严格认证的有限控制台宿主；未知身份和数量上限仍拒绝。新增伪造宿主、错路径／内容／签名或链、错SID／能力、退出／清理不确定的反例，先有效RED再GREEN。不降低门限、改超时或新增skip，保留原2与4失败证据。
4. **一次针对审查及集中修正。** 此合同修订须另做一次原生安全审查及一次集中修正，范围仍14路径，不触及旧耗尽Task／SQL／loader。目标全绿后只执行一次完整本地门禁及实际同SHA CI，失败即停；不得以本项独立通过声明正式执行、Broker／终态／Lease或main条件全部满足。

本节仅为具体待批修订，没有生产代码／能力变更或新增测试预算。批准前继续保留当前零能力源码及原断言，TASK-871／872／881／882全部原失败／BLOCKED／MAX3保持。正式授权执行、可信安装bootstrap、Broker及终态事务仍沿已批准架构后续单元，不由此提案跳过。

### 第2轮实际停止与剩余有界方案

第2轮已批准并完成实现、一次独立审查和集中修正。目标45/45零skip；候选bd9747cff2d13a105887396f92e5b7cf29147f6f固定14路径，既有干净验证副本执行唯一一次完整门禁。生产build、原生只读预检、1万任务／200ms预算、全lint及全部workspace typecheck通过；完整unit在decision-resume.test.ts的“directed resume claim cannot consume a pending start or another Decision”超过5000ms后立即停止。该例报告8981.77ms，原Task887记录3467.09ms。实际22文件执行了断言，801通过、1失败；当前文件15项及195个后续空容器未执行，不能采用JSON的“216 passed suites”误报完整结果，更不能以未运行2032项目标作为通过。源码575输入不变，clone干净。contract、后续覆盖扫描、真实Electron／浏览器、包装／原生、顺序治理及实际CI未运行；没有push／main合并。

停止后只读分析表明：回调是同步SQLite／断言路径，不启动ACK进程或调用新LPAC模块；Vitest在同步回调正常返回后检查总时间而报此错。两次完整SQLite Buffer的toEqual进入通用迭代及Object.entries展开，存在已确认的额外分配／比较开销。仓库project-change-ipc已经使用node:assert deepStrictEqual，首／中／末字节及变长／变短的五个完整快照反例本次unit通过；Node本机源码对同类型typed array使用长度检查及原生byte compare。当前没有分段计时，不宣称这些比较占满8982ms或是唯一耗时来源，也不把该观察解释为旧ACK／WAL修复。原文件、原5000ms及失败证据保留，未追加测试。

**第3轮提案（未批准，不实施）：** MAX3不变，允许清单仅14→15，唯一新增apps/desktop/tests/main/decision-resume.test.ts。只对该同步用例引入既有node:assert deepStrictEqual，将两次完整Buffer深比较切换为同类型、同长度、逐字节严格断言；所有其他断言、数据库身份／事务逻辑、外键、5000ms及生产代码均不改，不修改Buffer／loader实现、不导入旧fixture补丁。精确候选补丁保存在.superpowers/task888-evidence/proposed-r3-snapshot-comparison.patch，尚未应用。此项修复已证实的比较开销机制，不预先断言本轮整体验证必然成功。

决定：用户随后明确“批准”第3轮最后一次有界修复，上段保存批准前原文。现行第3轮／MAX3，15路径已在原TASK-888精确修订；一次定向原失败及既有五种快照控制，必要静态检查，成功后一次完整本地及同SHA实际CI，任意失败即停。原两轮及全部旧失败／BLOCKED／MAX3不变，不新开Task或增加轮次；不再重跑原代码制造RED，沿用第2轮真实超时及原DEV-886比较成本证据。

若明确批准，仅一次定向验证该用例及既有五种完整快照变异控制，配合必要静态检查；任意失败即停。目标通过后再一次完整本地门禁及实际同SHA CI，任意失败即停；这是本Task最后一轮，不追加轮次或新Task绕过。不得降低字节比较覆盖、改时限、加skip或重跑原代码刷绿。全部旧失败／BLOCKED／MAX3及当前第2轮完整失败保持，正式Broker／终态Lease及main条件仍须另行满足。

### 第3轮实际停止（MAX3耗尽）

获批精确补丁只新增node:assert引入及两次完整Buffer严格比较。目标6/6通过，原同步失败340.25ms，首／中／末字节及长短变化均拒绝；42项筛选未跑，目标lint／Desktop typecheck通过。固定42d1ad97c645bc529d5d9820087c04ccd999143b后，既有干净验证副本执行最后一次完整门禁：build 142.58秒及原生预检3.114秒通过；目录基准17.974秒后exit1，p95 230.0847ms超过原200ms。详情p95 4.0091ms，1万任务全部可达、数据库不变；不得以这些正确性结果忽略性能失败。后续全lint／typecheck、完整unit／contract、非零覆盖列表、真实Electron／浏览器、包装／原生、顺序治理及实际CI未运行。没有push或main合并。

停止后只读比对：575应用输入SHA不变、clone干净；目录读取实现和基准脚本在bd9747c至42d1ad9未变，本次测试比较修订不在目录路径。原第2轮同合成负载目录p95为135.632ms，本轮机器元数据相同，但没有分段／资源观测，不能把耗时变化归因CPU、内存、杀毒、SQLite锁或新原生模块。源码显示每页先验证全目录权限／元数据再投影100项，完整身份约束是既有合同；当前未证明哪个阶段主导，不放宽校验或猜改查询。现有证据不能证明性能根因已解决，也不能从6项目标报告旧ACK／WAL修复。

第3轮／MAX3失败停止，当前状态BLOCKED，原两轮及全部旧失败／阻断／MAX3保留。不追加采集、重跑、修改产品、触发CI或用新Task绕过上限；需要重新评估现有目录性能与验证方案后才能决定下一步。原正式Broker／可信安装／Protected启动及终态Lease仍未完成，main合并条件不满足。完整失败与分析保存于full-round3及round3-stop-analysis.json，同一DEV-888已更新。

### 停止后的分段采证修订提案（待明确批准，不执行）

决定：用户随后明确“授权执行”，只批准本节的一次停止后分段采证。原第3轮／MAX3和全部BLOCKED不变，不增加修复、测试或CI预算。执行前只读复核发现原采集器漏分类现有详情的WITH valid_attempts AS MATERIALIZED活动查询；在未启动任何采集前补充activity-iterate固定类别，明确该惰性原生迭代耗时仍包含于其他余量，不冒称已逐项计时。原准备脚本及manifest保留，新run-authorized.mjs／manifest-authorized.json另存；575源／459构建指纹及24页／20详情不变。这是忽略目录采集器的执行前纠正，不是产品修复或一次失败后重跑。

用户要求“继续修订”后，先按现有现场准备本节，不把它自动解释为提高MAX3或追加执行预算。TASK-888当前仍第3轮／MAX3、BLOCKED；原三轮及所有旧失败保留，不新建Task。已有源码确认每页同时读取全目录authority、identity metadata及排序ID，再投影100项；当前合成负载分别约1万行、1万行、1万行。TASK-879曾针对旧19字段元数据做24页分段分析，之后已改为5字段关系位，不能把旧阶段耗时当作当前SQL热点或新失败根因。当前230.0847ms仅是总时长证据。

最小下一步只申请一次停止后的诊断例外，不申请第4轮修复或完整门禁：使用现有干净验证副本42d1ad97c645bc529d5d9820087c04ccd999143b及已成功构建的原文件，在忽略目录运行固定采集器；不修改任何跟踪源码、断言、SQL、索引或权限。采集器复制原基准的合成内存库初始化，继续调用原LocalTaskCatalog，不替代实现。准备材料固定575源文件和459构建文件SHA，运行前后必须全部一致；不重建、不拉取、不接触用户数据库、网络、凭据、LPAC或未知进程。原15路径范围和MAX3不变。

固定一次原路径预热后，只读取前24页（每页100项）及原20个详情，检查相应顺序／数量／按需活动／状态和完整数据库指纹。它是2400项页面读取诊断，不能声称已经走完100页或替代1万任务基准。只记录44条固定类别的prepare、query-plus-native-transfer耗时、返回行数、自身CPU时间／heap及总wall time；余量标为JS及其他，不据此单独归因GC。SQL执行与原生对象转换不能被该计时拆开，必须如实标注。禁止输出SQL／参数／路径／任务正文。输出上限64KiB，自有采集进程60秒内中止；此收集上界不改变原200ms性能预算或任何测试时限。预先固定24页／20详情，不按快慢挑样本、不切object／raw／iterate重复比较、不强制GC、不修改进程优先级或系统设置。

具体已准备但未执行的材料位于.superpowers/task888-evidence/catalog-diagnostic-proposal：run.mjs、execute-once.py、manifest.json。采集器node --check通过，只代表语法；真实执行次数为零。执行器要求显式授权回执及独占started.json，前后复核源码／构建SHA和clone干净，不能重复运行；原始失败和冻结候选不覆盖。任何非预期错误即停止，结果仅CAPTURED_NOT_ACCEPTANCE或STOPPED，绝无PASS。诊断时即使低于200ms，也不能算原失败已修复、恢复测试预算、推送、CI或main许可。

取得结果后仅分析阶段分布与既有SQL／转换路径，提出有证据的最小修复范围；不自动实施。若未复现或没有可区分的热点，停止并报告证据不足，不追加同样采集。全目录身份、不可变Protected绑定否决、跨Workspace隔离、原Map对应关系、原200ms、原断言／时限／skip及全部旧BLOCKED／MAX3保留。若后续确需扩大文件范围或第4轮，必须另行明确有界修订，不能以本次诊断例外预授予。

### 分段采证实际结果（一次预算已耗尽）

停止后获批一次24页／20详情分段采证已完成，10.182秒、44条记录共48617字节；575源及459构建SHA前后不变、数据库不变。目录p95 153.0852ms、max156.2563ms，未复现原230.0847ms超标，不计修复或验收通过。权限／身份元数据查询和原生传输分别中位44.2369／59.787ms，合计占24页总wall time的80.991%；排序约7.783%，100项投影约1.257%。24页wall合计3042.2092ms、自身CPU合计2954ms，只能描述本次路径，不能归因原失败时系统负载。计时不能拆开SQL和原生对象转换，详情惰性活动迭代列入其他。一次采证预算耗尽，未复现后按约定停止，未修改产品、追加采集、运行测试／CI或推送／合并；旧失败／BLOCKED及全部MAX3保持。

结果只把当前主要成本定位到每页全目录authority与identity metadata的查询／传输，没有采到原超标时段或证明尾延迟根因。依据既定“未复现停止”，本次不提出已验证的产品修复，不继续CPU profile、GC跟踪、EXPLAIN运行、SQL试验、基准或测试。若以后另行规划实现，应优先研究保持全目录／Map对应／Protected绑定否决的前提下减少重复传输，必须先定义等价性与安全反例；这只是后续研究方向，不是清单扩展、执行授权或第4轮。不能缓存旧授权、仅验当前页、缩小合成负载、删断言或提高200ms来报绿。原capture.json／result.json／analysis.json／conclusion.json保存证据及限制；原准备版本未覆盖。

### 第4轮目录查询合并修复提案（待明确批准，未应用）

决定：用户随后明确“批准”本节具体方案。现进入同一TASK-888第4轮／MAX4、19精确路径，REQ-091已在Pack及追踪矩阵关联；一次目标RED／GREEN、一次独立审查及最多一次集中修正，通过后唯一完整本地／顺序治理与实际同SHA CI。失败即停、不第5轮，原前三轮及所有旧失败／BLOCKED／上限保持。下文保留批准时提案，不将历史“未批准”倒改成当时已授权。

用户要求继续修复后，依据唯一一次采证准备本方案，不追加采集或修改产品。原230.0847ms超标未复现，不能宣称已查明其尾延迟的唯一原因；已证实的当前成本是每页权限及元数据两次查询／传输约占81%。推荐减少重复查询及对象，而非将JavaScript资格判断移进SQLite、换raw／iterate容器或缓存旧权限。后两类分别增加类型语义风险、缺少改善证据或破坏实时授权，不选用。

精确修订请求为同一TASK-888第4轮：仅本Task的MAX_ITERATIONS由3→4，保留第1–3轮及一次诊断的全部原结果；原TASK-871／872／881／882等上限和BLOCKED不变，不新建Task。现15路径仅增加以下4条到19路径，并为该性能修复补充REQ-091关联：

- apps/desktop/src/main/local-workspace.ts
- apps/desktop/src/main/task-ipc.ts
- apps/desktop/tests/main/task-catalog.test.ts
- apps/desktop/tests/main/history-authority.test.ts

方案在原SQLite读事务中，把目录authority和identity metadata的查询合并为一次LEFT JOIN结果；现有SQL资格表达式、关系别名和JavaScript元数据判断体按原文提取为共享片段。先逐行验证authority并构造原Map，仍用原独立保留键冲突查询否决，再用原JavaScript谓词验证每个WI／Attempt及生成Protected状态。不是只验当前页，不将错误关联从LEFT JOIN改成INNER JOIN后静默遗漏，不使用调用方信任布尔、缓存、临时表或新状态源。新main-only目录组合函数自己读取authority Map，并要求调用方已处于原事务；renderer不可传Map或验证标志。100项排序分页、Decision发现、目标脱敏和后续投影保留；单任务get、History、Artifact、Proposal使用的旧分离读入口和资格语义保留。

具体未应用候选在.superpowers/task888-evidence/catalog-repair-proposal/proposed.patch，4个目标的原SHA及原元数据判断体SHA保存在manifest.json；候选代码和测试放在忽略目录candidate，不是跟踪源码。本方案只合并传输，不能预先保证低于200ms；Legacy多WI／多Attempt会重复authority头，可能抵消收益，这是必须审查的风险，不以单WI负载结论代表H2 DAG性能。当前只有静态准备，不代表实现／类型检查或测试通过。

若明确批准，按以下有界步骤实施，原3轮失败和诊断不回写成通过：

1. 应用候选的测试段，唯一一次有效RED仅选正式page“权限和元数据合并传输”控制：旧实现确实执行两次全目录结果读取，新增控制要求一次且同时包含两类完整资格。原全字节快照／外键断言保留，不重复跑原失败基准制造RED。
2. 应用已准备的两个源文件修订；必要静态检查后一次目标GREEN，覆盖原两文件全部用例、新增16项，以及现有被冻结19字段SQL／JS oracle的类型／BLOB／NULL／Map差分。新增14个组合差分场景覆盖合法Legacy／Protected、额外Legacy WI、缺Attempt、未知状态、跨Workspace producer、缺注册表、三类Protected保留键、NULL WI、配对BLOB及额外Protected Attempt；另测原事务必需。结果、完整数据库字节、外键和拒绝原子性必须一致，不能改旧oracle或断言来适配新实现。
3. 一次独立只读安全／性能审查及最多一次集中修正，重点查公共SQL片段语义、同一事务连续性、LEFT JOIN遗漏、多个WI／Attempt的全覆盖和头重复成本、Buffer严格身份、调用方Map语义保全、错Workspace／保留键否决，以及晚于首屏的异常。审查新增反例可做一次RED／GREEN，不扩19路径；目标仍未通过即停，不追加修正轮次。
4. 固定候选后，只执行一次现行完整本地门禁和按顺序治理，成功后实际同SHA CI。使用原100页／200ms基准，不缩数据、换样本或提高预算；unit至少2032＋本次新增16项（审查新增另加），原9项精确延期不变，contract50、Electron28、browser19及非零Adapter覆盖不减。任意完整门禁／CI失败即停，不第5轮、不重跑刷绿。原可信安装bootstrap、Broker、正式启动／可信终态Lease和main条件仍须满足，不能由本性能修复跳过。

本节和未应用补丁仅为请求批准的具体结果；当前MAX3及15路径清单未改，执行／修复预算仍为零。不推送、不触发CI、不合并main；DSH暂缓、UI/UX后置。只有明确批准本次19路径／MAX4修订后才可应用跟踪源码并运行上述验证。

### 第4轮目标、唯一审查及集中修正结果

唯一目标RED为旧page确实两次全目录结果、1失败／47筛选未跑；初次应用后目标lint／Desktop typecheck通过，但两个目标文件48通过／1失败、117因bail未运行。失败根因为旧索引测试依FROM片段定位，目录合并后误选后续带taskId的History SQL，却只绑定Workspace；生产page及History正例已完成，EXPLAIN尚未验证索引。该失败保留，未原样重跑。此时原批准的一次独立审查及一次集中修正尚未使用，按同一预算把此已知失败交审并修正；不是提高轮次、重置失败或新开Task。

唯一只读审查0 Critical／3 Important／1 Minor。除测试定位器，还发现BLOB Task每producer实体化不同Buffer导致authority键数变化，以及legacy／root双连接对重复Proposal故障行平方放大；Minor为Map值额外字段及测试归一化掩盖键／值形状。按实际兼容性影响把Map形状并入I1一并修正：新三项反例一次有效RED（0通过／3失败、118筛选未跑）分别证实额外元数据值、首屏总数103≠102及行数18≠6。新fixture曾在测试启动前遇到spy泛型类型错误，改成精确restore回调后静态通过；此时未启动审查RED，不重置执行预算。

同一次集中修正中，非字符串Task键在原事务内回到精确旧分离读取，不按String／BLOB内容去重或拒绝原可接受数据；正常组合路径返回原七字段Map值，并复用一次root Proposal匹配行，原分离谓词和共享JS判断体保持。测试在page后、History前捕获唯一全目录组合SQL，明确无taskId／LIMIT／OFFSET，保留History、两covering index、无AUTOMATIC／DDL、完整字节和外键断言。差分比较实际Map键／值／基数，不再只挑七字段掩盖变化，冻结19字段SQL／JS oracle未改。

集中修正后一次两文件169/169、零skip，目标lint及Desktop typecheck通过，未第二次审查或追加修正；原48/1及三个RED全部保留。Map形状恢复的额外头构造及普通多producer重复头仍有性能成本，不能先验承诺200ms；旧诊断未复现也未倒记为修复。接下来只固定19路径候选，唯一完整本地／顺序治理、成功后同SHA实际CI；完整unit最小2051、原9精确延期，其他门限不减，失败即停、不第5轮。正式bootstrap／Broker／启动和可信终态Lease仍未因此完成。

### 第4轮完整门禁实际停止与治理续行提案（待批准，不执行）

决定：用户随后明确“确认”该一次仅治理调用的停止后续行。保持第4轮／MAX4、19路径、固定382f933及原应用证据，不重跑应用或前四项治理、不修改validator／旧Pack／旧上限；仅显式活动TASK-888后续行未完治理，成功才推送候选并核对同SHA实际CI，任一失败即停。下文保留请求批准时的历史事实。

固定382f9333401558701df94b56c16d39b0ea935a82的唯一完整门禁已停止。应用检查全部通过：生产build、原生预检、原100页／1万任务目录p95 72.7912ms／详情1.5034ms（原200ms），全部可达且数据库不变；全lint／全部workspace typecheck，217文件unit2042通过＋原9精确延期＝2051，contract50/50零skip，Codex16源17测试／DSH9源12测试非零，真实Electron28/28、浏览器19/19零skip及flaky，449文件unsigned临时包完整性／启动／篡改拒绝／清理、合成WinCred、自有整树和有界I/O。打包固定资产下载较慢但原调用最终成功，未重启或换源。575应用输入不变，验证clone干净；这些不等于生产可信安装或旧ACK／WAL根因验收。

按顺序治理已通过docs链接、232个Pack逐个校验、99REQ及5 Schema；开发记录检查却因执行器错误调用而exit1：helper传入全局--iteration 4但没有显式活动--task-pack，自动选中TASK-887／888，再把4套用于仍MAX3的TASK-887。只读记录解析已证实DEV-887正文strip后完全相同，仅末尾空白从1增为3（新增DEV-888的分隔）；范围内全部commit body均只引用TASK-888，TASK-887 Pack未修改，也未执行旧Task。校验器的拒绝保留，不修改它、旧Pack或原记录来消除失败。本次调用错误由执行器负责，不是新增产品SQL／断言故障。

原full-round4/STOPPED.json与delivery.log保留；历史审计复核、治理Python单测、最后顺序diff／范围检查未启动，实际CI／push／main均未执行。第4轮／MAX4完整失败即停已经生效，不因应用全绿自动续跑或追加第5轮。

最小停止后续行请求：保持19路径、MAX4、固定候选382f933及575应用输入，不改任何产品、测试或validator。仅把本地门禁调用补为已文档化的--task-pack docs/delivery/tasks/TASK-888.md，使第4轮只归属于活动Task；仍用原base401af2b、head382f933、完整19路径和全部材料校验。然后按原顺序仅续尚未完成的旧历史审计、治理单测、diff和精确范围。原通过的build／性能／unit／contract／Electron／浏览器／包装／原生和前四项治理一律不重跑。准备的governance-round4-resume.py要求单次授权回执、独占started标记及运行前后全部源／19输入SHA一致；它尚未运行，不能标PASS。

续行准备中的输入核对还发现主目录与既有独立clone的换行方式不同：原19路径manifest记录主目录LF，clone继承既有system core.autocrlf=true，为CRLF；不能直接把两种物理字节SHA混用。只读逐一证明19文件均与冻结382f933的Git blob精确对应、差异只为既有checkout换行；另存clone的确定性19物理SHA，重合应用文件还逐项匹配原完整门禁启动时575源快照。原根manifest、原575快照和Git配置一律不改；续行前后要求这些clone原始字节SHA及冻结blob ID一致，不通过宽松归一化接纳内容变化。此检查在未授权／未启动续行前完成，不是额外治理运行。

若明确批准该一次治理续行，全部通过后才按既有候选推送许可上传同SHA并核对实际CI；任何续行或CI失败即停，不第5轮、不刷绿、不提高旧Task上限。原失败、BLOCKED、冻结审计和用户资料保留；main仍受可信安装bootstrap／Broker／正式启动／可信终态Lease等独立条件约束。此提案不授予额外应用执行预算或main发布许可。

### 第4轮治理续行及实际CI结论（2026-12-08）

获批一次仅治理续行已完成且通过：显式TASK-888的开发记录、34段冻结历史、69治理单测及最终diff／19路径；未重跑应用和前四项治理。原调用错误与STOPPED证据保留，LF／CRLF逐blob及575应用输入核对未变。固定382f933已推送，三个实际job的checkout日志均核对完整382f9333401558701df94b56c16d39b0ea935a82。

[文档治理47844788469](https://github.com/ziyange/SuperAssistant/actions/runs/47844788469)success；[应用47844788617](https://github.com/ziyange/SuperAssistant/actions/runs/47844788617)failure，PG16独立job为13/13零skip，Windows在unit失败后停止。Windows此前生产build、原生只读预检、449文件unsigned包、WinCred／自有树／有界IO、真实Electron、lint和typecheck通过。unit实际217文件，216通过／1失败；2030通过、12失败、原9延期共2051，另有1个Vitest onTaskUpdate超时。必需凭据集成结果检查及contract未执行；本地contract通过不能替代远端未运行结果。ci/result.json及三个原始job日志保留机器证据，不新增独立人工报告。

12例全部停在安装测试的windowsSigner公共准备函数，execFileSync启动固定System32 PowerShell后15000ms ETIMEDOUT。正例在signedFixture(windowsSigner())求值时失败；11个负例在signerCache ??= windowsSigner()失败，缓存未赋值，因此每项再次等待相同准备。对应fixture创建、产品安装验证及各变异断言尚未到达；不是12个独立授权错误。现有日志无脚本入口或签名调用内部阶段／部分stderr，不能断言启动、模块自动加载、证书链／撤销访问或精简环境中的哪项为根因；同场通信超时也仅为关联观察。本地Node22.23.2通过而CI固定Node22.19.0／Windows2022失败，只是环境差异，不足以指认为版本原因。

### 停止后签名者准备阶段采证提案（待批准，未应用／未运行）

2026-12-08决定：用户明确“确认”本提案，一次停止后诊断例外已获批准。按下述原补丁及4个既有路径执行，保持第4轮／MAX4、19路径、原失败及所有旧BLOCKED／MAX3；仅静态检查后一次候选提交／推送及一次原workflow实际CI，不增加本地测试／探针。静态非预期失败即停，CI任何结果均停止分析，不自动续修、重跑或main合并。忽略目录authorization.json固定本次授权、382f933输入及补丁SHA；下文“待批准／未应用”的表述保留提案准备时事实。

当前仍第4轮／MAX4及19路径，实际CI失败即停已生效；本提案不增加修复轮次或执行预算，不重开旧TASK-871／872／881／882。具体未应用补丁保存在忽略目录.superpowers/task888-evidence/ci-signer-diagnostic-proposal/UNAPPLIED.patch，metadata.json固定382f933输入、源／补丁SHA及限制。只拟改既有trusted-runtime-installation.test.ts的windowsSigner，连同本Pack、同DEV-888及本计划回写共4个既有允许路径；生产、workflow、依赖、缓存行为及其余断言均不变。

拟在原脚本加入5个固定stderr阶段：ENTRY、AUTH_BEGIN、AUTH_RETURN、HASH_BEGIN、HASH_RETURN；后三者带脚本内相对毫秒。Node只在首次失败时输出严格白名单阶段及有界总wall毫秒、ETIMEDOUT／OTHER，最多5阶段、总量小于1KiB；新增诊断不输出原stderr、stdout、路径、证书主题／指纹、payload、环境值或密钥。准备时只读Node内置child_process实现确认execFileSync默认还会向父进程转写捕获的stderr，因此补丁显式stdio:'pipe'，保留原管道传输但阻止该自动转写；成功不输出阶段，仅首次失败作白名单留痕。原stdout仍只返回签名者摘要，原错误原样再抛；15000ms子进程和30000ms用例时限、Valid加内嵌Authenticode要求、独立签名者来源、精简env、缓存及清理顺序不改。没有显式Import-Module／Get-Command预热、环境补全、离线验签回退或产品自证替代。

观察解释严格有界：缺ENTRY只能说入口前无已留存标记，不能证明进程创建失败；AUTH_BEGIN后无RETURN只能收窄到签名命令（包含自动加载及信任检查），不能再猜是哪一个；HASH标记用于区分指纹生成与退出。留痕也会改变少量时序，因此未复现即停止，不计修复。首个失败之外不追加诊断输出，onTaskUpdate保留独立未决原因。

只有用户明确批准一次停止后诊断例外，才可应用补丁并做该文件lint／Desktop typecheck等静态检查，通过后按既有候选许可仅提交／推送一次、让原workflow执行一次实际CI；不增加独立本地测试或探针、不重跑原失败刷绿、不修改workflow。静态非预期失败即停；实际CI无论通过或失败均停止，只分析留痕，不自动续修或合并main。该CI会运行原完整workflow，不能把其中筛选、跳过或未运行项称通过。当前尚未批准，上述执行次数均为零；旧失败、MAX4及其他全部MAX3保持。可信安装bootstrap、Broker、正式Protected运行与可信终态／Lease释放仍是独立未完成项。

### 获批采证静态停止及单点续行提案（待批准，未应用）

2026-12-08决定：用户明确“确认”本单点续行；只补已固定SHA的一行node:console导入，一次lint及剩余静态检查通过后，使用原未消耗的一次候选提交／推送与实际CI。19路径／第4轮／MAX4及旧失败／BLOCKED／全部MAX3不变，无本地测试或探针。任何新失败即停，CI任何结果亦停止；下文保留提案时事实。

精确原补丁已按SHA应用，唯一静态执行在lint exit1停止：新增console.error位于89:7，缺少node:console显式导入，触发既有no-undef，零warning。失误由补丁准备负责，不归因原签名查询、ACK或CI环境；STOPPED.json与static-lint.log保留。后续Desktop typecheck、文档／Pack静态及最终范围未执行，测试、探针、commit、push和新CI均零次，原382f933实际CI失败保持。

已准备STOPPED-import-only-UNAPPLIED.patch，仅在既有安装测试添加一行import console from node:console；继续使用已获批原诊断调用，不改变留痕内容／上限、执行逻辑、签名规则、环境、断言、时限、缓存或清理。当前未应用、不执行。请求一次明确停止后单点续行：仅该导入和原3份记录，19路径／第4轮／MAX4不变；一次lint通过后只续尚未运行静态检查，全部通过才使用原未消耗的一次候选提交／推送及实际原workflow。不跑本地测试／探针，任何新失败即停，CI任何结果也停止；不追加修复轮次，不改旧BLOCKED／MAX3，不合并main。

### 单点续行静态结果

本次单点续行静态全部通过：既有安装测试lint、Desktop noEmit typecheck、449份文档链接、活动Pack结构、diff空白及19路径／8用户文件／3脏树保全均通过。没有运行本地测试或探针；此前漏导入lint失败及原382f933实际CI失败仍保留。当前只固定4个获批路径提交，现有验证副本核对范围后一次候选推送／实际CI仍为planned；不是原签名超时修复。保持第4轮／MAX4和全部旧BLOCKED／MAX3，任何新失败即停，CI任何结果均停止分析，不自动续修／合并main。

### 唯一实际诊断CI结果与归因边界（2026-12-08）

BLOCKED — 本次唯一诊断CI已完成并复现，三个job checkout均核对完整63b758caf1a43d4beb729670651f71a0b6205f95。文档治理success（4路径、34段冻结历史、69单测），PG16为13/13零skip；Windows unit仍216文件通过／1失败，2030通过＋12失败＋原9延期＝2051，另1个onTaskUpdate通信超时。后续必需凭据集成结果检查及contract未运行。首次失败的白名单留痕为ETIMEDOUT、wall15027ms、ENTRY及AUTH_BEGIN，没有AUTH_RETURN或HASH阶段。已证明脚本进入且到达签名命令调用，超时时该命令尚未返回；不是始终未进入PowerShell脚本或指纹生成失败。但ENTRY／AUTH_BEGIN没有相对耗时，本次15027ms仍包含进程启动，不能把全部时长归给签名检查；命令范围包含自动加载及信任检查，内部根因仍未知，不能猜定撤销网络、证书无效、Node版本或精简env。12个对应产品断言仍未到达，不是产品安装验证已被证明失败；通信超时同因也未证实。执行预算已用完，按授权停止：不再修改产品／诊断代码、测试、提交、推送或CI，不自动续修／合并main。保持第4轮／MAX4、19路径、原382f933失败、漏导入lint失败及全部旧BLOCKED／MAX3。

[本次应用／PG16实际CI](https://github.com/ziyange/SuperAssistant/actions/runs/47966487471)整体failure；[本次文档治理](https://github.com/ziyange/SuperAssistant/actions/runs/47966487446)success。Windows此前生产build、原生预检、449文件unsigned包、WinCred、自有树／有界IO、真实Electron、lint和typecheck通过；unit总时长556.23秒，安装文件12项仍在公共准备函数超时。忽略目录ci-signer-diagnostic-proposal保留原3个job完整日志、原始API结果、逐job SHA／日志哈希、首次失败白名单JSON及result.json；STOP-AFTER-CI.json固定一次预算已耗尽。本地未运行测试／探针，应用改动只有诊断测试；3份原记录只回写实际结果，未新增Task或重复人工报告。

只读比较：当前产品原生SignatureRuntimeFile显式设置缓存URL策略及撤销检查，测试准备使用独立PowerShell命令；二者不是同一调用，本次未到产品验证，不能用后者卡住证明前者失效。[Windows PowerShell文档](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/get-authenticodesignature?view=powershell-5.1)只确认命令所属Security模块和签名查询语义，不能说明本次内部哪个阶段阻塞。在线PowerShell master源码已使用较新签名实现，不能当作CI固定Windows PowerShell 5.1的实际二进制证据。后续若获单独采证授权，应先区分模块加载与命令内部信任调用，并在入口／调用前也记录相对耗时；显式预加载会改变原自动加载路径，需披露，不可将比较通过倒记成原调用修复。当前不准备执行或猜改修复。

### 同一失败的只读追踪与模块边界采证修订提案（待批准，未应用）

决定：2026-12-08用户明确“确认并授权”模块／签名分段采证修订：只应用原固定SHA补丁及3份原记录，必要静态检查通过后一次候选提交／推送及原workflow实际CI。保持第4轮／MAX4、19路径、旧失败／BLOCKED及全部MAX3；不新增本地测试／探针，不改签名判定、env、断言、15000／30000ms、skip、同步调用或缓存。显式模块导入的时序／预热差异必须披露，成功不等于原问题修复。任何静态非预期失败即停，CI任何结果也停止分析，不自动续修、重跑或main合并。下述待批准／零预算段为历史，唯一新预算来自本次明确授权。

用户贴出的12项及onTaskUpdate对应同一63b758c运行，未发生新执行。继续按文档优先及诊断流程做只读追踪；已有两次真实CI RED和固定阶段输出，但尚没有秒级、最小且已复现的本地反馈回路。因当前明确停止及零预算，不执行技能建议中的新复现／最小化／压力循环，也不把本地旧通过当成完成该步骤。

安装文件原始耗时180276ms，12次同步execFileSync各约15000ms；成功才写缓存导致失败重复。锁定Vitest3.2.4的createBirpc默认60000ms；onTaskUpdate不是eventNames中的单向事件，必须接收reply后才清除计时器。runner批次发送会保存尚未完成的更新Promise，文件收尾再等待；同步连续等待可能阻止worker接收主线程回复。[Vitest维护者对同类execSync故障的说明](https://github.com/vitest-dev/vitest/issues/8164)与本地源码一致。这提供通信错误的具体机制支持，但本次没有RPC请求／reply时间和主线程reporter耗时，仍不能证明唯一因果。异步execFile只能消除此类worker阻塞，不能证明子进程签名查询会成功；本提案不混入异步修复、RPC时限调整、依赖升级或失败缓存变化。

下一次采证按可区分边界的顺序排列三个假设，不代表已获得概率结论：①模块初始化未完成，预测MODULE_BEGIN无RETURN；②模块完成而签名命令内部未返回，预测MODULE_RETURN及AUTH_BEGIN后无RETURN；③进程／脚本入口已消耗大部分15000ms，预测ENTRY相对父wall已接近deadline而脚本单调时间接近零。②仍不能进一步猜定撤销网络、Catalog、证书链、文件IO或错误证书，须再有内部证据。

具体未应用补丁位于ci-signer-diagnostic-proposal/module-boundary-proposal/UNAPPLIED.patch，metadata.json固定原源／补丁SHA及6份只读源码指纹。只修订既有windowsSigner脚本及白名单：显式Import-Module Microsoft.PowerShell.Security分出MODULE_BEGIN／RETURN，7个固定阶段都带脚本单调毫秒及相对父Date.now的wall毫秒，仍保留父hrtime总耗时。首次失败最多7行、总量小于1KiB，不打印原stderr／路径／证书／payload／密钥。显式导入改变原自动加载路径并可能预热，比较通过只能是未复现，不计修复；父wall受时钟跳变影响，不能独立替代单调时钟。原15000／30000ms、env、Valid与内嵌Authenticode、产品断言、skip、同步调用及缓存／清理均不改。

请求仍仅原测试和3份原记录共4个既有路径，允许清单19／第4轮／MAX4不变，不重开旧任务或增加修复轮次。只有明确批准停止后一次诊断修订才可应用，必要静态通过后一次候选提交／推送和原workflow实际CI；无独立本地测试／探针，不改workflow，不原样重跑刷绿。任何静态非预期失败即停，CI任何结果也停止，只分析回写。当前未应用、未检查新补丁、未执行测试或CI；原所有失败／BLOCKED／MAX3及main状态保持。

### 模块分界采证静态结果

本次模块／签名分界补丁必要静态全部通过：测试文件lint、Desktop noEmit typecheck、文档链接、活动Pack、diff及精确范围／用户与旧工作树保全。没有运行本地测试／探针；原63b758c／382f933 CI失败及漏导入lint失败保持。当前仅固定4个既有路径候选，随后现有干净验证副本核对提交范围，再一次候选推送／实际CI，远端仍planned。本次是采证而非签名超时修复，第4轮／MAX4、19路径及旧BLOCKED／MAX3不变，CI任何结果均停止。

### 模块分界比较的唯一实际CI结果（2026-12-08）

本次模块分界诊断比较的实际CI全通过：三个job checkout均核对完整21f904798efe1de24583caeafbb9221e8dca5938。Windows生产build、原生预检、unsigned包、WinCred／自有树／有界IO、真实Electron28/28、lint／typecheck通过；unit217文件全部通过，2042通过＋原9精确延期＝2051，安装测试15/15、文件3852ms；必需合成凭据及只读Lease观察结果检查通过，contract50/50零skip。PG16为13/13零skip，治理4精确路径、34段冻结历史、69单测通过。无onTaskUpdate或Unhandled Error日志。这是显式Import-Module后的比较结果，不将未复现当作原故障修复：此前两次失败保留；成功时按设计不输出阶段，因此没有成功路径的模块／签名分段时长，不能确定内部原根因或排除环境差异／预热影响。本次一次执行预算已耗尽，按授权停止，不追加测试、修复、提交／推送或CI；TASK-888整体BLOCKED、第4轮／MAX4、19路径及全部旧失败／BLOCKED／MAX3保持。正式可信安装bootstrap、效果Broker、Protected启动和可信业务终态／Lease释放仍未接通，main不合并。

[本次应用／PG16实际CI](https://github.com/ziyange/SuperAssistant/actions/runs/47972089404)和[本次文档治理](https://github.com/ziyange/SuperAssistant/actions/runs/47972089410)均completed／success。忽略目录module-boundary-proposal保存原始3个job日志、API结果、逐job完整SHA及日志哈希，result.json固定全通过、无诊断阶段输出及未见通信超时的事实；STOP-AFTER-CI.json记录本次预算耗尽。原63b758c安装文件180276ms／12失败和本次3852ms／15通过是不同候选及runner实例的比较，不能按差值推导模块初始化耗时或证明原链／撤销网络根因。显式导入及新的留痕时序是本次改变，没有异步转换、RPC超时调整、缓存行为修改、重试、断言或skip放宽。本地只做必要静态检查，零测试／探针；原用户8文件、3脏树、旧Task及冻结审计继续保全。当前停止后只把实际结果回写原3份记录，未再提交／推送以免触发第二次CI；不新增Task或重复报告。本次完成的是获批比较及CI核对，不是正式执行／终态Lease或H1–H3验收。

### TASK-889 新通道首轮失败与第2轮命名空间修正

当前第2轮／MAX3，保持20路径及全部旧停止边界。首个真实通道用例有效RED为缺少原Owner端点；第1轮实现后首次GREEN得到4秒空数据，未完成连接／往返，原失败保留。固定阶段采证确认首帧处理已完成，客户端CreateFileW退出0x20002，即连接阶段ERROR_FILE_NOT_FOUND；没有文件效果或Lease变化。现按原挂起子进程Token的GetAppContainerNamedObjectPath创建服务端对象，保留子进程LOCAL别名及原DACL／能力／时限；该修正尚待功能验证。增量链接LNK1103调试信息损坏日志保留，当前仅重编两个Owner目标，未运行完整门禁或CI。

[Microsoft命名对象说明](https://learn.microsoft.com/en-us/windows/win32/api/securityappcontainer/nf-securityappcontainer-getappcontainernamedobjectpath)说明AppContainer有独立对象路径；桌面父进程的LOCAL管道别名不能先验当成子容器的同一对象。本次连接错误2支持端点解析错配，不能把它解释为需要放宽ACL。修正只使用已创建的原挂起子进程的系统命名空间，不修改该目录权限或任何既有对象；首次实例、远程拒绝、唯一SID、低IL及原镜像／Job资格均保留。原受限构建上下文获取固定Node头文件ENOTFOUND亦保留，正常用户既有缓存构建已成功；这不是C++或产品根因。当前修正功能未验，不能先报通道可用；日志和本轮诊断归并到同一DEV-889。

## 依据
### 单元二首个实施范围：TASK-889（待批准）

2026-12-08决定：用户明确批准TASK-889的20精确路径、该新功能MAX3及新建自有私有IPC对象必要权限。当前第1轮，开始通道与文件效果TDD；全部旧失败／BLOCKED／MAX3及TASK-888的MAX4保持。完整门禁失败即停；DSH暂缓、UI/UX后置。下述待批准表述保存准备时事实。

用户2026-12-08要求继续合并前内部功能，优先正式Protected执行及可信终态／Lease释放，DSH暂缓、UI/UX后置。当前21f9047实际CI全通过只是获批模块分界比较，原签名内部根因未证实；TASK-888第4轮／MAX4及所有旧失败／BLOCKED／MAX3保留。本次不再复跑旧签名／ACK／WAL，也不把新功能Pack作为旧停止后的修复预算。

只读复核发现正式接线仍缺三个独立部分：main的proposal:authorize只排队；ClaimContext与verifyClaimedContext目前明确是fixture阶段快照／布尔，不是持续执行授权；NativeConfinedOwner.stop仍返回TERMINATED_UNVERIFIED，没有Broker排空或独立业务终态权。当前活Proposal只批准codex-file-write／FILE_WRITE及project WRITE，并明确禁止COMMAND／NETWORK／EXTERNAL_WRITE／CREDENTIAL，不能以“接通执行”为名扩大它。

固定版本的[ThreadStartParams](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server-protocol/src/protocol/v2.rs)明确把dynamicTools标成experimental，[App Server说明](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/app-server/README.md#dynamic-tool-calls-experimental)也说明item/tool/call需要实验开关。ADR-002禁止生产实验接口，故不采用该捷径，也不虚构代执行审批响应。建议保持App Server原stdio主协议，通过标准MCP stdio桥接承接受保护效果；[固定版本配置类型](https://github.com/openai/codex/blob/rust-v0.121.0/codex-rs/core/src/config/mod.rs)可见MCP配置模型，但这不是当前LPAC内真实Codex兼容性的运行证据。[MCP stdio规范](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)固定换行UTF-8 JSON-RPC；桥接与main之间的私有通道是本应用内部细节。

已准备[TASK-889精确20路径草案](../../delivery/tasks/TASK-889.md)，作为原单元二首个可验收功能成果：一个真实本Attempt受限进程经认证通道实际完成获准文件写入，旧MAC／当前Grant／Lease fence／worktree在效果前重验；重复冲突、换绑、越界与停止交错失败关闭；全部已接纳操作及句柄收束才取得main-only排空凭据。只实现当前活Grant已有的文件子集，保留Shell／网络／插件后续能力和现有模块，不把全部工具禁用或仅解析器单测当成功。不写终态／不释放Lease，不冒称正式桌面用户闭环完成；接下来仍须正式启动组合、可信停止及新增向前迁移的原子终态事务。

新增权限请求仅限该功能新建的自有私有IPC端点：允许为本Attempt LPAC SID设置必要DACL和低完整性标签；唯一名字／首次实例／拒绝远程连接，按实际进程句柄、包SID、原Job及固定镜像认证。端点名字不是认证秘密；不授予通用网络能力，不改系统或既有资源权限，不安装服务。LPAC命名空间与跨边界访问尚未实测；[Windows named-pipe文档](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-createnamedpipea)本身不证明该组合可用。第一步必须有真实OS正反例，失败不能回落TCP、扩大ACL或改防火墙。

20路径包含原Task888及同DEV888的既有CI收尾材料，仅作为保存材料，不给它增加轮次或运行许可。新Task自身MAX3只约束新Broker功能，一次独立安全审查及一次集中修正；目标全绿后唯一完整本地门禁和实际同SHA CI，完整门禁失败即停。不改旧SQL或终态约束、旧fixture／Buffer／loader／断言／时限／skip；不提供生产signer默认值，不获取真实凭据。真实生产安装材料仍缺，正式运行准入保持关闭；真实Codex及Electron沙箱安全仍延期，真实Electron功能检查不延期。

此草案及权限尚未批准：当前只有原3份收尾／方案文档及新Task草案变化，应用源码未改，未运行新功能测试、探针或CI。批准后才把该Pack变为APPROVED并开始实现；不能把草案结构检查当执行授权或成果验收。当前只准备这一份功能Pack，不新开重复报告或按每个命令记日志。


- [当前安全边界](../../security.md)：TASK-824／826／827／843／887 的限制。
- [Codex 边界与固定版本事实](../../adapters/codex.md)：workspace-write、测试 verifier 与 observation-only 终态限制。
- [Windows AppContainer／LPAC 的 SID、能力和 DACL 机制](https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer)：创建 profile 及实际令牌配置是新的 OS 操作，不能通过 Job 观察推导。
- [Windows WinVerifyTrust](https://learn.microsoft.com/en-us/windows/desktop/api/wintrust/nf-wintrust-winverifytrust)：只有明确零返回是信任动作成功，且不替代预期签名者策略。
- [Windows PE 签名范围](https://learn.microsoft.com/en-us/windows/win32/secbp/understanding-pe-signatures)：PE 签名不等同全部资源闭包认证。

### TASK-889 第3轮当前实现与目标验证

第3轮／MAX3执行中，20路径及全部旧失败／BLOCKED／上限不变。真实LPAC私有通道、原Token跨Attempt拒绝、陌生静默客户端拒绝、连续消息及原MAC文件效果正例已各有目标证据。命名空间错误2、隐式FILE_READ_ATTRIBUTES导致错误5、同步管道双向串行阻塞均保留原失败；修正使用原子进程命名空间、原0x00100003数据DACL下的NtCreateFile及独立重叠IO，未增加能力或时限。过期许可准备会提交canWrite观察时间的原子性缺口已有有效RED，改为事务内抛出后GREEN。真实链路已验证文件写入／替换、同ID幂等、改内容冲突及排空后Attempt RUNNING／Lease ACTIVE；并非正式启动、可信终态或Lease释放。新夹具的额外Proposal字段和非规范Node注册路径失败原样保留，修正仅限本任务新夹具；原ACK／WAL／签名故障不据此宣称修复。身份／撤销等反例验证进行中，容量、停止／故障反例、独立审查、完整门禁和实际CI尚未完成。

同步句柄会串行化IO的机制见[Microsoft管道重叠IO](https://learn.microsoft.com/en-us/windows/win32/ipc/synchronous-and-overlapped-input-and-output)。本轮尚无完整门禁／CI，不解除旧阻断。现有package-fixture只准两种.node且拒绝.exe；最终打包必须按精确允许清单修订，不改扩展名规避守卫。

### 单元二第3轮集中修正与当前明确边界（2026-12-08）

用户明确批准原审核worktree／Git元数据／commit作为运行期固定基线，源HEAD启动前核对、后续验收／合并重新核对和审阅；不以源分支移动替换运行基线。原生先持有Git标记、HEAD、commondir、回链、公共配置及松散任务ref，再开放FILE_WRITE，逐效果认证同一私有实例；不支持的间接配置／引用布局失败关闭。用户另批准包装器及严格smoke各一个路径，当前TASK-889精确22路径，第3轮／MAX3、唯一一次审查和集中修正不变。真实基线与关闭／重启／协议目标已有证据，完整当前主进程目标35/35、原生12/12零skip通过；唯一完整项目门禁尚未运行，实际CI仍planned。正式启动、生产bootstrap、可信终态／Lease及其他原计划单元仍未实现，所有旧失败／BLOCKED／上限保留。

### 单元二TASK-889第3轮停止与最小修订提案（未授权，不执行）

2026-12-08最终完整门禁已执行一次并在lint失败停止，当前BLOCKED，第3轮／MAX3及本轮完整预算0。固定候选250c1c1586a0127c42f11233d65ce03ad8d30f12：生产build、原生只读预检、原200ms目录性能门禁通过（目录p95 101.1311ms、详情1.5427ms，10000任务全可达、DB不变）；全lint报新增protected-mcp-bridge-test.cjs中21处no-undef，全部来自漏显式导入node:buffer的Buffer和node:process。根因已对照现行ESLint推荐规则及既有原生CJS文件确认；此前目标lint清单漏掉本次新CJS，是本次验证遗漏，不是产品授权或旧ACK／WAL根因。已准备但未应用两行导入补丁，严格断言、超时、skip、Owner／DACL和产品逻辑均不改变。完整typecheck、unit／contract、Adapter覆盖、真实Electron／浏览器、包装／原生全回归、顺序治理及实际CI均未运行；没有推送或main合并。当前35/35主进程和12/12原生目标通过仅为局部证据。原22路径、第1／2轮及本轮全部失败、旧BLOCKED／MAX3／MAX4保留，不自动续修或重跑。

待用户单独决定：是否仅将TASK-889的MAX_ITERATIONS从3增至4，保留前三轮失败；保持22精确路径，应用已准备的两行显式Node导入补丁，在静态清单中显式包含新增CJS，静态通过后固定新候选，仅一次完整本地门禁及实际CI，任一失败即停。生产逻辑、断言、时限、skip及所有旧任务BLOCKED／轮次／MAX3／MAX4均不变。不先行应用或运行，不用新Task替代原耗尽任务。

### TASK-889第4轮明确批准（2026-12-08）

用户明确批准上一节第4轮两行显式导入方案：仅TASK-889 MAX3→4、22路径不变，前3轮失败和全部其他旧任务BLOCKED／上限保持。原补丁已应用，目标lint必须覆盖新增CJS；必要静态通过后固定新SHA，仅一次完整本地门禁及实际CI，任一失败即停。不修改产品逻辑、断言、超时或skip，不追加旧ACK／WAL预算。

第4轮必要静态实际通过：显式含新增CJS的目标lint、Desktop typecheck、活动Pack与diff；未追加目标测试，唯一完整门禁及实际CI待执行。

### TASK-889第4轮包装下载停止与离线收尾提案（未批准，不执行）

2026-12-08第4轮唯一完整门禁已执行并在package-fixture失败停止，当前BLOCKED，第4轮／MAX4及完整预算0。候选a3ae7ef1b9eed3d536a1fc009e5a4728b51531f3：生产build、原生只读预检、目录性能（p95 160.0807ms／200ms、详情2.3407ms，10000任务可达且DB不变）、全lint、全部workspace typecheck通过；unit219文件，2077通过＋原9精确延期＝2086，汇总及两项必需合成凭据／原Attempt观察校验通过，未增加skip或出现Unhandled Error；contract50/50，Codex16源17测试／DSH9源12测试非零；真实Electron28/28、浏览器19/19零skip与flaky。包装命令104.4秒后fetch failed，之后包装smoke、WinCred／自有树／有界IO／新MCP原生全回归、顺序治理及实际CI均未执行，未推送或合并main。新CJS显式导入缺陷已由本轮同一完整lint通过验证修正；旧ACK本轮未复现不算根因修复。

只读分析确认包装器每次使用新建私有下载cache，实际依赖为packager内嵌@electron/get5.1.0 FetchDownloader；现有catch只保存error.message，不能从fetch failed确定DNS、TLS、代理或具体下载请求，不猜测网络根因。已发现本机现有37.10.3 win32-x64 ZIP（133848303字节），SHA256 af69b8a4326432a8bf655eb23f808dcff02bcb2555cac9667e72e943f53542e4，与锁定Electron npm包checksums.json一致；只读核对没有新网络请求或执行，也不构成生产信任。当前包装器不会自动使用该全局缓存；没有改下载器、代理、系统信任或包装源码。

待明确批准的最小收尾：仅TASK-889 MAX4→5，仍22路径；只修改package-fixture.mjs与原protected-mcp-bridge-test.cjs以及本Task／原DEV／原计划。为测试包装新增可选--electron-zip绝对路径，限定锁定版本／平台／文件名及有界普通独立文件；先独占复制至本次私有根，再按锁定Electron包checksum验证复制品，才使用packager官方electronZipDir。默认在线路径和全部原fuse／清单／启动／篡改拒绝／清理断言不变，不关闭校验或提升为生产可信安装。新增有效离线参数、错版本及摘要不符的目标RED／GREEN各一次，任一非预期失败即停。静态通过后固定新SHA；明确按应用／测试输入SHA复用本轮已通过的build、lint／typecheck、unit／contract、Electron／浏览器证据，不重跑这些测试刷绿；只执行此前未完成的离线包装／smoke、原生回归和按规定顺序的完整治理，再执行一次同SHA实际CI。任何失败即停，不重置前四轮或所有其他旧BLOCKED／MAX3／MAX4。此为未授权提案，未应用或执行。

### TASK-889第5轮方案续行（2026-12-10）

用户在第5轮具体提案后的答复为“继续”，本次按原方案执行；仅本Task MAX4→5、精确22路径不变。前四轮及其他旧失败／上限保留。复核HEAD a3ae7ef、3份停止记录WIP、8用户文件、3脏树及原验证副本581份原始SHA。主目录core.autocrlf=false、副本true，561份文件仅LF／CRLF差异，Git内容无变更；先前过严的跨工作区原始SHA断言拒绝发生在任何修改／测试之前，现按原副本原始SHA核对复用，不改设置或文件换行。离线ZIP与锁定npm checksum完全一致。新参数保留原输出边界，复制并验证固定分发后调用官方electronZipDir；在线默认及所有原断言不变。按原提案新增控制RED／GREEN、静态和剩余门禁／实际CI，不重跑已通过项。

第5轮新增离线输入控制6项均有效RED后一次GREEN，原12项原生断言及包装清单／fuse／启动篡改断言逐段保留；两文件语法、目标lint、活动Pack与diff通过。实际离线成包正例、剩余原生／顺序治理和同SHA实际CI待执行。

### TASK-889第5轮执行器编码停止及续行提案（未批准，不执行）

2026-12-10第5轮剩余门禁执行器在启动任何包装／原生／治理命令前失败并停止：Path.read_text默认GBK读取UTF-8 unit.json，在字节9286处UnicodeDecodeError。旧报告按UTF-8解析有效，原2077通过＋9延期不变；581份输入及验证副本保持。根因为本次执行器漏显式编码，不是应用、归档摘要或测试断言故障。新增6项控制RED／GREEN及目标语法／lint／Pack／diff已通过，当前固定69500d2f5b2a318a76b4c14a0018a171ff59084c；包装、原生、顺序治理和实际CI本次调用均零执行，未推送／main。当前BLOCKED、第5轮／MAX5，保留全部旧失败及其他上限；不自行重启。

待单独批准一次停止后执行器续行例外：不改任何应用或测试源码，不增加第6轮、不重置MAX5；仅把忽略目录中执行器所有文本读取显式设为UTF-8，并以python -X utf8启动。原失败目录不移动或覆盖，使用新的原始证据目录；同一69500d2、同一22路径及输入复用边界，只执行此前尚未启动的包装／smoke、原生和完整顺序治理，均成功后一次实际CI。旧已通过unit／contract／Electron／浏览器不重跑；再有任何非预期失败即停。准备脚本带独立授权回执检查，尚未运行。

### TASK-889一次UTF-8执行器续行明确批准（2026-12-10）

2026-12-10用户明确批准这一次UTF-8执行器修正续行：固定69500d2、22路径及第5轮／MAX5，不改应用或测试源码，不重跑已通过套件；仅显式UTF-8读取并以python -X utf8启动已准备执行器，保留原解码失败目录。只运行尚未启动的包装／原生／完整顺序治理，全部通过后一次实际CI；再失败即停，全部旧失败和阻断保留。本次不是第6轮，不恢复其他耗尽预算，尚未执行或报绿。

### TASK-889第5轮实际CI停止与证据复用纠正（2026-12-10）

2026-12-10获准UTF-8续行已执行，固定69500d2f5b2a318a76b4c14a0018a171ff59084c、22路径、第5轮／MAX5。应用和测试源码零修改，未重跑已通过套件；原解码失败及所有旧失败保留。本地剩余检查实际通过：离线包装及452文件smoke／启动／篡改拒绝／清理，合成WinCred、自有进程树与有界IO，MCP原生18/18零skip；依quality-gate顺序完成文档、233份Task Pack、99REQ追踪、5份schema、交付记录、34段历史范围、69项Python与diff检查。

随后仅一次推送69500d2并执行实际CI。[应用／PG16 Run](https://github.com/ziyange/SuperAssistant/actions/runs/48513195047)中Windows job149036431972 completed／failure，PG16 job149036432493 completed／success（13/13零skip）；[治理Run](https://github.com/ziyange/SuperAssistant/actions/runs/48513195053)的job149036431719 completed／success（34段历史范围、69项Python等）。三个job均从实际checkout日志核对完整69500d2 SHA。Windows的build、原生预检、包装、合成凭据、自有树／IO、真实Electron功能、lint和typecheck通过；unit219文件中217通过／2失败，2046通过／31失败／原9延期＝2086，后续必需凭据汇总及contract未运行。末次workflow列表查询连接器传输失败，结论依据已完成job元数据与原始日志，不把该查询错误报作CI状态。

31项分为两组。包装4项已确认是本次回归：默认在线路径把electronVersion(source)前移至stageInputs之前，原有故障输入不含根package.json，提前ENOENT遮盖原INVALID_RUNTIME_MANIFEST／UNSAFE_RUNTIME_INPUT／RUNTIME_DEPENDENCY_MISMATCH；不能导入旧夹具修复或降低断言。另27项全部在brokerFixture初始化的原生binding.pinEffectRoot处PROTECTED_EFFECT_DENIED，尚未到预期授权／文件／故障断言；现有日志未区分原生内部拒绝点，不能认定Owner／DACL、超时或路径根因。

纠正本轮证据复用错误：package-fixture.test.ts会复制并调用改动后的包装脚本，不能因测试文件未改而复用其旧unit结果。a3ae7ef的2077通过＋9延期仍是原SHA历史证据，不能宣称69500d2已完整本地unit通过；忽略目录原PASS.json保留，ci-round5/invalidated-reuse.json明确撤销整套本地门禁通过解释。新增6项离线控制没有覆盖默认在线拒绝顺序。本次未把原ACK／签名等未复现当修复。

已按“再失败即停”停止；仅只读分析及同一原记录回写，没有继续修源码、测试、探针、CI重跑、提交或main合并。当前BLOCKED，第5轮／MAX5及本次执行预算耗尽，原TASK-871／872／881／882等失败、阻断及全部上限保持。原始日志／实际元数据、result.json及STOP-AFTER-CI.json保存在.superpowers/task889-evidence/ci-round5；本次3份收尾记录仅本地未提交，不触发第二次CI。正式受保护启动、可信业务终态／Lease释放及既有安全门禁仍未完成，DSH暂缓、UI/UX后置。

停止后最小后续方案仅供审阅，未授权／未执行：保持原22路径，先恢复默认在线stageInputs先于electronVersion的拒绝顺序，不修改既有package-fixture单元用例；若另获有界授权，再为原生pinEffectRoot准备无路径／payload的固定失败阶段留痕，利用原日志定位实际拒绝谓词后决定修正，不先放宽Owner／DACL、重解析、身份或长名守卫。已有package-fixture.test.ts关于CI TEMP可能为8.3别名的注释，以及SameResolvedFile按最终规范路径与原输入比较，只形成路径别名假设，尚无本次运行的实际输入／最终路径证据，不当作根因。任何再执行、源码修订或上限调整均未由本次UTF-8授权授予，不借新任务恢复预算。

### TASK-889第6轮有界修正

第6轮／MAX6已获批准，保持22路径和所有旧失败与上限。恢复默认在线清单先验顺序，原包装9/9通过。自有TEMP短名与长名经同目录核对，原真实LPAC正例在resolved-name阶段复现同栈拒绝（其余28项筛选未运行）。仅在本任务夹具创建前解析TEMP长名，撤掉临时原生标记后，原生产模块短名环境29/29通过。原CI未记录路径，不能反推其实际TEMP。完整门禁和实际CI待验证，正式启动及可信终态仍未完成。

第6轮／MAX6完整门禁在950274b停止，BLOCKED。构建、原生预检、目录性能、lint、typecheck通过。unit中Broker 29项通过，恢复服务缺注册表用例8488ms超过5000ms，734通过、1失败后提前停止。无分段计时，未确定慢点。后续contract、桌面、浏览器、包装、原生全回归、顺序治理和实际CI未执行，未推送或合并。保留旧失败及上限，日志见.superpowers/task889-evidence/full-round6/unit.log。

### TASK-889 第7轮恢复快照比较

第7轮／MAX7获批，23路径。原8488ms超时未在单例复现，采证显示634880字节快照深比较耗时1962ms，恢复拒绝约2.69ms。两处改用Buffer.equals完整逐字节比较，5000ms不变。目标16/16，回滚97ms、缺注册表91ms。完整门禁与实际CI待验证，旧阻断保留。
