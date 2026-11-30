import type { SoftwareItem } from './catalog'
import {
  type AutoProviderId,
  type InstallScope,
  type PackageCandidate,
  type PackageManagerPreference,
  type PackageResolution
} from './package-managers'
import { resolvePackageProvider } from './package-resolution'

export const SOFTWARE_PROVIDER_CHOICES = ['auto', 'scoop', 'chocolatey'] as const

export type SoftwareProviderChoice = (typeof SOFTWARE_PROVIDER_CHOICES)[number]

export interface SoftwareSettings {
  readonly provider: SoftwareProviderChoice
  readonly version: string
  readonly scope: InstallScope
}

export const DEFAULT_SOFTWARE_SETTINGS: SoftwareSettings = {
  provider: 'auto',
  version: '',
  scope: 'user'
}

export const VERSION_PATTERN = /^[0-9A-Za-z][0-9A-Za-z._+-]*$/

export interface VersionValidation {
  readonly ok: boolean
  readonly value: string | null
  readonly message: string | null
}

export function validateVersion(raw: string): VersionValidation {
  const value = raw.trim()

  if (value === '') {
    return { ok: true, value: null, message: null }
  }

  if (!VERSION_PATTERN.test(value)) {
    return {
      ok: false,
      value: null,
      message: '版本只能包含字母、数字、点、下划线、加号或连字符。'
    }
  }

  return { ok: true, value, message: null }
}

export function isSoftwareProviderChoice(value: unknown): value is SoftwareProviderChoice {
  return value === 'auto' || value === 'scoop' || value === 'chocolatey'
}

export function isInstallScope(value: unknown): value is InstallScope {
  return value === 'user' || value === 'global'
}

export function normalizeSoftwareSettings(input: unknown): SoftwareSettings {
  if (typeof input !== 'object' || input === null) {
    return DEFAULT_SOFTWARE_SETTINGS
  }

  const record = input as Record<string, unknown>
  const provider = isSoftwareProviderChoice(record.provider) ? record.provider : 'auto'
  const version = typeof record.version === 'string' ? record.version.trim() : ''
  const scope = isInstallScope(record.scope) ? record.scope : 'user'

  return { provider, version, scope }
}

export function settingsToCandidate(
  item: SoftwareItem,
  settings: SoftwareSettings
): PackageCandidate {
  const providerOverride: AutoProviderId | undefined =
    settings.provider === 'auto' ? undefined : settings.provider

  return providerOverride === undefined ? item : { ...item, providerOverride }
}

export function resolveSoftware(
  item: SoftwareItem,
  settings: SoftwareSettings,
  preference: PackageManagerPreference
): PackageResolution {
  const resolution = resolvePackageProvider(settingsToCandidate(item, settings), preference)

  if (resolution.ok && resolution.provider === 'scoop' && settings.scope === 'global') {
    return { ...resolution, requiresElevation: true }
  }

  return resolution
}

export function effectiveScope(
  provider: AutoProviderId | 'daidai',
  scope: InstallScope
): InstallScope {
  if (provider === 'chocolatey' || provider === 'daidai') {
    return 'global'
  }

  return scope
}

export function installPathPreview(
  item: SoftwareItem,
  settings: SoftwareSettings,
  provider: AutoProviderId | 'daidai'
): string {
  const ref = item.packages[provider]
  const packageId = ref?.id ?? item.id

  if (provider === 'chocolatey') {
    return '由 Chocolatey 包脚本决定（通常位于 C:\\Program Files）'
  }

  if (provider === 'daidai') {
    return 'Daidai 直装引擎尚未接入'
  }

  return settings.scope === 'global'
    ? `C:\\ProgramData\\scoop\\apps\\${packageId}`
    : `%USERPROFILE%\\scoop\\apps\\${packageId}`
}
