import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { InstallJobResult, InstallProgressEvent } from '@shared/install-job'
import { IPC_CHANNELS } from '@shared/ipc'
import type { ProviderStatus } from '@shared/package-managers'
import type { Result } from '@shared/result'
import {
  cancelInstallJob,
  isJobActive,
  parseBootstrapRequest,
  parseCancelRequest,
  parseInstallJobRequest,
  parsePackageActionRequest,
  runBootstrap,
  runInstallJob,
  runPackageAction,
  type ProgressEmitter
} from '../services/install-job'
import { toErrorMessage } from '../services/package-managers/command'
import { detectionContext } from './context'

function progressEmitter(event: IpcMainInvokeEvent): ProgressEmitter {
  return (payload: InstallProgressEvent) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send(IPC_CHANNELS.packagesProgress, payload)
    }
  }
}

function duplicateJob(jobId: string): Result<never> {
  return {
    ok: false,
    error: {
      code: 'JOB_ALREADY_RUNNING',
      message: `任务 ${jobId} 已在运行；请等待完成或先取消。`
    }
  }
}

export function registerPackageJobIpcHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.packagesBootstrap,
    async (
      event,
      input: unknown
    ): Promise<Result<{ provider: 'scoop' | 'chocolatey'; status: ProviderStatus | null }>> => {
      const parsed = parseBootstrapRequest(input)
      if (!parsed.ok) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed.message } }
      }

      if (isJobActive(parsed.request.jobId)) {
        return duplicateJob(parsed.request.jobId)
      }

      try {
        const result = await runBootstrap(
          parsed.request,
          detectionContext(),
          progressEmitter(event)
        )

        return {
          ok: true,
          data: { provider: parsed.request.provider, status: result.result.status }
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'BOOTSTRAP_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.packagesInstall,
    async (event, input: unknown): Promise<Result<InstallJobResult>> => {
      const parsed = parseInstallJobRequest(input)
      if (!parsed.ok) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed.message } }
      }

      if (isJobActive(parsed.request.jobId)) {
        return duplicateJob(parsed.request.jobId)
      }

      try {
        return {
          ok: true,
          data: await runInstallJob(parsed.request, detectionContext(), progressEmitter(event))
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'INSTALL_JOB_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.packagesUninstall,
    async (event, input: unknown): Promise<Result<InstallJobResult>> => {
      const parsed = parsePackageActionRequest(input)
      if (!parsed.ok) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed.message } }
      }

      if (isJobActive(parsed.request.jobId)) {
        return duplicateJob(parsed.request.jobId)
      }

      try {
        return {
          ok: true,
          data: await runPackageAction(
            parsed.request,
            'uninstall',
            detectionContext(),
            progressEmitter(event)
          )
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'UNINSTALL_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.packagesUpgrade,
    async (event, input: unknown): Promise<Result<InstallJobResult>> => {
      const parsed = parsePackageActionRequest(input)
      if (!parsed.ok) {
        return { ok: false, error: { code: 'INVALID_REQUEST', message: parsed.message } }
      }

      if (isJobActive(parsed.request.jobId)) {
        return duplicateJob(parsed.request.jobId)
      }

      try {
        return {
          ok: true,
          data: await runPackageAction(
            parsed.request,
            'upgrade',
            detectionContext(),
            progressEmitter(event)
          )
        }
      } catch (error) {
        return {
          ok: false,
          error: { code: 'UPGRADE_FAILED', message: toErrorMessage(error) }
        }
      }
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.packagesCancel,
    async (_event, input: unknown): Promise<Result<{ cancelled: boolean }>> => {
      const request = parseCancelRequest(input)
      if (request === null) {
        return {
          ok: false,
          error: { code: 'INVALID_REQUEST', message: '取消请求无效。' }
        }
      }

      return { ok: true, data: { cancelled: cancelInstallJob(request.jobId) } }
    }
  )
}
