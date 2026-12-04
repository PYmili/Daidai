import { ipcMain } from 'electron'
import type { DaidaiManifestList } from '@shared/daidai-ipc'
import { IPC_CHANNELS } from '@shared/ipc'
import {
  isPackageProviderId,
  type PackageManagersDetection,
  type ProviderInstalledPackages
} from '@shared/package-managers'
import type { Result } from '@shared/result'
import {
  ensureDaidaiManifestStore,
  listManifestSummaries,
  manifestStoreWarnings
} from '../services/daidai/manifest-store'
import { detectPackageManagers, listInstalledPackages } from '../services/package-managers'
import { toErrorMessage } from '../services/package-managers/command'
import { detectionContext } from './context'
import { registerStoragePathIpcHandlers } from './storage-paths'

export function registerPackageManagerIpcHandlers(): void {
  // 安装位置与包管理底座耦合，随该注册入口一并挂载；主进程入口仍只调用本函数。
  registerStoragePathIpcHandlers()

  ipcMain.handle(
    IPC_CHANNELS.packageManagersDetect,
    async (): Promise<Result<PackageManagersDetection>> => {
      try {
        return { ok: true, data: await detectPackageManagers(detectionContext()) }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'DETECTION_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.packageManagersListInstalled,
    async (_event, provider: unknown): Promise<Result<ProviderInstalledPackages>> => {
      if (!isPackageProviderId(provider)) {
        return {
          ok: false,
          error: { code: 'INVALID_PROVIDER', message: '未知的包管理器。' }
        }
      }

      try {
        return { ok: true, data: await listInstalledPackages(provider, detectionContext()) }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'LIST_INSTALLED_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.daidaiListManifests,
    async (): Promise<Result<DaidaiManifestList>> => {
      try {
        await ensureDaidaiManifestStore()
        return {
          ok: true,
          data: {
            manifests: listManifestSummaries(),
            warnings: manifestStoreWarnings()
          }
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'DAIDAI_MANIFESTS_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )
}
