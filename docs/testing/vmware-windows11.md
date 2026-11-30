# VMware Workstation Pro + Windows 11 测试手册

适用场景：在另一台电脑上用 VMware Workstation Pro 创建 Windows 11 虚拟机，验证 Daidai 的界面、真实扫描、Scoop/Chocolatey 安装与 UAC、PATH/注册表写入、镜像源、配置方案和回滚，同时不污染宿主机。

当前项目状态：已接入真实扫描、Scoop/Chocolatey 底座安装、UAC 提权、软件安装队列、镜像源、环境变量、配置方案与运行记录；Daidai 内置直装引擎仍未实现。真实安装/UAC 用例必须在 VM 中执行，宿主机只做构建与只读 E2E。

## 0. 原则

- 所有真实安装、卸载、升级、UAC、PATH/注册表写入都只在 VM 中做。
- 每个用例前创建快照，用例后还原；不要依赖应用卸载来清理系统。
- VM 使用 NAT 或 Host-only 网络；不要桥接到生产局域网。
- 不要把宿主机项目根目录、`C:\`、`.env.local`、`scripts/github/git-askpass.sh` 或任何凭据共享进 VM。
- 共享目录只放构建产物和测试证据；运行前复制到 VM 本地目录。
- 快照不是备份。重要 VM 文件夹另外备份。

## 1. 宿主机准备

最低建议：

| 项目   | 建议                                                      |
| ------ | --------------------------------------------------------- |
| CPU    | 支持 VT-x/AMD-V，BIOS/UEFI 中已开启虚拟化                 |
| 内存   | 16 GB 以上（VM 分配 8 GB）                                |
| 磁盘   | 至少 100 GB 空闲                                          |
| VMware | Workstation Pro 17.5+（优先 17.6.x 或更新版本）           |
| ISO    | 微软官方 Windows 11 x64 ISO                               |
| 网络   | 能访问 Windows Update、VMware Tools；国内网络建议配置镜像 |

Hyper-V 注意事项：

- 宿主机开启 Hyper-V 时，VMware 17.5+ 可通过 Windows Hypervisor Platform（WHP）共存，但性能下降，嵌套虚拟化能力有限。
- 如果 VM 内还要跑 Docker Desktop/WSL2，VMware 嵌套虚拟化不保证可用；优先用 Hyper-V VM（开启 `ExposeVirtualizationExtensions`）或物理机。
- 如果这是专用测试机，可以在“启用或关闭 Windows 功能”中关闭 Hyper-V、虚拟机平台、Windows 虚拟机监控程序平台，并关闭内核隔离/内存完整性，以获得更好的 VMware 性能和嵌套虚拟化；这会改变宿主机安全配置，操作前确认影响并重启。
- 不要为了测试 Daidai 的普通 UI 去改宿主机 Hyper-V；只读测试不需要嵌套虚拟化。

## 2. 创建 Windows 11 虚拟机

1. 打开 VMware Workstation Pro，选择 **Create a New Virtual Machine**。
2. 选择 **Custom (advanced)**，硬件兼容性选当前 Workstation 版本。
3. 选择 **Installer disc image file (iso)**，指向 Windows 11 ISO。
4. Guest operating system：
   - 如果有 **Windows 11 x64**，直接选。
   - 否则选 **Windows 10 and later x64**。
5. 命名虚拟机（例如 `Daidai-Win11`），放在独立目录，例如 `D:\VMs\Daidai-Win11`。
6. 磁盘：**80 GB 以上**，选择 **Split virtual disk into multiple files**。
7. 点击 **Customize Hardware**：
   - Memory：**8192 MB**（最低 4096 MB）。
   - Processors：**4**（最低 2）。
   - Network：**NAT**。
   - 删除 Floppy、Printer 等不需要的设备。
   - Display：保持默认；如果 VM 内 Electron 花屏，可在 VM 设置中关闭 3D 加速再试。
8. 完成向导，但先不要启动。

### 2.1 UEFI、Secure Boot 与 vTPM

Windows 11 需要 UEFI + Secure Boot + TPM 2.0。VMware 的 vTPM 需要先加密 VM。

1. 打开 **VM > Settings > Options > Advanced**。
2. Firmware type 选择 **UEFI**。
3. 关闭 VM，打开 **Options > Access Control**，点击 **Encrypt**。
   - 优先选择 **Only the files needed to support a TPM**（如果版本提供）。
   - 记录加密密码；丢失后无法恢复 VM。
   - 加密前删除已有快照；VMware 不允许带快照加密。
4. 打开 **Hardware > Add > Trusted Platform Module**，完成添加。
5. 回到 **Options > Advanced**，勾选 **Enable Secure Boot**（加密和 vTPM 就绪后才可用）。
6. 启动 VM，正常安装 Windows 11。

如果安装时提示 **This PC can't run Windows 11**，依次检查：UEFI、Secure Boot、vTPM 2.0、VM 已加密、Guest OS 类型是 Windows 11/Windows 10 and later x64。

### 2.2 安装后

1. 安装 **VMware Tools**：VM 菜单 > **Install VMware Tools**，在 guest 中运行安装程序并重启。
2. 执行 Windows Update，重启到稳定状态。
3. 设置时间和时区自动同步。
4. 关闭 VM，创建第一个快照 `00-clean`。

## 3. 账户、共享目录与网络

### 3.1 账户

创建两个本地账户：

| 账户           | 类型     | 用途                                         |
| -------------- | -------- | -------------------------------------------- |
| `daidai`       | 标准用户 | 日常 UI、Scoop 用户级、Daidai `user` scope   |
| `daidai-admin` | 管理员   | Chocolatey、Daidai `machine` scope、UAC 验收 |

UAC 保持默认级别，不要关闭。用标准用户运行 Daidai，才能真实看到“需要管理员权限”和 UAC 取消路径。

### 3.2 共享目录

1. VM 设置 > **Options > Shared Folders**，选择 **Always enabled**。
2. 添加宿主机专用目录，例如 `D:\DaidaiTestShare`。
3. 在 guest 中访问 `\\vmware-host\Shared Folders\DaidaiTestShare`。
4. 只把便携版 exe、`SHA256SUMS.txt`、测试截图和日志放进去。
5. 运行前复制到 guest 本地目录，例如 `C:\DaidaiTest\app`，避免应用写入共享目录。

不要把宿主机项目根目录或整个 `C:\` 映射进去；也不要把 `.env.local`、Git askpass 脚本、Token 或证书复制进 VM。

### 3.3 网络

- **NAT**：需要下载/访问外网时使用。
- **Host-only**：测试离线、超时、镜像不可达时使用。
- 测试前记录当前网络模式；切换网络后重新建快照或还原。

## 4. 构建并复制到 VM

在宿主机项目根目录构建便携版：

```bash
pnpm install
pnpm build:portable
```

产物是 `dist/Daidai-<version>-portable.exe`。把 exe 复制到共享目录，再在 VM 中复制到 `C:\DaidaiTest\app`，直接运行，无需安装。

也可以直接下载 GitHub Actions 的 `Daidai-Windows-portable` 工件，里面包含便携版 exe 和 `SHA256SUMS.txt`，不必在宿主机重复构建。

需要未打包目录时：

```bash
pnpm build:unpack
```

产物在 `dist/win-unpacked/`，运行其中的 `Daidai.exe`。

需要测试 NSIS 安装包时：

```bash
pnpm build:win
```

产物在 `dist/`。当前没有代码签名，SmartScreen 可能提示；测试环境选择“仍要运行”。不要把未签名安装包分发给最终用户。

便携版仍是免安装单 exe，但用户数据按 Electron 默认写到 `%APPDATA%` 下的应用目录；VM 测试前建快照，测试后还原即可。

记录产物哈希，便于复现：

```powershell
Get-FileHash .\Daidai-*-portable.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

````

## 5. 快照流程

推荐快照：

| 快照           | 时机                                         |
| -------------- | -------------------------------------------- |
| `00-clean`     | Windows 更新、VMware Tools、账户创建完成后   |
| `01-pre-test`  | 每次测试前（可选，或直接从 `00-clean` 开始） |
| `02-post-test` | 需要保留失败现场时，临时创建；定位后删除     |

操作：

1. 关闭 VM（离线快照更稳定），或至少确认没有安装程序在运行。
2. **VM > Snapshot > Take Snapshot**，填写名称和说明。
3. 测试完成后 **VM > Snapshot > Snapshot Manager**，选择 `00-clean` 或 `01-pre-test` 还原。
4. 每个 VM 同时保留不超过 3 个快照；快照链太深会变慢、占空间。
5. 加密 VM 的快照建议用 GUI 管理；`vmrun` 对加密 VM 可能需要额外凭据，容易失败，不作为主流程。

## 6. 基础界面与只读检测验收

在 VM 中用标准用户 `daidai` 运行 `C:\DaidaiTest\app\Daidai-<version>-portable.exe`。每个用例开始前还原到 `00-clean` 或 `01-pre-test`。

| ID    | 场景            | 步骤                                                                 | 预期结果                                                              | 结果 |
| ----- | --------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- | ---- |
| VM-01 | 启动            | 双击 `Daidai-<version>-portable.exe`                                 | 窗口打开，标题含 Daidai，显示“环境配置”，无崩溃                       | ☐    |
| VM-02 | 设置页检测      | 左侧进入“设置”                                                       | 显示 Daidai/Scoop/Chocolatey；Daidai 状态“内置”；可点“刷新检测”       | ☐    |
| VM-03 | 自动映射        | 回到“环境配置”，搜索 Docker Desktop 并勾选                            | 初始选择为空；底座列显示 Scoop/Chocolatey；Daidai 不参与自动映射      | ☐    |
| VM-04 | 强制 Scoop      | 设置页选“Scoop”，回环境页搜索 Docker Desktop                          | Docker Desktop 显示“不可用”；`开始安装` 禁用并提示不可用             | ☐    |
| VM-05 | 强制 Chocolatey | 设置页选“Chocolatey”，回环境页勾选 Docker Desktop                    | 行显示管理员锁/“需要管理员权限”；`开始安装` 可用                     | ☐    |
| VM-06 | 强制 Daidai     | 设置页查看偏好选项                                                   | Daidai 为禁用项并标注“未接入”；选择后环境页提示切换                  | ☐    |
| VM-07 | 偏好持久化      | 选 Chocolatey，关闭应用，再启动                                      | 设置页仍选中 Chocolatey；环境页仍按 Chocolatey 解析                   | ☐    |
| VM-08 | 窗口布局        | 1360×860、1080×720、最大化分别检查                                   | 无横向滚动条；文字不重叠；按钮可点击                                  | ☐    |
| VM-09 | 只读性          | 测试前后执行 `Get-Command scoop,choco -ErrorAction SilentlyContinue` | 状态不变；没有新增 Scoop/Chocolatey 安装目录；没有 UAC 弹窗           | ☐    |
| VM-10 | 浏览器移动端    | 宿主机 `pnpm dev`，用 Chrome DevTools 设 390 宽（Chrome 可能钳制到约 500） | 无横向溢出；移动导航可用；390 精确布局以 E2E 截图为准（浏览器预览不是 Electron 窗口） | ☐    |

补充检查：

- 设置页的“刷新检测”不会触发 UAC。
- 应用异常关闭后重新打开，仍能进入环境页。
- VM 中不要出现宿主机路径、Token 或用户目录内容。

## 7. 真实安装与系统写入验收清单

本组用例会真实安装/卸载/升级软件或写入用户配置；每个用例前创建快照，结束后还原。Daidai 直装用例仍为阻塞。

| ID    | 场景             | 关键验证                                                                                       |
| ----- | ---------------- | ---------------------------------------------------------------------------------------------- |
| VM-11 | Daidai 用户级    | 阻塞：Daidai 直装引擎未实现，目录中无 Daidai 清单                                                |
| VM-12 | Daidai 机器级    | 阻塞：同上                                                                                       |
| VM-13 | Scoop 用户级     | 应用内安装 Scoop；标准用户可完成；`scoop export` 与软件列表一致                                  |
| VM-14 | Chocolatey       | 应用内安装 Chocolatey；触发 UAC；取消/失败路径可恢复                                             |
| VM-15 | Scoop 包校验     | 选择一个不存在/拼错的候选包；安装前校验失败，不执行安装；运行记录有明确错误                      |
| VM-16 | 网络失败         | Host-only 或无网络；Scoop/Chocolatey 下载超时；可重试；无半安装状态                              |
| VM-17 | 部分失败         | 队列中一个包失败，后续继续；已完成/失败/取消状态清晰；日志可查                                   |
| VM-18 | 幂等性           | 重复安装已安装软件；命令结果与 UI 状态一致，不崩溃                                               |
| VM-19 | 卸载             | 用户级/机器级卸载；PATH、快捷方式、服务清理正确；列表刷新                                        |
| VM-20 | UAC 取消         | Chocolatey 或 Scoop 全局安装取消 UAC；应用不崩溃；不误报成功；后续机器级项标取消                 |
| VM-21 | 版本与安装范围   | 逐项设置固定版本；Scoop 用户级/全局切换；路径预览与实际一致                                      |
| VM-22 | 镜像源           | Node/pip/Cargo/Go 应用与恢复；备份文件生成；Cargo 自定义 source 被拒绝覆盖                       |
| VM-23 | 环境变量         | 新增/编辑/删除用户变量；PATH 追加/移除；非法名称/路径被拦截；日志不含变量值                      |
| VM-24 | 配置方案         | 保存、应用、导出、导入、删除；损坏 JSON 被拒绝；应用方案不写系统                                 |
| VM-25 | 运行记录         | 安装/底座/镜像/环境变量/配置操作均有记录；筛选、展开输出、清空正常                               |

每个用例都从干净快照开始；失败时保留 `test-results` 类日志、截图和 `Get-FileHash` 结果。

## 8. 记录模板

```text
日期：
测试人：
VM 名称/路径：
VMware Workstation 版本：
Windows 11 版本/构建：
Daidai 版本/提交：
产物路径 + SHA256：
网络模式：NAT / Host-only
用例 ID：
步骤：
预期：
实际：
结果：通过 / 失败 / 阻塞
证据：截图路径、日志路径
备注：
````

截图命名示例：`docs/reports/assets/2026-11-30-real-features/vm/VM-04-forced-scoop.png`。只提交必要的验收截图，不提交安装包、用户数据或凭据。

## 9. 故障排查

### 9.1 Windows 11 安装被拒绝

检查顺序：

1. VM 设置 > Options > Advanced：Firmware 是否为 UEFI。
2. 是否已加密 VM 并添加 vTPM 2.0。
3. Secure Boot 是否勾选。
4. Guest OS 类型是否为 Windows 11/Windows 10 and later x64。
5. ISO 是否完整；重新下载官方 ISO。

### 9.2 VMware 与 Hyper-V / 嵌套虚拟化

- 宿主机开启 Hyper-V 时，VMware 使用 WHP 共存，性能较低。
- VM 内 Docker Desktop/WSL2 需要嵌套虚拟化；如果报 “VMware Workstation does not support nested virtualization on this host”，改用 Hyper-V VM 或物理机。
- 不建议为了普通 Daidai UI 测试关闭宿主机 Hyper-V/VBS；只有专用测试机且明确需要嵌套时才考虑。

### 9.3 Electron 窗口打不开或白屏

- 确认从 `C:\DaidaiTest\app\Daidai-<version>-portable.exe` 本地目录运行，不要直接从共享目录运行。
- 如果使用 `win-unpacked`，确认复制的是完整目录，不是只复制 `Daidai.exe`。
- 如果使用便携版，确认 exe 已完整复制，且没有被 SmartScreen/杀毒软件隔离。
- 尝试在快捷方式目标后加 `--disable-gpu`。
- 安装 Microsoft Visual C++ Redistributable 2015–2022 x64（如果系统缺少运行库）。
- 查看 Windows 事件查看器 > Windows Logs > Application 中的 `Daidai.exe` / 便携版 exe 错误。
- 如果是 SmartScreen/杀毒软件拦截，测试环境临时允许；发布前需要代码签名。

### 9.4 共享目录不可见

- 确认 VMware Tools 已安装并重启。
- 确认 VM 设置中 Shared Folders 为 Always enabled。
- 在 guest 资源管理器地址栏输入 `\\vmware-host\Shared Folders`。
- 仍不可见时，改用 VMware 的拖放/复制粘贴，或把文件打包后用 ISO/虚拟磁盘挂载。

### 9.5 UAC 相关

- 用标准用户运行应用，不要用管理员账户直接启动整个应用。
- UAC 保持默认；不要为了“测试方便”关闭 UAC，否则会掩盖提权问题。
- 取消 UAC 后，应用必须保持运行且不写入任何机器级状态。

## 10. 清理

1. 关闭应用和安装程序。
2. 还原到 `00-clean` 快照。
3. 删除临时快照，保留干净的基线。
4. 从共享目录删除安装包和日志；不要把测试产物提交到仓库。
5. 如果 VM 不再使用，关闭后删除整个 VM 目录；不要删除宿主机项目文件。
