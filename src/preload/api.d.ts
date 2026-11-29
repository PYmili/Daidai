import type {
  PackageManagersDetection,
  PackageProviderId,
  ProviderInstalledPackages
} from '@shared/package-managers'
import type { Result } from '@shared/result'

/**
 * 渲染器可调用的主进程 API。
 * 新增特权操作时，在这里声明方法并在 src/preload/index.ts 中暴露。
 */
export interface DaidaiApi {
  readonly packageManagers: {
    detect(): Promise<Result<PackageManagersDetection>>
    listInstalled(provider: PackageProviderId): Promise<Result<ProviderInstalledPackages>>
  }
}
