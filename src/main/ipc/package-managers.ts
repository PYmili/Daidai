import { app, ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import {
  isPackageProviderId,
  type PackageManagersDetection,
  type ProviderInstalledPackages
} from '@shared/package-managers'
import type { Result } from '@shared/result'
import {
  detectPackageManagers,
  listInstalledPackages,
  type PackageManagerDetectionContext
} from '../services/package-managers'
import { toErrorMessage } from '../services/package-managers/command'
import { getDaidaiStorePath } from '../services/package-managers/daidai'

function detectionContext(): PackageManagerDetectionContext {
  return {
    daidaiVersion: app.getVersion(),
    daidaiStorePath: getDaidaiStorePath(app.getPath('userData'))
  }
}

export function registerPackageManagerIpcHandlers(): void {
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
}
