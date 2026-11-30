# Daidai UI 方向

- 风格：`data-terminal`（design-taste-frontend 抽取，seed 1396598554）
- 平台：Windows 桌面应用（Electron）
- 技术：Vue 3 + Tailwind CSS v4 + shadcn-vue / Reka UI
- 字体：Public Sans Variable（正文/界面）+ JetBrains Mono Variable（版本号、体积、路径）

## 为什么选 data-terminal

Daidai 的工作是一次次可复现的环境装配：选择软件、核对清单、执行写入。它更像“长时间阅读的技术控制台”而不是营销页或消费级仪表盘。`data-terminal` 的规则——同一底色、明度分层、所有选中态用同一条 1px 强调线、数字用符号而非红绿——正好对应“清单 + 装配”的语义。

## 一句话理念

在这块屏幕上，**这台机器待装配的软件清单** 变成 **一张带 1px 选中刻线的工单**。

- 每一条被勾选的软件，都由同一条 1px 强调线标记。
- 右侧“安装清单”是工单的汇总联：数量、下载量、占用量、镜像源。
- 顶部“就绪度”条是工单的状态栏，不是营销数字。

## 屏幕要回答的问题

**“这台机器还缺哪些开发环境，我选了哪些，代价多大？”**

- 最大区块：软件选择列表（分组、可筛选、可勾选）。
- 最大数字：清单汇总里的预计下载量/占用量（20px，等宽，tabular）。
- 第一动作：标题行右侧“开始配置（n）”，打开配置预览。

## 产品标识与签名元素

- **产品标识**：方括号 `[ ]` 包裹一个勾。方括号来自终端提示符，勾来自“配置完成”；单色描边，不使用彩色底块或字母方块。
- **签名元素**：`ReadinessStrip` + `InstallManifest` 的组合——按“已安装 / 未安装 / 已选 / 预计下载”分格的工况条，以及右侧可移除条目的工单清单。
- **面的来源**：Public Sans 的工业感正文 + JetBrains Mono 的版本/体积数字；强调色只出现在 1px 线与焦点环上，不铺满按钮。

## 设计令牌

```css
--ground: #171719;
--surface: #131217;
--raised: #212023;
--border: #222224;
--rule: #1b1a1f;
--control: #3a3a3e;
--text: #ffffff;
--muted: #8a8c92;
--accent: #4a8ad6;
--accent-ink: #9cc0ee;
--positive: #5fc39c;
--pill-positive-bg: #1b2828;
--negative: #e5566f;
--warning: #d9a441;
--radius-card: 6px;
--radius-control: 999px;
--sidebar-width: 224px;
--row-height: 56px;
--gap: 24px;
--pad: 32px;
--control-height: 34px;
--fs-title: 26px;
--fs-section: 20px;
--fs-kpi: 20px;
--fs-body: 13px;
--fs-small: 12px;
```

规则：

- 强调色占比 < 3%，只做 1px 选中线、焦点环、复选框边框。
- 卡片比底色更暗（`--surface`），不投影；需要浮层时才用阴影。
- 状态色只用于状态：已安装（绿）、未安装（灰）、警告（黄）。数字本身不带红绿。
- 全部数字 `font-variant-numeric: tabular-nums`；版本/体积/路径用等宽。
- 不用渐变、玻璃、发光、图标底块、彩色胶囊导航、KPI 迷你折线。
- 标题 26px，不出现在 32px 以上的“落地页标题”；正文 13px，最小 11px。

## 布局

- 桌面：224px 标签侧边栏 + 流式主画布（32px 内边距）+ 344px 安装清单侧栏。
- 侧边栏与画布同一底色，1px 规则分割；激活项用与文字等宽的 1px 强调下划线。
- 主列表按类别分组；行高 56px；列：勾选、名称/说明、版本、体积、状态。
- <1280px：安装清单移到列表下方；<1024px：侧边栏变成 56px 顶栏 + 全屏导航层；<640px：列表行变两行。
- 所有区块共享同一组左右边距；不使用孤立的单侧留白。

## 交互与状态

- 勾选即时更新就绪度与清单；`aria-live="polite"` 宣布“已选 n 项”。
- 搜索/状态筛选无结果时保留列表框架，给出一句空状态和“清除筛选”。
- “开始配置”打开预览弹窗：列出所选条目、体积、镜像源，并明确说明安装引擎尚未接入。
- 弹窗可用 Esc / 关闭按钮退出；关闭后焦点回到触发按钮。
- 键盘：Tab 可达所有控件，可见 2px 焦点环；图标按钮必须有 `aria-label`。
- 动效只做反馈（120–160ms），尊重 `prefers-reduced-motion`。

## 数据与页面扩展

`src/renderer/src/data/catalog.ts` 已删除；软件目录、安装状态与版本均来自真实扫描。Daidai 内置直装引擎仍未接入，界面只在设置页明确说明，不再使用示例本机/示例状态文案。

镜像源、环境变量、配置分享、运行记录与逐项设置的页面规格见 `docs/design/2026-11-30-real-features-ui.md`。
