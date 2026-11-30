import { BrowserWindow, dialog, ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type { Result } from '@shared/result'

export function registerDialogIpcHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.dialogSelectDirectory,
    async (): Promise<Result<{ path: string } | null>> => {
      const options = {
        title: '选择要加入 PATH 的目录',
        properties: ['openDirectory', 'createDirectory'] as (
          'openFile' | 'openDirectory' | 'multiSelections' | 'createDirectory'
        )[]
      }
      const window = BrowserWindow.getFocusedWindow()
      const result =
        window === null
          ? await dialog.showOpenDialog(options)
          : await dialog.showOpenDialog(window, options)

      if (result.canceled || result.filePaths.length === 0) {
        return { ok: true, data: null }
      }

      return { ok: true, data: { path: result.filePaths[0] ?? '' } }
    }
  )
}
