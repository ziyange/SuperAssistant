# TASK-887: 正式原生授权与受保护未启动撤回

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
沿用户2026-12-07继续合并前内部功能、优先正式授权及可信终态／Lease释放的明确授权执行。基线97396082b672b3318306a5beaa75368fc3cdab9e，主目录codex/phase-007-session-authority，第1轮。此项接通正式授权及确定未领取的撤回，是执行闭环的前置成果；不重开TASK-871／872／881／882，原失败、BLOCKED及所有MAX3保持。DSH、真实Codex及Electron沙箱安全延期，UI/UX后置。

## Requirement IDs
REQ-021, REQ-025, REQ-037, REQ-038, REQ-045, REQ-092, REQ-094, REQ-095, REQ-099

## Objective
正式桌面仅提交主进程活草稿ID，完整原生审阅及明确授权后才保存加密Proposal并原子消费Grant、创建唯一原Attempt／Lease／启动消息。提供仅对从未领取启动的原Protected身份撤回，原子取消并释放原Lease；不把此路径用于已领取或运行中的终止证明。

## Context Pack
ProtectedGoalAuthorization现有组合先stage再确认，尚无正式调用；stage会写密钥预留及密文，违背正式确认前零副作用。复用该组合及ProtectedProposalAuthority现有MAC、不可变绑定、事务及PromptGate；不新增状态源、迁移或进程权限。现有通用撤回只适用Legacy，继续保留，Protected独立认证后方可撤回。当前运行中停止仍是UNKNOWN与未认证报告，不能释放Lease。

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
- docs/delivery/tasks/TASK-886.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-887.md
- docs/delivery/development-log.md
- docs/security.md
- docs/orchestration.md
- docs/api/sai.md
- docs/requirement-traceability-matrix.md
- apps/desktop/src/main/main.ts
- apps/desktop/src/main/local-codex-registration.ts
- apps/desktop/src/main/reserved-payload-service.ts
- apps/desktop/src/main/protected-goal-authorization.ts
- apps/desktop/src/main/protected-proposal-authority.ts
- apps/desktop/src/main/protected-native-consent.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/renderer/proposal-review.tsx
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/packaging/runtime-manifest.json
- apps/desktop/tests/main/formal-protected-authorization.test.ts
- apps/desktop/tests/main/formal-protected-ipc.test.ts
- apps/desktop/tests/main/local-codex-registration.test.ts
- apps/desktop/tests/renderer/proposal-review.test.tsx
- apps/desktop/tests/renderer/task-center.test.tsx
- apps/desktop/tests/renderer/task-catalog.test.tsx
- apps/desktop/tests/real-desktop/protected-authorization.spec.ts
- apps/desktop/tests/e2e/protected-authorization.spec.ts

## Forbidden Files
清单外文件、旧阻断Task及冻结审计／归档、原ACK／WAL夹具、Buffer／loader、现有断言时限／skip、用户数据库及真实凭据、旧脏工作树。不得修改校验器、自动main合并、建新开发工作树或克隆、启动真实Codex／DSH、改变系统Owner／DACL或防火墙。

## Interfaces / Contracts
新增proposal:authorize只接受draftId；返回QUEUED与原Task／Attempt ID或UNAVAILABLE，不接受renderer提供的Proposal、approved、Grant、Workspace或证明。原proposal:review继续只读。主进程内部确认先于stage，确认后重新验证原活草稿及完整内容；私有确认上下文只能由原生同意产生，不导出可注入approved参数。重复同一活草稿只返回原Attempt，UNKNOWN／RECONCILING／已撤回拒绝重建。task:cancel-queued由主进程判定来源，Legacy原路径保持，Protected复用原Authority认证不可变绑定及MAC后单独执行；不存在运行终态的新IPC。

## Data Constraints
拒绝／取消原生授权时SQLite及vault均零写入；确认后失败可保留原密钥预留／加密材料供既有恢复规则处理，但不得半建Grant／Task／Attempt／Lease／Outbox。未启动撤回必须精确匹配原Task／Work／Attempt／Request／Grant／Lease／fence、唯一生产身份、PENDING且无claim、零序列、无任何启动回执／fixture关联／活动或其他消息、无冲突Lease或更高fence；确认后最终即时事务重读，任一冲突整批不变。MAC及密文在等待后同样重读。撤回只改原四状态及Lease，原Grant、绑定、密文和回执不改；重复撤回幂等。过期不提供重派或运行取消资格。SQLite受控状态转换的从未领取证明不抵御任意同用户恶意重写整库。

## UI Constraints
保留现有五导航及只读草稿按钮，另提供创建并原生授权的正式功能按钮；明确已授权排队不等于启动，实际运行仍待可信执行边界。Protected排队卡片提供同一撤回入口，点击本身不授予权限。异步结果在卸载或输入／目录变更后不得污染新视图；不开展视觉改版。敏感目标只在原生完整审阅，目录仍受保护元数据。

## Implementation Requirements
内联TDD，真实SQLite、活LocalGoalDraft与临时Git，先证明确认前已发生写入的有效RED，再最小修改现有组合。私有确认上下文比较完整规范Proposal而非digest布尔，保留原所有身份／基线／授权／时间／MAC／事务守卫。正式main只安装加密授权队列，不启动进程，vault按需加载，不据此声明安装可信。撤回复用原事务及Lease仓库，无平行缓存；运行或已领取一律拒绝。一次独立安全审查及一次集中修正；固定提交一次完整本地及实际CI，完整失败先停止定位，不原样重跑，MAX3不重置。

## Test Requirements
新增真实草稿确认前SQLite／vault零变更、拒绝／关闭、确认时基线／授权变化、并发及重复确认只有一个Attempt、已领取及UNKNOWN不重建、事务注入完整回滚。受保护撤回验证原MAC／Scope、错误Owner／跨Workspace、claim竞态、回执、额外生产身份、Lease冲突、高fence、密文变化、SQL故障、重复撤回及Grant不变；Legacy原控制完整回归。正式Electron用临时自有profile、合成测试命名空间及原生窗口验证真实IPC／preload；不启动真实Agent。浏览器验证真实功能投影及重复点击／迟到结果。完整build、lint、全部typecheck、完整unit／contract、非零Adapter扫描、实际Electron／浏览器、未签名临时包闭包／启动／篡改／清理、合成WinCred／原生自有树及数据库／安全／恢复检查；治理按quality-gate顺序，实际CI核对完整SHA，原9延期之外不能新增skip。

## Acceptance Criteria
确认前零业务／密钥副作用，正式原生同意绑定完整原Proposal，重复确认保持同一Attempt。只有有证据的从未领取原队列可取消并释放原Lease，竞态及坏身份零更新；已领取／运行／UNKNOWN不得进入此释放路径。UI如实区分授权排队与实际启动，正式桌面功能和浏览器投影有直接证据。运行中可信终态、独立安装／效果约束仍为合并前未完成项，本项不得代替。

## Done Definition
精确28路径内完成有效RED／GREEN、一次独立审查、完整本地／顺序治理及实际CI，同一DEV-887成果收尾。满足所有内部与安全条件之后才允许main集成，本项单独通过不触发合并。

范围复核修订（源修改前）：增加task-catalog.test.tsx，更新Protected排队卡片从隐藏撤回到主进程认证撤回的变化期望，原Owner／目录／Decision断言保留。目录的Protected CANCELLED仍保守显示RUNNING / RECONCILING及记录状态，不以原始状态替代可信终态提供者；新桌面及浏览器用例按该真实契约验收。

一次独立审查后的集中修订（源修改前）：25→28，增加LocalCodexRegistration及其测试，接入已有只读探测的验证结果；数据库只保存该本地登记的实际connection／availability，启动时使旧健康观察失效，禁用身份不恢复。增加ReservedPayloadService仅同步其正式队列存储用途注释，不改密钥逻辑。原确认后首次stage前补完整current资格；预同意入口改ECMAScript私有；撤回每次复核注册表payload_record_id／key_ref；正式授权成功刷新目录，Protected撤回不使用Legacy乐观终态。原阻断／MAX3不变，无新增运行权限或迁移；本轮只读发现6 Important／1 Minor，集中修正后验证。

第1轮完整门禁失败及第2轮有界修正（修改前复核）：固定2e87ec0在完整unit出现新命名导入与旧两导出模块不兼容，producer在ESM加载时退出，尚未进入原ACK逻辑。已核对本轮runner唯一命令、PID创建时间及父子关系后停止自有测试树，contract及其后门禁／治理／CI均未运行，保留原日志及中断退出，不计完整unit结论。范围仍28，MAX3不变；只改新增调用方为模块命名空间访问，未实现的新撤回函数仍拒绝，不回落原生批准。原loader／consent夹具、Buffer、断言和时限保持SHA不变。新增仅模块加载回归各一次RED／GREEN，不执行原ACK；新撤回提供者异常控制验证零写入。修正后固定新提交仅一次第2轮完整验证，失败即停，不以新Task或版本声明绕过原阻断。

## Risks
原native模块的路径或hash不证明可信安装；授权队列不授予生产运行。原Job停止字符串不证明效果已围控或终止；本项不改变其未认证报告。确认后vault与SQLite不是分布式事务，保留既有预留恢复，不假报全局无写入。未领取撤回仅基于受控原状态、原不可变MAC及无启动证据；不把恶意整库改写视为安全可恢复。

## Output Required
可用的正式原生授权、唯一原Attempt及确定未启动撤回／Lease事务、拒绝与回滚直接证据，准确列明运行终态仍需的独立提供者；不新增重复报告或修改旧失败。

## Execution Plan
- [x] 确认前零写入、幂等与身份变化有效RED／GREEN。
- [x] 未领取Protected撤回与正式IPC／功能投影。
- [x] 一次安全审查，完整门禁及实际CI，中文同条目收尾。

第2轮外部阻断与第3轮剩余门禁修订（执行前）：106cd22的完整unit为215文件、1978通过加原9延期，contract50/50，Adapter非零扫描、真实Electron28/28及浏览器19/19均通过。打包器新下载固定官方Electron归档阶段fetch failed，原日志没有底层码；已停止，后续包烟测／原生检查／治理／CI未运行。只读HEAD同一公开归档目前200，不判原始网络原因已修复。按用户“外部条件受阻继续独立工作”授权，在原28路径及MAX3内进入第3轮，仅完成未执行的原生检查、打包／烟测、顺序治理及实际CI；不重复已通过unit／contract／Electron／浏览器，不称不间断全绿。应用输入逐份绑定106cd22且不得更改；只在验证包装器采集有界公开下载阶段及有限错误码，不改生产打包器、官方源／校验／熔丝、代理／证书／防火墙或原超时。第3轮任何执行失败即停，耗尽后不得用新Task或重复请求绕过；原两轮失败及全部旧BLOCKED／MAX3保持。完整实际CI必须核对真实检出SHA。

## Current Gate
PASS — 当前第3轮／MAX3，仅验收本项正式原生授权队列及确定未启动撤回。固定9e028a50f13cef0091a02a931b46b06d146f25b5的应用输入570份与106cd22一致，本地必需检查分两批齐备、顺序治理及实际应用／PG16／文档CI均成功，三个检出完整SHA已核对；[同一DEV-887](../development-log.md#记录-dev-887)保存所有原失败和分批方式。第1轮新导入回归有有效修复证据，第2轮下载失败的初始底层原因仍未知，成功补验不作网络首因或旧ACK／WinCred修复结论；原BLOCKED及全部MAX3不重开。运行终态／可信效果及完整用户闭环仍未完成，main未合并。收尾仅本地三份事实文档与治理，应用输入不变，不增加应用测试／推送／CI。
