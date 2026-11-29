# Daidai

Windows 开发环境一键配置工具：图形化勾选软件、设置国内下载源、写入基础环境变量与配置文件，并通过配置方案在新机器上复现环境。

> **当前状态（v0.1.0 预览）**：工程初始化 + 应用外壳。安装引擎、镜像写入、环境变量与配置方案尚未接入；界面中的安装状态、版本和体积是示例数据。

![Daidai 环境配置界面](docs/reports/assets/2026-11-29/desktop.jpg)

## 技术栈

- Electron 44 + electron-vite 6 + Vite 8
- Vue 3.5 + TypeScript 5.9 + Vue Router 5 + Pinia 4
- Tailwind CSS v4 + shadcn-vue 风格组件（Reka UI）
- Vitest + Vue Test Utils
- electron-builder（Windows x64 / NSIS）
- 本地字体：Public Sans + JetBrains Mono（Fontsource，离线可用）

## 快速开始

前置：Windows 10/11、Node.js >= 22、pnpm 12。

```bash
pnpm install
pnpm dev
```

`pnpm dev` 会同时启动渲染器 dev server 和 Electron 窗口；终端会打印渲染器地址，可用浏览器打开做纯前端调试。

## 常用命令

| 命令                                                       | 作用                                       |
| ---------------------------------------------------------- | ------------------------------------------ |
| `pnpm dev`                                                 | 开发模式（主进程 + 预加载 + 渲染器热更新） |
| `pnpm typecheck`                                           | 主进程/预加载 + 渲染器两套 TypeScript 检查 |
| `pnpm lint`                                                | ESLint                                     |
| `pnpm test`                                                | Vitest 全量测试                            |
| `pnpm test -- src/renderer/src/stores/environment.spec.ts` | 运行单个测试文件                           |
| `pnpm format`                                              | Prettier 格式化                            |
| `pnpm build`                                               | 类型检查 + electron-vite 构建，输出 `out/` |
| `pnpm build:unpack`                                        | 构建并生成未打包目录，便于本地验证         |
| `pnpm build:win`                                           | 构建 Windows NSIS 安装包，输出 `dist/`     |

## 项目结构

```
src/main/                 主进程：窗口、生命周期、后续安装/镜像/环境变量服务
src/preload/              上下文桥：window.api 类型边界（当前为空）
src/renderer/src/
  components/layout/      应用外壳（侧栏、移动端导航、产品标识）
  components/environment/ 环境配置业务组件（列表、清单、就绪度、弹窗）
  components/ui/          shadcn-vue 风格基础组件（Button/Input/Checkbox/Dialog）
  views/                  路由页面
  stores/                 Pinia 环境选择状态
  data/                   示例软件目录（接入系统探测后替换）
  lib/                    格式化与导航常量
  assets/main.css         设计令牌 + Tailwind 入口
docs/plans|design|reports 计划、设计方向、验收报告
.github/workflows/ci.yml  Windows CI：typecheck / lint / test / build
```

渲染器使用 hash 路由（`createWebHashHistory`），保证生产环境 `file://` 下可直接工作。特权操作后续一律通过 `ipcMain.handle` + preload `window.api` 实现，渲染器不直接使用 Node。

## 设计与 UI

界面采用 design-taste-frontend 的 `data-terminal` 方向：单一中性深色底、卡片用明度分层、所有选中态使用同一条 1px 强调线、版本/体积使用等宽数字。完整令牌与布局说明见 `docs/design/daidai-ui-direction.md`，设计令牌只在 `src/renderer/src/assets/main.css` 中定义。

截图：

- [桌面 1440](docs/reports/assets/2026-11-29/desktop.jpg)
- [平板 768](docs/reports/assets/2026-11-29/tablet.jpg)
- [手机 390](docs/reports/assets/2026-11-29/mobile.jpg)
- [配置预览弹窗](docs/reports/assets/2026-11-29/dialog.png)

## 测试与 CI

- Vitest 覆盖 store 选择/筛选/汇总逻辑、体积格式化和就绪度组件。
- GitHub Actions 在 Windows 上执行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build`。
- 当前没有 E2E；安装引擎接入后再补 Electron/Playwright 流程测试。

## 当前限制与下一步

- 接入主进程系统探测：替换 `src/renderer/src/data/catalog.ts` 的示例状态。
- 实现安装队列、下载源、静默安装参数、进度与失败回滚。
- 实现镜像源写入、环境变量/注册表写入、配置方案导入导出。
- 完善 Windows 代码签名与自动更新。

## 文档

- 开发计划：`docs/plans/2026-11-29-init-dev-environment.md`
- 验收报告：`docs/reports/2026-11-29-init-acceptance.md`
- TypeScript/项目规范：`docs/CONVENTIONS.md`
- 设计方向：`docs/design/daidai-ui-direction.md`
- AI 协作说明：`CLAUDE.md`
