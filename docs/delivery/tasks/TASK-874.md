# TASK-874: 仓库目录清理与 Git 工作流收敛

## Status
APPROVED
PHASE: PHASE-007
MAX_ITERATIONS: 3
user_confirmed: true
2026-11-30 用户明确要求核对 main 合并资格、删除 E:\Programs\SuperAssistant-worktrees，后续仅在 E:\Programs\Super Assistant 内使用 .git 分支管理。当前第1轮，仅维护仓库与保全数据，不处理 TASK-871／872／873 的产品代码或失败测试，不重置其轮次。

## Requirement IDs
REQ-094, REQ-096, REQ-099

## Objective
核对合并前提，清理用户指定的旧外部目录，将现有未合并成果引用收敛到项目自身 .git，并更新后续开发目录规则。未满足应用门禁时保留 main；旧 WIP、历史证据及用户文件完整保全。

## Context Pack
最新 f675747 实际 CI 成功，但 TASK-873 本地完整 unit 仍有四项 Artifact 超时及一条 runner 错误；TASK-871／872 第3轮已耗尽。70f0f13 为较早已验证开发基线，其旧 CI 不能替代当前整合门禁。目录清理独立执行，不用 Git 操作消除这些阻断。

## Must Read
- AGENTS.md
- docs/README.md
- docs/requirements.md
- docs/delivery/development-log.md
- docs/delivery/tasks/TASK-873.md
- docs/verification/quality-gate.md
- docs/decisions/ADR-009-development-records.md

## Allowed Files
- AGENTS.md
- docs/delivery/tasks/TASK-874.md
- docs/delivery/development-log.md

## Forbidden Files
应用源码、测试、依赖、架构及数据契约；冻结 permission-audit.log／execution-trace.json／expansions.json；根目录原八份用户未跟踪资料、TASK-716／720／789 原 WIP。不得强推、重写 main、强制删除脏工作树或丢弃未合并成果。

## Operational Scope
用户点名删除目标仅 E:\Programs\SuperAssistant-worktrees。先枚举全部普通文件和重解析点，完整归档到项目忽略目录 .superpowers/git-cleanup-20261130，逐文件 SHA256、ZIP 内容及删除前现场再次核验；只移除重解析点本身，随后在已核实绝对目录内删除原普通内容。归档不成为活动开发目录。Git 操作只导入既有三个未合并成果的引用、在主项目建立 codex/repository-workflow-cleanup；不合并被阻断分支。根八份用户资料不暂存。

## Interfaces / Contracts
仅更新 AGENTS 中的开发工作区规则：主目录作为唯一开发工作区，以 codex 分支隔离并在切换前保全改动。应用 IPC、SAI、执行权限、数据源和发布门禁不变。

## Data Constraints
旧外部目录没有有效 .git 或已登记工作树；即便历史文件已冗余也完整归档。所有普通文件、目录和链接清点失败则停止删除；链接目标不进入删除遍历。main SHA、旧三工作树 WIP 和原八份资料的内容不变；已有证据不因迁移而重写。只删除确认冗余且已被 main 包含、干净无占用的 Git 分支／工作树，其他保留。

## UI Constraints
本任务没有产品 UI 变更；不将 Git 收敛或目录删除标为 H1–H3、正式用户闭环或 UI/UX 阶段完成。

## Implementation Requirements
先复核 status／branch／worktree／diff、远程 main 和实际 CI；保全原内容后导入三个分支引用。按用户新授权在主项目的维护分支修改规则。归档、校验、精确删除，结果和未完成项只归并 DEV-874。

## Test Requirements
完整归档 SHA256 和 ZIP 逐项验证；删除前快照无新增／丢失／变化；删除后目标路径不存在；重解析点目标及原61份保全资料无内容变化；根八份资料仍未跟踪且不暂存；main 和旧工作树指针不变。Git提交精确三文件，产品和测试输入与 f675747 相同。修改后的文档链接、Task Pack、记录范围及空白检查；在既有干净验证副本验证提交范围，不将主目录八份用户资料遗漏为零扫描成功。没有产品代码变化，不重跑旧失败或宣称应用全量通过。

## Acceptance Criteria
旧外部目录安全移除且全部实际内容可由校验归档恢复；现有未合并成果在主项目 .git 中可达；后续工作目录规则明确；未合并／未验收和保全边界准确。

## Done Definition
完成实际清理、引用保全、规则写回及精确验证；同一中文记录报告真实结果。main 合并仍按应用门禁判定，未通过不执行。

## Risks
Windows junction 可能指向目录外；旧目录残留也可能含唯一文件；根用户资料不属于本次提交。清理不能跟随链接、覆盖用户文件或以归档冒充应用验收。

## Output Required
旧外部目录删除结果、可恢复归档与哈希清单、主项目 Git 引用和开发规则、main 合并结论及剩余交付清单。

## Execution Plan
- [x] 复核现场、合并门禁及旧目录，保全原资料，导入三个成果引用。
- [x] 完整归档校验后精确删除旧目录，更新开发规则。
- [x] 精确提交与文档／保全验证，同一 DEV-874 收尾。

## Current Gate
PASS — 仅本次仓库维护，第1轮。65301文件完整归档及ZIP／现场SHA256、192个重解析点只unlink、删除后目标不存在、原61份资料保全及主项目Git引用收敛均已核实。治理依序扫描430文档、218Pack、99REQ、五Schema、3文件和34段冻结历史，Python69/69通过；新增段CR已修正并复核受影响检查。产品和测试输入未变，当前应用合并门禁仍有旧阻断，main保持8b9f710；TASK-871／872第3轮耗尽和TASK-873第2轮BLOCKED均未改变。真实成果和剩余项见同一[DEV-874](../development-log.md#记录-dev-874)，本结论不属于应用验收或main合并许可。
