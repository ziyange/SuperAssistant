# TASK-872: 首页真实能力与恢复概况

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权真实前端功能绑定和独立功能推进，本轮明确要求保留TASK-871阻断及第3轮上限。当前第3轮，已到最后允许轮次；从正式候选70f0f1384b6cc2c7bf8deb2cfb5c4c0fd777bbe1独立起分支codex/phase-007-home-capability，不包含TASK-871实现，不修复或重跑其原生恢复问题。

## Requirement IDs
REQ-003, REQ-049, REQ-090, REQ-097, REQ-098, REQ-099

## Objective
首页固定的“等待对账”提示改为现有正式IPC投影驱动的能力与恢复概况，可只读刷新并导航核对；不把尚未检查、读取失败或检查历史误报为当前健康。

## Context Pack
App已读取Codex登记、用户触发的只读检查和Task／Decision投影，但首页永远声称Execution paused for reconciliation。复用这些状态和现有DegradedState组件，不新增后端状态源、IPC、数据库或执行权限。TASK-871仍在独立分支a99b451，REQUEST_CHANGES及MAX_ITERATIONS=3不变。

## Must Read
- AGENTS.md
- docs/README.md
- docs/product.md
- docs/requirements.md
- docs/requirement-traceability-matrix.md
- docs/architecture.md
- docs/data-model.md
- docs/api/sai.md
- docs/adapters/codex.md
- docs/security.md
- docs/ux.md
- docs/delivery/phase-007-integration-recovery.md
- docs/verification/quality-gate.md
- docs/verification/test-strategy.md
- docs/verification/scenarios.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- docs/delivery/tasks/TASK-872.md
- docs/delivery/development-log.md
- docs/ux.md
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/degraded-state.tsx
- apps/desktop/tests/renderer/degraded-state.test.tsx
- apps/desktop/tests/renderer/home-capability.test.tsx
- apps/desktop/tests/e2e/restart-reconciliation.spec.ts
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外路径、TASK-871实现及其fixture／超时／断言、旧WIP、冻结日志、main、系统安全设置、依赖和执行／恢复／取消／Lease／权限策略。禁止借本任务继续TASK-871耗尽问题，也不在新分支重跑或修复其验证分支特有fixture。

## Interfaces / Contracts
DegradedState消费App已持有的CodexCheckProjection、CodexRegistrationProjection、checking、Task读取状态和Task投影state，返回中文只读概况；刷新使用现有taskRevision重新读取Task／Decision和Codex登记，不调用checkCodex、恢复或派发。两个核对入口复用既有Agent Center和Task Center导航。现有IPC和preload形状不变。

## Data Constraints
零新增持久化写入。 第3轮仅调整真实Electron测试侧回包同步：保持生产处理器及其结果，暂缓本次task:list结果交付，实际观察读取中后放行；不能假设瞬时回包必然单独提交LOADING，也不能降低超时或移除回包、投影、原Attempt／Lease及字节断言。Codex CHECKED仅表示observedAt的历史检查，既有登记不证明实时健康或Function执行权限。任务计数仅代表现有Task投影，不能推断全部Attempt均已对账；未加载和失败不能显示零或恢复完成。Decision失败必须独立提示。UNKNOWN／RECONCILING无重试或派发入口，CANCELLING不声称进程终止或Lease释放。

## UI Constraints
保留五导航、首页目标与Decision入口、现有布局和视觉系统。单个概况区域展示连接观察、任务读取及明确的正式执行尚未接通边界，不展示原始错误／路径／凭据。使用中文可访问名称、原生button和状态文本。首次读取、刷新和检查进行中不显示旧健康结论；取消检查不假装成功。页面状态和导航切换不得重放检查或写操作。

## Implementation Requirements
先验证基线既有页面测试，再增加反例观察真实失败。复用原DegradedState位置接入真实props；App清除固定reason，刷新只增加现有读取修订号。异步读取既有currentRead守卫继续生效；刷新不等待Decision读取才能重新读取Task。生产bundle更新时清单只同步真实资产from／to。

## Test Requirements
覆盖登记加载／缺失／失败／需复查，检查中／取消／不可用及CONNECTED、AUTH_REQUIRED、VERSION_UNSUPPORTED和UNAVAILABLE，Availability单独展示；历史观察时间不能宣称实时健康。Task读取加载／失败、无待对账投影、RECONCILING、CANCELLING和未知状态，Decision失败独立显示；真实App的刷新失败及迟到旧响应、导航回首页更新且无自动检查／派发。浏览器由静态setContent改为实际App和投影，保留无重派断言。 原生审阅的既有确认链接会在will-navigate中同步关闭子窗口；仅对该页确已关闭且错误为精确Target page关闭消息的点击结果收敛，同时必须观察关闭和父窗口REVIEWED_ONLY，保留完整字段、零Grant／Attempt及全部门限，不接受任意点击异常。真实Electron正式IPC读取现有UNKNOWN fixture，首页计数正确且原Attempt／Lease和数据库字节不变，重启仍可见。运行build、lint、完整typecheck及实际适配器文件覆盖、完整unit／contract、浏览器、真实Electron；治理按quality-gate顺序，实际CI核对SHA。旧任务失败只记录根因和影响，不扩大本任务去修复或放宽门限；不得计额外skip为通过。

## Acceptance Criteria
首页内容随真实读取和检查结果变化，不永久显示错误的等待对账原因；只读刷新可恢复读取失败，迟到结果不覆盖新读取。连接观察和执行权限明确分离，原记录零写入，未知／对账中／取消中均无执行重试入口。TASK-871原分支和第3轮阻断保留，不将本项局部验收等同H1–H3或UI/UX集中阶段完成。

## Done Definition
同一DEV-872记录真实失败、实现和检查结果；独立复核及适用本地／实际CI证据完整，按精确范围提交。最多3轮，不借本任务绕过其他任务停止边界。

## Risks
Task投影合并多个Attempt，不是全部Attempt库存；检查时间不是健康租约。已有Task／Decision读取存在异步竞争，新增刷新必须沿用取消旧读取的守卫，不能把连接正常当作已完成恢复。

## Output Required
正式首页动态能力／恢复概况、只读刷新、导航核对、真实桌面与浏览器证据、统一中文开发记录。

## Execution Plan
- [x] 基线页面检查；先写登记／检查／恢复和App刷新反例，观察RED。
- [x] 在既有组件和App完成只读接线，同步UX事实；目标回归GREEN。
- [x] 构建、静态及完整应用门禁、真实桌面／浏览器、独立复核和顺序治理；同一记录提交成果与剩余限制。

## Current Gate
BLOCKED — 当前第3轮，已到MAX_ITERATIONS=3上限。目标29/29、真实Electron2/2、浏览器9/9、契约50/50及build／lint／typecheck通过；完整unit为1385通过／18失败／9既定跳过、2条runner RPC超时（1412项／195文件，1202.41秒），本项新增22项在完整集中均通过。失败三个既有变更／受保护执行测试文件不在本任务修复范围，不追加重跑、改断言或放宽超时。独立审查问题已按真实反例修正，但全量验收仍受本地失败阻断。顺序治理429文档／217Pack／99REQ／五Schema／10文件／34段冻结历史／Python69项及空白检查通过；f810实际CI治理／PG16通过但Windows首项原生90秒超时，后续静态／unit／contract未执行；最后第3轮仅用测试侧受控回包取代中间渲染假设，实际桌面2/2和受影响静态通过，生产及Vitest输入不变，原完整失败不重跑或清除。最后代码10ce9dc7be7ee666f468021a76185b163bf990d2的[治理](https://github.com/ziyange/SuperAssistant/actions/runs/46360315763)及[应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46360315636)实际CI均成功，核对headSha；unit1403通过／9既定跳过、契约50/50、真实桌面2/2、PG16为13/13。但本地完整18项失败／2条runner错误继续阻断验收，禁止以远端成功擦除；仅在独立分支codex/phase-007-home-capability提交可审查成果，不提升正式候选或main。TASK-871保持独立分支a99b451、REQUEST_CHANGES及已耗尽的第3轮，原WIP保全。真实结果见同一[DEV-872](../development-log.md#记录-dev-872)。
