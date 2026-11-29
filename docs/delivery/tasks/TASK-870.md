# TASK-870: 正式 Settings 与可审计显示时区

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
用户持续授权正式前端功能绑定与普通实现修复；基线 1c83512，使用项目内独立验证克隆，原 WIP 保全。当前第 2 轮；独立补齐 Settings 显示偏好，不重开旧任务或重置其迭代。

## Requirement IDs
REQ-001, REQ-003, REQ-089, REQ-090, REQ-092, REQ-094, REQ-095, REQ-098, REQ-099

## Objective
Settings 不再回落 Onboarding。提供真实显示时区读取／保存、版本冲突处理、不可变变更记录与重启恢复，实际影响页面时间展示；运行时和项目管理复用现有正式入口。

## Context Pack
本地显示偏好属于当前桌面用户配置文件，独立于 Workspace 执行授权。只增加专用显示偏好及其审计表；UTC 原始业务时间、Proposal、Grant、Lease 和回执保持不变。

## Must Read
- AGENTS.md
- docs/README.md
- docs/requirements.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- docs/verification/quality-gate.md

## Allowed Files
- docs/delivery/tasks/TASK-870.md
- docs/delivery/development-log.md
- docs/data-model.md
- docs/security.md
- docs/ux.md
- packages/persistence/src/sqlite/migrations/034-display-settings.sql
- packages/persistence/src/sqlite/migration-runner.ts
- packages/persistence/tests/migration-runner.test.ts
- packages/persistence/tests/proposal-authority-rebuild.test.ts
- packages/persistence/tests/protected-execution-migration.test.ts
- apps/desktop/src/main/display-settings-ipc.ts
- apps/desktop/src/main/ipc-router.ts
- apps/desktop/src/main/ipc-schemas.ts
- apps/desktop/src/main/main.ts
- apps/desktop/src/preload/index.ts
- apps/desktop/src/shared/ipc-contract.ts
- apps/desktop/src/renderer/settings.tsx
- apps/desktop/src/renderer/display-time.tsx
- apps/desktop/src/renderer/App.tsx
- apps/desktop/src/renderer/agent-center.tsx
- apps/desktop/src/renderer/task-center.tsx
- apps/desktop/src/renderer/task-history.tsx
- apps/desktop/src/renderer/artifact-view.tsx
- apps/desktop/src/renderer/project-changes.tsx
- apps/desktop/src/renderer/audit-export.tsx
- apps/desktop/tests/main/display-settings-ipc.test.ts
- apps/desktop/tests/renderer/settings.test.tsx
- apps/desktop/tests/renderer/navigation.test.tsx
- apps/desktop/tests/e2e/onboarding.spec.ts
- apps/desktop/tests/real-desktop/project-registration.spec.ts
- apps/desktop/packaging/runtime-manifest.json

## Forbidden Files
清单外文件、原 WIP、冻结日志、历史 SQL、依赖锁、测试／CI 门限、执行／取消／凭据／权限或系统时区策略；禁止 main 合并、发布及主题／框架重写。

## Interfaces / Contracts
settings:display:get 只接受空对象；settings:display:set 只接受 timeZone 和 expectedRevision，拒绝调用者提供 Actor、Workspace、账户或其他设置。主进程验证 IANA 时区与整数版本，并在即时事务中比较版本、保存当前值和追加本地 Owner 变更记录。当前值是唯一配置源，历史仅用于审计。无保存记录时返回 UTC 默认／版本 0，读取零写入；同值重复保存无新版本，过期的不同值拒绝覆盖。读取返回当前值、可选时区和最近 20 条变更及截断。

## Data Constraints
新增正向 034 迁移注册及打包条目，不改 001–033。专用 desktop_display_settings 单例和 desktop_display_setting_changes 历史存储时区、前后版本／值、Actor 和 UTC 修改时间；历史禁止更新／删除／替换。读写只触碰这两张表，故障原子回滚。只更新已有迁移测试中“最新头”的 33 断言为 34，保留恶意 33 版本夹具、旧版本数据和重建／备份证据，不放宽检查。

## UI Constraints
保留五导航及原布局。Settings 区分加载、失败／重试、默认、保存中、同值、冲突和未知结果；保存后的主进程值驱动 App 显示时区，回调换引用不重放写入，旧读取不得覆盖新版本。运行时状态来自现有 Codex 观察／登记数据并可跳转管理。Onboarding 移至默认首页的真实首次使用状态，读取失败不冒充未完成。时间展示统一通过只读上下文覆盖 Agent 检查、Task、历史、Artifact、Change 与活动快照，保留毫秒与原 UTC machine datetime；显示转换不修改任何业务记录。语言／主题／权限配置与集中 U1–U4 仍属后续。

## Implementation Requirements
先复现 Settings 误路由、缺配置读写及时间显示未绑定，再实现 typed IPC、正向迁移、审计与 CAS、真实页面和时间上下文。默认或读取失败时 UTC 回落必须明确说明，不冒充已保存偏好。同步数据、安全、UX 事实；显式清单新增实际 main／SQL 资源，并更新最终 renderer from／to，不改依赖摘要或打包规则。

## Test Requirements
范围复核补充：既有 navigation.test.tsx 将 Onboarding 断言绑定到 Settings；按本任务真实导航变更，将这些断言移到首页，保留所有禁执行及零写入检查。
完整单测发现 protected-execution-migration.test.ts 的生产 opener 仍将最新版本写死为 33；补入精确范围，只同步该最新头断言为 34，保留其历史 33 迁移内容、恢复备份和零执行断言。
覆盖从 33 升级到 34 的原数据保全、迁移重入／故障回滚；默认零写入、合法／非法时区及额外身份、保存与同值重试、并发版本冲突、审计不可变、存储篡改拒绝和插入失败原子性。时间转换覆盖 UTC、跨日、夏令时及原始时间不变。页面覆盖真实导航、首次使用移位、加载／错误／重试、保存／冲突／未知结果、迟到响应与非重放。真实 Electron 在无 Workspace 的新配置文件保存时区、重启恢复，核对变更记录、实际页面转换及 Grant／Attempt 不变。执行生产 build、lint、typecheck、完整 unit／contract、浏览器及数据库／安全／恢复检查，治理按规定顺序，实际 CI 核对 SHA。

## Acceptance Criteria
Settings 是真实页面，显示时区可审计保存并在重启后恢复及作用于各时间展示；初次使用仍可从首页进入引导。配置只影响显示，不更改业务时间或执行权限，原迁移数据／WIP 保全。本任务不声明完整 REQ-089、WCAG 或 H1–H3 验收。

## Done Definition
独立复核、精确范围、本地与实际 CI 成功后，在唯一 DEV-870 收尾；保留真实失败和原始证据。

## Risks
显示偏好与 Workspace 授权不能混淆；旧读取可能覆盖新保存版本；时区别名和夏令时会影响展示；新 SQL 资源遗漏可导致打包启动失败。迁移只增新表，禁止改历史 SQL 规避风险。

## Output Required
正式 Settings、可审计显示时区、统一时间展示、迁移／失败／并发／桌面回归和唯一中文记录。

## Review
第 2 轮独立只读复核无剩余 Critical／Important。迟到读取测试改为真实竞争；按复核意见补生产 async opener 的 33→34 在线备份和双连接 CAS，用例实际通过。真实 Electron 另在既有 Grant／Attempt 下修改时区，除两张显示配置表外逐表核对所有业务记录相等；未借空回执表声称既有回执场景。完整单测发现旧最新头断言仍为 33，按精确新增范围只同步该断言，完整回归 194 文件、1381 通过／9 项既定跳过，原完整失败及最终输出均保留；代码提交 a876f89 的两套实际 CI 已核对 headSha 且全部成功。

## Closeout
PASS — 第 2 轮；成果与实际失败／修复／验证统一见 [DEV-870](../development-log.md#记录-dev-870)。完整本地 unit 1381 通过／9 项既定跳过、契约 50/50、浏览器 9/9、真实 Electron 2/2；治理依序通过 428 文档、216 Pack、99 REQ、五份 Schema、31 路径、34 历史范围和 Python 69/69。代码 a876f89 的实际治理及 Windows／PG16 CI success，日志证明 442 文件测试包启动／篡改拒绝／清理、完整测试及 PG16 13/13；本机下载受阻仍单独保留。原 61 份材料保全，验证副本干净；不声明可信安装、完整设置／H1–H3、合并 main 或发布。
