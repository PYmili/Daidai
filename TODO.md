# TODO

> 项目级待办索引。详细设计、边界与验收记录见关联 Issue 和 `docs/`。
>
> 规则：只放可执行、可验收的事项；较大事项关联 Issue；代码中的 `TODO:` 必须写原因和 Issue 编号；发布前清理完成项与过期项。
>
> 最后更新：2026-12-05

## P0 正确性与安全

- [ ] 在 VMware Windows 11 验收真实安装、UAC 取消与系统写入（#3）
  - 覆盖：安装、卸载、升级、UAC 取消、网络失败、部分失败、PATH/注册表变化
  - 验收：按 `docs/testing/vmware-windows11.md` 逐项记录；宿主机和 CI 不执行真实写入

- [ ] 安装失败后的回滚/重试策略（#4）
  - 覆盖：单项失败重试、已完成项保留、失败项可回滚、日志可追溯
  - 验收：队列失败不会留下不可恢复的半安装状态

## P1 核心能力

- [x] Daidai 内置直装引擎（#2）
  - 清单、官方 HTTPS 下载、SHA-256、安装器静默/zip 解压、`installed.json`、版本 history、portable 卸载
  - 首批 5 个真实清单：7-Zip、CMake、uv、Ninja、Node.js LTS；installer 卸载交给 Windows
  - 验收：`docs/reports/2026-12-05-p1-core-capabilities.md`；真实安装仍待 VM

- [x] Scoop/Chocolatey 安装位置与软件存储路径自定义（#7）
  - 检测当前路径、设置页选择/校验、持久化偏好、应用到 bootstrap/安装命令
  - 根目录仅底座未安装时可改；缓存可改；已有软件不移动；UAC 取消/失败不写偏好
  - 验收：`docs/reports/2026-12-05-p1-core-capabilities.md`

- [x] Windows Store/Appx 已安装检测
  - 只读 `Get-AppxPackage -PackageTypeFilter Main`；Map Windows Terminal / PowerShell / Python / VS Code
  - `appx` 证据来源；E2E 夹具覆盖；不校验 WindowsApps 路径存在性

- [x] 便携版/绿色版“手动标记已安装”
  - `manual-installed.json` 持久化；逐项弹窗标记/取消；最低优先级证据，不伪造 provider

- [x] 便携版数据目录 `PORTABLE_EXECUTABLE_DIR`
  - 便携 exe 同级 `DaidaiData`；不可写回退 `%APPDATA%`；E2E 与单测覆盖解析/回退

## P2 发布与体验

- [ ] Windows 代码签名
  - 目标：减少 SmartScreen 警告，发布产物可校验
  - Issue：待创建

- [ ] 自动更新
  - 目标：版本检查、下载、安装与回滚策略
  - Issue：待创建

- [ ] 软件目录与包名持续校验
  - 目标：定期用 `scoop info` / `choco info` 校验候选包名，目录变化有记录
  - Issue：待创建

## 参考

- 当前限制与下一步：`README.md`
- 包管理决策：`docs/decisions/0001-package-managers.md`
- 已安装检测决策：`docs/decisions/0002-installed-software-detection.md`
- 测试入口：`docs/TESTING.md`
- VM 验收手册：`docs/testing/vmware-windows11.md`
