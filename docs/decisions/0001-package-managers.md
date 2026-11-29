# ADR 0001：使用 Scoop 与 Chocolatey 作为安装底座

- 状态：已接受（Accepted）
- 日期：2026-11-29
- 决策者：项目所有者
- 关联计划：`docs/plans/2026-11-29-package-manager-contract.md`

## 背景

Daidai 的安装动作需要一个 Windows 包管理底座。候选包括 winget、Scoop、Chocolatey。项目所有者决定使用 **Scoop + Chocolatey**，不使用 winget。

现状：

- 当前开发机未安装 Scoop / Chocolatey；`winget` 存在，但按本决策不纳入底座。
- Scoop 默认用户级安装（`%USERPROFILE%\scoop`，无需管理员）。
- Chocolatey 默认机器级安装（`C:\ProgramData\chocolatey`，需要管理员/UAC）。
- 两者包名、版本和可用性不完全重叠；目录必须为每个软件保存 provider → 包引用的映射。

## 决策

1. **底座**：Scoop（用户级）与 Chocolatey（机器级）；不接入 winget。
2. **选择粒度**：全局偏好 `auto | scoop | chocolatey`，并支持单项覆盖；单项覆盖优先于全局偏好。
3. **自动映射**：按软件类型给出首选 provider；`auto` 模式下首选缺少该包时自动回退到另一个 provider。显式全局偏好或单项覆盖不回退，缺包时返回“不可用”。
4. **应用内一键安装**：后续实现。必须明确展示官方安装来源与影响，由用户点击触发；Scoop 用户级安装，Chocolatey 触发 UAC；不静默安装。
5. **当前切片**：只读检测 + provider 契约（命令构造/输出解析/解析器/单测/IPC），不执行安装、卸载、升级或 UAC。

## 默认映射

| 软件类别     | 首选 provider | 理由                                                                |
| ------------ | ------------- | ------------------------------------------------------------------- |
| 运行时       | Scoop         | 用户级、无需 UAC、便于多版本                                        |
| 版本与包管理 | Scoop         | CLI 工具为主，用户级安装                                            |
| 编辑器与终端 | Scoop         | extras 提供 vscode / windows-terminal，pwsh 在主桶                  |
| 构建工具     | Scoop         | CLI 工具为主，升级简单                                              |
| 容器与数据库 | Chocolatey    | 需要系统服务/安装器/管理员权限（Docker Desktop、PostgreSQL、Redis） |

候选包引用（**实现安装前必须用 `scoop info` / `choco info` 校验**）：

| 软件             | Scoop                     | Chocolatey                             |
| ---------------- | ------------------------- | -------------------------------------- |
| Node.js          | `nodejs-lts`              | `nodejs-lts`                           |
| Python           | `python`                  | `python`                               |
| .NET SDK         | `dotnet-sdk`              | `dotnet-sdk`                           |
| Git              | `git`                     | `git`                                  |
| pnpm             | `pnpm`                    | `pnpm`                                 |
| uv               | `uv`                      | `uv`（待校验）                         |
| VS Code          | `extras/vscode`           | `vscode`                               |
| Windows Terminal | `extras/windows-terminal` | `microsoft-windows-terminal`（待校验） |
| PowerShell 7     | `pwsh`                    | `powershell-core`（待校验）            |
| Docker Desktop   | 不提供（仅 CLI 包）       | `docker-desktop`                       |
| PostgreSQL       | 不提供（优先系统服务版）  | `postgresql`                           |
| Redis            | `redis`                   | `redis`（待校验）                      |
| CMake            | `cmake`                   | `cmake`                                |
| Ninja            | `ninja`                   | `ninja`                                |

只有单一 provider 有引用的软件，在对应 provider 被强制选择时显示“不可用”；`auto` 模式使用可用的一方。

## 架构

```
src/shared/
  package-managers.ts      provider/包引用/状态/解析结果类型
  package-resolution.ts    纯函数：全局偏好 + 单项覆盖 + 自动回退
  ipc.ts                   通道常量
  result.ts                Result<T> 契约

src/main/services/package-managers/
  command.ts               execFile 封装、where.exe、Scoop cmd 包装
  scoop.ts                 检测、导出解析、命令构造
  chocolatey.ts            检测、列表解析、命令构造
  index.ts                 并行检测与已安装包汇总
src/main/ipc/package-managers.ts
src/preload/                window.api.packageManagers
src/renderer/src/
  stores/package-managers.ts  偏好 + 检测状态
  views/SettingsView.vue      只读检测与全局偏好
  components/environment/*    列表中的底座徽标
```

## 安全与权限

- 所有安装/卸载最终必须走白名单包引用，禁止把渲染器传来的任意字符串拼进命令。
- 使用 `execFile`/`spawn` + 参数数组，不使用 shell 字符串；Scoop 的 `.cmd` 通过固定的 `cmd.exe /d /s /c scoop ...` 包装，参数先做安全字符校验。
- Chocolatey 操作需要管理员权限；实现时必须逐次明确 UAC，不默认以管理员启动整个应用。
- 检测命令只读；不修改系统。测试不得执行真实 Scoop/Chocolatey 命令。
- 包名、版本和体积的示例数据不得与真实探测结果混用。

## 风险与待验证

- 上述 Chocolatey/Scoop 包名需要真机校验；当前开发机两者都未安装。
- 中国网络下 `get.scoop.sh`、`community.chocolatey.org`、bucket 源可能较慢；一键安装需要镜像/代理策略。
- Chocolatey 的 UAC 与用户取消路径需要专门验收。
- 真实已安装状态接入后，软件列表的示例“已安装”必须整体替换，不能保留混合状态。
- 单项覆盖的 UI 尚未实现；本轮只落地解析器与数据模型。

## 后果

- 软件目录从单一 `installed` 状态扩展为 provider → 包引用 + 默认 provider。
- 新增共享类型、主进程 provider、IPC 与设置页检测；安装引擎仍待实现。
- 强制选择某 provider 时，缺少对应包会被明确标为不可用，而不是静默换源。

## 实现状态

- 2026-11-29：共享契约/解析器、Scoop/Chocolatey 只读检测、IPC、preload API、设置页、列表底座徽标与单元测试已完成。
- 未实现：安装/卸载/升级执行、应用内一键安装底座、UAC 流程、真实已安装状态接入、单项覆盖 UI。
- 计划与验收：`docs/plans/2026-11-29-package-manager-contract.md`、`docs/reports/2026-11-29-package-manager-contract.md`。
- 2026-11-29：生产构建 inspector 设置页 0 FAIL / 0 WARN，环境页 0 FAIL / 1 WARN（元信息字号）；Electron 检测 IPC 待真机截图。
