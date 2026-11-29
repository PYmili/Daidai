import {
  PACKAGE_PROVIDER_IDS,
  providerRequiresElevation,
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
      requiresElevation: providerRequiresElevation(forcedProvider),
      fallbackUsed: false,
      reason: item.providerOverride === undefined ? 'preference' : 'override'
    }
  }

  const preferredRef = item.packages[item.defaultProvider]
  if (preferredRef !== undefined) {
    return {
      ok: true,
      provider: item.defaultProvider,
      packageRef: preferredRef,
      requiresElevation: providerRequiresElevation(item.defaultProvider),
      fallbackUsed: false,
      reason: 'auto'
    }
  }

  const fallbackProvider = PACKAGE_PROVIDER_IDS.find(
    (provider) => provider !== item.defaultProvider && item.packages[provider] !== undefined
  )

  if (fallbackProvider !== undefined) {
    const fallbackRef = item.packages[fallbackProvider]
    if (fallbackRef !== undefined) {
      return {
        ok: true,
        provider: fallbackProvider,
        packageRef: fallbackRef,
        requiresElevation: providerRequiresElevation(fallbackProvider),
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
        ? `「${item.id}」没有可用的包引用。`
        : `「${requestedLabel}」没有「${item.id}」的包。`,
    availableProviders,
    requestedProvider
  }
}
