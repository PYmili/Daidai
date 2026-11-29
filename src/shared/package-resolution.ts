import {
  AUTO_PROVIDER_IDS,
  PACKAGE_PROVIDER_IDS,
  packageRefRequiresElevation,
  type PackageCandidate,
  type PackageManagerPreference,
  type PackageProviderId,
  type PackageResolution,
  type PackageResolutionFailure
} from './package-managers'

export function resolvePackageProvider(
  item: PackageCandidate,
  preference: PackageManagerPreference
): PackageResolution {
  const forcedProvider = item.providerOverride ?? (preference === 'auto' ? null : preference)

  if (forcedProvider !== null) {
    const ref = item.packages[forcedProvider]
    if (ref === undefined) {
      return unsupported(item, forcedProvider)
    }

    return {
      ok: true,
      provider: forcedProvider,
      packageRef: ref,
      requiresElevation: packageRefRequiresElevation(forcedProvider, ref),
      fallbackUsed: false,
      reason: item.providerOverride === undefined ? 'preference' : 'override'
    }
  }

  // Daidai 是手动基座：自动模式只使用 Scoop/Chocolatey 的默认映射。
  const preferredRef = item.packages[item.defaultProvider]
  if (preferredRef !== undefined) {
    return {
      ok: true,
      provider: item.defaultProvider,
      packageRef: preferredRef,
      requiresElevation: packageRefRequiresElevation(item.defaultProvider, preferredRef),
      fallbackUsed: false,
      reason: 'auto'
    }
  }

  const fallbackProvider = AUTO_PROVIDER_IDS.find(
    (provider) => provider !== item.defaultProvider && item.packages[provider] !== undefined
  )

  if (fallbackProvider !== undefined) {
    const fallbackRef = item.packages[fallbackProvider]
    if (fallbackRef !== undefined) {
      return {
        ok: true,
        provider: fallbackProvider,
        packageRef: fallbackRef,
        requiresElevation: packageRefRequiresElevation(fallbackProvider, fallbackRef),
        fallbackUsed: true,
        reason: 'auto'
      }
    }
  }

  return unsupported(item, null)
}

function unsupported(
  item: PackageCandidate,
  requestedProvider: PackageProviderId | null
): PackageResolutionFailure {
  const availableProviders = PACKAGE_PROVIDER_IDS.filter(
    (provider) => item.packages[provider] !== undefined
  )
  const requestedLabel = requestedProvider === null ? '当前设置' : requestedProvider

  return {
    ok: false,
    code: 'PACKAGE_UNSUPPORTED',
    message:
      requestedProvider === null
        ? `「${item.id}」没有可用的 Scoop/Chocolatey 包引用；如需使用 Daidai，请手动选择。`
        : `「${requestedLabel}」没有「${item.id}」的包。`,
    availableProviders,
    requestedProvider
  }
}
