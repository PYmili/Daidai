import type {
  PackageManagersDetection,
  PackageProviderId,
  ProviderInstalledPackages
} from '@shared/package-managers'
import { detectChocolatey, listInstalledChocolatey } from './chocolatey'
import { detectDaidai, listInstalledDaidai } from './daidai'
import { detectScoop, listInstalledScoop } from './scoop'
import { ensureStoragePaths } from './storage-paths'

export interface PackageManagerDetectionContext {
  readonly daidaiVersion: string
  readonly daidaiStorePath: string
  readonly daidaiUserDataPath: string
}

export async function detectPackageManagers(
  context: PackageManagerDetectionContext
): Promise<PackageManagersDetection> {
  await ensureStoragePaths(context.daidaiUserDataPath)
  const [scoop, chocolatey] = await Promise.all([detectScoop(), detectChocolatey()])

  return {
    checkedAt: new Date().toISOString(),
    providers: [scoop, chocolatey, detectDaidai(context.daidaiVersion, context.daidaiStorePath)]
  }
}

export async function listInstalledPackages(
  provider: PackageProviderId,
  context: PackageManagerDetectionContext
): Promise<ProviderInstalledPackages> {
  switch (provider) {
    case 'scoop':
      return listInstalledScoop()
    case 'chocolatey':
      return listInstalledChocolatey()
    case 'daidai':
      return listInstalledDaidai(context.daidaiStorePath)
    default:
      return assertNever(provider)
  }
}

function assertNever(value: never): never {
  throw new Error(`未知的包管理器：${String(value)}`)
}
