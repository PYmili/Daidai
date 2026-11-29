# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目定位

Daidai 是面向 Windows 的开发环境一键配置工具：图形化勾选软件、设置国内下载源、安装后写入基础环境变量与配置文件，并通过配置方案复现环境。

**当前状态**：已完成工程初始化与应用外壳（应用内显示“示例本机”）。安装引擎、镜像写入、环境变量/注册表写入、配置方案导入导出均未实现；`src/renderer/src/data/catalog.ts` 是示例目录，不要把它当作真实系统探测结果。导航中的镜像源、环境变量、配置分享、运行记录、设置均为占位页。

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
- `pnpm typecheck` — `tsc`（主进程/预加载）+ `vue-tsc`（渲染器）
- `pnpm lint` / `pnpm format` — ESLint / Prettier（含 Tailwind 类排序）
- `pnpm test` — Vitest；单个文件用 `pnpm test -- src/renderer/src/stores/environment.spec.ts`
- `pnpm build` — 类型检查 + 构建到 `out/`
- `pnpm build:unpack` / `pnpm build:win` — electron-builder 解包目录 / NSIS 安装包
- 没有 E2E 测试；当前测试为 store、纯函数、组件级。新增测试前先确认依赖。

CI：`.github/workflows/ci.yml` 在 Windows 上跑 typecheck、lint、test、build。

## 架构

- `src/main/index.ts` — 主进程入口：窗口（1360×860，最小 1080×720，深色背景）、应用标识 `com.pymili.daidai`、生命周期。目前没有业务 IPC。
- `src/preload/index.ts` — `contextBridge` 暴露 `window.electron`（工具包 API）与 `window.api`（当前空对象）。`window.api` 的类型边界在 `src/preload/api.d.ts`；新增特权操作时在 `ipcMain.handle` 实现，并通过 here 暴露。
- `src/renderer/src/` — Vue 应用。`router/index.ts` 使用 `createWebHashHistory`；`stores/environment.ts` 管理选择、筛选、搜索和由目录计算出的下载/占用汇总；`data/catalog.ts` 是示例数据；`components/ui/` 是可按需修改的 shadcn 风格源码。
- `@`/`@renderer` 别名同时配置在 `electron.vite.config.ts` 和 `tsconfig.web.json`，新增别名需两处同步。
- 构建：electron-vite 输出 `out/{main,preload,renderer}`，`package.json` 的 `main` 指向 `out/main/index.js`；electron-builder 打包到 `dist/`，`resources/**` 通过 `asarUnpack` 保持可写。
- CSP（`src/renderer/index.html`）为 `default-src 'self'`，并额外允许 `font-src 'self' data:`（Vite 会把小字体子集内联为 data URI）。远程请求仍被拦截；未来访问镜像源/清单要么走主进程，要么明确放宽 CSP。

## 关键约定

- **必须遵守** `docs/CONVENTIONS.md`：strict TS、禁止 `any`、type-only imports、IPC 返回 `Result`、系统命令用 `spawn`/`execFile` + 参数数组、渲染器不得导入 Node 模块、共享 IPC 类型放 `src/shared`。
- **UI 方向**：`data-terminal`（见 `docs/design/daidai-ui-direction.md`）。颜色/字体/圆角只在 `src/renderer/src/assets/main.css` 定义；强调色只用于 1px 选中线/焦点环；禁止渐变、发光、玻璃拟态、图标彩色底块、KPI 迷你折线；版本号/体积/路径用等宽，正文不用等宽；桌面工具仍需在 1440/768/390 下无横向滚动。
- **示例数据**：界面中“已安装”状态、版本、体积均为示例；接入真实探测后整体替换 `catalog.ts`，不要把示例结果与真实结果混用。
- **Windows only**：只维护 Windows x64 + NSIS；不要擅自恢复 macOS/Linux 打包配置或脚本。
- **Git 凭据**：`.env.local` 存 `GITHUB_TOKEN`，`scripts/github/git-askpass.sh` 读取它并作为 askpass，两者都已 gitignore。不要读取、打印、提交或用 `git add -f` 添加它们；推送用 `GIT_ASKPASS="$PWD/scripts/github/git-askpass.sh" GIT_TERMINAL_PROMPT=0 git push origin main`。不要给 Token 加 `VITE_` 前缀（会暴露给渲染器）。
- **打包标识**：appId `com.pymili.daidai`，productName `Daidai`，可执行名 `Daidai`；自动更新尚未接线。
- **shadcn-vue CLI 不适配本项目**：它不识别 `electron.vite.config.ts`，组件按最小集手工维护在 `components/ui/`，不要为了 CLI 改真实构建配置。
- 设计检查脚本产物写在 `.taste-skill/`（已 gitignore）；验收截图在 `docs/reports/assets/`。

## 文档

- 计划：`docs/plans/2026-11-29-init-dev-environment.md`
- 验收：`docs/reports/2026-11-29-init-acceptance.md`
- 规范：`docs/CONVENTIONS.md`
- 设计方向：`docs/design/daidai-ui-direction.md`
