# 实施记录：CI 成功后构建 Windows 便携版

- 日期：2026-11-30
- 状态：代码与文档已落地；本机打包/CI 运行待授权
- 计划：`docs/plans/2026-11-30-portable-packaging.md`
- 使用说明：`docs/TESTING.md`、`docs/testing/vmware-windows11.md`

## 1. 已落地内容

| 文件                               | 内容                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `electron-builder.yml`             | 增加 `portable.artifactName: ${productName}-${version}-portable.${ext}`、`requestExecutionLevel: user` |
| `package.json`                     | `package:portable`（只打包）、`build:portable`（构建后打包）                                           |
| `.github/workflows/ci.yml`         | `e2e` job 在 E2E 通过后打包、生成 SHA256、上传 `Daidai-Windows-portable`                               |
| `README.md`                        | 便携版构建命令、CI 工件说明                                                                            |
| `docs/TESTING.md`                  | Actions 工件下载、哈希校验、VM 复制步骤                                                                |
| `docs/testing/vmware-windows11.md` | VM 构建/运行流程改为优先使用便携版 exe                                                                 |

## 2. 命令

本地：

```bash
pnpm build:portable
```

输出：`dist/Daidai-<version>-portable.exe`。

CI：

- `check` 通过后运行 `e2e`。
- `e2e` 执行 `pnpm test:e2e`。
- 通过后执行 `pnpm package:portable`。
- 生成 `dist/SHA256SUMS.txt`。
- 上传 artifact `Daidai-Windows-portable`。

## 3. 验证状态

已通过静态检查（`pnpm typecheck`、`pnpm lint`、`pnpm format:check`）。未执行 `pnpm build:portable` 或 CI，因为构建/打包会启动项目工具链，按项目规则需要另行授权。

待确认：

- [ ] `pnpm build:portable` 在 Windows 本机生成正确文件名。
- [ ] CI `e2e` job 能成功运行 `pnpm package:portable`。
- [ ] 工件包含 exe 与 `SHA256SUMS.txt`。
- [ ] VM 中便携版 exe 可直接运行。
- [ ] SmartScreen 提示有记录，发布前补代码签名。

## 4. 已知限制

- 未签名，SmartScreen 可能拦截。
- 便携版是免安装单 exe，但用户数据仍写到 `%APPDATA%`；不是完全数据便携。
- 只上传 Actions artifact，不创建 Release；artifact 保留 14 天。
- CI runner 是 Windows Server，不是 Windows 11；最终兼容性用 VM 验收。
