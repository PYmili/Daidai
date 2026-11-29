# 验收报告：包管理底座契约与只读检测

- 日期：2026-11-29
- 结果：通过（0 blocker；1 条非阻断 WARN）
- 决策：`docs/decisions/0001-package-managers.md`
- 计划：`docs/plans/2026-11-29-package-manager-contract.md`

## 1. 命令与结果

| 命令                | 结果                                            |
| ------------------- | ----------------------------------------------- |
| `pnpm typecheck`    | 通过（node + web + shared）                     |
| `pnpm lint`         | 通过（0 error / 0 warning）                     |
| `pnpm format:check` | 通过                                            |
| `pnpm test`         | 通过：7 个测试文件，26 个用例                   |
| `pnpm build`        | 通过：`out/main`、`out/preload`、`out/renderer` |
| 生产构建 inspector  | 环境页 0 FAIL / 1 WARN；设置页 0 FAIL / 0 WARN  |

测试覆盖：

- `resolvePackageProvider()`：auto 默认、auto 回退、强制不回退、单项覆盖优先、Chocolatey 需要管理员、bucket 引用格式化。
- Scoop/Chocolatey 版本解析、`scoop export` JSON 解析、`choco list --limit-output` 解析、BOM 处理、安装/卸载/升级命令构造、非法包名拒绝。
- 包管理偏好持久化、浏览器预览降级、IPC 结果写入 store、错误处理。

测试没有执行真实 Scoop/Chocolatey 命令，没有修改系统。

## 2. 运行验收

开发模式（Vite + Electron）与生产构建（静态服务 + Chrome）均验证了渲染层：

- **设置页**：全局偏好“自动 / Scoop / Chocolatey”可切换并持久化；刷新检测；浏览器预览显示“浏览器预览”与降级说明。
- **自动模式**：运行时/包管理/编辑器/构建显示 Scoop；PostgreSQL/Docker 显示 Chocolatey；主按钮可用。
- **强制 Scoop**：Docker/PostgreSQL 显示“不可用”，已选 PostgreSQL 被计入不可用数量；主按钮禁用，标题区与安装清单均出现警告。
- **强制 Chocolatey**：所有条目显示 Chocolatey + 锁图标；屏幕阅读器文本“需要管理员权限”；主按钮可用。
- **移动端 390**：设置页堆叠、偏好/状态/映射可读；环境页底座显示在第二行；无横向溢出。
- **生产构建**：无 CSP/字体/控制台错误；环境页 0 FAIL，设置页 0 FAIL。
- 环境页的 1 条 WARN 是 56% 文本 <13px：主要由版本号、体积、状态、底座标签等 12px 元信息构成；主体名称/说明与设置页正文为 13px。按 app-screen 规则“11–12px 留给子行/元信息”，记录为非阻断。

## 3. 截图

- 环境配置（生产，自动映射）：`docs/reports/assets/2026-11-29/desktop.jpg`
- 平板 768：`docs/reports/assets/2026-11-29/tablet.jpg`
- 手机 390：`docs/reports/assets/2026-11-29/mobile.jpg`
- 设置页（生产）：`docs/reports/assets/2026-11-29/settings.jpg`
- 强制 Scoop 的不可用提示：`docs/reports/assets/2026-11-29/provider-scoop-warning.png`
- 强制 Chocolatey + 管理员锁：`docs/reports/assets/2026-11-29/provider-chocolatey.png`

## 4. 未验证 / 已知限制

- **Electron IPC 检测的运行截图未验证**：chrome-devtools 只能驱动独立 Chrome，无法附着 Electron 窗口；设置页在浏览器中验证的是“检测不可用”降级路径。IPC 代码已通过 typecheck，Scoop/Chocolatey 检测为简单只读命令；需要在 Electron 窗口中做一次真机确认。
- 当前开发机未安装 Scoop/Chocolatey，尚未验证“已安装/版本/路径”的真实检测展示。
- 没有执行安装/卸载/升级、应用内一键安装或 UAC。
- 软件列表的已安装状态/版本/体积仍是示例数据；未与 `scoop export` / `choco list` 的真实结果合并。
- 单项覆盖只有数据模型与解析器，行内控件未实现。
- 包名是候选映射；安装前需 `scoop info` / `choco info` 校验（如 `microsoft-windows-terminal`、`powershell-core`、Chocolatey `redis`）。
