# 开发计划：包管理底座契约与只读检测

- 日期：2026-11-29
- 状态：已实现（只读检测）；浏览器/生产 UI 验收通过，Electron 检测待真机
- 决策：`docs/decisions/0001-package-managers.md`
- 验收：`docs/reports/2026-11-29-package-manager-contract.md`
- 前置：开发环境初始化与应用外壳（`docs/reports/2026-11-29-init-acceptance.md`）

## 目标

把“Scoop + Chocolatey”的决策落成可继续开发的契约与只读能力：

1. 共享类型：provider、包引用、检测状态、解析结果、IPC 通道、`Result`。
2. 每个软件具备 Scoop/Chocolatey 包引用、默认 provider，并支持单项覆盖字段。
3. 纯函数解析器：全局偏好 + 单项覆盖 + 自动映射 + 自动回退。
4. 主进程 provider：Scoop/Chocolatey 检测、已安装包列表解析、安装/卸载/升级命令构造（不执行）。
5. IPC + preload：`window.api.packageManagers.detect()` / `listInstalled()`。
6. 设置页：全局偏好（自动/Scoop/Chocolatey）+ 两个底座的只读检测状态。
7. 软件列表显示解析后的底座徽标；Chocolatey 标记需要管理员。
8. 单元测试：解析器、命令构造、输出解析、偏好持久化。

## 范围

- `src/shared/*`：新增包管理器契约与解析器。
- `src/main/services/package-managers/*`：检测与命令构造。
- `src/main/ipc/package-managers.ts` + `src/main/index.ts`：注册只读 IPC。
- `src/preload/*`：暴露 `packageManagers` API。
- `src/renderer/src/data/catalog.ts`：增加 provider 包引用与默认 provider。
- `src/renderer/src/stores/package-managers.ts` + `views/SettingsView.vue` + 列表徽标。
- 配置：`@shared` 别名（electron-vite / tsconfig / vitest）。
- 文档：ADR、本计划、README/CLAUDE/CONVENTIONS 同步。

## 非目标

- 不执行真实安装、卸载、升级、UAC 或一键安装底座。
- 不接入真实已安装状态到软件列表（列表中的安装状态仍为示例）。
- 不实现单项覆盖的 UI 控件（解析器与数据模型已支持）。
- 不接入镜像源写入、环境变量或配置方案。
- 不运行 `pnpm dev` / `pnpm build:win` 做界面或安装包验收（需用户另行授权）。

## 任务拆分

| #   | 任务                            | 验证                            |
| --- | ------------------------------- | ------------------------------- |
| 1   | ADR + 计划                      | 文档审阅                        |
| 2   | 共享类型 / Result / 解析器      | `pnpm typecheck` + 解析器单测   |
| 3   | `@shared` 别名与 tsconfig       | typecheck、测试导入             |
| 4   | Scoop/Chocolatey 检测与命令构造 | 解析/命令单测（不执行真实命令） |
| 5   | IPC + preload 类型              | typecheck；浏览器预览降级       |
| 6   | 设置页与列表徽标                | typecheck/lint；UI 截图待授权   |
| 7   | 偏好持久化与 store 测试         | `pnpm test`                     |
| 8   | 文档同步                        | README/CLAUDE/CONVENTIONS       |

## 验收标准

- [x] `pnpm typecheck`、`pnpm lint`、`pnpm test` 通过。
- [x] 解析器覆盖：auto 首选、auto 回退、强制 provider 不回退、单项覆盖优先、Chocolatey 需要管理员。
- [x] 命令构造覆盖 Scoop bucket 路径与 Chocolatey 参数；非法包名被拒绝。
- [ ] 设置页在 Electron 中能显示两个底座的检测状态；浏览器预览显示“无法检测”。（浏览器预览已验证；Electron 检测待真机）
- [x] 软件列表徽标随全局偏好变化；Docker/PostgreSQL 在强制 Scoop 时显示不可用。
- [x] 测试不执行真实 Scoop/Chocolatey 命令，不修改系统。
- [x] 文档明确“只读检测，未实现安装/一键安装/UAC”。

## 验证记录

- 2026-11-29：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 通过；`pnpm test` 7 个文件 / 26 个用例通过。
- 2026-11-29：`pnpm build` 通过；生产构建 inspector 环境页 0 FAIL / 1 WARN（56% 元信息 <13px），设置页 0 FAIL / 0 WARN。
- 2026-11-29：dev + chrome-devtools 验证自动/强制 Scoop/强制 Chocolatey/移动端；强制 Scoop 时主按钮禁用且清单显示不可用警告。
- 未运行 `pnpm build:win`；未在 Electron 窗口中截图验证检测 IPC（待真机）。
- 完整报告：`docs/reports/2026-11-29-package-manager-contract.md`。

## 风险

- 包名是候选映射，安装阶段前需真机校验。
- 检测命令在未安装环境中应返回“未安装”而不是抛错到页面。
- Electron IPC 类型与 `@shared` 别名需同时配置主/预加载/渲染器；遗漏会导致构建期才暴露。
- 本轮不启动应用；如果 UI 布局有偏差，需用户在授权后做一次 dev 截图验收。
