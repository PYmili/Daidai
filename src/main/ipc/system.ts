import { app, ipcMain } from 'electron'
import type { EnvironmentScan } from '@shared/environment-scan'
import { IPC_CHANNELS } from '@shared/ipc'
import { parseManualInstalledSetRequest } from '@shared/manual-installed'
import type { Result } from '@shared/result'
import type { SystemInfo } from '@shared/system'
import { listManualInstalled, setManualInstalled } from '../services/manual-installed'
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

  ipcMain.handle(IPC_CHANNELS.manualGet, async (): Promise<Result<string[]>> => {
    try {
      return { ok: true, data: await listManualInstalled(userDataPath()) }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'MANUAL_GET_FAILED', message: toErrorMessage(error) }
      }
    }
  })

  ipcMain.handle(
    IPC_CHANNELS.manualSet,
    async (_event, input: unknown): Promise<Result<string[]>> => {
      const request = parseManualInstalledSetRequest(input)

      if (request === null) {
        return {
          ok: false,
          error: { code: 'INVALID_REQUEST', message: '手动标记请求无效。' }
        }
      }

      try {
        return {
          ok: true,
          data: await setManualInstalled(userDataPath(), request.itemId, request.installed)
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'MANUAL_SET_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )
}
