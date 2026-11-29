# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目定位

Daidai 是一个面向 Windows 的开发环境一键配置工具（Electron + Vue 3 + Vite + TypeScript）。目标能力：图形化勾选并安装软件、自动设置国内下载源、安装后写入基础环境变量与配置文件、通过分享/加载配置复现环境。

**当前状态**：仓库仍是 electron-vite 官方 `vue-ts` 模板，`src` 下只有示例代码（`ping` IPC 演示、版本号展示），上述业务功能均未实现。改动前先确认是在搭建新模块还是修改模板示例，不要假设安装/配置逻辑已存在。

## 常用命令

使用 pnpm（仓库有 `pnpm-lock.yaml` 和 `pnpm-workspace.yaml`）。

- `pnpm install` — 安装依赖；`postinstall` 会执行 `install-electron` 和 `electron-builder install-app-deps`
- `pnpm dev` — electron-vite 开发模式，主/预加载/渲染器均带热更新
- `pnpm typecheck` — 依次执行 `typecheck:node`（`tsc -p tsconfig.node.json`）和 `typecheck:web`（`vue-tsc -p tsconfig.web.json`）
- `pnpm lint` — ESLint（flat config，带 `--cache`）
- `pnpm format` — Prettier 格式化整个仓库
- `pnpm build` — 先 typecheck，再 `electron-vite build`，产物在 `out/`
- `pnpm build:win` — 完整构建 + electron-builder 生成 Windows NSIS 安装包，产物在 `dist/`
- `pnpm build:unpack` — 只做解包目录构建，便于本地验证打包结果

**测试**：仓库未配置任何测试框架（无 Vitest / Playwright / Electron 测试）。如需测试，必须先引入依赖并新增脚本；不存在可用的“运行单个测试”命令。

## 架构

electron-vite 三段式结构，三个进程目录共享 `electron.vite.config.ts`：

- `src/main/index.ts` — 主进程入口。创建 `BrowserWindow`、注册 `ipcMain`、管理应用生命周期。开发模式加载 `ELECTRON_RENDERER_URL`，生产模式加载 `../renderer/index.html`。
- `src/preload/index.ts` — 通过 `contextBridge` 向渲染器暴露两个全局对象：`window.electron`（来自 `@electron-toolkit/preload`）和 `window.api`（当前为空，是自定义 IPC 桥的入口）。类型声明在 `src/preload/index.d.ts`，`window.api` 目前为 `unknown`，新增 API 时需同步更新。
- `src/renderer/src/` — Vue 应用，入口 `main.ts` → `App.vue`；`@renderer` 别名指向此目录（同时配置在 `electron.vite.config.ts` 与 `tsconfig.web.json`，新增别名需两处同步）。
- 构建产物：`electron-vite` 输出到 `out/{main,preload,renderer}`，`package.json` 的 `main` 指向 `out/main/index.js`；electron-builder 再打包到 `dist/`，`files` 排除源码，`resources/**` 通过 `asarUnpack` 保持可写。

能力落点约定（与产品目标直接相关）：

- 安装软件、下载、写注册表/环境变量/配置文件等特权操作必须放在主进程，经 `ipcMain.handle` + preload 的 `api` 暴露给渲染器。`webPreferences` 中 `sandbox: false` 让 preload 可用 Node API，渲染器本身没有 Node 权限。
- 渲染器 `src/renderer/index.html` 有 CSP：`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`。远程 `fetch`、外链图片/脚本都会被拦截；未来访问镜像源、配置清单等网络请求要么走主进程，要么明确调整 CSP。
- 窗口内 `target="_blank"` 的链接由 `setWindowOpenHandler` 改用系统浏览器打开并拒绝新窗口。

## 中国网络环境

- `.npmrc` 将 registry、Electron 二进制、electron-builder binaries 全部指向 npmmirror。
- `electron-builder.yml` 的 `electronDownload.mirror` 同样使用 npmmirror；安装依赖时不要绕开这些镜像配置。
- `pnpm-workspace.yaml` 的 `allowBuilds` 只放行了 `electron-winstaller` 的构建脚本。
- 自动更新是模板占位：`publish.url` 和 `dev-app-update.yml` 仍为 `example.com`，未实际配置。

## 代码风格

- Prettier：单引号、无分号、`printWidth: 100`、无尾逗号；2 空格缩进、LF、文件末尾换行（`.editorconfig`）。
- ESLint flat config：TypeScript recommended + `eslint-plugin-vue` flat/recommended；Vue 组件的 `<script>` 必须带 `lang="ts"`（`vue/block-lang`），`multi-word-component-names` 已关闭，`require-default-prop` 已关闭。
- 类型检查按端拆分：主进程/预加载走 `tsconfig.node.json`，渲染器走 `tsconfig.web.json`（会 include `src/preload/*.d.ts`）。

## 调试

- 开发模式下 F12 开关 DevTools（`@electron-toolkit/utils` 的 `optimizer.watchWindowShortcuts`）。
- `.vscode/launch.json` 提供 `Debug Main Process`（electron-vite `--sourcemap`，开启 9222 远程调试端口）、`Debug Renderer Process`（attach 9222）以及 `Debug All` 组合配置。
