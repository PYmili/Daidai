# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目定位

Daidai 是面向 Windows 的开发环境一键配置工具：图形化勾选软件、设置国内下载源、安装后写入基础环境变量与配置文件，并通过配置方案复现环境。

**当前状态**：应用外壳 + 真实软件目录（约 78 项）+ 多来源已安装检测（包管理器 / 卸载注册表 / App Paths / 执行文件 / 开始菜单 / 已知安装目录 / Appx / 手动标记）+ Scoop/Chocolatey 底座一键安装与 UAC + Daidai 内置直装引擎（首批 5 个真实清单）+ 安装/卸载/升级队列 + 逐项版本/范围设置 + 安装位置自定义 + 镜像源/用户环境变量/配置方案/运行记录四个真实页面 + 便携版 `DaidaiData` 数据目录 + Electron E2E/Windows CI。真实安装/UAC/下载只在 VM 验收，CI 与宿主机 E2E 不执行。

## 包管理底座（已决策）

- 使用 **Daidai 内置直装**、**Scoop**（用户级，无 UAC）与 **Chocolatey**（机器级，需要管理员/UAC）；不接入 winget。
- Daidai 基座：内置直装 + 清单，不复用 Scoop/Chocolatey；按软件声明 `user`/`machine` scope。已实现清单加载/校验、官方 HTTPS 下载、SHA-256（可选 Authenticode 发布者）、安装器静默执行、zip 安全解压、`installed.json` 版本记录与 portable 卸载；首批清单为 7-Zip、CMake、uv、Ninja、Node.js LTS。安装器安装的软件需在 Windows 应用列表卸载。
- 全局偏好 `auto | daidai | scoop | chocolatey` + 单项覆盖；单项覆盖优先。`auto` **只**使用 Scoop/Chocolatey 的类型映射与回退；Daidai 仅手动选择。强制或覆盖不回退，缺包显示“不可用”。
- 默认映射：运行时/版本管理/编辑器/构建 → Scoop；容器/数据库 → Chocolatey。Daidai 不参与自动映射。
- Scoop/Chocolatey 已实现应用内一键安装、安装/卸载/升级、包校验与 UAC；Daidai 直装引擎已实现首批清单。开发宿主机和自动化测试不得执行真实安装/UAC/下载；真实验收只在 VM 中按手册执行。
- 外部包名是候选映射，安装前必须用 `scoop info` / `choco info` 校验；Daidai 引用是候选清单键。
- 完整决策：`docs/decisions/0001-package-managers.md`。

## 技术栈

- Electron 44 + electron-vite 6 + Vite 8 + TypeScript 5.9
- Vue 3.5 + Pinia 4 + Vue Router 5（渲染器使用 hash 路由）
- Tailwind CSS v4（`@tailwindcss/vite`）+ 手工落地的 shadcn-vue 风格组件（Reka UI）
- Public Sans + JetBrains Mono，经 Fontsource 本地打包，不依赖远程字体
- Vitest + Vue Test Utils；electron-builder 仅维护 Windows x64 / NSIS

## 常用命令

使用 pnpm（`packageManager: pnpm@12.21.0`，`.npmrc` 指向 npmmirror）。

- `pnpm install` — `postinstall` 会安装 Electron 二进制并重建原生依赖
- `pnpm dev` — 启动渲染器 dev server + Electron；终端会打印浏览器可访问的 URL
- `pnpm typecheck` — `tsc`（主进程/预加载/共享）+ `vue-tsc`（渲染器）
- `pnpm lint` / `pnpm format` — ESLint / Prettier（含 Tailwind 类排序）
- `pnpm test` — Vitest；单个文件用 `pnpm vitest run src/shared/package-resolution.spec.ts`
- `pnpm test:e2e` — 先 `pnpm build`，再用 Playwright 启动 Electron；使用临时 `APPDATA`/`LOCALAPPDATA`/`TEMP`
- `pnpm build` — 类型检查 + 构建到 `out/`
- `pnpm build:unpack` / `pnpm build:portable` / `pnpm build:win` — electron-builder 解包目录 / Windows 便携版 / NSIS 安装包
- `pnpm package:portable` — 只调用 electron-builder 生成便携版（CI 在 E2E 构建后复用 `out/`）
- 测试分层：Vitest（store、纯函数、命令构造、组件）+ Playwright Electron E2E（`tests/e2e/`）。新增测试前先确认依赖。

CI：`.github/workflows/ci.yml` 在 Windows 上跑 `check`（typecheck/lint/test/build）和 `e2e`（Playwright Electron）。E2E 通过后在同一 job 用 `pnpm package:portable` 打包 Windows x64 便携版，上传 `Daidai-Windows-portable`（exe + `SHA256SUMS.txt`）；E2E 失败时上传 `playwright-artifacts`。

## 架构

- `src/shared/` — 跨进程纯类型/纯函数：`catalog.ts`（约 78 项真实软件目录、分类、包引用；5 项含 Daidai 清单引用）、`package-managers.ts`（provider/包引用/状态/`DaidaiPackageRef`）、`package-resolution.ts`（全局偏好 + 单项覆盖 + 自动回退；auto 排除 Daidai）、`software-settings.ts`（逐项 provider/版本/范围）、`install-plan.ts`（白名单安装计划）、`install-job.ts`（任务/进度类型）、`environment-scan.ts`（已安装来源/证据/`manualItemIds`/`scanWarnings`）、`detection.ts`（检测规则、来源标签与优先级）、`daidai-manifest.ts` / `daidai-installed.ts`（清单与安装记录 schema/校验）、`daidai-ipc.ts`、`storage-paths.ts`、`manual-installed.ts`、`mirrors.ts`、`environment-vars.ts`、`presets.ts`、`runs.ts`、`system.ts`、`ipc.ts`、`result.ts`。不要从这里导入 main/renderer 代码。
- `src/main/index.ts` — 主进程入口：窗口（1360×860，最小 1080×720，深色背景；E2E 可通过 `DAIDAI_ALLOW_NARROW_WINDOW=1` 放宽）、应用标识 `com.pymili.daidai`、生命周期；在 app ready 前解析 userData（`DAIDAI_USER_DATA_DIR` > `PORTABLE_EXECUTABLE_DIR/DaidaiData` > Electron 默认，只读位置回退）；注册 system/package-manager/package-job/mirror/env/preset/log/dialog IPC。
- `src/main/services/package-managers/` — Scoop/Chocolatey/Daidai 检测、输出解析、安装/卸载/升级命令构造；`command.ts` 封装 `execFile`/`spawn`、`where.exe`、Scoop 的 `cmd.exe /c`、流式输出与 PATH 刷新；`storage-paths.ts` 检测/持久化 Scoop 根、`ChocolateyInstall` 与缓存目录，并在安全时应用到命令环境。
- `src/main/services/daidai/` — 直装引擎：`manifest-store.ts`（`resources/daidai-manifests/*.json` 加载/校验）、`download.ts`（流式下载 + SHA-256/大小校验）、`installer.ts`（NSIS/MSI 静默 + UAC + 3010/1223）、`archive.ts`（zip 条目校验/解压/strip/原子替换）、`installed-store.ts`（`installed.json` 原子写 + history）、`engine.ts`（安装/卸载/升级编排）。
- `src/main/services/` — `scan.ts`（底座 + 包管理器/Windows/Appx/手动标记证据 + PATH 合并，记录 `scanWarnings`）、`installed-apps.ts`（只读卸载注册表/App Paths/开始菜单/Appx 清单与纯匹配；E2E 夹具后端）、`manual-installed.ts`（手动标记持久化）、`user-data.ts`（便携版数据目录解析/可写回退）、`bootstrap.ts`（Scoop/Chocolatey 官方安装 + 路径偏好）、`elevation.ts`（固定脚本 + `Start-Process -Verb RunAs` + 1223 取消）、`install-job.ts`（顺序队列、包校验、UAC、Daidai 引擎、日志）、`mirrors/`（安全写入与备份）、`env.ts`（HKCU 变量/PATH；E2E 文件后端）、`presets.ts`、`runs.ts`、`system.ts`。
- `src/main/ipc/` — 按领域拆分的 handler：`system.ts`（含手动标记）、`package-managers.ts`（含 Daidai 清单摘要与安装位置）、`storage-paths.ts`、`packages.ts`、`mirrors.ts`、`env.ts`、`presets.ts`、`logs.ts`、`dialog.ts`；全部返回 `Result<T>` 并做运行时校验。
- `src/preload/index.ts` — `contextBridge` 暴露 `window.electron` 与 `window.api`；`window.api.{system,environment,manual,daidai,packageManagers,storagePaths,mirrors,env,presets,logs}`。类型在 `src/preload/api.d.ts`。
- `src/renderer/src/` — Vue 应用。`router/index.ts` 使用 `createWebHashHistory`；`stores/environment.ts`（选择/筛选/逐项设置）、`stores/package-managers.ts`（偏好/扫描）、`stores/jobs.ts`（安装进度）、`stores/mirrors.ts`、`stores/environment-vars.ts`、`stores/presets.ts`、`stores/run-logs.ts`；`views/` 包含环境配置、镜像源、环境变量、配置分享、运行记录、设置；`data/catalog.ts` 已删除。
- `tests/e2e/` — Playwright Electron E2E。`fixtures.ts` 把 `APPDATA`/`LOCALAPPDATA`/`USERPROFILE`/`HOME`/`TEMP`、`DAIDAI_E2E_ENV_FILE`、`DAIDAI_E2E_DETECTION_FILE`、`DAIDAI_E2E_MANUAL_INSTALLED_FILE` 与 `DAIDAI_E2E_STORAGE_PATHS_FILE` 重定向到临时目录/文件，检测夹具路径以 `__E2E_ROOT__` 开头，默认空清单；`app.spec.ts` 覆盖真实扫描、逐项设置、镜像写入、环境变量、配置方案、多来源/Appx 检测、手动标记、安装位置、Daidai 清单、390 布局；`screenshots.spec.ts` 仅在 `DAIDAI_CAPTURE_SCREENSHOTS=1` 时生成验收截图。`playwright.config.ts` 串行执行。
- 软件列表的“底座”列由 `resolvePackageProvider()` 计算；全局偏好在设置页切换，单项覆盖在逐项设置弹窗中配置。
- 已安装检测证据来源与优先级：`package-manager > uninstall-registry > app-paths > executable > appx > start-menu > known-path > manual`；`scan.ts` 合并后写入 `InstalledSoftware.evidence`，手动标记只在无其他证据时生成条目，系统检测失败进入 `scanWarnings`，渲染器只消费结构化结果。
- `@`/`@renderer`/`@shared` 别名同时配置在 `electron.vite.config.ts`、`tsconfig.web.json`、`tsconfig.node.json` 与 `vitest.config.mts`；新增别名需同步。
- 构建：electron-vite 输出 `out/{main,preload,renderer}`，`package.json` 的 `main` 指向 `out/main/index.js`；electron-builder 打包到 `dist/`，`resources/**` 通过 `asarUnpack` 保持可写。
- CSP（`src/renderer/index.html`）为 `default-src 'self'`，并额外允许 `font-src 'self' data:`（Vite 会把小字体子集内联为 data URI）。远程请求仍被拦截；未来访问镜像源/清单要么走主进程，要么明确放宽 CSP。

## 关键约定

- **必须遵守** `docs/CONVENTIONS.md`：strict TS、禁止 `any`、type-only imports、IPC 返回 `Result`、系统命令用 `execFile`/`spawn` + 参数数组、渲染器不得导入 Node 模块、共享 IPC 类型放 `src/shared`。
- **包管理器操作**：必须经 provider 契约与目录白名单；渲染器只传 itemId/provider/version/scope，不得把包名、URL 或命令拼进 shell；Scoop 的 `.cmd` 用固定 `cmd.exe` 包装，Chocolatey 与 Scoop 全局逐项明确 UAC；测试不得执行真实包管理器/下载/安装命令。Daidai 仅手动选择，auto 永不选 Daidai；Daidai 安装只使用 `resources/daidai-manifests` 内的清单，SHA-256 是内容信任根，installer 卸载交给 Windows。
- **UI 方向**：`data-terminal`（见 `docs/design/daidai-ui-direction.md` 与 `docs/design/2026-11-30-real-features-ui.md`）。颜色/字体/圆角只在 `src/renderer/src/assets/main.css` 定义；强调色只用于 1px 选中线/焦点环；禁止渐变、发光、玻璃拟态、图标彩色底块、KPI 迷你折线；版本号/路径/变量值用等宽，正文不用等宽；桌面工具仍需在 1440/768/390 下无横向滚动。
- **真实数据**：软件目录只保留真实包引用；安装状态/版本来自 Scoop/Chocolatey/Daidai 列表、Windows 卸载注册表、App Paths、开始菜单、Appx、已知安装目录、`where.exe` 探测与用户手动标记。不要重新引入示例状态/版本/体积；Daidai 清单只覆盖首批 5 项，其他软件在 Daidai 偏好下必须明确不可用。
- **已安装检测**：检测全程只读，不写注册表/开始菜单、不执行安装/UAC；主来源优先级 `package-manager > uninstall-registry > app-paths > executable > appx > start-menu > known-path > manual`，每个软件最多保留 6 条证据。E2E 检测夹具默认空清单（`DAIDAI_E2E_DETECTION_FILE`），路径必须以 `__E2E_ROOT__` 开头，并设置 `DAIDAI_E2E_SKIP_EXECUTABLE_PROBE=1`、`DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS=1`、`DAIDAI_E2E_SKIP_KNOWN_PATHS=1`；不要用真实注册表/开始菜单/安装目录/包列表/Appx 做断言。Appx 检测不校验 `WindowsApps` 路径存在性。
- **安装位置**：路径偏好存 `<userData>/storage-paths.json`；Scoop 根/全局根、`ChocolateyInstall` 只在底座未安装时可改，已安装时只读展示；缓存目录可改（Scoop 通过 `SCOOP_CACHE` 注入，Chocolatey 通过 `--cache-location`）；不移动已有软件，UAC 取消/失败不写偏好。
- **便携版数据**：便携 exe 通过 `PORTABLE_EXECUTABLE_DIR/DaidaiData` 保存 userData；目录不可写时回退 Electron 默认 `%APPDATA%`，不阻断启动。
- **测试边界**：E2E 只驱动构建后的 Electron，不执行真实安装/卸载/升级/UAC；使用 `tests/e2e/fixtures.ts`，通过 `DAIDAI_USER_DATA_DIR`/`--user-data-dir`、临时 `APPDATA`/`LOCALAPPDATA`/`USERPROFILE`/`HOME` 与 `DAIDAI_E2E_ENV_FILE` 隔离用户数据；镜像源 E2E 只写临时目录。真实安装验收只在 VMware Windows 11 环境按 `docs/testing/vmware-windows11.md` 执行。新增 E2E 依赖需同步 lockfile；CI 用 `--frozen-lockfile`。便携版是免安装单 exe，但不等于数据便携；当前仍用 Electron 默认 `%APPDATA%`。
- **Windows only**：只维护 Windows x64 + NSIS；不要擅自恢复 macOS/Linux 打包配置或脚本。
- **Git 凭据**：`.env.local` 存 `GITHUB_TOKEN`，`scripts/github/git-askpass.sh` 读取它并作为 askpass，两者都已 gitignore。不要读取、打印、提交或用 `git add -f` 添加它们；推送用 `GIT_ASKPASS="$PWD/scripts/github/git-askpass.sh" GIT_TERMINAL_PROMPT=0 git push origin main`。不要给 Token 加 `VITE_` 前缀（会暴露给渲染器）。
- **打包标识**：appId `com.pymili.daidai`，productName `Daidai`，可执行名 `Daidai`；自动更新尚未接线。
- **shadcn-vue CLI 不适配本项目**：它不识别 `electron.vite.config.ts`，组件按最小集手工维护在 `components/ui/`，不要为了 CLI 改真实构建配置。
- 设计检查脚本产物写在 `.taste-skill/`（已 gitignore）；验收截图在 `docs/reports/assets/`。

## 文档

- 项目 TODO：`TODO.md`
- P1 核心能力计划/验收：`docs/plans/2026-12-05-p1-core-capabilities.md`、`docs/reports/2026-12-05-p1-core-capabilities.md`
- 决策：`docs/decisions/0001-package-managers.md`、`docs/decisions/0002-installed-software-detection.md`
- 已安装检测计划/验收：`docs/plans/2026-11-30-installed-software-detection.md`、`docs/reports/2026-11-30-installed-software-detection.md`
- 真实功能计划/验收：`docs/plans/2026-11-30-real-environment-features.md`、`docs/reports/2026-11-30-real-features.md`
- 真实功能 UI 规格：`docs/design/2026-11-30-real-features-ui.md`
- 测试入口：`docs/TESTING.md`
- VM 测试手册：`docs/testing/vmware-windows11.md`
- 测试基础设施计划/实施记录：`docs/plans/2026-11-30-testing-infrastructure.md`、`docs/reports/2026-11-30-testing-infrastructure.md`
- 便携版打包计划/实施记录：`docs/plans/2026-11-30-portable-packaging.md`、`docs/reports/2026-11-30-portable-packaging.md`
- 包管理契约计划/验收：`docs/plans/2026-11-29-package-manager-contract.md`、`docs/reports/2026-11-29-package-manager-contract.md`
- Daidai 基座计划/验收：`docs/plans/2026-11-29-daidai-provider.md`、`docs/reports/2026-11-29-daidai-provider.md`
- 初始化计划/验收：`docs/plans/2026-11-29-init-dev-environment.md`、`docs/reports/2026-11-29-init-acceptance.md`
- 规范：`docs/CONVENTIONS.md`
- 设计方向：`docs/design/daidai-ui-direction.md`
