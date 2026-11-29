# 验收报告：开发环境初始化与应用外壳

- 日期：2026-11-29
- 结果：通过（0 blocker；1 条非阻断 WARN）
- 推送：`main` → `origin/main`，commit `0264ef6`
- 计划：`docs/plans/2026-11-29-init-dev-environment.md`
- 设计：`docs/design/daidai-ui-direction.md`
- 规范：`docs/CONVENTIONS.md`

## 1. 命令与结果

| 命令               | 结果                                                  |
| ------------------ | ----------------------------------------------------- |
| `pnpm typecheck`   | 通过（node + web 两套检查）                           |
| `pnpm lint`        | 通过（0 error / 0 warning）                           |
| `pnpm test`        | 通过：3 个测试文件，7 个用例                          |
| `pnpm build`       | 通过：`out/main`、`out/preload`、`out/renderer`       |
| `pnpm build:win`   | 未运行（需要生成 NSIS 安装包，留待发版时执行）        |
| 生产构建浏览器检查 | 通过：`out/renderer` 静态服务 + Chrome，非 dev server |

构建产物（最后一次 `pnpm build`）：

- 主进程 `out/main/index.js`：约 1.5 kB
- 预加载 `out/preload/index.js`：约 0.45 kB
- 渲染器 JS：约 577 kB（未压缩）
- 渲染器 CSS：约 36.9 kB
- 字体：Public Sans / JetBrains Mono 的 woff2 子集随包输出

## 2. UI 验收

三档截图（生产构建）：

- 桌面 1440：`docs/reports/assets/2026-11-29/desktop.jpg`
- 平板 768：`docs/reports/assets/2026-11-29/tablet.jpg`
- 手机 390：`docs/reports/assets/2026-11-29/mobile.jpg`
- 手机端安装清单：`docs/reports/assets/2026-11-29/mobile-manifest.png`
- 配置预览弹窗：`docs/reports/assets/2026-11-29/dialog.png`

手动交互验证（Chrome DevTools MCP）：

- 状态筛选：全部 / 未安装 / 已安装切换后，分组数量与条目即时更新。
- 搜索：`docker` 只保留 Docker Desktop；`zzz` 显示空状态与“清除筛选”，点击后恢复。
- 勾选：Docker Desktop 加入后，已选 4 → 5，预计下载 370 → 990 MB，预计占用 1.2 → 3.4 GB，安装清单同步增加条目。
- 清单：单项移除、清空、分类全选/取消全选均生效；汇总由条目计算。
- 弹窗：打开后焦点在关闭按钮；复制清单成功并在 `aria-live` 区域播报“清单已复制”；关闭后焦点回到“开始配置”按钮。
- 移动端：侧边栏折叠为顶栏 + 导航弹窗；路由切换正确更新标题，页面状态由 Pinia 保留。
- 控制台：生产构建 0 error；字体 `Public Sans Variable`、`JetBrains Mono Variable` 均加载成功。
- 横向溢出：1440 / 768 / 390 均为 0。

设计检查工具：

- `lint.mjs --app src/renderer/src`：0 FAIL，26 WARN。
  - 24 个 mono：这是 `data-terminal` 风格对版本号、体积、路径的明确选择；已在设计文档与本文说明。
  - 2 个 shadow：仅用于移动端导航和 Dialog 两个浮层，符合 app-screen 规则。
- `inspect.mjs --app http://localhost:4173/`：0 FAIL，1 WARN。
  - WARN：@1440 与 @768 有 46% 的文本小于 13px。主要由 12px 的版本号、状态、单位、侧栏元信息和表格辅助标签构成；主体软件名/说明、清单内容、弹窗正文均为 13px。按 app-screen 规范“数据与标签 13–14px，11–12px 留给子行和轴标签”，这是密集桌面工具的刻意取舍，记录为非阻断。

## 3. 设计 critique（ROUND 1）

```
ROUND 1
Seen in one second: 一块深色工单界面，左边是待装配软件，右边是安装清单，顶部给出已安装/未安装/已选/下载量。
Idea (one sentence): 把“这台机器待装配的软件清单”做成一张带 1px 选中刻线的技术工单。
Live thing: 勾选软件后，就绪度条、安装清单、下载/占用汇总和“开始配置（n）”即时联动；可打开预览并复制清单。
Layout words by section: 侧栏=标签导航+本机范围 / 顶部=标题+摘要+唯一主按钮 / 就绪度=四格分段条 / 列表=按类别分组的可勾选行 / 右侧=工单清单+汇总+镜像源。
Scores: design 8.0 · usability 8.5 · creativity 7.5 · content 8.0 → overall 8.0
Caps applied: none
Top three problems (most visible first), each with the screenshot it shows in and the fix:
1. 筛选标签的 1px 活动下划线溢出容器，触发了纵向滚动条箭头；在 desktop.jpg 的“已安装 4”右侧可见。修复：标签容器加 overflow-y-hidden，桌面端改为 overflow-visible。
2. 生产构建把小型字体子集内联为 data URI，被 CSP 拦截；只在生产构建控制台出现。修复：CSP 增加 font-src 'self' data:，生产构建复核字体均加载。
3. 安装清单在 DOM 中渲染了两份（桌面侧栏 + 移动端下方），产生重复 id 和重复 aria-live；在移动端全页截图中可见。修复：只保留 grid 中的一份，窄屏自然堆叠，复核为 1 份。
Remaining: 46% 元信息为 12px（非阻断）；没有列排序/分页（14 条数据不需要）；安装状态仍为示例数据。
```

## 4. 已知限制

- 安装引擎、下载器、静默安装参数、失败回滚尚未实现。
- 镜像源页面、环境变量页面、配置分享页面、运行记录页面为占位页面。
- 没有系统探测；“已安装”状态、版本、体积均来自 `src/renderer/src/data/catalog.ts` 的示例目录。
- 没有 E2E 测试；当前为 store/纯函数/组件级 Vitest。
- 没有代码签名与自动更新；自动更新依赖与配置尚未接入。
- 仅维护 Windows x64 + NSIS；macOS/Linux 打包配置已移除。
- 主进程没有业务 IPC；`window.api` 为空，类型边界在 `src/preload/api.d.ts`。

## 5. 示例数据清单

示例目录共 14 项，安装状态与初始选择如下；接入真实探测后整体替换：

- 已安装：Node.js、Git、Visual Studio Code、Windows Terminal。
- 初始已选：Python、pnpm、uv、PostgreSQL（下载 370 MB，占用 1.2 GB）。
- 其余未安装：.NET SDK、PowerShell 7、Docker Desktop、Redis、CMake、Ninja。

## 6. 复现检查

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm test
pnpm build

# 生产界面检查（任选一种静态服务）
python -m http.server 4173 --directory out/renderer
# 打开 http://localhost:4173/
```

设计检查工具为本地技能脚本，不属于项目依赖：

```bash
node "C:/Users/pymili/.claude/skills/design-taste-frontend/scripts/lint.mjs" --app src/renderer/src
node "C:/Users/pymili/.claude/skills/design-taste-frontend/scripts/inspect.mjs" --app http://localhost:4173/
```
