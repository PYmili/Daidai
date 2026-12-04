# P1 核心能力开发计划

> 分支：`feature/p1-core-capabilities`
> 基线：`main @ 40737cc`（工作区干净，远程同步）
> 状态：验收通过 / 待合并
> 结果：`docs/reports/2026-12-05-p1-core-capabilities.md` · UI 截图 `docs/reports/assets/p1-*.png`

## 1. 目标

完成 `TODO.md` 的 5 项 P1：Daidai 内置直装引擎（首批真实清单）、Scoop/Chocolatey 安装位置自定义、Windows Store/Appx 检测、便携软件手动标记、便携版数据目录。用户可以在不进入 VM 的情况下完成配置与检测；真实安装写入仍只在 VM 验收。

## 2. 范围

### 本次实现

- **P1-1 Daidai 直装引擎**：清单 schema 与运行时校验、官方 HTTPS 下载、SHA-256（安装器可选 Authenticode 发布者）校验、安装器静默执行、zip 便携包解压、UAC（machine scope）、`installed.json` 版本记录、卸载/升级路径；接入 3~5 个真实官方清单。
- **P1-2 安装位置自定义**：检测 Scoop 用户/全局根目录、`ChocolateyInstall`、缓存/下载目录；设置页选择、校验与持久化；首次 bootstrap 与安装命令应用；已安装软件不静默移动。
- **P1-3 Store/Appx 检测**：只读 `Get-AppxPackage` 枚举，映射到目录项，新增 `appx` 证据来源与优先级；E2E 夹具支持 Appx。
- **P1-4 手动标记**：持久化 `manual-installed.json`，设置弹窗内可标记/取消；新增 `manual` 证据来源；不伪造包管理器归属。
- **P1-5 便携数据目录**：识别 `PORTABLE_EXECUTABLE_DIR`，可写时把 userData/sessionData 放到 `DaidaiData`，不可写回退默认目录。

### 不在本次范围

- VM Windows 11 真实安装/UAC/卸载验收（按 `docs/testing/vmware-windows11.md` 另行执行，本计划只提供命令与清单）。
- 代码签名、自动更新、winget、Daidai 多源镜像/断点续传、安装器自定义安装目录。
- 迁移/移动已有 Scoop/Chocolatey 安装或已安装软件。
- Store 应用的安装/卸载；只做检测。
- 便携软件自动写入 PATH。

## 3. 核心设计

### 3.1 数据/状态

- `InstalledSource` 新增 `appx`、`manual`；优先级：`package-manager > uninstall-registry > app-paths > executable > appx > start-menu > known-path > manual`。手动标记作为兜底来源，不覆盖客观证据。
- `EnvironmentScan` 新增 `manualItemIds: readonly string[]`，用于 UI 展示/取消手动标记；手动证据只在没有其他证据时合并为已安装条目。
- 新增 `manual-installed.json`：`{ version: 1, itemIds: string[] }`，原子写入，只接受目录白名单 itemId。
- 新增 `storage-paths.json`：`{ version: 1, scoopRoot, scoopGlobalRoot, chocolateyRoot, scoopCachePath, chocolateyCachePath }`；null 表示跟随默认值。路径检测顺序：env > 配置文件（Scoop `%USERPROFILE%\.config\scoop\config.json`、Chocolatey `%ChocolateyInstall%\config\chocolatey.config`）> 默认值。
- 路径应用矩阵（官方语义）：Scoop 根/全局根、`ChocolateyInstall` 只在底座未安装时允许编辑；已安装时只读展示，避免已有 apps 失效。Scoop `cache_path` 已安装后可改（用户级）；Chocolatey `cacheLocation` 已安装后可改但需 UAC；不存在通用 `downloadLocation`，不暴露。
- Appx 映射：`windows-terminal → Microsoft.WindowsTerminal`、`powershell → Microsoft.PowerShell`、`python → PythonSoftwareFoundation.Python.*`、`vscode → Microsoft.VisualStudioCode`（仅证明存在，不证明 Store 渠道）；不按 `InstallLocation` 做文件存在性校验。
- 新增 `installed.json` 记录字段：`id/name/version/strategy/scope/installPath/installedAt/sha256/history[]`；兼容旧版只有 `id/version` 的读取。
- 清单 JSON 放 `resources/daidai-manifests/<id>.json`；`app.getAppPath()/resources/...` 兼容 dev 与 packaged（`resources/**` 已在 electron-builder 配置中）。

### 3.2 清单 schema（草案）

```ts
interface DaidaiManifest {
  schemaVersion: 1
  id: string
  name: string
  version: string
  strategy: 'installer' | 'portable'
  scope: 'user' | 'machine'
  arch: 'x64'
  url: string // 仅 https
  sha256: string // 64 hex
  sizeBytes: number
  silentArgs?: string[]
  installDirName?: string // 默认 id
  signaturePublisher?: string // 安装器可选 Authenticode 校验
  uninstall?: { file: string; args: string[] }
}
```

### 3.2.1 首批真实清单（SHA-256 已由主代理下载官方文件复核）

| item id    | 软件/版本       | 方式/范围                | 官方来源                                                                                | SHA-256          |
| ---------- | --------------- | ------------------------ | --------------------------------------------------------------------------------------- | ---------------- |
| `7zip`     | 7-Zip 26.06     | installer NSIS / machine | https://www.7-zip.org/a/7z2606-x64.exe                                                  | `9b697f65…f42ec` |
| `cmake`    | CMake 4.5.1     | installer MSI / machine  | https://cmake.org/files/v4.5/cmake-4.5.1-windows-x86_64.msi                             | `0041a258…2356`  |
| `uv`       | uv 0.13.13      | portable / user          | https://github.com/astral-sh/uv/releases/download/0.13.13/uv-x86_64-pc-windows-msvc.zip | `b656d0fe…576a`  |
| `ninja`    | Ninja 1.13.2    | portable / user          | https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-win.zip            | `07fc8261…dc65`  |
| `node-lts` | Node.js 26.14.0 | portable / user          | https://nodejs.org/dist/v26.14.0/node-v26.14.0-win-x64.zip                              | `3a86e25c…920c`  |

完整哈希见 `resources/daidai-manifests/*.json`。7-Zip 官方安装器实测无 Authenticode 签名，因此签名只作可选辅助，SHA-256 是主信任根。

### 3.3 API / 事件

| 通道                             | 方向   | 说明                                   |
| -------------------------------- | ------ | -------------------------------------- |
| `manual:list`                    | invoke | 读取手动标记与目录交集                 |
| `manual:set`                     | invoke | `{ itemId, installed }`，运行时校验    |
| `package-paths:get`              | invoke | 当前检测路径 + 偏好 + 可应用性         |
| `package-paths:set`              | invoke | 校验并原子写入偏好，应用到进程环境     |
| `package-paths:reset`            | invoke | 清空偏好                               |
| `packages:install`               | invoke | 支持 provider `daidai`，按清单执行     |
| `packages:uninstall` / `upgrade` | invoke | 扩展 `provider` 为 `PackageProviderId` |

### 3.4 安全与权限

- 下载只接受清单内的 HTTPS URL；拒绝重定向到非 HTTPS/非白名单主机之外的最终地址不做信任判断，以 SHA-256 为唯一内容信任根。
- 哈希不匹配立即删除临时文件并失败；安装器声明 `signaturePublisher` 时必须 `Get-AuthenticodeSignature` 为 Valid 且 Subject 包含发布者。
- 运行安装器/解压只使用清单参数数组；不接受渲染器传入 URL、命令、路径。
- machine scope 通过现有固定模板 UAC；取消码 1223 直接返回 cancelled，不写 `installed.json`。
- 路径偏好校验：绝对本地路径、非盘符根、非 Windows/Program Files/用户主目录根、可写；`ChocolateyInstall` 已安装后只读展示，不静默修改。
- E2E 只用临时目录与夹具文件，不执行真实下载/安装/UAC/包管理器命令。

## 4. 任务拆分

| 编号 | 任务             | 负责人                                            | 交付物                                         |
| ---- | ---------------- | ------------------------------------------------- | ---------------------------------------------- |
| M0   | 计划、分支、基线 | 主代理                                            | 本文件、基线测试结果                           |
| M1   | 便携数据目录     | 子代理 A                                          | `user-data` 解析、单测、E2E                    |
| M2   | Appx 检测        | 子代理 B                                          | 只读枚举、映射、夹具、测试                     |
| M3   | 手动标记         | 子代理 C                                          | 存储、IPC、store、弹窗 UI、E2E                 |
| M4   | 安装位置自定义   | 子代理 D                                          | 路径服务、bootstrap/命令应用、设置页、测试     |
| M5   | Daidai 直装引擎  | 子代理 E + 主代理                                 | 清单、引擎、installed.json、安装计划、UI、测试 |
| M6   | UI 设计检查      | 子代理 F（ui-ux-pro-max + design-taste-frontend） | 设计方向、组件审查、截图                       |
| M7   | 独立审查与验收   | 2 个未参与实现子代理                              | 审查发现、修复、验收报告                       |

## 5. 测试 / 压测 / 验收

### 测试

- 基线（改动前）：`pnpm test` 26 files / 156 tests 通过；`pnpm typecheck`、`pnpm lint` 通过。
- 单元：清单校验、哈希/URL/路径校验、installed.json 原子读写与兼容、Appx 解析与映射、手动标记解析/合并、路径检测/校验、便携目录解析优先级。
- 集成：scan 合并手动/Appx 证据；install plan 支持 daidai；jobs store 调用 daidai；Settings 页保存路径；Item 弹窗标记。
- E2E：Appx 夹具点亮；手动标记持久化与取消；路径设置保存（临时目录）；Daidai 清单在设置页可见、不可用状态清晰；390/393×420 无横向滚动。
- 负例：哈希不匹配、非 https URL、缺字段清单、路径为盘符根/不可写、手动标记未知 itemId、UAC 取消无记录。
- UI：chrome-devtools MCP 连接 dev/Electron，覆盖 1440/1024/768/390/393×420；截图写 `docs/reports/assets/`。
- 压测：不适用（桌面本地工具，无并发/吞吐目标）；以命令队列单测与 E2E 替代。

### 审查

- 两个未参与实现的审查代理：后端/安全契约 + 前端/可访问性；diff 范围为本分支全部提交。
- 发现分 blocker/major/minor，确认后修复并重跑；误报记录理由。

### UI 验收

- 视口：1440 / 1024 / 768 / 390 / 393×420。
- 关键场景：设置页路径区（默认/自定义/校验失败）、逐项弹窗手动标记（已安装/未安装/未托管）、Daidai 清单可用/不可用、Appx 来源标签。
- 边界：空路径、盘符根、不可写目录、长路径截断、弹窗滚动到底。

## 6. 验收标准

- [x] 5 项 P1 均有真实实现与测试，不引入示例数据/编造哈希。
- [x] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 通过。
- [x] `pnpm test:e2e` 通过，E2E 不执行真实安装/UAC/包管理器命令。
- [x] chrome-devtools UI 调试完成，1440/1024/768/390/393×420 无横向滚动。
- [x] 3~5 个真实清单的 URL/SHA-256 有官方来源，清单校验测试覆盖。
- [x] 文档：TODO 勾选、CLAUDE.md/README 同步、验收报告。
- [x] 审查 blocker/major 清零或登记明确不阻塞。

## 7. 风险与已发现问题

| 风险                                                   | 处理                                                  |
| ------------------------------------------------------ | ----------------------------------------------------- |
| 真实安装器行为只能 VM 验收                             | 引擎单测 + 清单哈希校验 + VM 手册；报告中明确未执行项 |
| Chocolatey 安装后修改 `ChocolateyInstall` 不受官方支持 | 已安装时只读展示；仅首次 bootstrap 应用               |
| Scoop 根目录变更可能使已有 apps 失效                   | 已安装时只读展示；仅未安装或与当前根一致时应用        |
| Appx 包名随版本变化                                    | 使用前缀/精确匹配 + 目录白名单；不确定项不接入        |
| 下载大文件耗时/网络失败                                | 临时文件 + 超时 + 失败清理；不在 E2E 触发             |
| 便携 exe 目录不可写                                    | 写探针失败回退默认 userData，并记录警告               |

## 8. 跟踪链接

- PR：待创建
- Issue：#2、#7（其余待创建）
- 平台门禁：Windows CI（typecheck/lint/test/build/e2e）
