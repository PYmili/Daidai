import { findSoftwareItem, SOFTWARE_CATALOG } from '@shared/catalog'
import { sortDetectionEvidence } from '@shared/detection'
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
  detectWindowsSoftware,
  readWindowsInventory,
  type DetectedWindowsSoftware
} from './installed-apps'
import { listManualInstalled } from './manual-installed'
import {
  detectPackageManagers,
  listInstalledPackages,
  type PackageManagerDetectionContext
} from './package-managers'
import {
  locateExecutable,
  refreshProcessPath,
  type ExecutableMatch
} from './package-managers/command'
import { ensureStoragePaths } from './package-managers/storage-paths'
import { getSystemInfo } from './system'

const PROVIDERS: readonly PackageProviderId[] = ['scoop', 'chocolatey', 'daidai']
const PROBE_CONCURRENCY = 8
const MAX_EVIDENCE_PER_ITEM = 6

export interface PackageManagerMatch {
  readonly itemId: string
  readonly provider: PackageProviderId
  readonly packageId: string
  readonly version: string | null
}

export interface ProbeMatch {
  readonly itemId: string
  readonly probe: string
  readonly match: ExecutableMatch
}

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

/** 合并包管理器、Windows 系统证据与 PATH 探测；纯函数，便于单测。 */
export function mergeScanInstalled(
  packageMatches: readonly PackageManagerMatch[],
  windowsMatches: readonly DetectedWindowsSoftware[],
  probeMatches: readonly ProbeMatch[],
  manualItemIds: readonly string[] = []
): InstalledSoftware[] {
  const installed: InstalledSoftware[] = []

  for (const match of packageMatches) {
    installed.push({
      itemId: match.itemId,
      provider: match.provider,
      version: match.version,
      source: 'package-manager',
      evidence: [
        {
          source: 'package-manager',
          provider: match.provider,
          name: match.packageId,
          version: match.version,
          path: null,
          detail: null
        }
      ]
    })
  }

  for (const match of windowsMatches) {
    const evidence = sortDetectionEvidence(match.evidence).slice(0, MAX_EVIDENCE_PER_ITEM)
    const primary = evidence[0]

    if (primary === undefined) {
      continue
    }

    installed.push({
      itemId: match.itemId,
      provider: null,
      version: primary.version,
      source: primary.source,
      evidence
    })
  }

  const seenProbes = new Set<string>()

  for (const probe of probeMatches) {
    // 多个目录项可能共用同一个可执行文件（例如 Node LTS/Current 共用 node.exe）。
    // 路径探测无法区分版本时只保留目录顺序中的第一项，避免同一文件点亮两项。
    const probeKey = probe.probe.toLocaleLowerCase('en-US')
    if (seenProbes.has(probeKey)) {
      continue
    }
    seenProbes.add(probeKey)

    installed.push({
      itemId: probe.itemId,
      provider: null,
      version: null,
      source: probe.match.source,
      evidence: [
        {
          source: probe.match.source,
          provider: null,
          name: probe.probe,
          version: null,
          path: probe.match.path,
          detail: null
        }
      ]
    })
  }

  // 手动标记只做兜底：已有任何系统/包管理器证据时不重复创建条目。
  const covered = new Set(installed.map((entry) => entry.itemId))

  for (const itemId of manualItemIds) {
    if (covered.has(itemId)) {
      continue
    }

    const item = findSoftwareItem(itemId)
    if (item === undefined) {
      continue
    }

    covered.add(itemId)
    installed.push({
      itemId,
      provider: null,
      version: null,
      source: 'manual',
      evidence: [
        {
          source: 'manual',
          provider: null,
          name: item.name,
          version: null,
          path: null,
          detail: null
        }
      ]
    })
  }

  return installed
}

export async function scanEnvironment(
  context: PackageManagerDetectionContext
): Promise<EnvironmentScan> {
  await ensureStoragePaths(context.daidaiUserDataPath)
  await refreshProcessPath()

  const skipPackageLists = process.env.DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS === '1'
  const [detection, lists, windows, manualItemIds] = await Promise.all([
    detectPackageManagers(context),
    skipPackageLists
      ? Promise.resolve(
          PROVIDERS.map((provider): ProviderInstalledPackages => ({
            provider,
            packages: [],
            error: null
          }))
        )
      : Promise.all(PROVIDERS.map((provider) => listInstalledPackages(provider, context))),
    readWindowsInventory(),
    listManualInstalled(context.daidaiUserDataPath)
  ])

  const packageMatches: PackageManagerMatch[] = []
  const providerErrors: ProviderScanError[] = []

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

      packageMatches.push({
        itemId: item.id,
        provider: list.provider,
        packageId: ref.id,
        version: pkg.version
      })
    }
  }

  const windowsMatches = detectWindowsSoftware(SOFTWARE_CATALOG, windows.inventory, {
    skipKnownPaths: process.env.DAIDAI_E2E_SKIP_KNOWN_PATHS === '1'
  })
  const detectedIds = new Set<string>()

  for (const match of packageMatches) {
    detectedIds.add(match.itemId)
  }
  for (const match of windowsMatches) {
    detectedIds.add(match.itemId)
  }
  // 手动标记同样跳过探测，并占用共享 probe，避免点亮未标记的同类项。
  for (const itemId of manualItemIds) {
    detectedIds.add(itemId)
  }

  const probeMatches: ProbeMatch[] = []

  if (process.env.DAIDAI_E2E_SKIP_EXECUTABLE_PROBE !== '1') {
    // 同一可执行文件可能对应多个目录项（Node LTS/Current）。如果其中一个已由
    // 包管理器/系统证据确认，不再用共享 probe 点亮另一个。
    const claimedProbes = new Set<string>()
    for (const itemId of detectedIds) {
      const detected = findSoftwareItem(itemId)
      if (detected?.probe !== undefined) {
        claimedProbes.add(detected.probe.toLocaleLowerCase('en-US'))
      }
    }

    const candidates = SOFTWARE_CATALOG.filter(
      (item) =>
        !detectedIds.has(item.id) &&
        item.probe !== undefined &&
        !claimedProbes.has(item.probe.toLocaleLowerCase('en-US'))
    )

    const probes = await mapLimit(candidates, PROBE_CONCURRENCY, async (item) => {
      if (item.probe === undefined) {
        return null
      }

      const match = await locateExecutable(item.probe)
      return match === null ? null : { itemId: item.id, probe: item.probe, match }
    })

    for (const probe of probes) {
      if (probe !== null) {
        probeMatches.push(probe)
      }
    }
  }

  return {
    system: getSystemInfo(context.daidaiVersion, context.daidaiUserDataPath),
    providers: detection.providers,
    installed: mergeScanInstalled(packageMatches, windowsMatches, probeMatches, manualItemIds),
    manualItemIds,
    providerErrors,
    scanWarnings: windows.error === null ? [] : [windows.error],
    checkedAt: new Date().toISOString()
  }
}
