import type { InstallRequestItem } from './install-plan'
import type {
  AutoProviderId,
  InstallScope,
  PackageManagerPreference,
  PackageProviderId
} from './package-managers'

export type InstallAction = 'install' | 'uninstall' | 'upgrade' | 'bootstrap'

export type InstallPhase =
  | 'queued'
  | 'preparing'
  | 'elevating'
  | 'running'
  | 'verifying'
  | 'done'
  | 'failed'
  | 'cancelled'
  | 'skipped'

export interface InstallProgressEvent {
  readonly jobId: string
  readonly action: InstallAction
  readonly itemId: string
  readonly itemName: string
  readonly phase: InstallPhase
  readonly message: string
  readonly index: number
  readonly total: number
}

export interface InstallJobItemResult {
  readonly itemId: string
  readonly itemName: string
  readonly provider: PackageProviderId
  readonly status: 'done' | 'failed' | 'skipped' | 'cancelled'
  readonly message: string
  readonly durationMs: number
}

export interface InstallJobResult {
  readonly jobId: string
  readonly action: InstallAction
  readonly startedAt: string
  readonly finishedAt: string
  readonly results: readonly InstallJobItemResult[]
}

export interface InstallJobRequest {
  readonly jobId: string
  readonly preference: PackageManagerPreference
  readonly items: readonly InstallRequestItem[]
}

/**
 * 卸载/升级请求只按目录白名单的 itemId + provider 解析，
 * 不接受渲染器传入的包名、命令或路径。
 */
export interface PackageActionRequest {
  readonly jobId: string
  readonly itemId: string
  readonly provider: AutoProviderId
  readonly scope: InstallScope
}

export interface BootstrapRequest {
  readonly jobId: string
  readonly provider: AutoProviderId
}

export interface CancelJobRequest {
  readonly jobId: string
}

export const JOB_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/

export function isJobId(value: unknown): value is string {
  return typeof value === 'string' && JOB_ID_PATTERN.test(value)
}

export function isInstallAction(value: unknown): value is InstallAction {
  return (
    value === 'install' || value === 'uninstall' || value === 'upgrade' || value === 'bootstrap'
  )
}

export function isInstallPhase(value: unknown): value is InstallPhase {
  return (
    value === 'queued' ||
    value === 'preparing' ||
    value === 'elevating' ||
    value === 'running' ||
    value === 'verifying' ||
    value === 'done' ||
    value === 'failed' ||
    value === 'cancelled' ||
    value === 'skipped'
  )
}
