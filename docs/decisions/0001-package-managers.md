# ADR 0001：使用 Scoop、Chocolatey 与 Daidai 内置基座

- 状态：已接受（Accepted）
- 日期：2026-11-29
- 决策者：项目所有者
- 关联计划：`docs/plans/2026-11-29-package-manager-contract.md`、`docs/plans/2026-11-29-daidai-provider.md`
- 关联验收：`docs/reports/2026-11-29-package-manager-contract.md`、`docs/reports/2026-11-29-daidai-provider.md`

## 背景

Daidai 的安装动作需要一个 Windows 包管理底座。候选包括 winget、Scoop、Chocolatey。项目所有者决定：

- 使用 **Scoop + Chocolatey** 作为外部底座。
- 增加 **Daidai 自带的内置直装基座**，作为与其他底座完全不同的第一方方案。
- 不使用 winget。

现状：

- 当前开发机未安装 Scoop / Chocolatey；`winget` 存在，但按本决策不纳入底座。
- Scoop 默认用户级安装（`%USERPROFILE%\scoop`，无需管理员）。
- Chocolatey 默认机器级安装（`C:\ProgramData\chocolatey`，需要管理员/UAC）。
- Daidai 基座内置在应用内，当前只做只读状态检测；下载、哈希校验、静默安装/解压尚未实现。

## 决策

1. **底座**：Scoop（用户级）、Chocolatey（机器级）、Daidai（内置直装 + 清单）；不接入 winget。
2. **选择粒度**：全局偏好 `auto | scoop | chocolatey | daidai`，并支持单项覆盖；单项覆盖优先于全局偏好。
3. **自动映射**：`auto` 只使用 Scoop/Chocolatey 的类型默认与回退；Daidai **仅手动选择**，不参与自动映射。显式偏好/单项覆盖不回退，缺包时返回“不可用”。
4. **Daidai 安装模型**：内置直装 + 清单。Daidai 下载官方安装包/便携包，按清单校验版本/哈希，执行静默安装或解压；不依赖 Scoop/Chocolatey。清单、下载、哈希与安装引擎尚未实现。
5. **Daidai 权限**：按软件声明 `user` 或 `machine` 作用域；`user` 安装到 Daidai 管理目录，`machine` 安装需要显式 UAC。当前检测只读取用户数据目录下的存储。
6. **外部底座安装**：后续实现应用内一键安装；必须明确展示官方安装来源与影响，由用户点击触发；Scoop 用户级，Chocolatey 触发 UAC；不静默安装。
7. **当前切片**：只读检测 + provider 契约（命令构造/输出解析/解析器/单测/IPC/设置页），不执行下载、安装、卸载、升级或 UAC。

## 默认映射

| 软件类别     | 自动首选   | 理由                                                                |
| ------------ | ---------- | ------------------------------------------------------------------- |
| 运行时       | Scoop      | 用户级、无需 UAC、便于多版本                                        |
| 版本与包管理 | Scoop      | CLI 工具为主，用户级安装                                            |
| 编辑器与终端 | Scoop      | extras 提供 vscode / windows-terminal，pwsh 在主桶                  |
| 构建工具     | Scoop      | CLI 工具为主，升级简单                                              |
| 容器与数据库 | Chocolatey | 需要系统服务/安装器/管理员权限（Docker Desktop、PostgreSQL、Redis） |

Daidai 不参与自动映射；用户在全局偏好或单项覆盖中手动选择后才使用。只有 Daidai 清单引用的软件在 auto 下会返回“需要手动选择 Daidai”。

候选外部包引用（**实现安装前必须用 `scoop info` / `choco info` 校验**）：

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

## Daidai 内置基座

- 引用类型：`DaidaiPackageRef extends PackageRef`，字段 `strategy: installer | portable`、`scope: user | machine`。
- 目录里为每个软件保存 Daidai 清单键与 scope/strategy；这些是**计划中的候选引用**，真实 manifest、下载地址与哈希尚未接入。
- 检测：`mode: 'builtin'`、`installed: true`、`version` 取应用版本、路径为用户数据目录下的 `packages`；设置页显示“内置”。
- 已安装存储：未来引擎写 `installed.json`；当前只读解析器在文件存在时读取，不存在时返回空列表。
- 仅手动：`AUTO_PROVIDER_IDS = ['scoop', 'chocolatey']`；Daidai 不参与 auto 默认或回退。
- 权限：`scope: machine` 的包在解析结果里标记需要 UAC；`user` 包不需要。真正的提权安装尚未实现。

## 架构

```
src/shared/
  package-managers.ts      provider/包引用/状态/解析结果类型（含 DaidaiPackageRef）
  package-resolution.ts    纯函数：全局偏好 + 单项覆盖 + 自动回退（Daidai 仅手动）
  ipc.ts                   通道常量
  result.ts                Result<T> 契约

src/main/services/package-managers/
  command.ts               execFile 封装、where.exe、Scoop cmd 包装
  scoop.ts                 检测、导出解析、命令构造
  chocolatey.ts            检测、列表解析、命令构造
  daidai.ts                内置状态、store 路径、installed.json 只读解析
  index.ts                 并行检测与已安装包汇总（含 Daidai 上下文）
src/main/ipc/package-managers.ts
src/preload/                window.api.packageManagers
src/renderer/src/
  stores/package-managers.ts  偏好 + 检测状态
  views/SettingsView.vue      三个底座、只读检测、自动映射说明
  components/environment/*    列表与清单中的底座徽标
```

## 安全与权限

- 所有安装/卸载最终必须走白名单包引用，禁止把渲染器传来的任意字符串拼进命令。
- 外部底座使用 `execFile`/`spawn` + 参数数组；Scoop 的 `.cmd` 通过固定的 `cmd.exe /d /s /c scoop ...` 包装，参数先做安全字符校验。
- Chocolatey 与 Daidai `machine` scope 需要管理员权限；实现时必须逐次明确 UAC，不默认以管理员启动整个应用。
- Daidai 直装未来必须校验官方来源、版本与哈希/签名；不得信任清单里的任意 URL。
- 检测命令只读；不修改系统。测试不得执行真实 Scoop/Chocolatey 命令，也不得执行真实 Daidai 下载/安装。
- 包名、版本和体积的示例数据不得与真实探测结果混用。

## 风险与待验证

- Daidai 的 manifest、下载地址、哈希、静默参数与安装引擎尚未实现；当前引用只是候选键。
- 外部包名需要真机校验；当前开发机 Scoop/Chocolatey 都未安装。
- 中国网络下 `get.scoop.sh`、`community.chocolatey.org`、bucket/官方下载源可能较慢；一键安装需要镜像/代理策略。
- Chocolatey 与 Daidai `machine` scope 的 UAC 与用户取消路径需要专门验收。
- 真实已安装状态接入后，软件列表的示例“已安装”必须整体替换，不能保留混合状态。
- 单项覆盖的 UI 尚未实现；本轮只落地解析器与数据模型。

## 后果

- 软件目录从单一 `installed` 状态扩展为 provider → 包引用 + 默认 provider；Daidai 是第三类内置 provider。
- 新增共享类型、主进程 Daidai provider、检测上下文、设置页第三个底座与测试；安装引擎仍待实现。
- auto 永不选择 Daidai；强制/手动选择 Daidai 时按每个包的 scope 标记是否需要 UAC。
- 强制选择某 provider 时，缺少对应包会被明确标为不可用，而不是静默换源。

## 实现状态

- 2026-11-29：Scoop/Chocolatey 契约、只读检测、IPC、设置页、列表徽标与单测已完成。
- 2026-11-29：Daidai provider 契约、`DaidaiPackageRef`、内置只读状态、`installed.json` 解析、设置偏好/状态、列表徽标与单测已完成。
- 未实现：Daidai manifest/下载/哈希/静默安装/解压、外部底座一键安装、UAC 流程、真实已安装状态接入、单项覆盖 UI。
- 计划与验收：`docs/plans/2026-11-29-package-manager-contract.md`、`docs/reports/2026-11-29-package-manager-contract.md`、`docs/plans/2026-11-29-daidai-provider.md`、`docs/reports/2026-11-29-daidai-provider.md`。
- 2026-11-29：生产构建 inspector 设置页 0 FAIL / 0 WARN，环境页 0 FAIL / 1 WARN（元信息字号）；Electron 内置检测状态待真机截图。

## 2026-11-30 更新：真实安装与 UAC

- Scoop/Chocolatey 已接入真实应用内能力：底座一键安装、安装/卸载/升级队列、安装前 `scoop info` / `choco info` 校验、Scoop 用户级/全局范围、Chocolatey 与 Scoop 全局逐项 UAC。
- 真实已安装状态来自 `scoop export`、`choco list --local-only`、Daidai `installed.json` 与 `where.exe` 可执行文件探测；软件目录移除示例状态/版本/体积。
- 软件目录迁移到 `src/shared/catalog.ts`，约 78 项真实候选包引用；目录不包含 Daidai 清单，auto 仍永不选择 Daidai。全局偏好为 Daidai 时软件不可用，设置页提示切换。
- 逐项覆盖 UI 已实现：provider、版本锁定、Scoop 用户级/全局；Chocolatey 固定机器级，不提供虚假目录覆盖。
- 真实安装/UAC/卸载/升级只在 VMware Windows 11 中验收；CI 与宿主机 E2E 不执行。镜像源/环境变量 E2E 只写临时目录/临时 JSON。
- Daidai 直装引擎仍未实现：manifest、下载、哈希、解压、自定义目录与 `installed.json` 写入仍是后续目标。
- 计划与验收：`docs/plans/2026-11-30-real-environment-features.md`、`docs/reports/2026-11-30-real-features.md`。

## 2026-12-05 更新：直装引擎、安装位置与检测扩展

- Daidai 直装引擎已实现：`resources/daidai-manifests/*.json` 清单加载/校验、官方 HTTPS 下载、大小与 SHA-256 校验（可选 Authenticode 发布者）、NSIS/MSI 静默安装与 UAC（3010 视为成功、1223 取消不写记录）、zip 条目安全校验与解压、`installed.json` 原子写与版本 history；portable 支持应用内卸载，installer 卸载交给 Windows。
- 首批 5 个真实清单：7-Zip 26.06（NSIS/machine）、CMake 4.5.1（MSI/machine）、uv 0.13.13、Ninja 1.13.2、Node.js LTS 26.14.0（portable/user）。哈希已由官方文件复核；auto 仍永不选择 Daidai，只有手动偏好/单项覆盖使用。
- 安装位置自定义：检测 Scoop 用户/全局根、`ChocolateyInstall`、Scoop/Chocolatey 缓存目录；根目录仅底座未安装时可改，已安装时只读；缓存可改（Scoop `SCOOP_CACHE`、Chocolatey `--cache-location`）；偏好存 `<userData>/storage-paths.json`，UAC 取消/失败不写偏好，已有软件不移动。
- 已安装检测新增 `appx` 与 `manual` 来源；优先级 `package-manager > uninstall-registry > app-paths > executable > appx > start-menu > known-path > manual`。Appx 使用当前用户 `Get-AppxPackage -PackageTypeFilter Main`，不校验 WindowsApps 路径；手动标记持久化到 `manual-installed.json`，不伪造 provider。
- 便携版启动时优先把 userData 放到 `PORTABLE_EXECUTABLE_DIR/DaidaiData`，不可写回退 Electron 默认目录。
- 真实安装/UAC/下载仍只在 VMware Windows 11 验收；CI 与宿主机 E2E 不执行。计划/验收：`docs/plans/2026-12-05-p1-core-capabilities.md`、`docs/reports/2026-12-05-p1-core-capabilities.md`。
