# 开发计划：开发环境初始化与应用外壳

- 日期：2026-11-29
- 分支：`main`（仓库首次初始化，直接在 main 建立基线）
- 状态：已验收（2026-11-29），已推送 `origin/main`（`0264ef6`）
- 关联设计：`docs/design/daidai-ui-direction.md`
- 关联规范：`docs/CONVENTIONS.md`
- 关联验收：`docs/reports/2026-11-29-init-acceptance.md`

## 目标

把 electron-vite + Vue 3 + TypeScript 模板整理成 Daidai 可继续开发的工程基线：

1. Windows 优先的构建、打包与 CI 配置。
2. Tailwind CSS v4 + shadcn-vue（Reka UI）设计系统，本地字体，离线可用。
3. 应用外壳与环境配置主界面：侧边栏导航、软件选择列表、安装清单、就绪度摘要、配置预览弹窗。
4. TypeScript/项目编码规范、Vitest 测试、GitHub Actions CI。
5. Git 仓库初始化、`main` 分支、远程 `origin`、初始提交与推送。

## 范围

- `src/main`：窗口尺寸/标题/背景色、Windows 应用标识；移除模板 ping 示例。
- `src/preload`：保留 `window.electron`，把自定义 `api` 的类型收敛为可扩展的 `DaidaiApi`。
- `src/renderer`：Tailwind v4、设计令牌、路由、Pinia store、示例软件目录、应用外壳与主界面。
- 工程：`components.json`、`vitest.config.mts`、`.gitattributes`、CI、README、CLAUDE.md、规范文档。
- 打包：`electron-builder.yml` 收敛为 Windows/NSIS，产品名与 appId 改为 Daidai。

## 非目标

- 不实现真实软件安装、下载、静默安装参数、回滚。
- 不实现镜像源真实写入、环境变量/注册表写入、配置文件生成。
- 不实现配置方案的真实导入/导出与系统探测（界面中的安装状态为示例数据）。
- 不做 macOS/Linux 打包，不做自动更新，不做亮色主题。
- 不接入真实 IPC 业务接口；`window.api` 保持空实现，只建立类型边界。

## 架构与约定

- 渲染器使用 hash 路由（`createWebHashHistory`），保证生产环境 `file://` 下可直接工作。
- 选中状态、筛选、搜索集中在 Pinia `useEnvironmentStore`；组件只读 store。
- 示例目录数据在 `src/renderer/src/data/catalog.ts`，所有统计值由条目计算，不手写总数。
- shadcn-vue 组件源码放在 `src/renderer/src/components/ui`；业务组件按 `layout/`、`environment/` 分组。
- 后续特权操作一律走 `ipcMain.handle` + preload 的 `window.api`；渲染器不直接使用 Node。
- 设计令牌只定义在 `src/renderer/src/assets/main.css`，组件不写业务色值（状态色除外）。

## 任务拆分

| #   | 任务                                   | 验证                                  |
| --- | -------------------------------------- | ------------------------------------- |
| 1   | Git/镜像/CI/打包配置                   | `git remote -v`、workflow 语法检查    |
| 2   | Tailwind + shadcn-vue 接入             | `pnpm typecheck`、`pnpm build`        |
| 3   | 规范与 README/CLAUDE.md                | 文档审阅                              |
| 4   | 设计令牌 + 应用外壳                    | `pnpm dev` 截图 1440/768/390          |
| 5   | 主界面与交互（选择、筛选、清单、弹窗） | 手动操作 + 组件/状态测试              |
| 6   | Vitest 测试                            | `pnpm test` 全绿                      |
| 7   | 界面验收                               | `inspect.mjs --app` 0 FAIL + 截图复查 |
| 8   | 提交并推送                             | `git push origin main`、远程分支存在  |

## 验收标准

- [x] `pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build` 全部通过。
- [x] 1440×900、768、390 三档宽度无横向滚动、无控制台报错。
- [x] 主界面能完成：搜索、状态筛选、按分类全选、单条勾选/取消、清单移除、配置预览弹窗。
- [x] 选中数量、下载大小、占用大小均由目录数据计算且互相一致。
- [x] 键盘可完成勾选与打开弹窗；焦点可见；图标按钮有可访问名称。
- [x] `docs/CONVENTIONS.md` 能指导后续 IPC/组件/测试开发。
- [x] `origin/main` 包含初始提交，GitHub Actions 配置存在。

## 风险与回滚

- **shadcn-vue CLI 不识别 electron-vite**：优先手工落地最小组件集，不为了 CLI 改动项目的真实构建配置。
- **Tailwind v4 与 Vite 8**：以实际 `pnpm build` 为准；若插件不兼容，降级 Tailwind 到官方支持的版本并记录。
- **示例数据被误认为真实检测**：界面明确标注“示例本机”，验收报告列出全部示例字段。
- **GitHub Token 已在对话中明文出现**：推送后提醒用户撤销并重新生成；Token 仅存放在仓库外 `~/.config/daidai/`。
- 回滚方式：本次为初始化提交，可直接 revert 对应 commit；不涉及已执行迁移或用户数据。
