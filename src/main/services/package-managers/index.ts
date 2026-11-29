import type {
  PackageManagersDetection,
  PackageProviderId,
  ProviderInstalledPackages
} from '@shared/package-managers'
import { detectChocolatey, listInstalledChocolatey } from './chocolatey'
import { detectScoop, listInstalledScoop } from './scoop'

export async function detectPackageManagers(): Promise<PackageManagersDetection> {
  const [scoop, chocolatey] = await Promise.all([detectScoop(), detectChocolatey()])

  return {
    checkedAt: new Date().toISOString(),
    providers: [scoop, chocolatey]
  }
}

export async function listInstalledPackages(
  provider: PackageProviderId
): Promise<ProviderInstalledPackages> {
  switch (provider) {
    case 'scoop':
      return listInstalledScoop()
    case 'chocolatey':
      return listInstalledChocolatey()
    default:
      return assertNever(provider)
  }
}

function assertNever(value: never): never {
  throw new Error(`未知的包管理器：${String(value)}`)
}
