import { findSoftwareItem, type SoftwareItem } from './catalog'
import {
  packageRefRequiresElevation,
  type InstallScope,
  type PackageManagerPreference,
  type PackageProviderId,
  type PackageRef
} from './package-managers'
import {
  effectiveScope,
  resolveSoftware,
  validateVersion,
  type SoftwareSettings
} from './software-settings'

export interface InstallRequestItem {
  readonly itemId: string
  readonly settings: SoftwareSettings
}

export interface InstallPlanItem {
  readonly itemId: string
  readonly item: SoftwareItem
  readonly provider: PackageProviderId
  readonly packageRef: PackageRef
  readonly version: string | null
  readonly scope: InstallScope
  readonly requiresElevation: boolean
}

export type InstallPlanErrorCode =
  'UNKNOWN_ITEM' | 'INVALID_VERSION' | 'PACKAGE_UNSUPPORTED' | 'PROVIDER_UNAVAILABLE'

export interface InstallPlanError {
  readonly itemId: string
  readonly code: InstallPlanErrorCode
  readonly message: string
}

export type BuildInstallPlanResult =
  | { readonly ok: true; readonly plan: readonly InstallPlanItem[] }
  | { readonly ok: false; readonly errors: readonly InstallPlanError[] }

export function buildInstallPlan(
  requests: readonly InstallRequestItem[],
  preference: PackageManagerPreference
): BuildInstallPlanResult {
  const plan: InstallPlanItem[] = []
  const errors: InstallPlanError[] = []

  for (const request of requests) {
    const item = findSoftwareItem(request.itemId)

    if (item === undefined) {
      errors.push({
        itemId: request.itemId,
        code: 'UNKNOWN_ITEM',
        message: `未知的软件：${request.itemId}`
      })
      continue
    }

    const version = validateVersion(request.settings.version)
    if (!version.ok) {
      errors.push({
        itemId: item.id,
        code: 'INVALID_VERSION',
        message: `「${item.name}」的版本无效：${version.message ?? '未知错误'}`
      })
      continue
    }

    const resolution = resolveSoftware(item, request.settings, preference)

    if (!resolution.ok) {
      errors.push({
        itemId: item.id,
        code: 'PACKAGE_UNSUPPORTED',
        message: resolution.message
      })
      continue
    }

    // Daidai 直装引擎本轮不实现，目录也不包含 daidai 引用；这里作为防御性拒绝。
    if (resolution.provider === 'daidai') {
      errors.push({
        itemId: item.id,
        code: 'PROVIDER_UNAVAILABLE',
        message: `「${item.name}」只能通过 Daidai 直装，但直装引擎尚未接入。`
      })
      continue
    }

    const provider = resolution.provider
    const scope = effectiveScope(provider, request.settings.scope)

    plan.push({
      itemId: item.id,
      item,
      provider,
      packageRef: resolution.packageRef,
      version: version.value,
      scope,
      requiresElevation:
        packageRefRequiresElevation(provider, resolution.packageRef) ||
        (provider === 'scoop' && scope === 'global')
    })
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, plan }
}
