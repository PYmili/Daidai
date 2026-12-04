import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type { Result } from '@shared/result'
import { parseStoragePathUpdate, type StoragePathState } from '@shared/storage-paths'
import { toErrorMessage } from '../services/package-managers/command'
import {
  getStoragePathState,
  resetStoragePathPreferences,
  setStoragePathPreferences
} from '../services/package-managers/storage-paths'
import { userDataPath } from './context'

export function registerStoragePathIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.storagePathsGet, async (): Promise<Result<StoragePathState>> => {
    try {
      return { ok: true, data: await getStoragePathState(userDataPath()) }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'STORAGE_PATHS_GET_FAILED', message: toErrorMessage(error) }
      }
    }
  })

  ipcMain.handle(
    IPC_CHANNELS.storagePathsSet,
    async (_event, input: unknown): Promise<Result<StoragePathState>> => {
      const parsed = parseStoragePathUpdate(input)

      if (!parsed.ok) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed.message } }
      }

      try {
        return {
          ok: true,
          data: await setStoragePathPreferences(userDataPath(), parsed.update)
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'STORAGE_PATHS_SET_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.storagePathsReset, async (): Promise<Result<StoragePathState>> => {
    try {
      return { ok: true, data: await resetStoragePathPreferences(userDataPath()) }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'STORAGE_PATHS_RESET_FAILED', message: toErrorMessage(error) }
      }
    }
  })
}
