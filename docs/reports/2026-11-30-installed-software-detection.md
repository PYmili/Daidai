# 已安装软件检测增强 验收报告

- 日期：2026-11-30
- 分支：`feature/installed-software-detection`
- 环境：Windows 11 Pro 10.0.26300（宿主机）；Node v24.22.1；pnpm 12.21.0
- 设计规格：`docs/design/2026-11-30-real-features-ui.md`、`docs/decisions/0002-installed-software-detection.md`
- 压测报告：不适用（桌面单用户只读扫描，无并发/吞吐目标）

## 功能验收

| 项目                                            | 结果                   | 证据                                                                                                    |
| ----------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| 多来源类型、证据链与去重/优先级                 | 通过（53 个相关单测）  | `src/shared/detection.spec.ts`                                                                          |
| 卸载注册表 / App Paths / 开始菜单只读采集与匹配 | 通过                   | `src/main/services/installed-apps.spec.ts`；宿主机只读脚本返回 Uninstall/AppPaths/StartMenu 均非空      |
| scan 合并顺序、每项证据上限与 `scanWarnings`    | 通过                   | `src/main/services/scan.spec.ts`                                                                        |
| 状态 / 来源列、检测依据、未托管计数             | 通过                   | `SoftwareRow.spec.ts`、`DetectionEvidenceList.spec.ts`、`ReadinessStrip.spec.ts`、`environment.spec.ts` |
| E2E 检测夹具默认空、路径限制在 `__E2E_ROOT__`   | 通过（12 个 E2E 用例） | `tests/e2e/fixtures.ts`、`tests/e2e/app.spec.ts`                                                        |
| 误报负例（MySQL Workbench 不点亮 MySQL）        | 通过                   | `src/shared/detection.spec.ts`、`tests/e2e/app.spec.ts`                                                 |
| 真实安装/UAC/卸载/升级                          | 未验证（设计上不执行） | 宿主机/CI 明令不执行；真实验收见 `docs/testing/vmware-windows11.md`                                     |

## UI 验收

| 视口     | 场景                             | 结果 | 截图                                                                                 |
| -------- | -------------------------------- | ---- | ------------------------------------------------------------------------------------ |
| 1440×900 | 夹具：状态 / 来源列与已安装筛选  | 通过 | `docs/reports/assets/2026-11-30-installed-software-detection/environment-1440.png`   |
| 1440×900 | 夹具：展开 Postman 的“检测依据”  | 通过 | `docs/reports/assets/2026-11-30-installed-software-detection/item-settings-1440.png` |
| 390×844  | 夹具：多来源状态无横向滚动       | 通过 | `docs/reports/assets/2026-11-30-installed-software-detection/environment-390.png`    |
| 1440×900 | 真实只读扫描：已安装筛选         | 通过 | `docs/reports/assets/2026-11-30-real-features/environment-1440.png`                  |
| 390×844  | 真实只读扫描：已安装选择与窄布局 | 通过 | `docs/reports/assets/2026-11-30-real-features/environment-390.png`                   |
| 393×420  | 矮视口弹窗可滚到底               | 通过 | E2E `390 宽度无横向滚动，矮视口弹窗可滚动` 用例                                      |

- 额外用 chrome-devtools MCP 在浏览器预览注入只读扫描结果：1440 宽 `scrollWidth = 1440`，无横向滚动；Chrome 最小窗口宽 500，500×420 时弹窗 `clientHeight 355 / scrollHeight 907`，滚到底后保存按钮可见；控制台无 error/warn。
- `2026-11-30-installed-software-detection/` 下三张为临时检测夹具截图（`item-settings-1440.png` 路径显示 `__E2E_ROOT__`）；`2026-11-30-real-features/environment-1440/390.png` 使用真实只读扫描，主机名/用户目录已脱敏。

### 设计与可访问性

- 沿用 `data-terminal`：状态点 + 文字、1px 规则线、路径/版本等宽，无新增渐变/发光/彩色底块。
- 检测依据使用可折叠按钮（`aria-expanded`/`aria-controls`）与 `region` 面板；未托管项不显示升级/卸载按钮。
- 截图沿用脱敏：主机名替换为 `DAIDAI-DEV`，用户目录替换为 `C:\Users\<user>`，临时检测根目录替换为 `__E2E_ROOT__`。

## 独立审查

- 审查代理：主进程检测/安全、渲染器/可访问性（未参与实现）
- diff 范围：`main..feature/installed-software-detection`
- 发现与处理：
  - Major：MongoDB 官方 DisplayName（`MongoDB 4.2.8 2008R2Plus SSL (64 bit)`）不匹配 → 改为 `mongodb` 别名并排除 Compass/Shell/Tools，补真实 DisplayName 正例。
  - Major：未配置条目的 `item.name` 回退导致 DB Browser for SQLite / Git Extensions / JDK Mission Control 误报 → 取消未配置名称回退；为 Python/PHP/Ruby/Deno/Bun 补显式名称，Git/JDK 增加排除项，SQLite 不再按名称匹配。
  - Major：取消未配置名称回退后 Redis MSI（默认不写 PATH）漏检 → 增加 `redis` 显式规则（`uninstallNames: ['redis']`、排除 RedisInsight、`%ProgramFiles%\Redis\redis-server.exe`）与正/负例。
  - Major：E2E 默认空夹具仍读取真实 `Program Files` knownPaths → 增加 `DAIDAI_E2E_SKIP_KNOWN_PATHS=1`，夹具模式跳过 knownPaths；新增 E2E 390 宽多来源行无横向滚动断言。
  - Minor：未托管复选框 tooltip 与弹窗矛盾 → 区分托管/未托管文案；StatusMark 截断根节点加宽约束；证据按 `source+provider` 分组并显示“另有 N 条记录”；Node 快捷方式名称通道关闭；ReadinessStrip 次级行移入 `<dd>`；.NET SDK 补充 `%LOCALAPPDATA%\Microsoft\dotnet\sdk`。
  - 记录但不阻塞：E2E 环境变量在打包生产中也会被读取（本地环境变量，非安全边界）；极端大清单的同步匹配仍有优化空间；PowerShell 脚本本体靠宿主机只读验证，未纳入 CI。
- 复核：渲染器审查代理确认无剩余 blocker/major；主进程审查代理最终复核确认无 blocker/major，Redis MSI 漏检已修复并通过正/负例；非阻断 JSDoc 已同步更正。

## 测试与压测

- 类型检查：`pnpm typecheck` → 通过
- Lint：`pnpm lint` → 通过
- 格式：`pnpm format:check` → 通过
- 单元/组件：`pnpm test` → 26 个文件 / 156 个用例通过
- 构建：`pnpm build`（由 `pnpm test:e2e` 触发）→ 通过
- Electron E2E：`pnpm test:e2e` → 13 passed、2 skipped（截图为可选用例）
- 验收截图：`DAIDAI_CAPTURE_SCREENSHOTS=1 pnpm exec playwright test tests/e2e/screenshots.spec.ts` → 2 passed
- 真实脚本只读验证：宿主机 `readWindowsInventory()` 返回 `error: null`，卸载表/App Paths/开始菜单条目均非空
- 既有失败基线：`main` 历史记录为 21 文件 / 90 用例通过；本分支新增测试后 26 文件 / 156 用例全部通过，无既有失败
- 压测：未运行（桌面单用户只读扫描，无并发/吞吐目标）；替代证据：PowerShell 单次查询、`mapLimit` 并发上限、证据条数上限与失败降级单测
- GitHub Actions：CI #22（6680749）与 CI #23（dfe19e0）`check` + Electron E2E + Windows 便携版全部成功

## 发现的问题

| 问题                                                  | 处理           | Issue                                        |
| ----------------------------------------------------- | -------------- | -------------------------------------------- |
| Windows Store/Appx 未接入                             | 记录为已知限制 | #5 https://github.com/PYmili/Daidai/issues/5 |
| 便携版/绿色版无注册表、无快捷方式时可能漏检           | 记录为已知限制 | #5 https://github.com/PYmili/Daidai/issues/5 |
| Node LTS/Current 共用 `node.exe`；PATH 探测保留第一项 | 记录为已知限制 | #5 https://github.com/PYmili/Daidai/issues/5 |
| 注册表残留且安装目录仍存在时可能误判                  | 记录为已知限制 | #5 https://github.com/PYmili/Daidai/issues/5 |

## 合并与门禁

- PR：#6 https://github.com/PYmili/Daidai/pull/6
- Issue：#5 https://github.com/PYmili/Daidai/issues/5
- 平台门禁：GitHub Actions `check` + Electron E2E + Windows 便携版全部成功（CI #23）
- merge commit：`ff58679bf5f973c890bacd8b63f965d2056864eb`
- 计划/报告状态：已合并

## 未验证 / 限制

- 不接入 Windows Store/Appx（`Get-AppxPackage`）；Store 应用只能通过 App Paths、开始菜单或已知路径间接识别。
- 便携版/绿色版如果既没有注册表项、也没有开始菜单或已知目录，仍可能显示未安装。
- Node LTS 与 Current 共用 `node.exe`；仅 PATH 探测时按 probe 去重并保留目录顺序第一项（LTS），包管理器列表可区分两项。
- 注册表残留但安装目录仍存在时，可能把已卸载软件判为已安装。
- 宿主机/CI 不执行真实安装、卸载、UAC 或注册表写入；检测全程只读。

## 保留的未提交改动

- 无。检测实现、单测、E2E、文档与截图均提交到 `feature/installed-software-detection`；最终以 PR #6 为准。

## 验收环境与清理

- E2E 使用 `%TEMP%\daidai-e2e-*` 临时目录、临时 `APPDATA`/`LOCALAPPDATA`/`USERPROFILE`/`HOME`、临时环境变量 JSON 与临时检测 JSON；fixture 在 `finally` 中递归删除。
- 截图验收的 `realScan` 只做只读扫描；运行后已结束 `pnpm dev`、Electron 与 5173 端口进程。
- 未执行安装/UAC/注册表写入。
