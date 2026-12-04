# Daidai 测试指南

本文件是日常开发和验收的入口。应用已接入真实扫描、Scoop/Chocolatey 底座安装、Daidai 直装引擎、UAC 提权、软件安装队列、安装位置自定义、镜像源、环境变量、配置方案与运行记录；**不要在宿主机上执行真实安装、卸载、升级、下载或 UAC**。需要验证真实安装行为时，使用 VMware Windows 11 隔离环境，见 [VMware Windows 11 测试手册](testing/vmware-windows11.md)。

## 1. 测试分层

| 层级          | 位置                            | 运行环境                | 命令                                                                                   | 作用                                                                                                      |
| ------------- | ------------------------------- | ----------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 单元/组件测试 | `src/**/*.spec.ts`              | 本机 / Windows CI       | `pnpm test`                                                                            | 目录、解析器、Daidai 清单/下载/解压/记录、安装计划、镜像写入、环境变量、配置方案、日志                    |
| Electron E2E  | `tests/e2e/`                    | 本机桌面 / Windows CI   | `pnpm test:e2e`                                                                        | 启动构建后的 Electron，验证真实扫描、Daidai 清单/安装位置、手动标记、Appx、镜像写入、环境变量、配置与记录 |
| UI 截图       | `tests/e2e/screenshots.spec.ts` | 本机桌面                | `DAIDAI_CAPTURE_SCREENSHOTS=1 pnpm exec playwright test tests/e2e/screenshots.spec.ts` | 生成 `docs/reports/assets/` 下的验收截图；CI 默认跳过                                                     |
| VM 手动验收   | `docs/testing/`                 | VMware Windows 11       | `pnpm build:portable` 后复制到 VM                                                      | 隔离验证真实安装、UAC、PATH/注册表变化、失败与取消                                                        |
| CI            | `.github/workflows/ci.yml`      | GitHub `windows-latest` | 推送/PR 自动执行                                                                       | typecheck、lint、test、build、Electron E2E、便携版打包                                                    |

原则：

- 能单测的逻辑不放进 E2E；E2E 只验证跨进程和真实窗口行为。
- 任何会写入真实用户目录、下载软件或触发 UAC 的用例只在 VM 中执行。
- E2E 使用临时用户目录与临时用户配置；测试结束后删除。
- 测试不读取、不复制 `.env.local`、`scripts/github/git-askpass.sh` 或其他凭据。
- 真实安装/UAC 不存在自动化测试；CI 只做无副作用验证。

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

`pnpm test` 只使用 Vitest + jsdom，不执行真实 Scoop/Chocolatey 命令，也不执行 Daidai 下载/安装。

## 3. Electron E2E

### 3.1 运行

```bash
pnpm test:e2e
```

该命令会先执行 `pnpm build`，再用 Playwright 启动 `out/main/index.js`。E2E 会：

- 把 `APPDATA`、`LOCALAPPDATA`、`USERPROFILE`、`HOME`、`TEMP`、`TMP` 重定向到 `%TEMP%\daidai-e2e-*`。
- 通过 `DAIDAI_USER_DATA_DIR` 让主进程在 ready 前 `app.setPath('userData'/'sessionData')`，并配合 `--user-data-dir`，确保 localStorage/缓存/配置方案/运行日志都不污染真实 `%APPDATA%`。
- 通过 `DAIDAI_E2E_ENV_FILE` 把用户级环境变量读写重定向到临时 JSON，避免读写真实 `HKCU\Environment`。
- 通过 `DAIDAI_E2E_DETECTION_FILE` 把 Windows 卸载注册表/App Paths/开始菜单/Appx 检测重定向到临时 JSON，默认空清单，避免读取真实系统；同时设置 `DAIDAI_E2E_SKIP_EXECUTABLE_PROBE=1` 跳过 `where.exe`、`DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS=1` 跳过 Scoop/Chocolatey/Daidai 包列表、`DAIDAI_E2E_SKIP_KNOWN_PATHS=1` 跳过 Program Files 等真实安装目录，保证夹具结果确定。
- 通过 `DAIDAI_E2E_MANUAL_INSTALLED_FILE` 与 `DAIDAI_E2E_STORAGE_PATHS_FILE` 把手动标记与安装位置偏好重定向到临时文件；设置 `DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY=1`，并把 `SCOOP`/`SCOOP_GLOBAL`/`ChocolateyInstall`/`SCOOP_CACHE` 指到临时目录。
- 设置 `DAIDAI_ALLOW_NARROW_WINDOW=1`，允许在 E2E 中把窗口缩到 390 宽验证响应式布局；生产窗口仍保持 1080 最小宽度。
- 删除可能由 CI 注入的 `ELECTRON_RUN_AS_NODE`，避免 Electron 以纯 Node 模式启动。
- 使用 `--disable-gpu`，减少 Windows CI/虚拟机上的 GPU 启动问题。
- 只点击 UI；应用内部的扫描仍会执行只读命令（`scoop --version`、`choco --version`），启用检测夹具时跳过 `where.exe` 与包管理器已安装列表。
- 不执行安装、卸载、升级或 UAC；镜像源 E2E 只写入临时 `USERPROFILE`/`APPDATA`。

失败时：

```bash
pnpm exec playwright show-report
```

HTML 报告在 `playwright-report/`，失败截图和测试产物在 `test-results/`。两者都已 gitignore，不要提交。

### 3.2 E2E 用例

| 用例           | 验证点                                                             |
| -------------- | ------------------------------------------------------------------ |
| 启动与真实扫描 | 真实主机名/Windows 版本/已安装数量；无“示例本机”；空选择时按钮禁用 |
| 选择与安装确认 | 搜索 Zig、勾选、`开始安装（1）`、确认弹窗列出底座/版本/路径        |
| 逐项设置校验   | 非法版本被拦截、保存禁用；合法版本可保存；弹窗关闭                 |
| 设置页底座状态 | Daidai 内置清单与偏好；Scoop/Chocolatey 状态；偏好自动             |
| Daidai 直装    | 清单列表、逐项选择 Daidai、固定版本/机器级/安装器路径、安装确认    |
| 安装位置       | 当前路径/来源、非法路径拦截、保存后重进保留（临时目录）            |
| 多来源检测     | 卸载注册表/App Paths/开始菜单/Appx 命中时显示已安装与来源          |
| 手动标记       | 标记为已安装、重载保留、取消标记；不伪造 provider                  |
| 镜像源写入     | Node `.npmrc` 写入 npmmirror、读取当前值、恢复官方源（临时目录）   |
| 环境变量与日志 | 新增/删除临时变量、PATH 区可见、运行记录出现对应条目               |
| 配置方案       | 保存当前选择、应用方案、删除方案                                   |
| 390 响应式     | 六个页面无横向滚动；393×420 矮视口弹窗可滚动                       |

当前 E2E 不覆盖：真实安装、卸载、UAC、实际下载、哈希不匹配、部分失败回滚。这些需要在 VM 中补测；Daidai 清单哈希/下载/解压的纯逻辑由 Vitest 覆盖。

### 3.3 验收截图

```bash
DAIDAI_CAPTURE_SCREENSHOTS=1 pnpm exec playwright test tests/e2e/screenshots.spec.ts
```

截图写入 `docs/reports/assets/2026-11-30-real-features/`，覆盖 1440、390 与 393×420。已安装检测增强的截图写入 `docs/reports/assets/2026-11-30-installed-software-detection/`，展示状态 / 来源列与“检测依据”。这些用例在 CI 中默认跳过。

### 3.4 添加 E2E 用例

- 测试文件放在 `tests/e2e/*.spec.ts`，使用 `tests/e2e/fixtures.ts` 的 `test` 和 `expect`。
- 每个测试独立启动 Electron，使用独立临时 profile；不要共享应用实例。
- 优先使用角色和可访问名称定位；确需稳定定位时用 `data-testid`，不要依赖 CSS 层级。
- 不要写 `waitForTimeout`；使用 Playwright 自动等待、`requestAnimationFrame` 等待布局或 `expect.poll`。
- 检测夹具用 `test.use({ detection: ... })` 注入；所有路径必须以 `__E2E_ROOT__` 开头，fixture 会替换为本次临时目录并创建目录/空文件，测试结束后随临时目录删除。默认空清单，不要用真实注册表/开始菜单做断言。
- 不要执行真实安装/UAC；镜像源与环境变量写入只允许落在临时目录/临时 JSON。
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
6. 便携版优先把用户数据放在 exe 同级 `DaidaiData/`，不可写时回退 `%APPDATA%`；VM 测试前建快照，测试后还原即可。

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
- 不替代 VM 验收。真实安装、UAC、PATH/注册表写入、失败回滚必须在 VM 中验证。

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
- [ ] 没有在宿主机执行真实安装/UAC；镜像源 E2E 只写临时目录。

## 7. 已知限制

- Daidai 首批只有 5 个固定版本清单；installer 安装的软件需在 Windows 应用列表卸载；portable 不自动写 PATH；真实安装/下载/UAC 仍需 VM 验收。
- 外部包名是候选映射；安装前由主进程用 `scoop info` / `choco info` 校验，失败项会明确记录。
- 真实安装/UAC/卸载/升级只通过 VM 手工验收；CI 不做。
- Electron 窗口最小尺寸是 1080×720；390 布局通过 E2E 专用 `DAIDAI_ALLOW_NARROW_WINDOW=1` 验证。
- Windows CI runner 的预装软件可能与本地不同（例如可能预装 Chocolatey）；E2E 不断言外部底座一定未安装。
- CI runner 是 Windows Server，不是 Windows 11；不能替代 Windows 11 VM 的安装器/UAC/兼容性验收。
