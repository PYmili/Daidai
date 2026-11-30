# 实施记录：Electron E2E、GitHub Actions 与 VMware 测试基础设施

- 日期：2026-11-30
- 状态：代码与文档已落地；静态检查与单元测试通过，build/E2E/CI 运行待授权
- 计划：`docs/plans/2026-11-30-testing-infrastructure.md`
- 使用入口：`docs/TESTING.md`
- VM 手册：`docs/testing/vmware-windows11.md`

## 1. 已落地内容

| 文件                                       | 内容                                                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `package.json` / `pnpm-lock.yaml`          | `@playwright/test@^1.65.1`、`test:e2e`（先 build 再跑 Playwright）                                 |
| `playwright.config.ts`                     | `tests/e2e`、串行、60s 超时、HTML 报告、失败重试                                                   |
| `tests/e2e/fixtures.ts`                    | 临时用户目录、`DAIDAI_USER_DATA_DIR`/`--user-data-dir` 隔离、删除 `ELECTRON_RUN_AS_NODE`、失败截图 |
| `tests/e2e/app.spec.ts`                    | 启动/预览、设置页检测、强制 Scoop 不可用、强制 Daidai 机器级锁                                     |
| `.github/workflows/ci.yml`                 | 新增 `e2e` job；`check` 通过后运行；上传 Playwright 产物；通过后打包便携版                         |
| `tsconfig.node.json` / `eslint.config.mjs` | 纳入 E2E 类型检查；忽略 `playwright-report`、`test-results`                                        |
| `.prettierignore`                          | 忽略 Playwright 生成物                                                                             |
| `SettingsView.vue` / `SoftwareRow.vue`     | 增加稳定 `data-testid`，不改变视觉和行为                                                           |
| `docs/TESTING.md`                          | 本地、CI、VM 测试入口和合并前检查清单                                                              |
| `docs/testing/vmware-windows11.md`         | VMware Windows 11 创建、vTPM/加密、快照、账户、网络、用例与排障                                    |

## 2. 命令

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
pnpm test:e2e
```

`pnpm test:e2e` 会先执行 `pnpm build`，然后启动 `out/main/index.js`。E2E 使用临时 `%TEMP%\daidai-e2e-*` 作为 `APPDATA`/`LOCALAPPDATA`/`TEMP`，并通过 `DAIDAI_USER_DATA_DIR` 与 `--user-data-dir` 固定 userData/sessionData，结束后删除。

GitHub Actions：

- `check`：install、typecheck、lint、test、build。
- `e2e`：`needs: check`，install、`pnpm test:e2e`、上传 `playwright-artifacts`；E2E 通过后打包并上传 `Daidai-Windows-portable`。

## 3. 验证状态

已完成静态检查：

| 命令                               | 结果                                        |
| ---------------------------------- | ------------------------------------------- |
| `pnpm typecheck`                   | 通过（node + web + shared，含 `tests/e2e`） |
| `pnpm lint`                        | 通过                                        |
| `pnpm format:check`                | 通过                                        |
| `pnpm test`                        | 通过：8 个文件 / 31 个用例                  |
| `pnpm exec playwright test --list` | 识别 1 个文件 / 4 条用例                    |

未执行 `pnpm build`、`pnpm test:e2e`；按项目规则，构建/启动应用需要另行授权。GitHub Actions 结果需推送后查看。

因此以下项目仍待确认：

- [ ] `@playwright/test` 与 Electron 44 在本机桌面能正常启动应用。
- [ ] E2E 4 条用例稳定通过。
- [ ] `windows-latest` runner 的 Electron 桌面会话正常。
- [ ] 失败时 `playwright-artifacts` 可下载并打开报告。
- [ ] E2E 运行后真实 `%APPDATA%`/`%LOCALAPPDATA%` 无测试残留。
- [ ] VM 手册在实际 Windows 11 VM 中走通。

## 4. 已知限制

- 当前应用只有只读检测；E2E 和 VM 只读清单不覆盖真实安装/UAC。
- E2E 断言依赖初始示例选择（4 项）和目录内容；接入真实软件目录后需同步更新用例。
- E2E 只验证 Electron 窗口；390 移动端仍需浏览器预览验证。
- Windows CI runner 可能预装 Chocolatey，E2E 不断言外部底座一定未安装。
- CI runner 是 Windows Server，不是 Windows 11；不能替代 Windows 11 VM 的安装器/UAC/兼容性验收。
- 未签名安装包在 VM 中可能触发 SmartScreen；发布前需要代码签名。
