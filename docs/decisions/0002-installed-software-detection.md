# 0002 已安装软件检测来源

- 状态：Accepted
- 日期：2026-11-30
- 关联：`docs/plans/2026-11-30-installed-software-detection.md`、Issue #5

## 背景

Daidai 原来的“已安装”判断只有三条来源：

1. Scoop / Chocolatey / Daidai 的包列表；
2. `where.exe` 查找可执行文件；
3. Scoop/Chocolatey shim 固定路径。

这对 CLI 工具足够，但 GUI 软件安装后经常不写 PATH，只在 Windows 卸载注册表、App Paths 或开始菜单登记。用户能看到图标、能正常启动，Daidai 却显示“未安装”，会诱导重复安装。

## 决策

采用**多来源、只读、可解释**的检测证据链：

| 来源                 | 采集方式                                       | 作用                                               |
| -------------------- | ---------------------------------------------- | -------------------------------------------------- |
| `package-manager`    | Scoop/Chocolatey 列表、Daidai `installed.json` | 归属与版本最可靠                                   |
| `uninstall-registry` | HKLM/HKCU 及 WOW6432Node 的 Uninstall 键       | GUI 安装器的主要登记处；提供版本/发行商            |
| `app-paths`          | HKLM/HKCU 及 WOW6432Node 的 App Paths          | 不写 PATH 也能通过 ShellExecute/`Win+R` 启动的程序 |
| `start-menu`         | 用户/公共开始菜单 `.lnk` 的 `TargetPath`       | 用户实际可点击的 GUI 入口                          |
| `known-path`         | 目录规则中的精确路径 + 环境变量展开            | 便携/用户级安装、未登记但文件存在                  |
| `executable`         | `where.exe`                                    | CLI 工具                                           |

### 优先级

显示主来源固定为：

`package-manager` > `uninstall-registry` > `app-paths` > `executable` > `start-menu` > `known-path`

包管理器永远优先；同一软件可以保留多条证据，逐项设置弹窗展示完整证据链。行内只显示主来源，避免 140px 状态列被 `+N` 挤压。

### 匹配与误报控制

- 只匹配软件目录白名单中的检测规则；不按任意用户输入、不按文件名模糊扫描全盘。
- DisplayName 先做 NFKD、去重音、小写、标点转空格，再做**完整 token 序列**匹配；禁止裸子串。`Visual Studio` 不会命中 `Visual Studio Code`。
- 短名/通用名要求发行商匹配（如 Everything → voidtools、Cursor → Anysphere、MySQL → Oracle）。
- 维护排除项：MySQL Shell/Installer/Workbench 不命中 MySQL；MongoDB Compass 不命中 MongoDB；VS Code Insiders 不命中稳定版；Windows PowerShell 不命中 PowerShell 7。
- 证据必须可验证：App Paths 目标文件存在；开始菜单目标文件存在且不是卸载/更新器；卸载项至少 `InstallLocation` 或可执行 `DisplayIcon` 指向存在的本地路径；已知路径存在。
- 32/64 位、HKCU/HKLM、多个开始菜单快捷方式去重；每个软件最多保留 6 条证据。
- 注册表/快捷方式中的路径只作为数据展示，不执行；拒绝 UNC/网络路径，避免扫描阻塞。

### 非目标

- 不接入 winget；不改变包管理器 provider 语义。
- 不接入 Windows Store/Appx（`Get-AppxPackage`）；Windows Terminal 等仍可由 `wt.exe`、开始菜单或已知路径识别。
- 不做“手动标记为已安装”；便携版/绿色版如果完全没有系统登记，仍可能漏检，后续单独评估。
- 不在宿主机或 CI 执行真实安装、卸载、UAC、注册表写入；检测全部只读。

## 后果

- 新增一次 PowerShell 5.1 只读查询（Uninstall + App Paths + 开始菜单），本机量级约 1–2s；与包管理器列表并行，失败只降级为 `scanWarnings`。
- PowerShell 使用 `-EncodedCommand`（UTF-16LE Base64）和 UTF-8 输出，避免多行脚本/中文乱码。
- E2E 通过 `DAIDAI_E2E_DETECTION_FILE` 注入临时清单，并设置 `DAIDAI_E2E_SKIP_EXECUTABLE_PROBE=1`、`DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS=1`、`DAIDAI_E2E_SKIP_KNOWN_PATHS=1`，不读取真实注册表/开始菜单/安装目录/包列表。
- 已安装状态与“包管理器归属”保持两个维度：系统识别到的软件显示“已安装”，但没有 provider 时不提供应用内升级/卸载。
- 已知限制：Node LTS/Current 共用 `node.exe`（PATH 探测按 probe 去重，保留目录顺序第一项；包管理器可区分）；注册表残留且安装目录仍存在时可能误判；Appx/便携版可能漏检。
