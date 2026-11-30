import { SOFTWARE_CATALOG } from '@shared/catalog'
import type {
  EnvironmentScan,
  InstalledSoftware,
  ProviderScanError
} from '@shared/environment-scan'
import {
  type InstalledPackage,
  type PackageProviderId,
  type ProviderInstalledPackages
} from '@shared/package-managers'
import { mapLimit } from './concurrency'
import {
  detectPackageManagers,
  listInstalledPackages,
  type PackageManagerDetectionContext
} from './package-managers'
import { findExecutable, refreshProcessPath } from './package-managers/command'
import { getSystemInfo } from './system'

const PROVIDERS: readonly PackageProviderId[] = ['scoop', 'chocolatey', 'daidai']
const PROBE_CONCURRENCY = 8

function packagesById(
  provider: PackageProviderId,
  packages: readonly InstalledPackage[]
): Map<string, InstalledPackage> {
  const map = new Map<string, InstalledPackage>()

  for (const pkg of packages) {
    map.set(`${provider}:${pkg.id.toLocaleLowerCase('en-US')}`, pkg)
  }

  return map
}

export async function scanEnvironment(
  context: PackageManagerDetectionContext
): Promise<EnvironmentScan> {
  await refreshProcessPath()
  const detection = await detectPackageManagers(context)
  const lists: ProviderInstalledPackages[] = await Promise.all(
    PROVIDERS.map((provider) => listInstalledPackages(provider, context))
  )

  const installed: InstalledSoftware[] = []
  const providerErrors: ProviderScanError[] = []
  const matchesByItem = new Map<string, InstalledSoftware[]>()

  for (const list of lists) {
    if (list.error !== null) {
      const status = detection.providers.find((entry) => entry.id === list.provider)
      const expectedMissing = list.provider !== 'daidai' && status?.installed !== true

      if (!expectedMissing) {
        providerErrors.push({ provider: list.provider, error: list.error })
      }
    }

    const byId = packagesById(list.provider, list.packages)

    for (const item of SOFTWARE_CATALOG) {
      const ref = item.packages[list.provider]
      if (ref === undefined) {
        continue
      }

      const pkg = byId.get(`${list.provider}:${ref.id.toLocaleLowerCase('en-US')}`)
      if (pkg === undefined) {
        continue
      }

      const entry: InstalledSoftware = {
        itemId: item.id,
        provider: list.provider,
        version: pkg.version,
        source: 'package-manager'
      }

      const existing = matchesByItem.get(item.id) ?? []
      existing.push(entry)
      matchesByItem.set(item.id, existing)
      installed.push(entry)
    }
  }

  const probedItems = SOFTWARE_CATALOG.filter(
    (item) => !matchesByItem.has(item.id) && item.probe !== undefined
  )

  const probes = await mapLimit(probedItems, PROBE_CONCURRENCY, async (item) => {
    const executable = await findExecutable(item.probe ?? '')
    return { item, found: executable !== null }
  })

  for (const probe of probes) {
    if (!probe.found) {
      continue
    }

    installed.push({
      itemId: probe.item.id,
      provider: null,
      version: null,
      source: 'executable'
    })
  }

  return {
    system: getSystemInfo(context.daidaiVersion, context.daidaiUserDataPath),
    providers: detection.providers,
    installed,
    providerErrors,
    checkedAt: new Date().toISOString()
  }
}
