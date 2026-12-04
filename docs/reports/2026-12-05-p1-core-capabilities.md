# P1 核心能力验收报告

> 分支：`feature/p1-core-capabilities`
> 对应计划：`docs/plans/2026-12-05-p1-core-capabilities.md`
> 状态：验收通过（待合并；真实安装待 VM）

## 1. 交付摘要

| 项目                                 | 状态                 | 证据                                                     |
| ------------------------------------ | -------------------- | -------------------------------------------------------- |
| P1-1 Daidai 直装引擎 + 首批真实清单  | 完成，待 VM 真实安装 | `124832e`、`6851a88`；5 个官方哈希已下载复核；301 个单测 |
| P1-2 Scoop/Chocolatey 安装位置自定义 | 完成                 | `2d8b9e9`；单测 + E2E 保存/非法路径                      |
| P1-3 Windows Store/Appx 检测         | 完成                 | `2d8b9e9`；单测 + Appx E2E                               |
| P1-4 便携软件手动标记                | 完成                 | `2975e02`；单测 + 标记/重载/取消 E2E                     |
| P1-5 便携版数据目录                  | 完成                 | `54eb7d7`；9 个解析/回退单测                             |

## 2. 基线

- 改动前：`pnpm test` 26 files / 156 tests 通过；`pnpm typecheck`、`pnpm lint` 通过。
- 改动后：38 files / 301 tests 通过；`pnpm typecheck`、`pnpm lint` 通过；`pnpm build` 通过。

## 3. 测试记录

### 单元 / 集成

```text
$ pnpm test
Test Files  38 passed (38)
Tests       301 passed (301)
```

覆盖：Daidai 清单校验（含 5 个真实清单）、下载 fake 的哈希/大小校验、安装器脚本构造与 3010/1223、zip 条目穿越/strip/原子替换、`installed.json` 原子写/history、安装计划 daidai scope/提权、安装队列成功/失败/取消映射、路径检测/校验/只读矩阵、手动标记合并/去重/探针跳过、Appx 解析/映射、便携目录解析/只读回退、store/组件。

### E2E

```text
$ pnpm test:e2e
18 passed, 2 skipped (46.1s)
```

新增/更新用例：设置页 Daidai 清单与偏好、Daidai 偏好下逐项选择清单并显示安装确认、无清单软件不可用、安装位置保存与非法路径、Appx 来源/版本/包名、手动标记→已安装·手动标记→reload 保留→取消、390 布局。

### 构建

```text
$ pnpm build
✓ built in 697ms（main/preload/renderer 全部成功）
```

### 真实清单哈希复核（主代理执行，仅下载到临时目录计算哈希，不执行安装）

| 清单            | SHA-256          | 大小       | 结果       |
| --------------- | ---------------- | ---------- | ---------- |
| 7-Zip 26.06     | `9b697f65…f42ec` | 1,659,704  | 与清单一致 |
| CMake 4.5.1     | `0041a258…2356`  | 40,579,072 | 与清单一致 |
| uv 0.13.13      | `b656d0fe…576a`  | 15,732,878 | 与清单一致 |
| Ninja 1.13.2    | `07fc8261…dc65`  | 291,570    | 与清单一致 |
| Node.js 26.14.0 | `3a86e25c…920c`  | 41,097,160 | 与清单一致 |

同时用 `unzip -l` 复核了 portable 结构：ninja 根目录只有 `ninja.exe`；uv 根目录为 `uv.exe/uvx.exe/uvw.exe`；Node zip 顶层为 `node-v26.14.0-win-x64/` 且包含 `node.exe/npm.cmd/npx.cmd`。

## 4. UI 验收

- 使用 chrome-devtools MCP 打开 `pnpm dev` 的渲染器（`http://localhost:5173`）检查设置页与逐项弹窗：1440、768、窄视口（Chrome 最小 502px）均无横向滚动；短视口（502×422）弹窗可内部滚动；控制台无 error/warn。
- Chrome DevTools 对 Electron API 不可见，因此浏览器预览显示“未找到内置清单/浏览器预览”空态；Electron 真实数据由 Playwright E2E 断言。
- 390 宽度由 Playwright E2E 覆盖（无横向滚动、矮视口弹窗可滚到底）。
- 截图：
  - `docs/reports/assets/p1-settings-1440.png`
  - `docs/reports/assets/p1-settings-768.png`
  - `docs/reports/assets/p1-settings-narrow.png`
  - `docs/reports/assets/p1-item-dialog-7zip.png`
  - `docs/reports/assets/p1-item-dialog-daidai.png`
  - `docs/reports/assets/p1-dialog-short-viewport.png`

## 5. 审查

- 独立审查代理：后端/安全 + 前端/可访问性（未参与实现）。
- **后端 blocker 已修复**：下载临时文件原先固定 `.download`，`Expand-Archive`/`Start-Process` 会拒绝；现按清单策略命名为 `.zip/.exe/.msi`，并加引擎回归测试。
- **后端 major 已修复**：PowerShell `Start-Process -ArgumentList` 对含空格路径不加引号；安装器参数改为显式引用，UAC 外层 `-File <innerPath>` 也改为带引号的单参数串。
- 其他修复：`installed.json` 损坏时拒绝覆盖；手动标记/安装位置偏好损坏时先备份；临时写文件改为唯一名；zip 条目拒绝 `.. `、尾部点/空格与 Windows 保留名；用户级安装路径增加可写探测；Daidai 清单缺失时 UI 显示不可用并阻断安装；Daidai 版本锁定在计划阶段强制忽略；设置页清单标签中文化/去等宽/来源状态去 accent；补 aria-label、去重复 alert、刷新同时重载清单与安装位置。
- 未修复/记录：下载取消仍只在队列项之间生效（UI 已说明当前项完成后停止）；installer 安装成功以退出码 0/3010 为准，未额外查询卸载注册表；安装位置机器级目录的可写性留给 UAC 脚本验证。以上列入已知限制，不阻塞合并。

## 6. 已知限制

- 真实安装/UAC/下载/卸载/升级只在 VMware Windows 11 按 `docs/testing/vmware-windows11.md` 验收；本机与 CI 未执行。
- Daidai 首批只有 5 个固定版本清单；installer 安装的软件需在 Windows 应用列表卸载；portable 不自动写 PATH。
- 已有 Scoop/Chocolatey 安装不迁移；根目录已安装后只读。Scoop 缓存通过实验性 `SCOOP_CACHE` 注入；Chocolatey 缓存通过 `--cache-location` 只影响 Daidai 命令，不写全局配置。
- Appx 仅当前用户、仅映射 4 项；VS Code appx 不证明 Store 渠道。
- 手动标记是用户确认，无法自动校验软件真实存在。

## 7. 结论

P1 五项均已实现并通过本机单测、构建与 E2E；审查 blocker/major 已修复，剩余限制已记录。真实系统写入、下载、UAC 与安装器行为仍待 VM 验收。
