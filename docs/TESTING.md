# Daidai 测试指南

本文件是日常开发和验收的入口。当前项目只做只读检测；**不要在宿主机上执行真实安装、卸载、升级或 UAC 操作**。需要验证真实安装行为时，使用 VMware Windows 11 隔离环境，见 [VMware Windows 11 测试手册](testing/vmware-windows11.md)。

## 1. 测试分层

| 层级          | 位置                       | 运行环境                | 命令                            | 作用                                                     |
| ------------- | -------------------------- | ----------------------- | ------------------------------- | -------------------------------------------------------- |
| 单元/组件测试 | `src/**/*.spec.ts`         | 本机 / Windows CI       | `pnpm test`                     | 解析器、命令构造、store、组件行为；不执行系统命令        |
| Electron E2E  | `tests/e2e/`               | 本机桌面 / Windows CI   | `pnpm test:e2e`                 | 启动构建后的 Electron，验证导航、设置、偏好和只读检测 UI |
| VM 手动验收   | `docs/testing/`            | VMware Windows 11       | `pnpm build:unpack` 后复制到 VM | 隔离验证真实安装、UAC、PATH/注册表变化和回滚             |
| CI            | `.github/workflows/ci.yml` | GitHub `windows-latest` | 推送/PR 自动执行                | typecheck、lint、test、build、Electron E2E               |

原则：

- 能单测的逻辑不放进 E2E；E2E 只验证跨进程和真实窗口行为。
- 任何会写入系统、下载软件、触发 UAC 的用例只在 VM 中执行。
- 测试产生的临时用户数据必须落在临时目录，测试结束后删除。
- 测试不读取、不复制 `.env.local`、`scripts/github/git-askpass.sh` 或其他凭据。

## 2. 本地快速检查

前置：Windows 10/11、Node.js >= 22、pnpm 12、可交互桌面会话（Electron 需要桌面）。

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

首次安装会执行 Electron 二进制安装。`pnpm test` 只使用 Vitest + jsdom，不执行真实 Scoop/Chocolatey 命令，也不执行 Daidai 下载/安装。

## 3. Electron E2E

### 3.1 运行

```bash
pnpm test:e2e
```

该命令会先执行 `pnpm build`，再用 Playwright 启动 `out/main/index.js`。E2E 会：

- 把 `APPDATA`、`LOCALAPPDATA`、`TEMP`、`TMP` 重定向到 `%TEMP%\daidai-e2e-*`。
- 通过 `DAIDAI_USER_DATA_DIR` 让主进程在 ready 前 `app.setPath('userData'/'sessionData')`，并配合 `--user-data-dir`，确保 localStorage/缓存/后续安装记录都不污染真实 `%APPDATA%`。
- 删除可能由 CI 注入的 `ELECTRON_RUN_AS_NODE`，避免 Electron 以纯 Node 模式启动。
- 使用 `--disable-gpu`，减少 Windows CI/虚拟机上的 GPU 启动问题。
- 只点击 UI；应用内部的包管理器检测仍是只读命令（`where.exe`、`scoop --version`、`choco --version`）。
- 不执行安装、卸载、升级或 UAC。

失败时：

```bash
pnpm exec playwright show-report
```

HTML 报告在 `playwright-report/`，失败截图和测试产物在 `test-results/`。两者都已 gitignore，不要提交。

### 3.2 E2E 用例

| 用例             | 验证点                                                                  |
| ---------------- | ----------------------------------------------------------------------- |
| 启动与配置预览   | 标题、环境配置页、安装清单、`开始配置（4）`、配置预览弹窗开关           |
| 设置页与内置检测 | 三个底座可见；Daidai 状态为“内置”；Scoop/Chocolatey 状态行可见          |
| 强制 Scoop       | 初始选择中的 PostgreSQL 没有 Scoop 包；`开始配置` 禁用并显示不可用提示  |
| 强制 Daidai      | 全部已选项可用；PostgreSQL 等机器级软件显示“需要管理员权限”；用户级无锁 |

当前 E2E 不覆盖：真实安装、卸载、UAC 取消、哈希校验、网络失败、回滚。这些需要安装引擎接入后在 VM 中补测。

### 3.3 添加 E2E 用例

- 测试文件放在 `tests/e2e/*.spec.ts`，使用 `tests/e2e/fixtures.ts` 的 `test` 和 `expect`。
- 每个测试独立启动 Electron，使用独立临时 profile；不要共享应用实例。
- 优先使用角色和可访问名称定位；确需稳定定位时用 `data-testid`，不要依赖 CSS 层级。
- 不要写 `waitForTimeout`；使用 Playwright 的自动等待和 `expect(...).toBeVisible()`。
- 不要执行真实安装；需要真实系统行为的用例放 VM 手工清单。
- 新增 E2E 依赖时同步更新 `pnpm-lock.yaml`，CI 使用 `--frozen-lockfile`。

## 4. GitHub Actions

工作流：`.github/workflows/ci.yml`，在 `push` 到 `main`、所有 `pull_request` 以及手动 `workflow_dispatch` 上运行。

### 4.1 两个 job

| Job     | 内容                                                           | 说明                    |
| ------- | -------------------------------------------------------------- | ----------------------- |
| `check` | `pnpm install --frozen-lockfile`、typecheck、lint、test、build | 基础质量门禁            |
| `e2e`   | 安装依赖、`pnpm test:e2e`、打包 Windows 便携版、上传产物       | 依赖 `check` 通过后运行 |

`e2e` job 设置 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`，因为 Electron E2E 使用项目内的 Electron 二进制，不需要下载 Chromium/Firefox/WebKit。`ELECTRON_ENABLE_LOGGING=1` 只用于排查启动问题。

E2E 和单元测试都通过后，`e2e` job 会执行 `pnpm package:portable`，生成 `dist/Daidai-<version>-portable.exe` 和 `dist/SHA256SUMS.txt`，并上传为 `Daidai-Windows-portable`。如果 E2E 失败，不会打包。

### 4.2 下载 Windows 便携版

1. 打开 **Actions > CI**，选择成功的运行。
2. 在页面底部 **Artifacts** 下载 `Daidai-Windows-portable`（保留 14 天，过期后重跑 CI）。
3. 解压后得到 `Daidai-<version>-portable.exe` 和 `SHA256SUMS.txt`。
4. 在 Windows 上校验哈希：

```powershell
Get-FileHash .\Daidai-*-portable.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

5. 把 exe 复制到 VM 的 `C:\DaidaiTest\app`，直接运行，无需安装。
6. 便携版仍按 Electron 默认使用 `%APPDATA%` 下的应用目录保存用户数据；VM 测试前建快照，测试后还原即可。

### 4.3 查看结果

1. 打开 GitHub 仓库的 **Actions** 页。
2. 选择 `CI` 工作流和对应提交。
3. `check` 失败看 typecheck/lint/test/build 的日志。
4. `e2e` 失败下载 `playwright-artifacts`，打开 `playwright-report/index.html` 或 `test-results/**/failure.png`。
5. 如果只是 CI 环境抖动，优先看是否是 Electron 启动失败、桌面会话问题或 GPU 问题；不要用重跑掩盖真实失败。

### 4.4 CI 不做什么

- 不安装 Scoop/Chocolatey，不执行真实安装/UAC。
- 不读取任何 secrets；不需要配置 `GITHUB_TOKEN` 以外的凭据。
- `windows-latest` 是 Windows Server 镜像，不等同于 Windows 11；Windows 11 兼容性、安装器和 UAC 用 VM 验收。
- 不替代 VM 验收。安装引擎、UAC、PATH/注册表写入、回滚必须在 VM 中验证。

## 5. VMware Windows 11 验收

完整的 VM 创建、Windows 11 安装、vTPM/加密、快照、标准用户/管理员、共享目录和测试清单见：

- [VMware Workstation Pro + Windows 11 测试手册](testing/vmware-windows11.md)

最短流程：

```bash
# 宿主机：构建便携版
pnpm install
pnpm build:portable
```

把 `dist/Daidai-<version>-portable.exe` 复制到 VM 的本地目录，直接运行，无需安装。也可以用 GitHub Actions 的 `Daidai-Windows-portable` 工件，避免在宿主机重复构建。测试前创建快照，测试后还原。

需要未打包目录时仍可使用 `pnpm build:unpack`，输出 `dist/win-unpacked/`，运行其中的 `Daidai.exe`。

## 6. 合并前检查清单

- [ ] `pnpm typecheck` 通过。
- [ ] `pnpm lint` 通过。
- [ ] `pnpm format:check` 通过。
- [ ] `pnpm test` 通过。
- [ ] `pnpm build` 通过。
- [ ] `pnpm test:e2e` 通过（改 UI、IPC、preload 或构建配置时必跑）。
- [ ] 改打包配置时运行 `pnpm build:portable`，确认 `dist/Daidai-<version>-portable.exe` 能启动。
- [ ] 涉及真实安装/UAC/PATH/注册表的改动：在 VM 中按清单验收并附截图/日志。
- [ ] 没有提交 `dist/`、`out/`、`test-results/`、`playwright-report/`、`.env.local` 或凭据脚本。

## 7. 已知限制

- 当前应用只有只读检测，没有安装引擎；E2E 和 VM 清单都只验证 UI/契约/只读状态。
- Electron 窗口最小尺寸是 1080×720；390 移动端布局用 `pnpm dev` 的浏览器预览验证，不在 Electron 窗口内验证。
- 外部包名仍是候选映射，安装引擎接入前必须用 `scoop info` / `choco info` 校验。
- Windows CI runner 的预装软件可能与本地不同（例如可能预装 Chocolatey）；E2E 不断言外部底座一定未安装。
- CI runner 是 Windows Server，不是 Windows 11；不能替代 Windows 11 VM 的安装器/UAC/兼容性验收。
