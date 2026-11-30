import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { join } from 'node:path'
import { IPC_CHANNELS } from '@shared/ipc'
import type { Preset } from '@shared/presets'
import type { Result } from '@shared/result'
import { toErrorMessage } from '../services/package-managers/command'
import {
  createPreset,
  deletePreset,
  exportPreset,
  findPreset,
  importPreset,
  listPresets
} from '../services/presets'
import { appendRunLog } from '../services/runs'
import { userDataPath } from './context'

function parseId(input: unknown): string | null {
  if (typeof input !== 'object' || input === null) {
    return null
  }

  const record = input as Record<string, unknown>
  return typeof record.id === 'string' && record.id !== '' ? record.id : null
}

function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '-').trim()
  return cleaned === '' ? 'preset' : cleaned
}

async function showSaveDialog(defaultName: string): Promise<string | null> {
  const options = {
    title: '导出配置方案',
    defaultPath: join(app.getPath('documents'), defaultName),
    filters: [{ name: 'Daidai 配置方案', extensions: ['json'] }]
  }
  const window = BrowserWindow.getFocusedWindow()
  const result =
    window === null
      ? await dialog.showSaveDialog(options)
      : await dialog.showSaveDialog(window, options)

  return result.canceled || result.filePath === '' ? null : result.filePath
}

async function showOpenDialog(): Promise<string | null> {
  const options = {
    title: '导入配置方案',
    properties: ['openFile'] as ('openFile' | 'multiSelections' | 'openDirectory')[],
    filters: [{ name: 'Daidai 配置方案', extensions: ['json'] }]
  }
  const window = BrowserWindow.getFocusedWindow()
  const result =
    window === null
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(window, options)

  return result.canceled || result.filePaths.length === 0 ? null : (result.filePaths[0] ?? null)
}

export function registerPresetIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.presetsList, async (): Promise<Result<Preset[]>> => {
    try {
      return { ok: true, data: await listPresets(userDataPath()) }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'PRESET_LIST_FAILED', message: toErrorMessage(error) }
      }
    }
  })

  ipcMain.handle(
    IPC_CHANNELS.presetsCreate,
    async (_event, input: unknown): Promise<Result<Preset>> => {
      try {
        const preset = await createPreset(userDataPath(), input)
        await appendRunLog(userDataPath(), {
          kind: 'preset',
          title: `保存配置方案 ${preset.name}`,
          status: 'success',
          detail: `${preset.software.length} 个软件 · ${preset.mirrors.length} 个镜像选择`
        })
        return { ok: true, data: preset }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'preset',
          title: '保存配置方案失败',
          status: 'failed',
          detail: message
        }).catch(() => {})
        return { ok: false, error: { code: 'PRESET_CREATE_FAILED', message } }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.presetsDelete,
    async (_event, input: unknown): Promise<Result<{ deleted: true }>> => {
      const id = parseId(input)
      if (id === null) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: '缺少配置方案 ID。' } }
      }

      try {
        await deletePreset(userDataPath(), id)
        await appendRunLog(userDataPath(), {
          kind: 'preset',
          title: '删除配置方案',
          status: 'success',
          detail: id
        })
        return { ok: true, data: { deleted: true } }
      } catch (error) {
        const message = toErrorMessage(error)
        return { ok: false, error: { code: 'PRESET_DELETE_FAILED', message } }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.presetsExport,
    async (_event, input: unknown): Promise<Result<{ path: string } | null>> => {
      const id = parseId(input)
      if (id === null) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: '缺少配置方案 ID。' } }
      }

      try {
        const preset = await findPreset(userDataPath(), id)
        const filePath = await showSaveDialog(`Daidai-${safeFileName(preset.name)}.json`)

        if (filePath === null) {
          return { ok: true, data: null }
        }

        await exportPreset(userDataPath(), id, filePath)
        await appendRunLog(userDataPath(), {
          kind: 'preset',
          title: `导出配置方案 ${preset.name}`,
          status: 'success',
          detail: filePath
        })
        return { ok: true, data: { path: filePath } }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'preset',
          title: '导出配置方案失败',
          status: 'failed',
          detail: message
        }).catch(() => {})
        return { ok: false, error: { code: 'PRESET_EXPORT_FAILED', message } }
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.presetsImport, async (): Promise<Result<Preset | null>> => {
    try {
      const filePath = await showOpenDialog()

      if (filePath === null) {
        return { ok: true, data: null }
      }

      const preset = await importPreset(userDataPath(), filePath)
      await appendRunLog(userDataPath(), {
        kind: 'preset',
        title: `导入配置方案 ${preset.name}`,
        status: 'success',
        detail: `${preset.software.length} 个软件 · ${filePath}`
      })
      return { ok: true, data: preset }
    } catch (error) {
      const message = toErrorMessage(error)
      await appendRunLog(userDataPath(), {
        kind: 'preset',
        title: '导入配置方案失败',
        status: 'failed',
        detail: message
      }).catch(() => {})
      return { ok: false, error: { code: 'PRESET_IMPORT_FAILED', message } }
    }
  })
}
