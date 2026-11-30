import type { PackageProviderId, ProviderStatus } from './package-managers'
import type { SystemInfo } from './system'

export type InstalledSource = 'package-manager' | 'executable'

export interface InstalledSoftware {
  readonly itemId: string
  readonly provider: PackageProviderId | null
  readonly version: string | null
  readonly source: InstalledSource
}

export interface ProviderScanError {
  readonly provider: PackageProviderId
  readonly error: string
}

export interface EnvironmentScan {
  readonly system: SystemInfo
  readonly providers: readonly ProviderStatus[]
  readonly installed: readonly InstalledSoftware[]
  readonly providerErrors: readonly ProviderScanError[]
  readonly checkedAt: string
}
