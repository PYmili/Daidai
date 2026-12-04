# Daidai

Windows 开发环境一键配置工具：图形化勾选软件、设置国内下载源、写入基础环境变量与配置文件，并通过配置方案在新机器上复现环境。

> **当前状态（v0.1.0 开发中）**：真实软件目录（约 78 项）、真实扫描、Scoop/Chocolatey 底座一键安装与 UAC、Daidai 内置直装引擎（首批 5 个真实清单）、安装/卸载/升级队列、逐项版本/范围设置、安装位置自定义、镜像源/用户环境变量/配置方案/运行记录、Appx/手动标记检测、便携版 `DaidaiData` 数据目录、Electron E2E 与 Windows CI。真实安装/UAC/下载只在 VM 中验收，CI 与宿主机 E2E 不执行。

![Daidai 环境配置界面](docs/reports/assets/2026-11-30-real-features/environment-1440.png)

## 技术栈

- Electron 44 + electron-vite 6 + Vite 8
- Vue 3.5 + TypeScript 5.9 + Vue Router 5 + Pinia 4
- Tailwind CSS v4 + shadcn-vue 风格组件（Reka UI）
- 包管理底座：Scoop（用户级）+ Chocolatey（机器级/UAC）+ Daidai 内置直装（首批清单）
- Vitest + Vue Test Utils + Playwright（Electron E2E）
- electron-builder（Windows x64 / NSIS + portable）
- 本地字体：Public Sans + JetBrains Mono（Fontsource，离线可用）

## 已实现能力

### 软件与环境

- **真实目录**：约 78 个开发软件，按运行时、版本与包管理、编辑器与终端、容器与数据库、构建与命令行、桌面工具分类；Scoop/Chocolatey 包名是候选映射，安装前由主进程用 `scoop info` / `choco info` 校验。
- **真实已安装状态（多来源）**：读取 `scoop export`、`choco list --local-only`、Daidai `installed.json`，并结合 Windows 卸载注册表、App Paths、开始菜单快捷方式、Appx/MSIX 包、已知安装目录与 `where.exe` 探测；版本优先来自包管理器或卸载注册表，行内显示主来源，逐项设置可查看完整检测依据。
- **便携/绿色软件手动标记**：没有注册表/开始菜单/包管理器记录时，可在逐项设置中手动确认已安装；持久化到 `manual-installed.json`，不伪造包管理器归属。
- **逐项设置**：provider（自动/Scoop/Chocolatey/Daidai）、版本锁定（Scoop `pkg@version` / Chocolatey `--version` / Daidai 清单固定版本）、Scoop 用户级/全局范围、Daidai 清单范围、解析后的安装路径与 UAC 提示。
- **安装队列**：顺序执行、逐项校验、单项失败不影响后续、进度事件、可停止（当前项完成后生效）、运行记录可查；支持卸载与升级。
- **底座一键安装**：Scoop 用户级官方脚本；Chocolatey 通过 UAC 执行官方 `install.ps1`；UAC 取消（1223）有明确错误且不写入。

### 镜像源

- Node/npm（用户级 `.npmrc`）、pip（`pip.ini`）、Cargo（`config.toml` 管理块）、Go（`go env -w` / 用户级 `go/env`）。
- 读取当前值、应用、恢复官方源；写入前备份到用户数据目录；Cargo 发现块外自定义 source 时拒绝覆盖。

### 环境变量

- 读写当前用户（HKCU）变量；新增/编辑/删除；PATH 条目单独管理，支持目录选择器追加与移除。
- 名称/值/路径校验；日志不记录变量值；说明“新进程才会读取新值”。

### 配置分享与运行记录

- 配置方案保存/应用/删除/导入/导出；应用方案只载入选择与镜像偏好，不写系统；JSON 严格校验。
- 运行记录以 JSONL 持久化安装、底座、镜像、环境变量与配置操作；按类型/状态/关键词筛选、展开输出、清空；2MB 轮转保留最近 500 条。

### Daidai 直装

- 首批 5 个真实清单：7-Zip 26.06（NSIS，机器级）、CMake 4.5.1（MSI，机器级）、uv 0.13.13、Ninja 1.13.2、Node.js LTS 26.14.0（便携 zip，用户级）；清单在 `resources/daidai-manifests/`。
- 官方 HTTPS 下载、大小与 SHA-256 校验、NSIS/MSI 静默安装（machine 走 UAC）、zip 安全解压、`installed.json` 版本记录/升级 history。
- portable 安装可在应用内卸载；Windows 安装器安装的软件请在 Windows 应用列表卸载。
- Daidai 只手动选择，auto 永不选择；没有清单的软件在 Daidai 偏好下明确显示不可用。
- 真实安装/UAC 只在 VM 验收；自动化测试只覆盖清单校验、哈希/下载 fake、脚本构造、解压路径校验与安装记录。

### 安装位置

- 设置页检测并展示 Scoop 用户/全局根目录、`ChocolateyInstall`、Scoop/Chocolatey 缓存目录及其来源（环境变量/配置文件/默认/自定义）。
- 底座未安装时可自定义根目录，安装时应用到 bootstrap 与安装命令；已安装时根目录只读，避免已有软件失效。
- 缓存目录可改：Scoop 通过 `SCOOP_CACHE` 注入，Chocolatey 安装/升级通过 `--cache-location`；不写全局 Chocolatey 配置。
- 偏好存 `<userData>/storage-paths.json`；UAC 取消/失败不写偏好，已有软件不移动。

## 快速开始

前置：Windows 10/11、Node.js >= 22、pnpm 12。

```bash
pnpm install
pnpm dev
```

`pnpm dev` 会同时启动渲染器 dev server 和 Electron 窗口；终端会打印渲染器地址，可用浏览器打开做纯前端调试（浏览器预览没有主进程 API，只显示只读/空态）。

## 常用命令

| 命令                                                                                   | 作用                                       |
| -------------------------------------------------------------------------------------- | ------------------------------------------ |
| `pnpm dev`                                                                             | 开发模式（主进程 + 预加载 + 渲染器热更新） |
| `pnpm typecheck`                                                                       | 主进程/预加载 + 渲染器两套 TypeScript 检查 |
| `pnpm lint`                                                                            | ESLint                                     |
| `pnpm test`                                                                            | Vitest 全量测试                            |
| `pnpm test:e2e`                                                                        | 构建后运行 Electron E2E（Playwright）      |
| `pnpm vitest run src/shared/package-resolution.spec.ts`                                | 运行单个测试文件                           |
| `DAIDAI_CAPTURE_SCREENSHOTS=1 pnpm exec playwright test tests/e2e/screenshots.spec.ts` | 生成验收截图                               |
| `pnpm format`                                                                          | Prettier 格式化                            |
| `pnpm build`                                                                           | 类型检查 + electron-vite 构建，输出 `out/` |
| `pnpm build:unpack`                                                                    | 构建并生成未打包目录，便于本地验证         |
| `pnpm build:portable`                                                                  | 构建 Windows x64 便携版，输出 `dist/`      |
| `pnpm build:win`                                                                       | 构建 Windows NSIS 安装包，输出 `dist/`     |

### 便携版

```bash
pnpm build:portable
```

输出 `dist/Daidai-<version>-portable.exe`，单文件、免安装，适合复制到 Windows 11 虚拟机直接运行。便携版启动时识别 `PORTABLE_EXECUTABLE_DIR`，优先把用户数据放在 exe 同级 `DaidaiData/`；目录不可写（例如 Program Files、只读介质）时回退 Electron 默认 `%APPDATA%`，不阻断启动。`DAIDAI_USER_DATA_DIR` 仍可显式覆盖。

GitHub Actions 在 CI 成功后自动构建并上传 `Daidai-Windows-portable` 工件，包含便携版 exe 和 `SHA256SUMS.txt`。

## 项目结构

```
src/shared/                跨进程契约：真实目录、provider、解析器、安装计划、镜像/变量/方案/日志类型
src/main/                  主进程：窗口、生命周期、IPC、扫描、安装队列、UAC、镜像/环境变量/配置/日志
src/main/services/         scan / bootstrap / elevation / install-job / mirrors / env / presets / runs
src/main/ipc/              system / package-managers / packages / mirrors / env / presets / logs / dialog
src/preload/               window.api 类型与暴露（system/environment/packageManagers/mirrors/env/presets/logs）
src/renderer/src/
  components/layout/       应用外壳（侧栏、移动端导航、产品标识、页头）
  components/environment/  软件列表、逐项设置、安装确认/进度、清单、就绪度
  components/settings/     底座安装进度
  components/ui/           shadcn-vue 风格基础组件（Button/Input/Select/Textarea/Checkbox/Dialog/StatusMark/EmptyState）
  views/                   环境配置、镜像源、环境变量、配置分享、运行记录、设置
  stores/                  环境选择/逐项设置、扫描、任务、镜像、环境变量、配置方案、运行记录
  lib/                     格式化与导航常量
  assets/main.css          设计令牌 + Tailwind 入口
tests/e2e/                 Playwright Electron E2E（临时用户目录/配置）与可选截图用例
docs/decisions|plans|design|reports  决策、计划、设计、验收报告
docs/TESTING.md            测试入口（本地 / CI / VM）
docs/testing/              VMware Windows 11 手动验收手册
.github/workflows/ci.yml   Windows CI：check（typecheck/lint/test/build）+ e2e
```

渲染器使用 hash 路由（`createWebHashHistory`），保证生产环境 `file://` 下可直接工作。特权操作一律通过 `ipcMain.handle` + preload `window.api` 实现，渲染器不直接使用 Node。

## 设计与 UI

界面采用 design-taste-frontend 的 `data-terminal` 方向：单一中性深色底、卡片用明度分层、所有选中态使用同一条 1px 强调线、版本/路径/变量值使用等宽数字。完整令牌与布局说明见 `docs/design/daidai-ui-direction.md`，本次新增页面规格见 `docs/design/2026-11-30-real-features-ui.md`；设计令牌只在 `src/renderer/src/assets/main.css` 中定义。

截图：

- [环境配置 1440](docs/reports/assets/2026-11-30-real-features/environment-1440.png)
- [逐项设置](docs/reports/assets/2026-11-30-real-features/item-settings-1440.png)
- [安装确认](docs/reports/assets/2026-11-30-real-features/install-confirm-1440.png)
- [镜像源](docs/reports/assets/2026-11-30-real-features/mirrors-1440.png)
- [环境变量](docs/reports/assets/2026-11-30-real-features/environment-vars-1440.png)
- [配置分享](docs/reports/assets/2026-11-30-real-features/presets-1440.png)
- [运行记录](docs/reports/assets/2026-11-30-real-features/run-logs-1440.png)
- [设置](docs/reports/assets/2026-11-30-real-features/settings-1440.png)
- [390 布局](docs/reports/assets/2026-11-30-real-features/environment-390.png)

## 测试与 CI

- Vitest 覆盖目录完整性/包引用安全、provider 解析、安装计划、Daidai 清单/哈希/下载 fake/安装器脚本/zip 校验/installed.json、路径检测与校验、手动标记、Appx 解析、命令构造（版本/全局/提权/缓存）、镜像内容生成与冲突、环境变量校验、配置方案 schema、日志筛选/轮转，以及渲染器 store/组件。
- Playwright Electron E2E 覆盖真实扫描、选择与安装确认、逐项设置校验、设置页底座状态与 Daidai 清单、Daidai 偏好/不可用态、安装位置保存/校验、镜像源临时写入/恢复、环境变量新增/删除与运行记录、配置方案保存/应用/删除、多来源/Appx 检测、手动标记、390 宽度无横向滚动与矮视口弹窗滚动。
- E2E 使用临时 `APPDATA`/`LOCALAPPDATA`/`USERPROFILE`/`HOME`、`DAIDAI_USER_DATA_DIR`、`DAIDAI_E2E_ENV_FILE`、`DAIDAI_E2E_DETECTION_FILE`、`DAIDAI_E2E_MANUAL_INSTALLED_FILE` 与 `DAIDAI_E2E_STORAGE_PATHS_FILE`（默认空检测清单，夹具路径以 `__E2E_ROOT__` 开头）隔离用户配置与注册表/开始菜单/Appx 夹具，并通过 `DAIDAI_E2E_SKIP_EXECUTABLE_PROBE=1`、`DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS=1`、`DAIDAI_E2E_SKIP_KNOWN_PATHS=1`、`DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY=1` 与临时 `SCOOP`/`SCOOP_GLOBAL`/`ChocolateyInstall` 让结果确定；不写真实用户配置，不读取真实注册表/开始菜单/Appx/安装目录，不执行真实安装/UAC/下载。
- GitHub Actions 在 Windows Server runner 上执行 `check`（typecheck / lint / test / build）和 `e2e` 两个 job；E2E 通过后构建 Windows x64 便携版，上传 `Daidai-Windows-portable`（exe + `SHA256SUMS.txt`）；E2E 失败时上传 `playwright-artifacts`。
- 真实安装/UAC/卸载/升级/网络失败/部分失败在 VMware Windows 11 隔离环境按 `docs/testing/vmware-windows11.md` 验收。
- 完整测试说明：`docs/TESTING.md`；VM 手册：`docs/testing/vmware-windows11.md`。

## 当前限制与下一步

项目级待办、优先级与验收索引见 [TODO.md](TODO.md)。

- Daidai 首批只有 5 个固定版本清单；清单版本固定，升级需要发布新清单，未提供版本的软件在 Daidai 偏好下不可用。
- Daidai installer 安装的软件不在应用内卸载，需在 Windows 应用列表操作；portable 支持应用内卸载。
- Daidai portable 不会自动写入 PATH；需要时在环境变量页手动添加安装目录。
- 真实安装/UAC/下载/卸载/升级只在 VM 验收；CI 与宿主机 E2E 不执行真实系统写入。
- 持续用 `scoop info` / `choco info` 校验候选包名；安装前已做运行时校验，但目录仍可能随上游仓库变化。
- 增加安装失败后的回滚/重试策略；当前单项失败会继续后续项，已完成项保留。
- 完善 Windows 代码签名与自动更新。
- 安装位置：Scoop 根/全局根、`ChocolateyInstall` 已安装后只读；Scoop 缓存通过 `SCOOP_CACHE` 注入（实验性），Chocolatey 缓存只对 Daidai 安装/升级命令生效，不写全局 `chocolatey.config`。
- Appx 检测只覆盖当前用户且仅映射 4 个目录项；VS Code 的 appx 只能证明存在，不证明 Store 渠道；Store Python 包名含版本前缀。
- Node LTS 与 Current 共用 `node.exe`；仅 PATH 探测时保留目录顺序第一项（LTS），如需区分 Current 请通过 Scoop/Chocolatey/Daidai 包列表或单项设置。

## 开源协议

本项目采用 GNU General Public License v3.0 only（`GPL-3.0-only`）授权。完整条款见 [LICENSE](LICENSE)。

Copyright (C) 2026 PYmili

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, version 3.

## 文档

- 项目 TODO：[TODO.md](TODO.md)
- P1 核心能力计划/验收：`docs/plans/2026-12-05-p1-core-capabilities.md`、`docs/reports/2026-12-05-p1-core-capabilities.md`
- 包管理底座决策：`docs/decisions/0001-package-managers.md`
- 已安装检测决策：`docs/decisions/0002-installed-software-detection.md`
- 已安装检测计划/验收：`docs/plans/2026-11-30-installed-software-detection.md`、`docs/reports/2026-11-30-installed-software-detection.md`
- 真实功能计划/验收：`docs/plans/2026-11-30-real-environment-features.md`、`docs/reports/2026-11-30-real-features.md`
- 真实功能 UI 规格：`docs/design/2026-11-30-real-features-ui.md`
- 测试入口：`docs/TESTING.md`
- VMware Windows 11 测试手册：`docs/testing/vmware-windows11.md`
- 测试基础设施计划/实施记录：`docs/plans/2026-11-30-testing-infrastructure.md`、`docs/reports/2026-11-30-testing-infrastructure.md`
- 便携版打包计划/实施记录：`docs/plans/2026-11-30-portable-packaging.md`、`docs/reports/2026-11-30-portable-packaging.md`
- 包管理契约计划/验收：`docs/plans/2026-11-29-package-manager-contract.md`、`docs/reports/2026-11-29-package-manager-contract.md`
- Daidai 基座计划/验收：`docs/plans/2026-11-29-daidai-provider.md`、`docs/reports/2026-11-29-daidai-provider.md`
- 初始化计划：`docs/plans/2026-11-29-init-dev-environment.md`
- 初始化验收报告：`docs/reports/2026-11-29-init-acceptance.md`
- TypeScript/项目规范：`docs/CONVENTIONS.md`
- 设计方向：`docs/design/daidai-ui-direction.md`
- AI 协作说明：`CLAUDE.md`
