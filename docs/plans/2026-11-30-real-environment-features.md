# Daidai 真实环境能力 开发计划

> 分支：`feature/real-environment-features`
> 基线：`main @ 2a0044c`（工作区干净）
> 状态：已合并
> 结果：`docs/reports/2026-11-30-real-features.md` · UI 截图 `docs/reports/assets/2026-11-30-real-features/` · PR #1

## 1. 目标

把当前演示数据与只读占位替换为可用的真实能力：真实软件目录、真实已安装状态、Scoop/Chocolatey 底座一键安装、UAC 提权安装、镜像源/环境变量/配置分享/运行记录四个真实页面，以及按软件的 provider、版本、安装范围设置。

## 2. 范围

### 本次实现

- 软件目录迁移到 `src/shared`，扩充到约 78 个真实 Scoop/Chocolatey 包映射；移除示例版本、体积、安装状态与假 Daidai 清单。
- 真实扫描：系统信息、Scoop/Chocolatey/Daidai 底座状态、`scoop export`、`choco list --local-only`、`installed.json`，以及对未托管软件的可执行文件探测（`where.exe`）。
- 底座一键安装：Scoop 用户级官方安装脚本；Chocolatey 通过 UAC 提权执行官方 `install.ps1`。
- 安装队列：用户级直接执行、机器级逐项 UAC；统一进度事件、取消（当前项结束后停止）、结果汇总与运行日志。支持卸载/升级已安装条目。
- 逐项设置：provider 覆盖、版本锁定（Scoop `pkg@version` / Chocolatey `--version`）、Scoop 用户级/全局安装范围、解析后的安装路径说明。Chocolatey 目录由包脚本决定，不做虚假覆盖。
- 镜像源：Node（`.npmrc`）、pip（`pip.ini`）、Cargo（`config.toml` 管理块）、Go（`go env`/`env` 文件）；读取当前值、应用、恢复官方源、写前备份、冲突拒绝。
- 环境变量：用户级（HKCU）变量读取、新增/修改/删除；PATH 条目读取、追加目录、移除；全部通过 PowerShell `[Environment]` API，不碰系统级。
- 配置分享：本地命名方案保存/应用/删除；JSON 导入/导出经系统文件对话框与严格校验；应用只加载选择，不写系统。
- 运行记录：JSONL 持久化安装/底座/镜像/环境变量/配置操作，按类型/状态/关键词筛选、展开输出、清空。
- 设置页：真实底座状态、安装按钮、偏好、映射、系统信息与用户数据目录。
- UI 按 `data-terminal` 扩展四个新页面；1440/1024/768/390 与 393×420 矮视口验收。

### 不在本次范围

- Daidai 内置直装引擎（下载、哈希、解压、自定义目录）——本轮明确不做；Daidai 仅保留只读状态并标注“直装引擎未接入”。
- winget、macOS/Linux、代码签名、自动更新。
- 任意 Chocolatey 安装目录覆盖（Pro+ 功能）与任意 Scoop 单包目录覆盖（Scoop 不支持）。
- 系统级（HKLM）环境变量写入与需要管理员的环境变量页面。
- 真实安装/UAC/系统写入不在开发宿主机执行；只由 GitHub Actions 做无副作用验证，真实安装路径留给 VMware 手册。
- 压测：桌面单用户应用，无并发/吞吐目标，不运行压测；用队列顺序、取消、失败隔离的单元测试替代。

## 3. 核心设计

### 3.1 数据与状态

- `src/shared/catalog.ts`：`SoftwareItem` 只保留 `id/name/description/categoryId/packages/defaultProvider/probe?/tags?`。删除 `installed/version/downloadMb/installMb` 与全部 `daidai` 引用。新增目录完整性与引用安全测试。
- `src/shared/software-settings.ts`：`{ provider: 'auto'|'scoop'|'chocolatey'; version: string; scope: 'user'|'global' }`，渲染器按 itemId 持久化到 localStorage；预设携带。
- `src/shared/catalog-install.ts`：主进程用目录白名单把渲染器请求解析成 `InstallPlanItem`；拒绝未知 item、非法版本、非法 scope、无对应包、未安装底座。
- `EnvironmentScan`：`{ system, providers, providerPackages, installed: InstalledSoftware[], checkedAt }`；`InstalledSoftware` 含 `itemId/provider|null/version/source('package-manager'|'executable')`。主进程负责匹配，渲染器只展示。
- 镜像/环境变量/预设/日志类型统一放 `src/shared`，IPC 只传结构化数据。

### 3.2 IPC / 事件

| 通道                                                       | 方向          | 说明                                              |
| ---------------------------------------------------------- | ------------- | ------------------------------------------------- |
| `system:get-info`                                          | invoke        | 主机名、Windows 版本、架构、应用版本、userData    |
| `environment:scan`                                         | invoke        | 底座检测 + 已安装列表 + 可执行文件探测            |
| `packages:bootstrap`                                       | invoke        | `scoop` / `chocolatey` 一键安装                   |
| `packages:install`                                         | invoke        | 安装队列，返回 job 汇总                           |
| `packages:uninstall` / `packages:upgrade`                  | invoke        | 单项操作                                          |
| `packages:progress`                                        | main→renderer | `{ jobId, itemId, phase, message, index, total }` |
| `mirrors:list` / `apply` / `reset`                         | invoke        | 读取、应用、恢复官方源                            |
| `env:list` / `set` / `delete` / `add-path` / `remove-path` | invoke        | 用户级环境变量与 PATH                             |
| `presets:list` / `create` / `delete` / `export` / `import` | invoke        | 本地方案与文件交换                                |
| `logs:list` / `clear`                                      | invoke        | 运行记录                                          |
| `dialog:select-directory`                                  | invoke        | PATH 目录选择                                     |

所有 invoke 返回 `Result<T>`；所有入参在主进程用类型守卫/正则校验；包引用只从 shared 目录按 itemId 查找。

### 3.3 主进程服务

- `services/scan.ts`：并发底座检测与已安装列表；`where.exe` 探测并发上限 8、单项 2s；结果去重。
- `services/elevation.ts`：把固定脚本写入临时目录，外层 PowerShell 用 `Start-Process -Verb RunAs -Wait -PassThru`，捕获退出码；UAC 取消（1223）映射为 `ELEVATION_CANCELLED`；临时目录 finally 清理。
- `services/bootstrap.ts`：Scoop 官方 `https://get.scoop.sh` 用户级安装；Chocolatey 官方 `https://community.chocolatey.org/install.ps1` 提权安装。安装后刷新 PATH 并重新检测。
- `services/install-job.ts`：顺序队列；每项校验包存在（`scoop info` / `choco info`）、必要时加 bucket、构造命令、执行、记录；单项失败不阻断后续，汇总失败项。
- `services/mirrors/*`：目标定义、读取、行级安全写入、`.daidai.bak` 备份、Cargo 冲突检测、Go 命令/文件双路径。
- `services/env/*`：PowerShell JSON 读取；base64 传参写入，避免值注入；PATH 去重/追加/移除；不记录变量值到日志。
- `services/presets.ts`：`userData/presets.json` 原子写入；导入 schema 校验；导出/导入走原生对话框。
- `services/runs.ts`：`userData/logs/runs.jsonl` 追加、筛选读取、2MB 轮转保留最近 500 条、清空。
- IPC 按领域拆分到 `src/main/ipc/*`，`src/main/index.ts` 只装配。

### 3.4 安全与权限

- 渲染器不传包名/命令/路径；只传 itemId、provider、version、scope、optionId、环境变量名值。主进程查目录白名单并校验。
- 版本正则 `^[0-9A-Za-z][0-9A-Za-z._+-]*$`；环境变量名 `^[A-Za-z_][A-Za-z0-9_()]*$`；PATH 目录必须是绝对 Windows 路径且无 NUL。
- UAC 只用于 Chocolatey 与 Scoop `--global`；不整体管理员启动应用；取消不写任何状态。
- 写入类操作只作用于已知用户级配置文件；写前备份；Cargo 发现用户自定义 source 时拒绝而非覆盖。
- 运行日志不记录环境变量值、token、完整用户目录；安装输出截断至 8KB。
- 测试不执行真实安装/UAC/系统写入；E2E 使用临时 userData，镜像/环境变量/配置页只读或打开对话框。

## 4. 任务拆分

| 编号 | 任务                                         | 负责人                     | 交付物                                |
| ---- | -------------------------------------------- | -------------------------- | ------------------------------------- |
| M1   | shared 目录、设置、安装计划类型与单元测试    | 主代理                     | catalog/settings/plan + specs         |
| M2   | 真实扫描、探测、进度事件、preload API        | 主代理                     | scan service、IPC、preload、typecheck |
| M3   | 底座一键安装 + UAC 提权 + 安装/卸载/升级队列 | 主代理                     | bootstrap/elevation/job + specs       |
| M4   | 镜像源服务与安全写入                         | 主代理                     | mirrors service + specs               |
| M5   | 环境变量与 PATH 服务                         | 主代理                     | env service + specs                   |
| M6   | 配置分享与运行记录服务                       | 主代理                     | presets/runs + specs                  |
| M7   | 环境配置页真实化 + 逐项设置 + 安装进度弹窗   | 主代理                     | Views/components/stores               |
| M8   | 镜像源、环境变量、配置分享、运行记录四页     | 子代理并行（按文件所有权） | 4 Views + stores                      |
| M9   | 设置页真实化、文档/测试/CI 同步              | 主代理                     | SettingsView/docs/CI                  |
| M10  | UI 验收、独立审查、修复、合并                | 主代理                     | 报告、截图、PR                        |

## 5. 测试 / 压测 / 验收

### 测试

- 单元：目录完整性/安全引用、provider 解析、命令构造（版本/全局/提权）、安装计划校验、镜像内容生成与冲突、环境变量校验、预设 schema、日志筛选/轮转。
- 组件/store：真实扫描注入、已安装匹配、筛选/选择、逐项设置持久化、安装进度状态机、空/错/加载状态。
- 契约：IPC 入参非法值（未知 item、非法版本、非法 scope、无 provider、非绝对路径）全部返回 `Result` 错误。
- 负例：UAC 取消、包不存在、底座未安装、镜像文件冲突、Cargo 自定义源、环境变量非法名、导入损坏 JSON。
- E2E：启动无“示例”字样；真实系统信息；软件数 ≥ 40；搜索/筛选/打开逐项设置/非法版本拦截；四页导航与只读渲染；不点击安装/应用/写入。
- 既有失败基线：首次运行 `pnpm test` / `pnpm test:e2e` 记录失败用例 ID；新增失败为零。
- CI：push 分支与 PR 触发 `check` + `e2e`；本地先跑 typecheck/lint/test/build/test:e2e，推送后看 GitHub Actions 结果。

### 压测

- 不适用：桌面单用户顺序队列，无并发用户/吞吐目标。替代证据：队列顺序、单项失败隔离、取消后不启动下一项、UAC 取消不写状态的单元测试。

### 审查

- 独立审查代理：`code-review` skill（high）一轮 + 同一代理复核；diff 范围为本分支相对 `main` 的已提交改动。
- 处理：确认 → 修复 → 回归 → 同一代理复核；非阻断项记入验收报告。

### UI 验收

- 视口：1440 / 1024 / 768 / 390 / 393×420 矮视口；Electron 最小宽度用 E2E 测试专用覆盖验证 390 布局。
- 页面：环境配置（列表/设置弹窗/安装确认）、镜像源、环境变量、配置分享、运行记录、设置。
- 边界：空列表、加载、错误、禁用按钮、弹窗滚动、长路径/长值截断、键盘焦点。
- 工具：`pnpm dev` + chrome-devtools MCP 调试布局/控制台；Playwright 截图真实数据；产物放 `docs/reports/assets/2026-11-30-real-features/`。

## 6. 验收标准

- [x] 界面不再出现“示例本机”“示例数据”“安装引擎尚未接入”等演示文案（Daidai 引擎未接入的明确说明除外）。
- [x] 软件目录 ≥ 40 项，全部有至少一个真实 Scoop/Chocolatey 包引用；无假 Daidai 清单。
- [x] 已安装状态来自真实 `scoop export` / `choco list` / `installed.json` / `where.exe`，并显示真实版本。
- [x] 设置页可一键安装 Scoop（无 UAC）与 Chocolatey（有 UAC）；UAC 取消有明确错误且不崩溃。代码/UI 完成，真实 UAC 待 VM。
- [x] 安装队列按顺序执行，单项失败不影响后续，进度可见，运行记录可查。真实安装待 VM。
- [x] 逐项设置支持 provider、版本、Scoop 用户/全局范围，并显示解析后的安装路径/提权要求。
- [x] 镜像源四目标可读取当前值、应用/恢复、写前备份；冲突时拒绝并说明。
- [x] 环境变量页可读写用户级变量与 PATH，非法输入被拦截，日志不含变量值。真实 HKCU 待 VM。
- [x] 配置分享可保存/应用/删除/导入/导出，损坏文件被拒绝。
- [x] 运行记录真实持久化、可筛选、可清空。
- [x] `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e` 通过（21 文件 / 90 单测；E2E 8 通过、截图用例跳过）。
- [x] GitHub Actions `check` 与 `e2e` 通过；E2E 产物可下载（CI #12 全部成功；第一次 #10 因 CI 窄窗口假设失败，已修复）。
- [x] 1440/1024/768/390 与矮视口无横向滚动；弹窗可滚到底（E2E 1000/390/393×420 + 截图）。
- [x] 未在宿主机执行真实安装/UAC/系统写入；VM 用例更新为待执行。

## 7. 风险与已发现问题

| 风险                                   | 处理                                                              |
| -------------------------------------- | ----------------------------------------------------------------- |
| 候选包名可能与真实仓库不一致           | 安装前用 `scoop info`/`choco info` 校验；失败项明确报错并继续后续 |
| UAC 无法从提权进程回传实时 stdout      | 写入临时日志文件，完成后读取；界面显示阶段与结果                  |
| Chocolatey 安装目录由包脚本决定        | UI 明确说明，不提供假目录覆盖                                     |
| Cargo TOML 覆盖用户配置                | 使用管理块；检测到块外自定义 source 时拒绝                        |
| 环境变量值含引号/分号/换行             | base64 传参给 PowerShell，不拼字符串                              |
| 真实扫描在 CI/无底座环境慢或报错       | 探测并发+超时；底座未安装返回空列表与错误文本，不阻塞页面         |
| 渲染器与主进程解析不一致               | 安装计划只由主进程生成；渲染器仅用 shared 解析器展示              |
| 390 布局无法在 Electron 最小窗口内验证 | E2E 专用 `DAIDAI_ALLOW_NARROW_WINDOW=1` 覆盖 minWidth；仅测试使用 |

## 8. 跟踪链接

- PR：#1 已合并（merge commit `16647a7`）https://github.com/PYmili/Daidai/pull/1
- Issue：#2 Daidai 直装引擎、#3 VM 真实安装验收、#4 安装失败回滚/重试（均为后续开放项）
- 平台门禁：GitHub Actions `check` + `e2e` 通过（CI #12–#14：#12 https://github.com/PYmili/Daidai/actions/runs/46391846409 · #14 https://github.com/PYmili/Daidai/actions/runs/46393966824）；第一次 #10 E2E 失败已修复
