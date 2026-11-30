import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type { Result } from '@shared/result'
import type { RunLogEntry } from '@shared/runs'
import { toErrorMessage } from '../services/package-managers/command'
import { clearRunLogs, listRunLogs } from '../services/runs'
import { userDataPath } from './context'

export function registerLogIpcHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.logsList,
    async (_event, query: unknown): Promise<Result<RunLogEntry[]>> => {
      try {
        return { ok: true, data: await listRunLogs(userDataPath(), query) }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'LOG_LIST_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.logsClear, async (): Promise<Result<{ cleared: true }>> => {
    try {
      await clearRunLogs(userDataPath())
      return { ok: true, data: { cleared: true } }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'LOG_CLEAR_FAILED', message: toErrorMessage(error) }
      }
    }
  })
}
