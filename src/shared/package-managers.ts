export const PACKAGE_PROVIDER_IDS = ['scoop', 'chocolatey', 'daidai'] as const

export const AUTO_PROVIDER_IDS = ['scoop', 'chocolatey'] as const

export type PackageProviderId = (typeof PACKAGE_PROVIDER_IDS)[number]

export type AutoProviderId = (typeof AUTO_PROVIDER_IDS)[number]

export type PackageManagerPreference = 'auto' | PackageProviderId

/** 用户级/全局安装范围。Chocolatey 固定为 global（机器级）。 */
export type InstallScope = 'user' | 'global'

export interface PackageRef {
  readonly id: string
  readonly bucket?: string
}

/**
 * Daidai 内置直装基座的清单引用。
 * strategy/scope 由 Daidai 清单声明；真实 manifest、下载地址与哈希尚未接入。
 */
export interface DaidaiPackageRef extends PackageRef {
  readonly strategy: 'installer' | 'portable'
  readonly scope: 'user' | 'machine'
}

export interface PackageRefs {
  readonly scoop?: PackageRef
  readonly chocolatey?: PackageRef
  readonly daidai?: DaidaiPackageRef
}

export interface PackageCandidate {
  readonly id: string
  readonly packages: PackageRefs
  readonly defaultProvider: AutoProviderId
  readonly providerOverride?: PackageProviderId
}

export interface ProviderStatus {
  readonly id: PackageProviderId
  readonly mode: 'external' | 'builtin'
  readonly installed: boolean
  readonly version: string | null
  readonly executablePath: string | null
  readonly error: string | null
  readonly checkedAt: string
}

export interface PackageManagersDetection {
  readonly checkedAt: string
  readonly providers: readonly ProviderStatus[]
}

export interface InstalledPackage {
  readonly provider: PackageProviderId
  readonly id: string
  readonly version: string | null
}

export interface ProviderInstalledPackages {
  readonly provider: PackageProviderId
  readonly packages: readonly InstalledPackage[]
  readonly error: string | null
}

export interface PackageResolutionSuccess {
  readonly ok: true
  readonly provider: PackageProviderId
  readonly packageRef: PackageRef
  readonly requiresElevation: boolean
  readonly fallbackUsed: boolean
  readonly reason: 'override' | 'preference' | 'auto'
}

export interface PackageResolutionFailure {
  readonly ok: false
  readonly code: 'PACKAGE_UNSUPPORTED'
  readonly message: string
  readonly availableProviders: readonly PackageProviderId[]
  readonly requestedProvider: PackageProviderId | null
}

export type PackageResolution = PackageResolutionSuccess | PackageResolutionFailure

export function isPackageProviderId(value: unknown): value is PackageProviderId {
  return value === 'scoop' || value === 'chocolatey' || value === 'daidai'
}

export function packageProviderLabel(provider: PackageProviderId | null): string {
  switch (provider) {
    case 'scoop':
      return 'Scoop'
    case 'chocolatey':
      return 'Chocolatey'
    case 'daidai':
      return 'Daidai'
    default:
      return '包管理器'
  }
}

export function isAutoProviderId(value: unknown): value is AutoProviderId {
  return value === 'scoop' || value === 'chocolatey'
}

export function isPackageManagerPreference(value: unknown): value is PackageManagerPreference {
  return value === 'auto' || isPackageProviderId(value)
}

export function isDaidaiPackageRef(ref: PackageRef): ref is DaidaiPackageRef {
  return 'strategy' in ref && 'scope' in ref
}

export function formatPackageRef(ref: PackageRef): string {
  return ref.bucket === undefined ? ref.id : `${ref.bucket}/${ref.id}`
}

export function providerRequiresElevation(provider: PackageProviderId): boolean {
  return provider === 'chocolatey'
}

export function packageRefRequiresElevation(provider: PackageProviderId, ref: PackageRef): boolean {
  if (provider === 'chocolatey') {
    return true
  }

  if (provider === 'daidai' && isDaidaiPackageRef(ref)) {
    return ref.scope === 'machine'
  }

  return false
}
