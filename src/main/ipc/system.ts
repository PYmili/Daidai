import { app, ipcMain } from 'electron'
import type { EnvironmentScan } from '@shared/environment-scan'
import { IPC_CHANNELS } from '@shared/ipc'
import type { Result } from '@shared/result'
import type { SystemInfo } from '@shared/system'
import { toErrorMessage } from '../services/package-managers/command'
import { scanEnvironment } from '../services/scan'
import { getSystemInfo } from '../services/system'
import { detectionContext, userDataPath } from './context'

export function registerSystemIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.systemGetInfo, async (): Promise<Result<SystemInfo>> => {
    try {
      return {
        ok: true,
        data: getSystemInfo(app.getVersion(), userDataPath())
      }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'SYSTEM_INFO_FAILED', message: toErrorMessage(error) }
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.environmentScan, async (): Promise<Result<EnvironmentScan>> => {
    try {
      return { ok: true, data: await scanEnvironment(detectionContext()) }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'SCAN_FAILED', message: toErrorMessage(error) }
      }
    }
  })
}
