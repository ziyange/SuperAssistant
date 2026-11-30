# TASK-873: 正式Task验收历史读取

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权推进不受影响的独立应用功能。当前第2轮（第1轮独立审查REQUEST_CHANGES后修正），从正式候选70f0f1384b6cc2c7bf8deb2cfb5c4c0fd777bbe1独立开发；TASK-871和TASK-872原分支、阻断及已耗尽的第3轮不变，不移入其实现、测试修正或优化。

## Requirement IDs
REQ-001, REQ-035, REQ-037, REQ-046, REQ-062, REQ-064, REQ-090, REQ-094, REQ-098, REQ-099

## Objective
正式Task卡片可按需读取、刷新和重试验收历史，显示原WorkItem／Attempt／Artifact版本、评价者、登记结果和时间；主进程验证本地范围和完整记录关联。记录为历史元数据，不将ACCEPTED条目变成当前Task已完成或赋予验收／修复／重试权限。

## Context Pack
既有acceptance:list直接读取无范围仓库，页面无真实加载。复用现有表、主进程local-workspace身份守卫、IPC通道和Acceptance组件文件；不增加数据表、执行动作或第二个状态源。本地全量遗留安全检查失败仍是发布／合并阻断，不以本项绕过。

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
- docs/delivery/tasks/TASK-873.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- apps/desktop/src/main/acceptance-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/acceptance-panel.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/src/renderer/App.tsx
- apps/desktop/tests/main/acceptance-ipc.test.ts
- apps/desktop/tests/renderer/acceptance-history.test.tsx
- apps/desktop/tests/e2e/acceptance-history.spec.ts
- apps/desktop/tests/real-desktop/acceptance-history.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、旧WIP和冻结日志；TASK-871／872记录及实现、受保护授权／恢复／进程fixture、既有project-registration.spec.ts、失败快照比较用例及其超时。禁止移入或重做两个耗尽任务的修复，禁止main／正式候选提升或系统安全设置修改。

## Interfaces / Contracts
acceptance:list继续只接受规范Task ID，不接受Workspace／Actor／SQL。保留acceptance数组，额外可选acceptanceTruncated=true表示窗口不完整。内部AcceptanceReadPort改为read(taskId)的一致读投影，不保留无范围仓库回退；正式main必须使用本地控制器。preload方法和SAI不变。

## Data Constraints
复用findLocalWorkspace及requireLocalTaskAuthority，未知／其他Owner／锁定／多个本地Workspace或来源冲突整份拒绝；无记录不等于无权限。LEFT JOIN后验证Evidence、WorkItem、Attempt、Artifact的Task／Project／Grant／生产Agent和Function关联；Protected必须保留原不可变WorkItem／Attempt，改挂合法Legacy也不能绕过。评价者和时间只允许有界可打印文本，身份／校验和／outcome校验；丢失／错配关联不得因JOIN过滤消失。读取最近101条，全部校验后返回100条及截断标记。零写入，不读凭据、不解密Protected envelope，不声称认证产物内容、当前基线或完整验收；历史允许合法暂停／归档Project。

## UI Constraints
保留五导航、现有布局和旧AcceptancePanel语义；新增按Task隔离的历史读取，不将旧Panel的Required work accepted用于单条历史。未读／加载／失败／空／截断分别显示，迟到响应不能串Task或A→B→A重放，回调引用变化不自动读取。所有结果为文本和既有时区组件，不加载storage locator、HTML或原始内容。历史ACCEPTED不改变Task状态、不显示完成／接受／派发动作。

## Implementation Requirements
先运行基线组件测试，再新增真实SQLite／IPC与App反例观察RED；在现有模块接线主进程、路由和Task卡片。只同步变更的工程事实和真实bundle资产名，无依赖或迁移。测试新建独立真实桌面spec；既有原生spec及两个耗尽任务的缺陷保持不动。

## Test Requirements
覆盖合法Legacy及Protected原身份、跨Task／WorkItem／Attempt／Artifact／Workspace／Project／Grant／生产Function、孤立证据、注册表缺失、来源重关联、未知／锁定／歧义范围、故障及全库字节不变。100／101边界及未展示的第101条错误也拒绝。页面覆盖独立Task按需读取、失败重试、刷新、空／截断、迟到及回调变化不重放；正式App接线。真实Electron以独立profile通过正式IPC读真实记录、重启及拒绝其他范围，业务状态／Lease不变；浏览器实际App展示历史但不宣称Task完成。生产build、lint、typecheck和适配器实际文件覆盖、完整unit／contract、完整浏览器及真实桌面检查；旧门禁失败记录且不修复、不放宽或删除断言，不计额外skip为通过。治理按规定顺序，实际CI核对SHA。

## Acceptance Criteria
实际Task只显示有合法范围与原生产关联的验收历史，未知或矛盾记录整份拒绝；只读刷新零写入，UI不能把历史通过冒充当前完成或修复闭环。独立成果和所有阻断归并同一DEV-873；不解除两个已耗尽任务或既有安全门禁。

## Done Definition
实际功能和端到端证据、独立复核及要求的门禁结果完整；本地或CI失败不得报PASS。最多3轮，不借新任务处理871／872问题，不自动合并或发布。

## Risks
旧表缺少完整外键，必须逐项校验血缘；历史评价者不是当前Role证明，记录结果不是完整验收判断。Protected envelope未认证、内容／基线／质量门禁验证及执行／取消闭环另有独立门禁。

## Output Required
正式验收历史读取、可信元数据投影、负面范围与原子只读回归、真实桌面／浏览器证据、唯一中文开发记录。

## Execution Plan
- [x] 基线验证与SQLite／IPC／页面缺失反例RED。
- [x] 现有模块实现并同步事实，目标GREEN，独立审查。
- [x] 适用完整门禁及顺序治理、实际CI，精确范围提交并记录限制。

## Current Gate
BLOCKED — 当前第2轮（MAX_ITERATIONS=3不重置）。独立复核、目标43/43零跳过、真实Electron3/3、浏览器10/10、contract50/50及build／lint／typecheck、合成凭据／进程树／I/O通过。完整unit为1418通过／4失败／9既定跳过，另1条runner RPC超时（195文件／1431项，667.98秒），严格汇总拒绝；本任务43项在完整集中通过。失败为未改动Artifact用例的既定5秒超时，不修改旧断言／比较／门限或重跑，不以将来CI成功擦除；顺序治理429文档／217Pack／99REQ／五Schema／18文件／34段历史／Python69/69及空白检查通过；30dce09实际[治理](https://github.com/ziyange/SuperAssistant/actions/runs/46371810592)和[应用／PG16](https://github.com/ziyange/SuperAssistant/actions/runs/46371810586)已核对headSha且全部success：unit1422通过／9既定跳过、contract50/50、Electron3/3、PG16为13/13，临时包／合成凭据／自建进程树／I/O通过。远端成功不解除上述本地BLOCKED；后续仅回填证据，产品和测试输入不再改变。TASK-871保持a99b451／REQUEST_CHANGES、TASK-872保持f54e525／BLOCKED，均第3轮耗尽，原WIP保全；不提升main或正式候选。真实结果见同一[DEV-873](../development-log.md#记录-dev-873)。
