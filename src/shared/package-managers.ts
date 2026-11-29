export const PACKAGE_PROVIDER_IDS = ['scoop', 'chocolatey'] as const

export type PackageProviderId = (typeof PACKAGE_PROVIDER_IDS)[number]

export type PackageManagerPreference = 'auto' | PackageProviderId

export interface PackageRef {
  readonly id: string
  readonly bucket?: string
}

export interface PackageCandidate {
  readonly id: string
  readonly packages: Partial<Record<PackageProviderId, PackageRef>>
  readonly defaultProvider: PackageProviderId
  readonly providerOverride?: PackageProviderId
}

export interface ProviderStatus {
  readonly id: PackageProviderId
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
  return value === 'scoop' || value === 'chocolatey'
}

export function formatPackageRef(ref: PackageRef): string {
  return ref.bucket === undefined ? ref.id : `${ref.bucket}/${ref.id}`
}

export function providerRequiresElevation(provider: PackageProviderId): boolean {
  return provider === 'chocolatey'
}
