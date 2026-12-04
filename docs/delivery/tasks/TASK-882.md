# TASK-882: 版本探针缺失输出流时仍执行有界清理

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
授权依据：用户于2026-12-04要求“继续找剩余错误失败的原因并修复”，沿既有内部缺陷修复授权执行普通局部实现；基线6e897f7fd4b69b42b2de614143c99f940dfba5d9，现有主目录codex分支，第1轮。本项是独立版本探针清理遗漏，不续跑或重置TASK-871／872／880／881，不把其原失败改为成功，不新增原ACK采证预算或修复旧Buffer／loader。原Owner例外已耗尽，不以本项追加该例外CI；本项只验证新修复。可信安装及效果约束仍为独立安全阻断。

第2轮有界纠正：第1轮完整应用门禁通过，治理在最后空白项退出2，已停止且未推送。已证明新增DEV-882尾段显式字节追加12处CRLF，主仓库core.whitespace=cr-at-eol接受回车，干净副本默认规则拒绝；文件／提交并无CRCRLF，不把日志呈现当作文件双回车。沿用户已授权范围内普通修复，保持5路径、MAX3及全部旧任务上限，仅规范本记录新增段为LF并写回真实失败／结果；原文档此前字节、应用／测试及Git配置不变。第2轮只运行一次完整顺序治理及尚未消耗的首次实际CI，不重跑已通过的完整应用门禁，不新增审查或原ACK采证；再有非预期失败即停止，不自动追加第3轮。此次为原允许范围内格式缺陷修正，不扩大范围或解除旧阻断。

2026-12-04停止后单次采证例外：用户对已准备的精确CI阶段计时方案明确回答“批准”。允许清单5→6，仅新增apps/desktop/tests/main/reserved-payload-service.test.ts；按原文件SHA及补丁SHA复核后临时应用13阶段即时计时，静态准备后执行一次现有CI，采后按原SHA恢复源文件。最多20条固定阶段／elapsed／delta数字，只在本仓库、本候选分支、首次CI attempt输出，不记录路径／SQL／payload／密钥或账户；保留原断言、5000ms、Vault合成接口、数据库与清理顺序。运行预算为本地业务测试0、完整本地门禁0、首次诊断CI1、CI重跑0、产品修复0；同工作流的其他job／测试仅作伴随结果，不当作修复验收。未复现或采集不全均停止，通过不算根因证明；原第2轮BLOCKED／MAX3、首轮空白失败、319f412实际CI失败及全部旧Task阻断／MAX3保留，不自动进入第3轮。恢复及事实回填仅本地提交，不触发第二次CI，不合并main。

## Requirement IDs
REQ-015, REQ-028, REQ-030, REQ-092, REQ-095, REQ-099
SCN-CODEX-STDIO及SCN-CANCEL-TERMINATE的版本探针错误清理子集；不是执行取消／Lease验收。

## Objective
createVersionProbe启动后若stdout缺失，不直接遗留已启动子进程；复用原终止回调和10000ms清理界限，等待回调及close后拒绝，终止失败或界限到达同样只返回不可用。版本格式、输出4096字节、正常超时5000ms及上层接口保持。

## Context Pack
源码在launch成功后、任何监听与abort流程建立之前，遇到!child.stdout立即reject。现有终止逻辑只处理超时、超量输出和流错误。正式main固定请求pipe，尚无证据证明该缺流场景曾在正式spawn出现；这是既有launch注入边界的确定性失败处理缺口，不冒充原ACK或Daybreak高风险首因。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/architecture.md
- docs/data-model.md
- docs/security.md
- docs/adapters/codex.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/delivery/tasks/TASK-881.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-882.md
- docs/delivery/development-log.md
- docs/adapters/codex.md
- apps/desktop/src/main/codex-discovery-ipc.ts
- apps/desktop/tests/main/codex-discovery-ipc.test.ts
- apps/desktop/tests/main/reserved-payload-service.test.ts

## Forbidden Files
清单外路径，旧任务及冻结审计、用户资料、脏工作树、迁移／数据库／凭据、main.ts及进程树实现、打包清单、依赖、旧Buffer／loader夹具、全部超时与原断言。不得执行未知EXE、修改系统权限策略或以本项解决安装信任／效果约束；不合并main或删除分支。现有校验副本可用于只读治理验证，不新建工作树／克隆。

## Interfaces / Contracts
保留createVersionProbe三参数及异步字符串返回接口，成功仍须有限合法版本行加exit0。缺stdout立即进入既有abort，不能返回版本、CHECKED或登记；close与终止回调两个条件顺序任意，错误／晚到事件不造成重复终止。原清理界限到达或回调拒绝可以拒绝请求，不声称进程已终止。

## Data Constraints
无SQL／IPC／持久状态或缓存变更；不创建Task／Attempt／Grant／Lease或回执，不读取真实凭据。版本探针新增反例只使用EventEmitter；临时计时采证只观察原持久恢复用例的既有SQLite／TestVault路径，不新增业务调用。原套件中的自有真实子进程回归仍保留。

## UI Constraints
无视觉或交互改动，继续使用现有UNAVAILABLE；完整权限审阅及五导航保持，集中UI/UX后续。

## Implementation Requirements
先用新增进程内反例确认无stdout时未调用terminate且请求提前完成，再在原函数建立监听后复用abort；不新增清理状态源、并行监督器或“成功”返回。保留正常输出、格式拒绝、超时、超量及真实自有进程树测试。只同步Adapter错误清理事实。

## Test Requirements
新增4项：close先到／终止先到均只调用一次回调且等齐再拒绝；终止回调拒绝时无未处理异常和残留监听；回调悬挂保持原10000ms界限。一次新增组RED、一轮最小集中修正、同文件完整GREEN，任何非预期失败先分析并停止，不重复刷绿。静态lint／typecheck、一次针对性只读审查；一次完整应用门禁（生产build、200ms目录、lint／typecheck、非零Adapter扫描、unit／contract严格skip、真实Electron／浏览器、打包／原生检查）、按quality-gate顺序治理和精确代码SHA实际CI后才完整验收。记录只写同一DEV-882；旧任务及原ACK未知保留。

## Acceptance Criteria
新反例有效RED→GREEN，无stdout时复用有界终止且不返回成功；所有旧测试和时限保持。正常版本路径、失败拒绝和真实自有进程树回归未倒退；检查零扫描／零测试或额外skip均不能报绿。局部修复不清除其余安全和旧任务阻断。

## Done Definition
精确5路径、针对性复核、所需本地及实际CI通过并真实写回后才PASS；完整门禁失败即停。main必须满足其他全部适用条件，不以此修复推导可合并。

## Risks
清理回调只代表既有终止接口，不单独证明整个进程树或每Attempt效果约束；拒绝请求不能冒充终止成功。模拟PID仅为事件对象，不调用OS终止。正式spawn总是pipe，测试不证明其缺流会自然发生。

## Output Required
版本探针最小修复、确定性反例、实际检查和同一中文结果；原61份资料与冻结审计保全。

## Current Gate
BLOCKED — 本次已批准的单次CI计时采证完成且未复现原5928ms超时，例外已耗尽，不自动进入第3轮。诊断提交fcd91b370282d585cdfddf98c0535ff41f09d893的[应用／PG16 CI](https://github.com/ziyange/SuperAssistant/actions/runs/47313487728)及[治理CI](https://github.com/ziyange/SuperAssistant/actions/runs/47313487768)三个job均completed／success，检出SHA已逐一核对；伴随结果不用于修复验收。13阶段齐全、无重复／截断，捕获函数体总164ms，持久库初始化区间126ms、双连接恢复区间3ms、首连接关闭18ms、目录清理2ms；该164ms不是默认Vitest报告未提供的单项duration。原用例所在文件28项全过，unit1813通过加原9延期（总1822）、contract50/50、PG16 13/13零skip，仍不能解释原5000ms门限下5928ms慢点。静态AST证明原断言／await／清理不变，本地业务测试及完整门禁运行0次，诊断CI仅1次且无重跑。采后测试文件已按原SHA256 3fba76e177581a548d0ea3392861e55709130c796be001cb7ed8ccdcab16df83逐字节恢复，所有应用输入与本次采证前一致；原第2轮BLOCKED／MAX3、原ACK／WAL未知、319f412真实失败和全部旧阻断保留。原始阶段／job日志、ci-analysis.json及restore.json在recovery-timing-capture，结论归[同一DEV-882](../development-log.md#记录-dev-882)。未追加采集／产品修复，恢复和结果仅本地提交，不再触发CI，main未合并。

### 原第2轮实际CI失败（保留）
BLOCKED — 第2轮唯一顺序治理已通过，首轮末项空白退出2及已定位的12处CRLF原样保留；完整应用输入SHA不变，未重跑本地应用门禁。首次实际候选319f412a6de82682be4d14e8e755d1a209bfd1e3的三个job检出SHA已核对：[治理](https://github.com/ziyange/SuperAssistant/actions/runs/47308077861)success、[应用与PG16](https://github.com/ziyange/SuperAssistant/actions/runs/47308077847)中PG16 13/13零skip成功，但Windows unit失败并停止。未修改的reserved-payload-service.test.ts:415“two reopened SQLite connections recover the same record without extra key writes”耗时5928ms超过原5000ms；整次205文件为204通过／1失败，1812通过／1失败／9原延期（共1822）。本次版本探针22/22通过；远端unit严格摘要、必需凭据集成汇总及contract均因unit退出1未执行，不按完整绿报告。远端build／444文件打包／原生检查／Electron20/20／lint／typecheck通过只属局部证据；本地同一持久恢复用例125.5751ms通过不覆盖失败。原日志无初始化／恢复／清理分段，具体慢点未知，不认定锁、磁盘、反病毒或版本探针导致；该文件与相关服务／数据库开库源码相对此任务基线未变。已停止，无修正、额外测试／CI或自动第3轮；完整旧失败／MAX3及main不变。详细结果归[同一DEV-882](../development-log.md#记录-dev-882)，原始证据在ci-result.json及ci-windows-log.json。

### 已批准的单次CI计时采证（已执行并耗尽）
用户明确批准的例外已执行一次并按SHA恢复，现行6路径只保留本次临时采证及恢复的历史精确范围，不授权继续编辑该文件或再次运行。原第2轮BLOCKED／MAX3仍有效，不是自动第3轮修复。原始提案及批准时文件／补丁SHA保留于recovery-timing-proposal，实际准备、唯一CI结果及恢复在独立recovery-timing-capture目录，不覆盖旧提案；其中NOT_AUTHORIZED只属批准前快照。所有旧失败／上限保留，不合并main。
