# 已安装软件检测增强 开发计划

> 分支：`feature/installed-software-detection`
> 基线：`main @ d3f54fb`（工作区干净）
> 状态：已合并
> 结果：`docs/reports/2026-11-30-installed-software-detection.md` · PR #6 · merge commit `ff58679`

## 1. 目标

修复“软件已经安装且 GUI 可用，但没有加入 PATH，Daidai 仍显示未安装”的漏检问题。检测从单一 `where.exe` 扩展为多来源证据：包管理器列表、Windows 卸载注册表、App Paths、开始菜单快捷方式、已知安装目录、PATH 可执行文件；只要证据成立就显示“已安装”，并让用户看得到检测依据。

## 2. 范围

### 本次实现

- `InstalledSoftware` 增加检测来源与证据：`package-manager`、`uninstall-registry`、`app-paths`、`start-menu`、`known-path`、`executable`。
- 主进程新增只读 Windows 软件清单采集：一次 PowerShell 查询 HKCU/HKLM 的卸载注册表与 App Paths，并解析用户/公共开始菜单 `.lnk` 目标；失败只降级不阻断扫描。
- 主进程新增纯匹配层：按目录白名单的别名、可执行文件名、发行商守卫、排除项匹配；32/64 位与多来源结果去重。
- 目录为 GUI-only/易混淆条目补充检测规则：可执行文件名、卸载显示名别名、发行商、排除项、已知安装路径。
- 扫描合并顺序：包管理器 > 系统登记/快捷方式/安装目录 > PATH；已被前序来源命中的条目不重复探测。
- 环境页状态文案显示主来源（如“已安装 · 系统安装”“已安装 · 开始菜单”“已安装 · App Paths”“已安装 · 安装目录”“已安装 · PATH”），列头改为“状态 / 来源”；逐项设置弹窗提供可折叠的“检测依据”列表（来源、名称、版本、路径），并显示互斥的“未托管 / 包管理”计数。
- 系统检测失败时在环境页显示警告；说明当前仍使用包管理器/PATH 结果。
- E2E 检测夹具：`DAIDAI_E2E_DETECTION_FILE` 指向临时 JSON，默认空清单，保证 CI 不读取真实注册表/开始菜单。
- 单元测试覆盖匹配正例/负例、去重、优先级、E2E 文件后端；Playwright 覆盖 GUI 软件被识别、证据展示、复选框禁用。
- 更新 README/CLAUDE/TESTING/设计说明，新增验收报告与截图。

### 不在本次范围

- Windows Store/Appx（`Get-AppxPackage`）检测；本轮记录为已知限制。
- winget 接入、Daidai 内置直装引擎、真实安装/UAC/卸载行为变更。
- 手动“标记为已安装”覆盖；如后续需要单独做。
- 修改包管理器 provider 语义、安装计划或软件目录中的包引用。
- 在宿主机/CI 执行真实安装、卸载、UAC 或注册表写入；所有检测只读。
- 压测：桌面单用户只读扫描，无并发/吞吐目标；用单元测试覆盖并发探测上限与失败隔离。

## 3. 核心设计

### 3.1 数据与状态

```ts
// src/shared/environment-scan.ts
export type InstalledSource =
  | 'package-manager'
  | 'uninstall-registry'
  | 'app-paths'
  | 'start-menu'
  | 'known-path'
  | 'executable'

export interface DetectionEvidence {
  readonly source: InstalledSource
  readonly provider: PackageProviderId | null
  readonly name: string | null
  readonly version: string | null
  readonly path: string | null
  readonly detail: string | null
}

export interface InstalledSoftware {
  readonly itemId: string
  readonly provider: PackageProviderId | null
  readonly version: string | null
  readonly source: InstalledSource
  readonly evidence: readonly DetectionEvidence[]
}

export interface EnvironmentScan {
  // ...
  readonly scanWarnings: readonly string[]
}
```

- 新增 `src/shared/detection.ts` 规则表，不把检测元数据塞进 `SoftwareItem`：
  - `executables`: 可执行文件名（含 `.exe`），用于 App Paths/开始菜单目标/已知路径关联。
  - `uninstallNames`: 规范化后的卸载显示名别名；缺省用 `item.name`。
  - `uninstallExcludes`: 必须排除的显示名别名（如 `insider`、`shell`、`compass`）。
  - `publishers`: 短名/通用名必须匹配的发行商；空数组表示不强制。
  - `shortcutNames`: 开始菜单快捷方式名别名；缺省用 `item.name`。
  - `knownPaths`: 环境变量展开后的精确文件路径。
  - 未列出的条目只保留 `item.probe`/可执行文件匹配，不按 `item.name` 做卸载项/快捷方式名称回退；Node LTS/Current 显式不匹配注册表，PATH 探测按 probe 去重，避免同源双点亮。
- 规范化：NFKD、去重音、小写、Unicode 字母/数字保留、其余替换为空格、压缩空白。匹配使用“完整 token 序列”（等于或前后有边界），禁止任意子串；排除项优先；短名要求发行商。
- 证据必须可验证：App Paths 目标文件存在；开始菜单目标文件存在且不是卸载/更新器；卸载注册表条目至少 `InstallLocation` 或 `DisplayIcon` 指向存在的本地路径；已知路径存在。否则不把该条证据计为已安装。
- 优先级：`package-manager` > `uninstall-registry` > `app-paths` > `executable` > `start-menu` > `known-path`。同一 item 可有多条证据，弹窗展示；主进程每条上限 6 条，防止异常机器返回过大 payload。
- 版本：包管理器版本优先；否则取卸载注册表 `DisplayVersion`；其他来源为 `null`。

### 3.2 API / 事件

| 通道               | 方向   | 说明                                                     |
| ------------------ | ------ | -------------------------------------------------------- |
| `environment:scan` | invoke | 返回值扩展 `InstalledSource`、`evidence`、`scanWarnings` |

不新增 IPC 通道；preload 类型随 `EnvironmentScan` 自动更新。渲染器仍只接收结构化结果，不接触注册表/PowerShell。

### 3.3 主进程

- `src/main/services/package-managers/command.ts`：新增 `runPowerShellCommand(script, timeoutMs)`，固定 `-NoProfile -NonInteractive -ExecutionPolicy Bypass`，使用 UTF-16LE Base64 的 `-EncodedCommand`（避免多行脚本/引号被截断），UTF-8 输出 preamble；不改变现有命令行为。新增 `locateExecutable()` 返回路径与 `executable`/`known-path` 来源，`findExecutable()` 保持字符串返回值。
- 新增 `src/main/services/installed-apps.ts`：
  - `readWindowsInventory()`：优先读取 `DAIDAI_E2E_DETECTION_FILE`（仅 E2E）；否则一次 PowerShell 查询：
    - `HKLM/HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*`
    - `HKLM\SOFTWARE\WOW6432Node\...\Uninstall\*`、`HKCU\SOFTWARE\WOW6432Node\...\Uninstall\*`
    - HKLM/HKCU 及 WOW6432Node 的 App Paths 根键
    - 用户/公共开始菜单 `.lnk`（`WScript.Shell.TargetPath` 解析目标）
  - 过滤：`DisplayName` 空、`SystemComponent = 1`、`ParentKeyName`/`ParentDisplayName` 非空、`ReleaseType` 非空。
  - 解析：去 BOM；接受单对象/数组；字段类型守卫；去重；限制条目数；`DisplayIcon` 剥离引号与 `,-N` 图标索引；拒绝 UNC/网络路径。
  - `detectWindowsSoftware(catalog, inventory, options)`：纯函数，注入 `fileExists`/`env` 便于测试；返回 `{ itemId, evidence }[]`。App Paths/开始菜单目标/卸载项路径必须存在；开始菜单忽略卸载/更新器目标。
  - 错误：PowerShell 失败返回空 inventory + error 字符串；`scan.ts` 放入 `scanWarnings`，不抛出。
- `src/main/services/scan.ts`：
  - `Promise.all` 并行包管理器列表与 Windows inventory。
  - 先写包管理器命中，再合并 Windows 命中，最后只对仍未命中的条目做 `locateExecutable`。
  - 包管理器证据、Windows 证据、PATH/已知目录路径都写入 `Evidence` 列表。
  - 扫描结果 `checkedAt` 保持不变；E2E 可通过 `DAIDAI_E2E_SKIP_EXECUTABLE_PROBE=1` 跳过 `where.exe`、`DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS=1` 跳过包列表、`DAIDAI_E2E_SKIP_KNOWN_PATHS=1` 跳过真实安装目录，保证夹具结果确定性。

### 3.4 安全与权限

- 检测全程只读：不写注册表、不写开始菜单、不执行安装/UAC。
- PowerShell 脚本是主进程固定常量，不接受渲染器输入；App Paths/快捷方式目标只作为数据展示，不执行。
- 目录白名单决定匹配目标；渲染器不传包名、路径或检测规则。
- `DAIDAI_E2E_DETECTION_FILE` 仅由进程环境提供，E2E 临时目录内 JSON；生产环境不写入。
- 输出截断：单条证据最多 500 字符，每条目最多 6 条；JSON 解析限制条目数，避免异常机器撑爆内存。
- 运行日志不记录完整用户路径/主机名；E2E 截图沿用现有脱敏。

## 4. 任务拆分

| 编号 | 任务                                                      | 状态   | 负责人                | 交付物                                     |
| ---- | --------------------------------------------------------- | ------ | --------------------- | ------------------------------------------ |
| M1   | shared 类型、检测规则 schema、目录规则与单测              | 已实现 | 主代理                | `environment-scan.ts`、`catalog.ts` + spec |
| M2   | PowerShell inventory、解析/匹配服务、scan 合并            | 已实现 | 子代理 A（主进程）    | `installed-apps.ts`、`scan.ts` + spec      |
| M3   | 环境列表/逐项设置/就绪度来源文案与证据展示                | 已实现 | 子代理 B（渲染器）    | 组件/store + spec                          |
| M4   | E2E 夹具、Playwright 用例、README/CLAUDE/TESTING/设计文档 | 已实现 | 子代理 C（测试/文档） | fixtures/app.spec/docs                     |
| M5   | UI 调试、验收截图、独立审查、修复、PR/合并                | 已完成 | 主代理 + 审查子代理   | 截图、报告、PR                             |

## 5. 测试 / 压测 / 验收

### 测试

- 单元：
  - 规范化与 token 边界：`Microsoft Visual Studio Code (User)` 命中 VS Code；`Microsoft Visual Studio` 不命中；`Visual Studio Code Insiders` 不命中稳定版。
  - 排除项：`MySQL Shell`/`MySQL Installer`/`MySQL Workbench` 不命中 MySQL；`MongoDB Compass` 不命中 MongoDB；`Windows PowerShell` 不命中 PowerShell 7。
  - 发行商守卫：`Everything` 只有 `voidtools` 命中；`Cursor` 只有 Anysphere 命中；错误/空 publisher 不命中。
  - App Paths：`code.exe` 命中 VS Code；`notepad.exe` 不命中 Notepad++。
  - 开始菜单：目标 `mysql.exe` 命中 MySQL；目标 `MongoDBCompass.exe` 不命中 MongoDB。
  - 已知目录：注入 `fileExists` 验证 `%LOCALAPPDATA%\Programs\cursor\Cursor.exe` 展开与命中；缺失环境变量不抛错。
  - 去重/优先级：32/64 位重复卸载项去重；包管理器命中后不再生成 windows/probe 条目；每项证据上限。
  - 解析：BOM、CJK、单对象、空数组、缺字段、非法 JSON、文件不存在、PowerShell 失败。
- 组件/store：
  - 扫描结果含 `source/evidence` 时 `installedFor`/`installedCount` 正确。
  - `SoftwareRow`：已安装项复选框禁用、版本/来源文案正确、`title` 含证据。
  - `ItemSettingsDialog`：展示“检测依据”列表；未托管项不显示升级/卸载。
- E2E：
  - 默认空检测夹具：不读取真实注册表，`VLC` 等 GUI 条目仍为未安装且可选中（除非真实 PATH；CI 无）。
  - 夹具注册表项：`VLC media player` + VideoLAN → VLC 显示“已安装 · 系统安装”、版本、复选框禁用；设置弹窗显示检测依据。
  - 夹具 App Paths：`Cursor.exe` → Cursor 显示“已安装 · App Paths”。
  - 夹具开始菜单：`MySQL 8.0 Command Line Client` → mysql.exe → MySQL 显示“已安装 · 开始菜单”。
  - 负例：`MySQL Workbench 8.0 CE` 只点亮 MySQL Workbench，不点亮 MySQL。
  - 390/393×420：新增文案/证据列表无横向滚动，弹窗可滚到底。
- 既有失败基线：本分支开发前在 `main` 运行 `pnpm test`，记录失败用例；新增失败为零。
- CI：push 分支与 PR 触发 `check` + `e2e`；本地运行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`。

### 压测

- 不适用：桌面单用户只读扫描，无并发用户/吞吐目标。替代证据：
  - `mapLimit` 并发上限不变；
  - PowerShell 单次查询，失败降级；
  - 单元测试覆盖空/异常 inventory 与证据上限。

### UI 验收

- 视口：1440 / 1024 / 768 / 390；额外 393×420 矮视口。
- 状态列：来源文案在 140px 列内不换行溢出；移动端两行布局可读。
- 逐项设置：证据列表最多 6 条，长路径/长 DisplayName 截断 + `title` 全文；弹窗内容可滚到底。
- 错误态：`scanWarnings` 显示为 warning 文案，不遮挡列表。
- 设计 skill：沿用 `ui-ux-pro-max` 与 `design-taste-frontend` 的 app-screen 规则；不新增渐变/发光/彩色底块，来源标签只用状态点+文字，路径/版本用等宽。
- 调试：`pnpm dev` + chrome-devtools MCP 检查控制台、1440/390 布局与弹窗滚动；截图写入 `docs/reports/assets/`。

### 审查

- 独立审查代理：主进程检测/安全、渲染器/可访问性两个维度（未参与实现）。
- diff 范围：`main..feature/installed-software-detection` 的已提交改动。
- 处理：确认 → 修复 → 回归测试 → 同一审查代理复核；非阻断 caveat 写入验收报告。

## 6. 验收标准

- [ ] GUI 软件未加入 PATH 时，只要卸载注册表/App Paths/开始菜单/已知目录有证据，就显示已安装。
- [ ] 已安装项不可重复选择；逐项设置能看到来源、版本与证据，未托管项不显示升级/卸载。
- [ ] 误报负例（VS Code Insiders、MySQL Shell/Workbench、MongoDB Compass、Windows PowerShell、Notepad）全部通过。
- [ ] 包管理器结果仍优先，扫描不重复探测已识别条目；PowerShell 失败只降级并显示警告。
- [ ] E2E 使用临时检测夹具，不读取真实注册表/开始菜单；不执行安装/UAC。
- [ ] `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`、`pnpm test:e2e` 通过。
- [ ] 1440/390/393×420 无横向滚动，弹窗可滚到底；截图与报告已提交。
- [ ] README/CLAUDE/TESTING/设计文档同步。

## 7. 风险与已发现问题

| 风险                                                    | 处理                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| 注册表 DisplayName 模糊匹配误报                         | 白名单别名 + token 边界 + 排除项 + 短名发行商守卫；负例单测锁定     |
| `node-lts`/`node-current` 共用 `node` 探针              | 本轮不新增注册表规则，保持现有行为；在报告记录为已知限制            |
| Notepad++ 的 `probe` 实际不可执行                       | 用 `notepad++.exe` + 注册表/App Paths/已知目录；不删除现有 probe    |
| PowerShell 冷启动/开始菜单 COM 解析慢                   | 单次查询、20s 超时、与包管理器并行；失败降级；不逐项启动 PowerShell |
| `ConvertTo-Json` 单元素变对象                           | 解析器同时接受对象/数组；脚本用 `@()` 包数组                        |
| 32/64 位与 HKCU/HKLM 重复                               | 规范化 DisplayName+版本+位置去重；每项证据上限                      |
| E2E 读取真实注册表导致随机失败                          | `DAIDAI_E2E_DETECTION_FILE` 默认空清单；夹具按测试注入              |
| Store/Appx 应用（Windows Terminal 等）不在 Win32 卸载键 | 已知限制；Windows Terminal 仍可由 `wt.exe`/开始菜单/已知路径识别    |
| 便携版/绿色版无注册表、无快捷方式                       | 已知目录可覆盖部分；其余记录为后续“手动标记”需求                    |

## 8. 跟踪链接

- PR：#6 https://github.com/PYmili/Daidai/pull/6
- Issue：#5 https://github.com/PYmili/Daidai/issues/5
- 平台门禁：GitHub Actions `check` + `e2e` + Windows 便携版（CI #23 成功）
