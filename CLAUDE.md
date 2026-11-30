# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目定位

Daidai 是面向 Windows 的开发环境一键配置工具：图形化勾选软件、设置国内下载源、安装后写入基础环境变量与配置文件，并通过配置方案复现环境。

**当前状态**：工程初始化 + 应用外壳 + 包管理底座只读检测 + Electron E2E/Windows CI。安装引擎、应用内底座安装/UAC、镜像写入、环境变量/注册表写入、配置方案导入导出均未实现；`src/renderer/src/data/catalog.ts` 是示例目录，安装状态/版本/体积不要当作真实系统探测结果。镜像源、环境变量、配置分享、运行记录仍是占位页；设置页已是真实的只读检测页。

## 包管理底座（已决策）

- 使用 **Daidai 内置直装**、**Scoop**（用户级，无 UAC）与 **Chocolatey**（机器级，需要管理员/UAC）；不接入 winget。
- Daidai 基座：内置直装 + 清单，不复用 Scoop/Chocolatey；按软件声明 `user`/`machine` scope。当前只有只读内置状态、目录引用和 `installed.json` 解析；manifest/下载/哈希/安装引擎未实现。
- 全局偏好 `auto | daidai | scoop | chocolatey` + 单项覆盖；单项覆盖优先。`auto` **只**使用 Scoop/Chocolatey 的类型映射与回退；Daidai 仅手动选择。强制或覆盖不回退，缺包显示“不可用”。
- 默认映射：运行时/版本管理/编辑器/构建 → Scoop；容器/数据库 → Chocolatey。Daidai 不参与自动映射。
- 当前只实现只读检测与命令构造；**不要执行安装/卸载/升级/UAC，也不要执行 Daidai 下载/安装**。应用内一键安装与 Daidai 安装引擎是后续目标。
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
- `pnpm test` — Vitest；单个文件用 `pnpm test -- src/shared/package-resolution.spec.ts`
- `pnpm test:e2e` — 先 `pnpm build`，再用 Playwright 启动 Electron；使用临时 `APPDATA`/`LOCALAPPDATA`/`TEMP`
- `pnpm build` — 类型检查 + 构建到 `out/`
- `pnpm build:unpack` / `pnpm build:portable` / `pnpm build:win` — electron-builder 解包目录 / Windows 便携版 / NSIS 安装包
- `pnpm package:portable` — 只调用 electron-builder 生成便携版（CI 在 E2E 构建后复用 `out/`）
- 测试分层：Vitest（store、纯函数、命令构造、组件）+ Playwright Electron E2E（`tests/e2e/`）。新增测试前先确认依赖。

CI：`.github/workflows/ci.yml` 在 Windows 上跑 `check`（typecheck/lint/test/build）和 `e2e`（Playwright Electron）。E2E 通过后在同一 job 用 `pnpm package:portable` 打包 Windows x64 便携版，上传 `Daidai-Windows-portable`（exe + `SHA256SUMS.txt`）；E2E 失败时上传 `playwright-artifacts`。

## 架构

- `src/shared/` — 跨进程纯类型/纯函数：`package-managers.ts`（provider/包引用/状态/`DaidaiPackageRef`/`AUTO_PROVIDER_IDS`）、`package-resolution.ts`（全局偏好 + 单项覆盖 + 自动回退；auto 排除 Daidai）、`ipc.ts`、`result.ts`。不要从这里导入 main/renderer 代码。
- `src/main/index.ts` — 主进程入口：窗口（1360×860，最小 1080×720，深色背景）、应用标识 `com.pymili.daidai`、生命周期；注册 `registerPackageManagerIpcHandlers()`。
- `src/main/services/package-managers/` — Scoop/Chocolatey 检测、输出解析、安装/卸载/升级命令构造（构造但不执行）；`daidai.ts` 提供内置状态、用户数据 store 路径与 `installed.json` 只读解析；`command.ts` 封装 `execFile`、`where.exe` 和 Scoop 的 `cmd.exe /c` 包装。
- `src/main/ipc/package-managers.ts` — 只读 IPC handler，返回 `Result<T>`；检测上下文传入应用版本与 Daidai store 路径。
- `src/preload/index.ts` — `contextBridge` 暴露 `window.electron` 与 `window.api`；`window.api.packageManagers.detect()` / `listInstalled()` 是当前唯一业务 API。类型在 `src/preload/api.d.ts`。
- `src/renderer/src/` — Vue 应用。`router/index.ts` 使用 `createWebHashHistory`；`stores/environment.ts` 管理选择/筛选/汇总；`stores/package-managers.ts` 管理全局偏好与检测状态；`views/SettingsView.vue` 显示三个底座与自动映射；`data/catalog.ts` 是示例数据与 provider 包引用（含 Daidai scope/strategy）。
- `tests/e2e/` — Playwright Electron E2E。`fixtures.ts` 启动构建后的应用并把 `APPDATA`/`LOCALAPPDATA`/`TEMP` 重定向到临时目录；`app.spec.ts` 覆盖启动、配置预览、设置检测、强制底座警告/机器级锁。`playwright.config.ts` 串行执行。
- 软件列表的“底座”列由 `resolvePackageProvider()` 计算；全局偏好在设置页切换，单项覆盖字段已支持但 UI 未实现。
- `@`/`@renderer`/`@shared` 别名同时配置在 `electron.vite.config.ts`、`tsconfig.web.json`、`tsconfig.node.json` 与 `vitest.config.mts`；新增别名需同步。
- 构建：electron-vite 输出 `out/{main,preload,renderer}`，`package.json` 的 `main` 指向 `out/main/index.js`；electron-builder 打包到 `dist/`，`resources/**` 通过 `asarUnpack` 保持可写。
- CSP（`src/renderer/index.html`）为 `default-src 'self'`，并额外允许 `font-src 'self' data:`（Vite 会把小字体子集内联为 data URI）。远程请求仍被拦截；未来访问镜像源/清单要么走主进程，要么明确放宽 CSP。

## 关键约定

- **必须遵守** `docs/CONVENTIONS.md`：strict TS、禁止 `any`、type-only imports、IPC 返回 `Result`、系统命令用 `execFile`/`spawn` + 参数数组、渲染器不得导入 Node 模块、共享 IPC 类型放 `src/shared`。
- **包管理器操作**：必须经 provider 契约与白名单包引用；不得把渲染器/用户字符串拼进命令；Scoop 的 `.cmd` 用固定 `cmd.exe` 包装，Chocolatey 与 Daidai `machine` scope 逐次明确 UAC；测试不得执行真实包管理器/下载/安装命令。Daidai 仅手动选择，auto 永不选 Daidai。
- **UI 方向**：`data-terminal`（见 `docs/design/daidai-ui-direction.md`）。颜色/字体/圆角只在 `src/renderer/src/assets/main.css` 定义；强调色只用于 1px 选中线/焦点环；禁止渐变、发光、玻璃拟态、图标彩色底块、KPI 迷你折线；版本号/体积/路径用等宽，正文不用等宽；桌面工具仍需在 1440/768/390 下无横向滚动。
- **示例数据**：界面中“已安装”状态、版本、体积均为示例；接入真实探测后整体替换 `catalog.ts`，不要把示例结果与真实结果混用。
- **测试边界**：E2E 只驱动构建后的 Electron，不执行真实安装/卸载/升级/UAC；使用 `tests/e2e/fixtures.ts`，不要把应用实例或真实 `%APPDATA%` 共享给测试。测试通过 `DAIDAI_USER_DATA_DIR` + `--user-data-dir` 隔离用户数据。真实安装验收只在 VMware Windows 11 环境按 `docs/testing/vmware-windows11.md` 执行。新增 E2E 依赖需同步 lockfile；CI 用 `--frozen-lockfile`。便携版是免安装单 exe，但不等于数据便携；当前仍用 Electron 默认 `%APPDATA%`。
- **Windows only**：只维护 Windows x64 + NSIS；不要擅自恢复 macOS/Linux 打包配置或脚本。
- **Git 凭据**：`.env.local` 存 `GITHUB_TOKEN`，`scripts/github/git-askpass.sh` 读取它并作为 askpass，两者都已 gitignore。不要读取、打印、提交或用 `git add -f` 添加它们；推送用 `GIT_ASKPASS="$PWD/scripts/github/git-askpass.sh" GIT_TERMINAL_PROMPT=0 git push origin main`。不要给 Token 加 `VITE_` 前缀（会暴露给渲染器）。
- **打包标识**：appId `com.pymili.daidai`，productName `Daidai`，可执行名 `Daidai`；自动更新尚未接线。
- **shadcn-vue CLI 不适配本项目**：它不识别 `electron.vite.config.ts`，组件按最小集手工维护在 `components/ui/`，不要为了 CLI 改真实构建配置。
- 设计检查脚本产物写在 `.taste-skill/`（已 gitignore）；验收截图在 `docs/reports/assets/`。

## 文档

- 决策：`docs/decisions/0001-package-managers.md`
- 测试入口：`docs/TESTING.md`
- VM 测试手册：`docs/testing/vmware-windows11.md`
- 测试基础设施计划/实施记录：`docs/plans/2026-11-30-testing-infrastructure.md`、`docs/reports/2026-11-30-testing-infrastructure.md`
- 便携版打包计划/实施记录：`docs/plans/2026-11-30-portable-packaging.md`、`docs/reports/2026-11-30-portable-packaging.md`
- 包管理契约计划/验收：`docs/plans/2026-11-29-package-manager-contract.md`、`docs/reports/2026-11-29-package-manager-contract.md`
- Daidai 基座计划/验收：`docs/plans/2026-11-29-daidai-provider.md`、`docs/reports/2026-11-29-daidai-provider.md`
- 初始化计划/验收：`docs/plans/2026-11-29-init-dev-environment.md`、`docs/reports/2026-11-29-init-acceptance.md`
- 规范：`docs/CONVENTIONS.md`
- 设计方向：`docs/design/daidai-ui-direction.md`
