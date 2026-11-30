# TODO

> 项目级待办索引。详细设计、边界与验收记录见关联 Issue 和 `docs/`。
>
> 规则：只放可执行、可验收的事项；较大事项关联 Issue；代码中的 `TODO:` 必须写原因和 Issue 编号；发布前清理完成项与过期项。
>
> 最后更新：2026-11-30

## P0 正确性与安全

- [ ] 在 VMware Windows 11 验收真实安装、UAC 取消与系统写入（#3）
  - 覆盖：安装、卸载、升级、UAC 取消、网络失败、部分失败、PATH/注册表变化
  - 验收：按 `docs/testing/vmware-windows11.md` 逐项记录；宿主机和 CI 不执行真实写入

- [ ] 安装失败后的回滚/重试策略（#4）
  - 覆盖：单项失败重试、已完成项保留、失败项可回滚、日志可追溯
  - 验收：队列失败不会留下不可恢复的半安装状态

## P1 核心能力

- [ ] Daidai 内置直装引擎（#2）
  - 范围：清单、官方下载、哈希/签名校验、静默安装/解压、`installed.json`、版本记录
  - 当前：目录不包含 Daidai 清单；偏好为 Daidai 时软件不可用

- [ ] Scoop/Chocolatey 安装位置与软件存储路径自定义（#7）
  - 范围：Scoop 用户/全局根目录、`ChocolateyInstall`、包缓存/下载目录
  - 要求：检测当前路径、设置页选择/校验、持久化偏好、应用到底座与安装命令
  - 边界：已有软件不静默移动；UAC 取消/失败不写入；E2E 只用临时目录

- [ ] Windows Store/Appx 已安装检测
  - 当前：Store 应用只能通过 App Paths、开始菜单或已知路径间接识别
  - Issue：待创建

- [ ] 便携版/绿色版“手动标记已安装”
  - 当前：没有注册表、开始菜单或已知目录时可能漏检
  - 要求：用户可手动确认并持久化，不伪造包管理器归属
  - Issue：待创建

- [ ] 便携版数据目录 `PORTABLE_EXECUTABLE_DIR`
  - 当前：便携版仍按 Electron 默认使用 `%APPDATA%`，不是完全数据便携
  - Issue：待创建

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
