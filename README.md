# Daidai

Windows 开发环境一键配置工具：图形化勾选软件、设置国内下载源、写入基础环境变量与配置文件，并通过配置方案在新机器上复现环境。

> **当前状态（v0.1.0 预览）**：工程初始化 + 应用外壳 + 包管理底座只读检测（Scoop / Chocolatey / Daidai）+ Electron E2E 与 Windows CI。安装/下载、镜像写入、环境变量与配置方案尚未接入；软件列表中的安装状态、版本和体积仍是示例数据。

![Daidai 环境配置界面](docs/reports/assets/2026-11-29/desktop.jpg)

## 技术栈

- Electron 44 + electron-vite 6 + Vite 8
- Vue 3.5 + TypeScript 5.9 + Vue Router 5 + Pinia 4
- Tailwind CSS v4 + shadcn-vue 风格组件（Reka UI）
- 包管理底座：Scoop + Chocolatey + Daidai 内置直装（只读检测与 provider 契约；安装未接入）
- Vitest + Vue Test Utils + Playwright（Electron E2E）
- electron-builder（Windows x64 / NSIS + portable）
- 本地字体：Public Sans + JetBrains Mono（Fontsource，离线可用）

## 包管理底座

- **Daidai 内置直装**（第一方）+ **Scoop**（用户级，无需管理员）+ **Chocolatey**（机器级，需要 UAC）；不接入 winget。
- Daidai 基座：内置直装 + 清单，不复用 Scoop/Chocolatey；按软件声明 `user`/`machine` 作用域。当前只读检测显示“内置”，manifest/下载/哈希/安装引擎尚未接入。
- 全局偏好：`自动 / Daidai / Scoop / Chocolatey`，并支持单项覆盖；自动模式只按 Scoop/Chocolatey 映射，Daidai 仅手动选择。
- 当前只读检测三个底座的安装状态/版本，并在软件列表展示解析后的底座；**不执行安装、卸载、升级或 UAC**。
- 当前开发机 Scoop/Chocolatey 均未安装；Daidai 状态在 Electron 中显示“内置”。应用内一键安装与 Daidai 安装引擎将在后续接入。
- 完整决策与候选包名：`docs/decisions/0001-package-managers.md`。
- 界面截图：[设置页](docs/reports/assets/2026-11-29/settings.jpg)、[Daidai 徽标与机器级锁](docs/reports/assets/2026-11-29/provider-daidai.png)、[强制 Scoop 的不可用提示](docs/reports/assets/2026-11-29/provider-scoop-warning.png)、[强制 Chocolatey 的管理员锁](docs/reports/assets/2026-11-29/provider-chocolatey.png)。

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
| `pnpm test:e2e`                                            | 构建后运行 Electron E2E（Playwright）      |
| `pnpm test -- src/renderer/src/stores/environment.spec.ts` | 运行单个测试文件                           |
| `pnpm format`                                              | Prettier 格式化                            |
| `pnpm build`                                               | 类型检查 + electron-vite 构建，输出 `out/` |
| `pnpm build:unpack`                                        | 构建并生成未打包目录，便于本地验证         |
| `pnpm build:portable`                                      | 构建 Windows x64 便携版，输出 `dist/`      |
| `pnpm build:win`                                           | 构建 Windows NSIS 安装包，输出 `dist/`     |

### 便携版

```bash
pnpm build:portable
```

输出 `dist/Daidai-<version>-portable.exe`，单文件、免安装，适合复制到 Windows 11 虚拟机直接运行。便携版仍按 Electron 默认把用户数据放在 `%APPDATA%` 下的应用目录；如需完全自包含，需要后续接入 `PORTABLE_EXECUTABLE_DIR` 数据目录策略。

GitHub Actions 在 CI 成功后自动构建并上传 `Daidai-Windows-portable` 工件，包含便携版 exe 和 `SHA256SUMS.txt`。

## 项目结构

```
src/shared/                跨进程契约：provider 类型、解析器、IPC 通道、Result
src/main/                  主进程：窗口、生命周期、IPC、包管理器检测服务
src/main/services/         scoop / chocolatey / daidai 检测、输出解析、命令构造（不执行安装）
src/main/ipc/              package-managers 只读 IPC handler
src/preload/               window.api 类型与暴露
src/renderer/src/
  components/layout/       应用外壳（侧栏、移动端导航、产品标识）
  components/environment/  环境配置业务组件（列表、清单、就绪度、弹窗）
  components/ui/           shadcn-vue 风格基础组件（Button/Input/Checkbox/Dialog）
  views/                   路由页面（环境配置、设置、占位页）
  stores/                  环境选择 + 包管理偏好/检测状态
  data/                    示例软件目录（接入系统探测后替换）
  lib/                     格式化与导航常量
  assets/main.css          设计令牌 + Tailwind 入口
tests/e2e/                 Playwright Electron E2E（临时用户目录）
playwright.config.ts       E2E 配置
docs/decisions/            ADR（架构决策记录）
docs/plans|design|reports  计划、设计方向、验收报告
docs/TESTING.md            测试入口（本地 / CI / VM）
docs/testing/              VMware Windows 11 手动验收手册
.github/workflows/ci.yml   Windows CI：check（typecheck/lint/test/build）+ e2e
```

渲染器使用 hash 路由（`createWebHashHistory`），保证生产环境 `file://` 下可直接工作。特权操作一律通过 `ipcMain.handle` + preload `window.api` 实现，渲染器不直接使用 Node。

## 设计与 UI

界面采用 design-taste-frontend 的 `data-terminal` 方向：单一中性深色底、卡片用明度分层、所有选中态使用同一条 1px 强调线、版本/体积使用等宽数字。完整令牌与布局说明见 `docs/design/daidai-ui-direction.md`，设计令牌只在 `src/renderer/src/assets/main.css` 中定义。

截图：

- [桌面 1440](docs/reports/assets/2026-11-29/desktop.jpg)
- [平板 768](docs/reports/assets/2026-11-29/tablet.jpg)
- [手机 390](docs/reports/assets/2026-11-29/mobile.jpg)
- [配置预览弹窗](docs/reports/assets/2026-11-29/dialog.png)

## 测试与 CI

- Vitest 覆盖 store 选择/筛选/汇总、体积格式化、就绪度组件，以及包管理器解析器、命令构造、输出解析、Daidai 内置状态/store 解析和偏好持久化。
- Playwright Electron E2E 覆盖启动、配置预览、设置页三底座检测、强制 Scoop 不可用提示、强制 Daidai 机器级锁；`pnpm test:e2e` 会先构建，并使用临时 `APPDATA`/`LOCALAPPDATA`，不污染真实用户目录。
- GitHub Actions 在 Windows Server runner 上执行 `check`（typecheck / lint / test / build）和 `e2e` 两个 job；E2E 通过后构建 Windows x64 便携版，上传 `Daidai-Windows-portable`（exe + `SHA256SUMS.txt`）；E2E 失败时上传 `playwright-artifacts`。Windows 11 兼容性用 VM 验收。
- 测试不执行真实 Scoop/Chocolatey 安装、Daidai 下载/安装、UAC 或系统写入；真实安装验收在 VMware Windows 11 隔离环境进行。
- 完整测试说明：`docs/TESTING.md`；VM 手册：`docs/testing/vmware-windows11.md`。

## 当前限制与下一步

- 实现 Daidai 内置清单、官方下载、哈希/签名校验、静默安装/解压与版本记录。
- 校验候选外部包名（`scoop info` / `choco info`），接入真实已安装状态并替换示例。
- 实现应用内一键安装 Scoop/Chocolatey（明确来源、UAC、取消路径）与安装队列、进度、失败回滚。
- 安装引擎接入后补真实安装/UAC/回滚的 E2E 与 VM 用例。
- 加入单项覆盖 UI、镜像源写入、环境变量/注册表写入、配置方案导入导出。
- 完善 Windows 代码签名与自动更新。

## 文档

- 包管理底座决策：`docs/decisions/0001-package-managers.md`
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
