# 验收报告：Daidai 内置直装基座

- 日期：2026-11-29
- 结果：通过（0 blocker；1 条非阻断 WARN）
- 决策：`docs/decisions/0001-package-managers.md`
- 计划：`docs/plans/2026-11-29-daidai-provider.md`

## 1. 命令与结果

| 命令                  | 结果                                            |
| --------------------- | ----------------------------------------------- |
| `pnpm typecheck`      | 通过（node + web + shared）                     |
| `pnpm lint`           | 通过（0 error / 0 warning）                     |
| `pnpm format:check`   | 通过                                            |
| `pnpm test`           | 通过：8 个测试文件，31 个用例                   |
| `pnpm build`          | 通过：`out/main`、`out/preload`、`out/renderer` |
| 生产 inspector 设置页 | 0 FAIL / 0 WARN                                 |
| 生产 inspector 环境页 | 0 FAIL / 1 WARN（56% 元信息 <13px）             |

新增测试覆盖：

- `auto` 永不选择 Daidai；只有 Daidai 引用时 auto 返回“需要手动选择”。
- 强制 Daidai：`user` scope 不需要提权，`machine` scope 标记需要 UAC。
- Daidai 内置状态：`mode: builtin`、应用版本、store 路径。
- `installed.json` 解析（含 BOM、非法条目）。
- 偏好持久化支持 `daidai`。
- 浏览器预览降级与 IPC 结果写入 store。

测试与构建均未执行真实 Scoop/Chocolatey 命令，也未执行 Daidai 下载/安装。

## 2. UI 验收

- **设置页**：三个底座 Daidai / Scoop / Chocolatey；四个偏好“自动 / Daidai / Scoop / Chocolatey”；浏览器预览显示“浏览器预览”；自动映射说明 Daidai 不参与 auto。
- **环境页（手动 Daidai）**：全部条目显示 Daidai；`.NET SDK`、`PowerShell 7`、`Docker Desktop`、`PostgreSQL` 显示机器级锁标记与“需要管理员权限”无障碍文本；用户级条目无锁。
- **自动模式**：仍按 Scoop/Chocolatey 映射，Daidai 不被自动选择。
- **移动端 390**：四个偏好按钮单行可容纳；环境页底座显示在第二行；无横向溢出；0 控制台错误。
- **生产构建**：设置页 0 FAIL / 0 WARN；环境页仅保留既有的元信息字号 WARN。

截图：

- 设置页（含 Daidai）：`docs/reports/assets/2026-11-29/settings.jpg`
- 环境页 Daidai 徽标 + 机器级锁：`docs/reports/assets/2026-11-29/provider-daidai.png`
- 手机端 Daidai：`docs/reports/assets/2026-11-29/provider-daidai-mobile.png`
- 自动环境页：`docs/reports/assets/2026-11-29/desktop.jpg`

## 3. 未验证 / 已知限制

- **Electron 窗口内的 Daidai 内置状态未截图验证**：chrome-devtools 只能驱动独立 Chrome；设置页在浏览器中验证的是“浏览器预览”路径。主进程检测代码返回 `mode: builtin`、应用版本与 `app.getPath('userData')/packages`，待 Electron 真机确认显示“内置”。
- Daidai 的 manifest、官方下载 URL、哈希/签名校验、静默安装/解压、版本记录与回滚均未实现；当前目录中的 Daidai 引用只是计划中的候选键。
- `scope: machine` 的 UAC 安装流程未实现。
- 单项覆盖 UI 未实现。
- 软件列表的已安装状态/版本/体积仍是示例数据。
- 外部包名仍需真机校验。
- 未运行 `pnpm build:win`；Electron 检测 IPC 需要在真机窗口中点一次“刷新检测”确认。
