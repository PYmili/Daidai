# TypeScript 与项目开发规范

本文件是后续开发的硬性约定。与既有代码冲突时，以本文件为准；需要偏离时在 PR/提交说明里写明原因。

## 1. TypeScript

- 两个 `tsconfig` 都必须保持 `strict: true`、`noImplicitAny: true`、`noUncheckedIndexedAccess: true`、`noFallthroughCasesInSwitch: true`。不要用 `// @ts-ignore` 绕过；确需忽略时用 `// @ts-expect-error` 并写明原因。
- 禁止 `any`。外部输入用 `unknown`，先做类型守卫或解析再使用。第三方库缺类型时，优先 `unknown` + 收窄，必要时在 `src/renderer/src/env.d.ts` 声明最小模块类型。
- 类型导入必须使用 `import type { ... }` 或 `import { type ... }`（ESLint `consistent-type-imports` 强制）。
- 公共 API（导出的函数、store action、IPC 契约、组件 props/emits）写显式返回类型/参数类型；局部实现可依赖推断。
- 优先用可辨识联合表达状态，而不是多个布尔值：
  ```ts
  type InstallState =
    | { status: 'idle' }
    | { status: 'running'; progress: number }
    | { status: 'done' }
    | { status: 'failed'; message: string; code?: string }
  ```
- 领域数据用 `readonly` / `as const`；不要原地修改传入对象。数组/对象为空时用显式空值，不用 `null` 和 `undefined` 混用。
- 避免非空断言 `!`。确实无法收窄时，先加运行时检查或抛出带上下文的错误。
- 命名：类型/组件 `PascalCase`，变量/函数 `camelCase`，常量 `SCREAMING_SNAKE_CASE`，`.vue` 文件 `PascalCase.vue`，`.ts` 文件 `kebab-case.ts`。
- 导入顺序：Node 内置 → 第三方 → `@/`/`@renderer/` 内部 → 相对路径 → 样式。组间空一行。跨目录引用一律用别名，不写 `../../../`。

## 2. 目录职责

```
src/main/                主进程：窗口、生命周期、装配
src/main/ipc/            IPC handler 注册
src/main/services/       包管理器/安装/镜像等服务（可单测）
src/preload/             上下文桥：只做 window.api 暴露与类型声明，不写业务逻辑
src/renderer/src/        渲染进程：Vue 页面、组件、Pinia、路由、示例数据
  components/ui/         shadcn-vue 源码组件（可改，不直接依赖升级）
  components/layout/     应用外壳
  components/environment/环境配置业务组件
  views/                 路由页面
  stores/                Pinia setup store（环境选择、包管理偏好/检测）
  data/                  示例/静态数据（接入后端后替换）
  lib/                   纯函数工具
src/shared/              IPC 通道、Result、provider 类型与纯函数解析器
tests/e2e/               Playwright Electron E2E（临时用户目录，不执行真实安装）
docs/decisions|plans|design|reports 决策、计划、设计、验收报告
docs/TESTING.md          本地 / CI / VM 测试入口
docs/testing/            VMware Windows 11 手动验收手册
```

- 主进程的业务逻辑应拆成可单测的纯函数/服务模块，`src/main/index.ts` 只负责装配。
- 渲染进程不得导入 `electron`、`fs`、`child_process` 等 Node 模块。
- 共享类型优先放 `src/shared`，不要从主进程反向导入渲染进程代码。
- `@shared` 别名同时配置在 electron-vite、两套 tsconfig 与 vitest；新增共享模块别用 `../../../` 相对路径。

## 3. IPC 契约

- 通道名用常量，集中放在 `src/shared/ipc.ts`，禁止散落字符串。
- 请求/响应用 `ipcMain.handle` + `ipcRenderer.invoke`；渲染器只通过 preload 暴露的 `window.api` 调用，不直接暴露 `ipcRenderer`。
- 返回值统一为 `Result`（`src/shared/result.ts`），不把异常抛过进程边界：
  ```ts
  type Result<T> =
    | { ok: true; data: T }
    | { ok: false; error: { code: string; message: string; details?: string } }
  ```
- 所有 IPC 入参在主进程边界做运行时校验（类型守卫或 schema）；不要信任渲染器传来的路径、URL、命令。
- 长任务用独立事件通道推送进度：`{ jobId, phase, progress, message }`；页面卸载时取消订阅。
- 执行系统命令用 `spawn`/`execFile` + 参数数组，禁止把用户输入拼进 shell 字符串。Windows 下优先显式 `where.exe`、`powershell.exe -NoProfile -NonInteractive`，并处理 UTF-8 输出。

### 3.1 包管理 provider

- 决策见 `docs/decisions/0001-package-managers.md`：Daidai 内置直装 + Scoop（用户级）+ Chocolatey（机器级），不接入 winget。
- 所有包管理器操作必须经 `src/main/services/package-managers/*` 与 `src/shared/package-managers.ts` 契约；渲染器只拿解析结果/检测状态。
- 包引用必须来自软件目录白名单；执行前用 `assertSafePackageRef` / `assertSafeChocolateyRef` 校验；禁止把渲染器传入的任意包名或参数拼进命令。
- Scoop 的 `.cmd` shim 通过固定的 `cmd.exe /d /s /c scoop ...` 包装；`choco.exe` 可直接 `execFile`。
- Daidai 是内置直装基座：`DaidaiPackageRef` 声明 `strategy` 与 `scope`；auto **永不**选择 Daidai，只能通过全局偏好/单项覆盖手动选择。当前只有只读内置状态与 `installed.json` 解析，下载/哈希/安装引擎未实现。
- Chocolatey 与 Daidai `machine` scope 需要管理员/UAC：逐次明确提权并处理用户取消，不默认以管理员启动整个应用。
- 检测只读（`where.exe`、`--version`、导出列表、Daidai 内置状态/getPath）；测试不得执行真实 Scoop/Chocolatey 命令或 Daidai 下载/安装，使用解析器/命令构造与夹具。
- 外部包名是候选映射；实现安装前用 `scoop info` / `choco info` 校验。Daidai 引用是候选清单键，不能当作已存在的 manifest。

## 4. Vue 组件

- 只用 `<script setup lang="ts">`。props/emits 用类型声明：
  ```ts
  const props = defineProps<{ item: SoftwareItem; selected: boolean }>()
  const emit = defineEmits<{ toggle: [id: string] }>()
  ```
- 派生状态用 `computed`，不要用手写 `watch` 同步；跨组件共享才放 Pinia，局部 UI 状态留在组件内。
- 一个文件一个组件；组件名用多词（如 `SoftwareRow`）。模板中不写复杂表达式，抽成 `computed` 或函数。
- 样式优先 Tailwind 工具类；需要复用样式时抽组件或用 `cn()`，不要在模板里拼字符串类名。
- 可访问性：所有输入有可见 label 或 `aria-label`；图标按钮必须有 `aria-label`；装饰图标 `aria-hidden="true"`；弹窗用 Reka UI/shadcn 的 Dialog（自带焦点管理）；状态变化用 `aria-live` 告知。
- 动效只用于反馈，120–160ms，使用 transform/opacity；`prefers-reduced-motion` 下关闭位移。

## 5. Tailwind / 设计系统

- 颜色、字体、圆角、间距令牌定义在 `src/renderer/src/assets/main.css` 的 `:root` + `@theme inline`。组件里不写十六进制色值；状态色也只能通过令牌类使用。
- 使用 `cn()`（`src/renderer/src/lib/utils.ts`）合并条件类名。
- 响应式按移动优先：先写基础布局，再用 `sm/md/lg/xl` 覆盖。桌面工具也要在 768/390 宽度下不横向滚动。
- 不为单个页面临时发明圆角/阴影/字号；新增令牌先改设计文档再改 CSS。
- 数字列使用 `tabular-nums`；版本号、体积、路径、ID 使用 `font-mono`；正文不使用等宽。
- 不使用渐变、发光、玻璃拟态、图标彩色底块、KPI 迷你折线、emoji 作为图标。

## 6. 状态与数据

- Pinia 使用 setup store；state 私有，组件只通过 computed 和 action 读写。
- 所有汇总（数量、下载量、占用量）必须由条目计算，不手写总数；示例数据旁标注“示例”。
- 选择的唯一标识用稳定 `id`，不要用数组下标。
- 接入真实数据后，示例目录必须删除或替换，不能与真实探测结果混用。

## 7. 测试

- 测试框架：Vitest + `@vue/test-utils` + jsdom；跨进程 UI 用 Playwright Electron。Vitest 文件名 `*.spec.ts`，与被测代码同目录。
- 主进程 provider 测试在文件顶部加 `// @vitest-environment node`；只测解析器/命令构造/夹具，不执行真实安装、系统探测或 Daidai 下载。
- 优先测试行为与边界：空选择、全选/反选、搜索无结果、筛选计数、体积汇总、弹窗开关。
- 组件测试必须挂载真实 Pinia（`setActivePinia(createPinia())`）；涉及路由时显式注入 memory router。
- Electron E2E 放在 `tests/e2e/*.spec.ts`，使用 `tests/e2e/fixtures.ts`；每个测试独立启动构建后的应用，`APPDATA`/`LOCALAPPDATA`/`TEMP` 必须重定向到临时目录，并通过 `DAIDAI_USER_DATA_DIR`/`--user-data-dir` 固定 userData，结束后删除。
- E2E 只做 UI/只读检测；不得执行真实 Scoop/Chocolatey 安装、Daidai 下载/安装、UAC 或 PATH/注册表写入。真实安装验收只在 VM 中按 `docs/testing/vmware-windows11.md` 执行。
- 不写只验证实现细节的快照测试。CI 至少执行 `pnpm typecheck && pnpm lint && pnpm test && pnpm build`，并运行 `pnpm test:e2e`。
- `test-results/`、`playwright-report/` 是生成物，不提交；E2E 依赖变化要同步 `pnpm-lock.yaml`。
- 需要 Node 环境的纯逻辑测试在文件顶部加 `// @vitest-environment node`。

## 8. Git 与提交

- 提交信息用 Conventional Commits + 中文描述：`feat: 增加镜像源设置页`、`fix: 修正下载体积汇总`、`chore: 初始化工程`。
- 一个提交只做一件事；格式化与业务改动分开。
- 不提交 `.env`、Token、证书、日志、`out/`、`dist/`、`coverage/`、`.taste-skill/`。
- 本地 Git 凭据拆成两个已 gitignore 的文件：`.env.local` 存 `GITHUB_TOKEN`，`scripts/github/git-askpass.sh` 读取它并作为 askpass。不得提交、不得用 `git add -f`、不得在日志/输出中打印内容。推送时：
  ```bash
  GIT_ASKPASS="$PWD/scripts/github/git-askpass.sh" GIT_TERMINAL_PROMPT=0 git push origin main
  ```
  `.env.local` 会被 Vite 加载，但只有 `VITE_` 前缀变量会暴露给渲染器；不要给 Token 加 `VITE_` 前缀。更稳妥的长期做法仍是仓库外凭据目录；迁移前保持 `.env.local` 仅当前用户可访问。

## 9. Windows 专项

- 路径用 `node:path` 的 `join/resolve`，不要手写 `\\`；URL 用正斜杠。
- 读写文件显式 UTF-8；调用 PowerShell 时用 `-NoProfile -NonInteractive`，必要时设置 `[Console]::OutputEncoding`。
- 区分用户级/系统级环境变量；需要管理员权限的操作必须显式提示并处理 UAC 取消。
- 软件安装器优先使用官方静默参数；执行前校验签名/来源，失败时保留可回滚步骤。
- Scoop 默认在 `%USERPROFILE%\scoop`（用户级），Chocolatey 默认在 `C:\ProgramData\chocolatey`（机器级，需要管理员）；Daidai 当前使用 `app.getPath('userData')/packages` 作为只读检测路径，`machine` scope 的安装路径与 UAC 流程待实现。不要假设三者已安装，先检测再操作。
- 打包只维护 Windows x64：NSIS 安装包 + `portable` 免安装单 exe；涉及代码签名时补 CI 配置，不在本地提交证书。便携版仍使用 Electron 默认 `%APPDATA%` 用户数据目录，除非显式接入 `PORTABLE_EXECUTABLE_DIR` 策略。

## 10. 文档与验收

- 多文件功能先写 `docs/plans/<feature>.md`（目标、范围、非目标、验收、风险），再开发。
- 架构决策写入 `docs/decisions/NNNN-*.md`（ADR），并在计划/README/CLAUDE 中链接。
- UI 任务先有设计方向（`docs/design/`），再实现；验收报告写清命令、截图、已知限制。
- 架构、命令、目录约定变化时同步更新 `CLAUDE.md` 和 `README.md`。
