import type { PackageProviderId, ProviderStatus } from './package-managers'
import type { SystemInfo } from './system'

/**
 * 已安装证据来源。顺序不代表优先级；优先级见 `detectionSourcePriority`。
 * 所有来源都由主进程只读采集，渲染器只接收结构化结果。
 */
export type InstalledSource =
  | 'package-manager'
  | 'uninstall-registry'
  | 'app-paths'
  | 'start-menu'
  | 'known-path'
  | 'executable'
  | 'appx'
  | 'manual'

export interface DetectionEvidence {
  readonly source: InstalledSource
  readonly provider: PackageProviderId | null
  /** 包名、DisplayName、App Paths 项名、快捷方式名或可执行文件名。 */
  readonly name: string | null
  readonly version: string | null
  /** 安装位置、可执行文件路径或快捷方式目标；包管理器列表可能为空。 */
  readonly path: string | null
  /** 附加信息，例如发行商；没有时为 null。 */
  readonly detail: string | null
}

export interface InstalledSoftware {
  readonly itemId: string
  readonly provider: PackageProviderId | null
  readonly version: string | null
  /** 主来源；完整证据见 `evidence`。 */
  readonly source: InstalledSource
  readonly evidence: readonly DetectionEvidence[]
}

export interface ProviderScanError {
  readonly provider: PackageProviderId
  readonly error: string
}

export interface EnvironmentScan {
  readonly system: SystemInfo
  readonly providers: readonly ProviderStatus[]
  readonly installed: readonly InstalledSoftware[]
  /** 用户手动标记的目录项；即使已有系统证据也会保留，供 UI 取消标记。 */
  readonly manualItemIds: readonly string[]
  readonly providerErrors: readonly ProviderScanError[]
  /** 非阻断的系统级检测问题（例如 App Paths/卸载注册表读取失败）。 */
  readonly scanWarnings: readonly string[]
  readonly checkedAt: string
}
