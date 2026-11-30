# 开发计划：CI 成功后构建 Windows 便携版

- 日期：2026-11-30
- 状态：已实现（本机打包/CI 运行待授权）
- 关联：`docs/TESTING.md`、`docs/testing/vmware-windows11.md`

## 目标

1. 增加 electron-builder `portable` 目标，生成免安装单文件 `Daidai-<version>-portable.exe`。
2. 增加 `pnpm build:portable` 本地构建命令；CI 在 E2E 构建后复用 `out/`，只执行 `pnpm package:portable`。
3. GitHub Actions 的 `e2e` job 在 E2E 通过后自动打包便携版，上传 `Daidai-Windows-portable` 工件（exe + `SHA256SUMS.txt`）。
4. E2E 失败时不打包；`check` 失败时 `e2e` job 不运行。
5. 文档说明如何下载、校验哈希并复制到 VMware Windows 11 虚拟机测试。

## 范围

- `electron-builder.yml`：增加 `portable.artifactName` 与 `requestExecutionLevel: user`。
- `package.json`：增加 `package:portable`、`build:portable`。
- `.github/workflows/ci.yml`：在 `e2e` job 增加打包、校验和、上传 artifact。
- README、CLAUDE、CONVENTIONS、TESTING、VM 手册。

## 非目标

- 不配置代码签名；构建产物仍可能触发 SmartScreen。
- 不创建 GitHub Release，只上传 Actions artifact。
- 不实现完全数据便携（`PORTABLE_EXECUTABLE_DIR`）；用户数据仍按 Electron 默认写入 `%APPDATA%`。
- 不删除 NSIS 配置；`build:win` 仍可用。
- 不修改安装引擎或包管理逻辑。

## 验收标准

- [ ] `pnpm build:portable` 生成 `dist/Daidai-<version>-portable.exe`。
- [ ] CI `e2e` job 在 E2E 通过后生成便携版和 `SHA256SUMS.txt`。
- [ ] E2E 失败时没有 `Daidai-Windows-portable` 工件。
- [ ] 工件可下载、解压，哈希与 `SHA256SUMS.txt` 一致。
- [ ] 便携版 exe 可在 VMware Windows 11 中直接运行，无需安装。
- [ ] 文档明确便携版仍使用 `%APPDATA%`，VM 测试用快照还原。

## 风险

- 未签名 exe 可能被 SmartScreen/杀毒软件拦截；测试环境手动允许。
- Electron portable target 仍会把用户数据写到 `%APPDATA%`；VM 测试后需还原快照。
- CI 的 `e2e` job 复用 `pnpm test:e2e` 的 `out/`；如果未来修改 `test:e2e` 不再构建，需要同步调整。
- Actions artifact 默认保留 14 天；过期后可重跑 CI 生成。
