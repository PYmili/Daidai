# 开发计划：Daidai 内置直装基座

- 日期：2026-11-29
- 状态：已实现（只读契约/设置/检测）；浏览器与生产 UI 验收通过，Electron 内置状态待真机
- 决策：`docs/decisions/0001-package-managers.md`
- 前置：`docs/plans/2026-11-29-package-manager-contract.md`

## 目标

把“Daidai 自创基座”作为第三个 provider 接入现有契约：

1. `daidai` provider ID；`DaidaiPackageRef`（strategy/scope）；`AutoProviderId` 仍只包含 Scoop/Chocolatey。
2. 软件目录为每个软件增加 Daidai 清单引用；按软件声明 `user`/`machine` scope。
3. 解析器：Daidai 仅手动选择，auto 永不选 Daidai；machine scope 标记需要 UAC。
4. 主进程：Daidai 内置状态（`mode: builtin`、应用版本、用户数据目录）、`installed.json` 只读解析、检测上下文。
5. 设置页：Daidai 偏好与状态行；自动映射说明“Daidai 不参与 auto”。
6. 列表/清单：Daidai 徽标、机器级锁标记。
7. 测试：解析器、Daidai 状态/存储解析、偏好持久化。
8. ADR/README/CLAUDE/CONVENTIONS 同步。

## 范围

- `src/shared/package-managers.ts`、`package-resolution.ts`。
- `src/main/services/package-managers/daidai.ts`、`index.ts`、`src/main/ipc/package-managers.ts`。
- `src/renderer/src/data/catalog.ts`、`views/SettingsView.vue`、环境列表/清单组件。
- `src/renderer/src/stores/package-managers.spec.ts` 等测试。
- 文档与截图。

## 非目标

- 不实现 Daidai manifest 加载、官方下载、哈希/签名校验、静默安装/解压、版本记录或回滚。
- 不实现外部底座的一键安装或 UAC。
- 不实现单项覆盖 UI。
- 不把真实已安装状态接入软件列表；列表中的已安装/版本/体积仍为示例。
- 不执行真实 Scoop/Chocolatey/Daidai 安装命令。

## 任务拆分

| #   | 任务                                  | 验证                        |
| --- | ------------------------------------- | --------------------------- |
| 1   | ADR 扩展 Daidai 决策                  | 文档审阅                    |
| 2   | 共享 provider/ref/status/解析器       | typecheck + 解析器单测      |
| 3   | 目录增加 Daidai 引用与 scope/strategy | typecheck                   |
| 4   | 主进程内置检测 + installed.json 解析  | 单测（不执行真实命令/下载） |
| 5   | IPC 检测上下文 + preload 类型         | typecheck                   |
| 6   | 设置页/列表/清单 Daidai 显示          | 浏览器 + 生产构建 inspector |
| 7   | README/CLAUDE/CONVENTIONS/报告        | 文档审阅                    |

## 验收标准

- [x] `pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm test`、`pnpm build` 通过。
- [x] 解析器：auto 永不选 Daidai；仅 Daidai 可用时 auto 返回“需要手动选择”；强制 Daidai 生效；machine scope 标记 UAC。
- [x] 设置页显示 Daidai/Scoop/Chocolatey 三个底座与四个偏好选项；浏览器预览降级正常。
- [x] 环境列表选择 Daidai 后显示 Daidai 徽标；`.NET SDK`、`PowerShell 7`、`Docker Desktop`、`PostgreSQL` 显示机器级锁标记。
- [x] 自动模式仍使用 Scoop/Chocolatey；Daidai 不参与 auto。
- [x] 移动端 390 无横向溢出；生产 inspector 设置页 0 FAIL / 0 WARN。
- [ ] Electron 窗口内 Daidai 状态显示“内置”并带应用版本/路径。（代码完成，待真机截图）
- [x] 文档明确 Daidai manifest/下载/哈希/安装引擎尚未实现。

## 验证记录

- 2026-11-29：`pnpm typecheck`、`pnpm lint`、`pnpm format:check` 通过；`pnpm test` 8 个文件 / 31 个用例通过；`pnpm build` 通过。
- 2026-11-29：dev + chrome-devtools 验证设置页 4 个偏好、环境页 Daidai 徽标、机器级锁、390 无溢出、0 控制台错误。
- 2026-11-29：生产 inspector 设置页 0 FAIL / 0 WARN；环境页 0 FAIL / 1 WARN（56% 元信息 <13px）。
- 未运行 `pnpm build:win`；未在 Electron 窗口截图验证 Daidai 检测状态。
- 完整报告：`docs/reports/2026-11-29-daidai-provider.md`。
