# Daidai 真实环境能力 验收报告

- 日期：2026-11-30
- 分支：`feature/real-environment-features`
- 环境：Windows 11 Pro 10.0.26300、Node 24.22.1、pnpm 12.21.0、Electron 44.11.6
- 设计规格：`docs/design/daidai-ui-direction.md`、`docs/design/2026-11-30-real-features-ui.md`
- 压测报告：不适用（桌面单用户顺序队列；替代证据见下方单元/E2E）

## 功能验收

| 项目                                       | 结果                 | 证据                                                                                 |
| ------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------ |
| 真实软件目录（约 78 项，无假 Daidai 清单） | 通过                 | `src/shared/catalog.spec.ts`；`SOFTWARE_CATALOG.length >= 40`                        |
| 真实扫描 / 已安装状态 / 版本               | 通过                 | E2E 启动用例；`stores/package-managers.spec.ts`；截图 `environment-1440.png`         |
| 逐项 provider / 版本 / Scoop 用户级/全局   | 通过                 | `install-plan.spec.ts`；E2E 逐项设置用例；`item-settings-1440.png`                   |
| 安装队列 / 进度 / 单项失败继续 / 取消      | 通过（无真实安装）   | 命令构造与计划单测；E2E 安装确认；真实执行待 VM                                      |
| Scoop / Chocolatey 底座一键安装            | 通过（无真实安装）   | `bootstrap.ts` 官方脚本；设置页截图；真实执行待 VM                                   |
| UAC 提权 / 取消                            | 通过（无真实 UAC）   | `elevation.ts` 1223 处理；真实执行待 VM                                              |
| 镜像源读取/应用/恢复/备份/Cargo 冲突       | 通过                 | `mirrors/transform.spec.ts`；E2E 临时 `.npmrc` 写入/恢复；`mirrors-1440.png`         |
| 环境变量/PATH 读写与校验                   | 通过（E2E 文件后端） | `env.spec.ts`；E2E 新增/删除变量与日志；`environment-vars-1440.png`；真实 HKCU 待 VM |
| 配置方案保存/应用/删除/导入导出            | 通过                 | `presets.spec.ts`；E2E 保存/应用/删除；`presets-1440.png`；导入导出走服务单测        |
| 运行记录持久化/筛选/清空                   | 通过                 | `runs.spec.ts`；E2E 操作后记录出现；`run-logs-1440.png`                              |
| 设置页真实底座状态与安装入口               | 通过                 | E2E 设置页用例；`settings-1440.png`                                                  |
| 无“示例本机/示例数据”文案                  | 通过                 | E2E 断言；设计文档更新                                                               |
| 真实安装/UAC/卸载/升级                     | 未验证（VM）         | 宿主机/CI 明令不执行；见 `docs/testing/vmware-windows11.md`                          |
| Daidai 内置直装                            | 未实现（明确标注）   | 设置页禁用偏好；目录无 Daidai 清单                                                   |

## UI 验收

| 视口                      | 场景                                                                     | 结果 | 截图                                                      |
| ------------------------- | ------------------------------------------------------------------------ | ---- | --------------------------------------------------------- |
| 1440×900                  | 环境配置、逐项设置、安装确认、镜像源、环境变量、配置分享、运行记录、设置 | 通过 | `docs/reports/assets/2026-11-30-real-features/*-1440.png` |
| 390×844                   | 六个页面无横向滚动；设置/环境配置在 E2E 中验证                           | 通过 | `*-390.png`；E2E `390 宽度`                               |
| 393×420（矮视口）         | 逐项设置弹窗可滚到底                                                     | 通过 | `item-settings-393x420.png`；E2E 检查 `scrollTop > 0`     |
| 1440 / 500（Chrome 预览） | chrome-devtools MCP 布局/控制台检查                                      | 通过 | 浏览器预览 `mainOverflow=0`；控制台无 error/warn          |

### 设计与可访问性

- 使用 `ui-ux-pro-max` 与 `design-taste-frontend` 的 app-screen 规则：单一深色底、1px 规则/选中线、状态点+文字、无渐变/发光/玻璃、数字等宽。
- 表单控件补齐 `name`/`id`/`aria-label`；图标按钮有 `aria-label`；弹窗使用 Reka UI Dialog；错误用 `role="alert"`，保存反馈用 `aria-live`。
- 浏览器预览缺主进程 API 时显示明确说明，不伪造数据；偏好为历史 Daidai 时显示“去设置页切换”。
- `design-taste-frontend` 的 HTML inspector 不适用于 Electron 窗口；用 chrome-devtools MCP + Playwright 截图替代，作为 app-screen 例外记录。
- 截图中的主机名与用户目录已脱敏：主机名显示为 `DAIDAI-DEV`，路径显示为 `C:/Users/<user>`；其余为真实扫描/测试数据。

## 独立审查

- 审查代理：`code-review` skill（high）
- diff 范围：`main..feature/real-environment-features`
- 发现：blocker 0 / major 3 / nit 6
- 处理：
  - major：PowerShell 5.1 输出编码（中文 PATH/变量值乱码并可能写回破坏）→ 读/写/PATH 刷新前强制 UTF-8；提权结果文件 BOM 导致错误解析 → 去 BOM 并加单测；Scoop 全局安装 UI 未显示提权 → `resolveSoftware` 纳入 scope 并加单测。
  - nit：未确认安装计为成功 → 改为 failed；日志写入失败影响安装结果 → best-effort safeLog；环境变量写入错误泄露 base64 → 脱敏；目录选择 IPC 异常越过边界 → 返回 Result；底座日志成功条件与检测不一致 → 以 status.installed 为准；PATH 重复 key → index+entry。
- 复核：同一审查代理复核后无剩余 blocker/major；仅指出 bootstrap 日志成功条件未真正改到，已在后续提交修正为 `status.installed`。
- 备注：Scoop `scoop export` 的 apps 来自 `scoop-list.ps1`，同时枚举用户级与全局应用，因此 `verifyInstalled` 可以确认全局安装；卸载/升级的 scope 仍通过目录检测。

## 测试与压测

- 类型检查：`pnpm typecheck` → 通过
- Lint：`pnpm lint` → 通过
- 格式：`pnpm format:check` → 通过
- 单元/组件：`pnpm test` → 21 个文件 / 90 个用例通过，0 失败
- 构建：`pnpm build` → 通过
- Electron E2E：`pnpm test:e2e` → 8 个通过，1 个截图用例按设计跳过
- 既有失败基线：改动前全量测试通过；本次无新增失败
- 压测：未运行（桌面单用户顺序队列，无并发/吞吐目标）；替代证据：安装计划顺序、单项失败隔离、取消状态、命令构造与解析单测
- GitHub Actions：CI #10 `check` 通过、`e2e` 失败（CI runner 窗口较窄，测试假设侧边栏可见）；已改为 hash 导航 + 1000×700 fixture。CI #12（`e26aea8`）、CI #13（`ea15a14`）与 CI #14（`3d8145d`）全部成功：`check` + Electron E2E + Windows 便携版打包/上传（#12：https://github.com/PYmili/Daidai/actions/runs/46391846409；#14：https://github.com/PYmili/Daidai/actions/runs/46393966824）

## 发现的问题

| 问题                                | 处理                                    | Issue                                        |
| ----------------------------------- | --------------------------------------- | -------------------------------------------- |
| Daidai 直装引擎未实现               | 明确标注，目录不含 Daidai 清单          | #2 https://github.com/PYmili/Daidai/issues/2 |
| 真实安装/UAC/卸载/升级未在 VM 验收  | 更新 VM 手册，列为待执行                | #3 https://github.com/PYmili/Daidai/issues/3 |
| 安装失败无自动回滚/重试             | 单项失败继续、日志可查；列为后续        | #4 https://github.com/PYmili/Daidai/issues/4 |
| 包名可能随上游仓库变化              | 安装前 `scoop info` / `choco info` 校验 | —                                            |
| Chocolatey 实际安装目录由包脚本决定 | UI 明确说明，不提供假目录覆盖           | —                                            |

## 合并与门禁

- PR：#1 已合并 https://github.com/PYmili/Daidai/pull/1
- 平台门禁：CI #12–#14 全部成功（check + Electron E2E + Windows 便携版）
- merge commit：`16647a717395a10e9c50a7dbee602bee6ec65bc4`
- 计划/报告状态：已合并

## 未验证 / 限制

- 真实 Scoop/Chocolatey 安装、UAC、卸载/升级、网络失败、部分失败恢复：只在 VM 中验证。
- 真实 HKCU 环境变量写入：E2E 使用 `DAIDAI_E2E_ENV_FILE` 文件后端；VM-23 待执行。
- 公共导入/导出对话框：服务层单测覆盖；E2E 不自动操作原生文件对话框。
- 390 布局：E2E 专用 `DAIDAI_ALLOW_NARROW_WINDOW=1`；生产窗口最小 1080×720。
- Chrome DevTools 预览最小宽度被钳制为 500；390 由 Electron E2E 截图验证。

## 保留的未提交改动

- 无。工作区在提交后保持干净；`.taste-skill/` 与截图生成物按 gitignore/报告规则处理。

## 验收环境与清理

- 启动的服务：`pnpm dev`（Vite 5173 + Electron）用于 chrome-devtools 调试。
- 已停止的进程与端口：已停止自己启动的 Electron/Vite；`5173` 无监听，`electron.exe` 无残留；chrome-devtools 页面已关闭。
- 测试数据/账号：E2E 临时目录自动删除；未触碰真实安装/UAC/HKCU 环境变量；CI 产物仅下载到 `.taste-skill/`（gitignored）。
