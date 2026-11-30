import { ipcMain } from 'electron'
import type { EnvironmentSnapshot } from '@shared/environment-vars'
import { IPC_CHANNELS } from '@shared/ipc'
import type { Result } from '@shared/result'
import {
  addPathEntry,
  deleteEnvironmentVariable,
  getEnvironmentSnapshot,
  removePathEntry,
  setEnvironmentVariable
} from '../services/env'
import { toErrorMessage } from '../services/package-managers/command'
import { appendRunLog } from '../services/runs'
import { userDataPath } from './context'

function parseSet(input: unknown): { name: string; value: string | null } | string {
  if (typeof input !== 'object' || input === null) {
    return '环境变量请求必须是对象。'
  }

  const record = input as Record<string, unknown>
  if (typeof record.name !== 'string' || record.name === '') {
    return '缺少环境变量名。'
  }

  if (record.value !== null && typeof record.value !== 'string') {
    return '环境变量值必须是字符串或 null。'
  }

  return { name: record.name, value: record.value }
}

function parseName(input: unknown): string | null {
  if (typeof input !== 'object' || input === null) {
    return null
  }

  const record = input as Record<string, unknown>
  return typeof record.name === 'string' && record.name !== '' ? record.name : null
}

function parsePath(input: unknown): string | null {
  if (typeof input !== 'object' || input === null) {
    return null
  }

  const record = input as Record<string, unknown>
  return typeof record.path === 'string' && record.path !== '' ? record.path : null
}

export function registerEnvIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.envList, async (): Promise<Result<EnvironmentSnapshot>> => {
    try {
      return { ok: true, data: await getEnvironmentSnapshot() }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'ENV_LIST_FAILED', message: toErrorMessage(error) }
      }
    }
  })

  ipcMain.handle(
    IPC_CHANNELS.envSet,
    async (_event, input: unknown): Promise<Result<EnvironmentSnapshot>> => {
      const parsed = parseSet(input)
      if (typeof parsed === 'string') {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed } }
      }

      try {
        await setEnvironmentVariable(parsed.name, parsed.value)
        const snapshot = await getEnvironmentSnapshot()
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: `${parsed.value === null ? '删除' : '设置'}环境变量 ${parsed.name}`,
          status: 'success',
          detail: '用户级环境变量（HKCU\\Environment）'
        })
        return { ok: true, data: snapshot }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: `设置环境变量失败：${parsed.name}`,
          status: 'failed',
          detail: message
        }).catch(() => {})
        return { ok: false, error: { code: 'ENV_SET_FAILED', message } }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.envDelete,
    async (_event, input: unknown): Promise<Result<EnvironmentSnapshot>> => {
      const name = parseName(input)
      if (name === null) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: '缺少环境变量名。' } }
      }

      try {
        await deleteEnvironmentVariable(name)
        const snapshot = await getEnvironmentSnapshot()
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: `删除环境变量 ${name}`,
          status: 'success',
          detail: '用户级环境变量（HKCU\\Environment）'
        })
        return { ok: true, data: snapshot }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: `删除环境变量失败：${name}`,
          status: 'failed',
          detail: message
        }).catch(() => {})
        return { ok: false, error: { code: 'ENV_DELETE_FAILED', message } }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.envAddPath,
    async (_event, input: unknown): Promise<Result<EnvironmentSnapshot>> => {
      const path = parsePath(input)
      if (path === null) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: '缺少目录。' } }
      }

      try {
        const snapshot = await addPathEntry(path)
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: '追加用户 PATH 条目',
          status: 'success',
          detail: path
        })
        return { ok: true, data: snapshot }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: '追加 PATH 条目失败',
          status: 'failed',
          detail: `${path} · ${message}`
        }).catch(() => {})
        return { ok: false, error: { code: 'ENV_PATH_ADD_FAILED', message } }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.envRemovePath,
    async (_event, input: unknown): Promise<Result<EnvironmentSnapshot>> => {
      const path = parsePath(input)
      if (path === null) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: '缺少目录。' } }
      }

      try {
        const snapshot = await removePathEntry(path)
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: '移除用户 PATH 条目',
          status: 'success',
          detail: path
        })
        return { ok: true, data: snapshot }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'env',
          title: '移除 PATH 条目失败',
          status: 'failed',
          detail: `${path} · ${message}`
        }).catch(() => {})
        return { ok: false, error: { code: 'ENV_PATH_REMOVE_FAILED', message } }
      }
    }
  )
}
