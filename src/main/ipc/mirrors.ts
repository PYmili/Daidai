import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import {
  findMirrorOption,
  findMirrorTarget,
  isMirrorTargetId,
  type MirrorActionResult,
  type MirrorTargetId,
  type MirrorTargetState
} from '@shared/mirrors'
import type { Result } from '@shared/result'
import { applyMirror, listMirrorStates, resetMirror } from '../services/mirrors'
import { toErrorMessage } from '../services/package-managers/command'
import { appendRunLog } from '../services/runs'
import { userDataPath } from './context'

interface ApplyInput {
  readonly targetId: MirrorTargetId
  readonly optionId: string
}

type ParsedReset =
  | { readonly ok: true; readonly targetId: MirrorTargetId }
  | { readonly ok: false; readonly message: string }

function parseApply(input: unknown): ApplyInput | string {
  if (typeof input !== 'object' || input === null) {
    return '镜像请求必须是对象。'
  }

  const record = input as Record<string, unknown>
  if (!isMirrorTargetId(record.targetId)) {
    return '未知的镜像目标。'
  }

  if (typeof record.optionId !== 'string' || record.optionId === '') {
    return '缺少镜像选项。'
  }

  const target = findMirrorTarget(record.targetId)
  if (findMirrorOption(target, record.optionId) === undefined) {
    return '未知的镜像选项。'
  }

  return { targetId: record.targetId, optionId: record.optionId }
}

function parseReset(input: unknown): ParsedReset {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, message: '恢复请求必须是对象。' }
  }

  const record = input as Record<string, unknown>
  return isMirrorTargetId(record.targetId)
    ? { ok: true, targetId: record.targetId }
    : { ok: false, message: '未知的镜像目标。' }
}

export function registerMirrorIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.mirrorsList, async (): Promise<Result<MirrorTargetState[]>> => {
    try {
      return { ok: true, data: await listMirrorStates() }
    } catch (error) {
      return {
        ok: false,
        error: { code: 'MIRROR_LIST_FAILED', message: toErrorMessage(error) }
      }
    }
  })

  ipcMain.handle(
    IPC_CHANNELS.mirrorsApply,
    async (_event, input: unknown): Promise<Result<MirrorActionResult>> => {
      const parsed = parseApply(input)
      if (typeof parsed === 'string') {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed } }
      }

      try {
        const result = await applyMirror(userDataPath(), parsed.targetId, parsed.optionId)
        await appendRunLog(userDataPath(), {
          kind: 'mirror',
          title: result.message,
          status: 'success',
          detail: `${result.configPath}${result.backupPath === null ? '' : ` · 备份 ${result.backupPath}`}`
        })
        return { ok: true, data: result }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'mirror',
          title: `切换镜像源失败：${parsed.targetId}`,
          status: 'failed',
          detail: message
        }).catch(() => {})
        return { ok: false, error: { code: 'MIRROR_APPLY_FAILED', message } }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.mirrorsReset,
    async (_event, input: unknown): Promise<Result<MirrorActionResult>> => {
      const parsed = parseReset(input)
      if (!parsed.ok) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed.message } }
      }

      try {
        const result = await resetMirror(userDataPath(), parsed.targetId)
        await appendRunLog(userDataPath(), {
          kind: 'mirror',
          title: result.message,
          status: 'success',
          detail: `${result.configPath}${result.backupPath === null ? '' : ` · 备份 ${result.backupPath}`}`
        })
        return { ok: true, data: result }
      } catch (error) {
        const message = toErrorMessage(error)
        await appendRunLog(userDataPath(), {
          kind: 'mirror',
          title: `恢复官方源失败：${parsed.targetId}`,
          status: 'failed',
          detail: message
        }).catch(() => {})
        return { ok: false, error: { code: 'MIRROR_RESET_FAILED', message } }
      }
    }
  )
}
