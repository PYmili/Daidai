# 开发计划：Electron E2E、GitHub Actions 与 VMware 测试基础设施

- 日期：2026-11-30
- 状态：已实现（静态检查与单元测试通过；build/E2E/CI 运行待授权）
- 关联文档：`docs/TESTING.md`、`docs/testing/vmware-windows11.md`

## 目标

1. 增加 Playwright Electron E2E，验证构建后的真实窗口、导航、设置偏好和只读检测 UI。
2. E2E 使用临时 `APPDATA`/`LOCALAPPDATA`/`TEMP`，并通过 `DAIDAI_USER_DATA_DIR`/`--user-data-dir` 固定 userData，不污染宿主机真实用户目录。
3. 在 GitHub Actions 上增加独立 `e2e` job，并在失败时上传 Playwright 报告和截图。
4. 提供可直接照做的 VMware Workstation Pro + Windows 11 手动验收手册，覆盖快照、标准用户/管理员、共享目录、UAC 和未来安装引擎用例。
5. 更新 README、CLAUDE、CONVENTIONS 与测试入口文档。

## 范围

- `package.json`：新增 `@playwright/test`、`test:e2e`。
- `playwright.config.ts`、`tests/e2e/`：E2E 配置、fixture、用例。
- `.github/workflows/ci.yml`：新增 `e2e` job、产物上传。
- `tsconfig.node.json`、`eslint.config.mjs`、`.prettierignore`：纳入 E2E 类型检查/忽略生成物。
- `SettingsView.vue`、`SoftwareRow.vue`：少量 `data-testid`，用于稳定定位。
- `docs/TESTING.md`、`docs/testing/vmware-windows11.md`、README/CLAUDE/CONVENTIONS。

## 非目标

- 不实现安装引擎、真实下载、哈希校验、UAC 或 PATH/注册表写入。
- 不在 E2E 中执行真实 Scoop/Chocolatey 安装或 Daidai 下载/安装。
- 不引入浏览器项目（Chromium/Firefox/WebKit）；E2E 只驱动 Electron。
- 不在 VM 中运行 GitHub Actions；VM 是手动/半自动验收环境。
- 不提交测试生成的 `test-results/`、`playwright-report/` 或安装包。

## 任务拆分

| #   | 任务                                       | 验证                           |
| --- | ------------------------------------------ | ------------------------------ |
| 1   | 添加 Playwright 依赖与 `test:e2e` 脚本     | `package.json` + lockfile 一致 |
| 2   | 添加 Playwright 配置与临时 profile fixture | typecheck                      |
| 3   | 添加 4 条 Electron E2E 用例                | 本机 `pnpm test:e2e`           |
| 4   | CI 增加 `e2e` job 与 artifact 上传         | GitHub Actions 运行            |
| 5   | 添加 VMware Windows 11 测试手册            | 文档审阅                       |
| 6   | 更新 README/CLAUDE/CONVENTIONS             | 文档审阅                       |

## 验收标准

- [x] `pnpm install` 后 `pnpm typecheck` 通过。
- [x] `pnpm lint`、`pnpm format:check` 通过。
- [x] Playwright 能识别 4 条 E2E（`pnpm exec playwright test --list`）。
- [x] `pnpm test` 通过，原有 31 个用例不回归。
- [ ] `pnpm build` 通过。
- [ ] `pnpm test:e2e` 在 Windows 桌面通过 4 条用例。
- [ ] GitHub Actions `check` 与 `e2e` 均通过；E2E 失败时能下载 `playwright-artifacts`。
- [ ] E2E 结束后真实 `%APPDATA%`/`%LOCALAPPDATA%` 未被测试数据污染。
- [ ] VM 手册可直接按步骤创建 Windows 11 VM，并完成 VM-01～VM-10 只读验收。

## 风险

- GitHub Actions `windows-latest` 的桌面会话/GPU 环境可能导致 Electron 启动不稳定；已使用 `--disable-gpu`、删除 `ELECTRON_RUN_AS_NODE`、串行执行和失败截图。
- Playwright 默认可能下载浏览器；CI 已设置 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`，Electron 使用项目内 Electron。
- 加密的 Windows 11 VM 不能带快照加密，且 `vmrun` 对加密 VM 支持有限；手册以 GUI 快照为主。
- 当前只读阶段没有真实 UAC/安装路径，VM-11～VM-20 必须等安装引擎接入后再执行。
