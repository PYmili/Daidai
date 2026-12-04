import type { DaidaiManifestList } from '@shared/daidai-ipc'
import type { EnvironmentScan } from '@shared/environment-scan'
import type {
  EnvironmentSnapshot,
  PathEntryRequest,
  SetEnvironmentVariableRequest
} from '@shared/environment-vars'
import type {
  BootstrapRequest,
  CancelJobRequest,
  InstallJobRequest,
  InstallJobResult,
  InstallProgressEvent,
  PackageActionRequest
} from '@shared/install-job'
import type {
  MirrorActionResult,
  MirrorApplyRequest,
  MirrorResetRequest,
  MirrorTargetState
} from '@shared/mirrors'
import type {
  AutoProviderId,
  PackageManagersDetection,
  PackageProviderId,
  ProviderInstalledPackages,
  ProviderStatus
} from '@shared/package-managers'
import type { CreatePresetRequest, Preset } from '@shared/presets'
import type { Result } from '@shared/result'
import type { RunLogEntry, RunLogQuery } from '@shared/runs'
import type { StoragePathState, StoragePathUpdate } from '@shared/storage-paths'
import type { SystemInfo } from '@shared/system'

/**
 * 渲染器可调用的主进程 API。
 * 新增特权操作时，在这里声明方法并在 src/preload/index.ts 中暴露。
 */
export interface DaidaiApi {
  readonly system: {
    getInfo(): Promise<Result<SystemInfo>>
  }
  readonly environment: {
    scan(): Promise<Result<EnvironmentScan>>
  }
  readonly daidai: {
    listManifests(): Promise<Result<DaidaiManifestList>>
  }
  readonly manual: {
    get(): Promise<Result<string[]>>
    set(itemId: string, installed: boolean): Promise<Result<string[]>>
  }
  readonly packageManagers: {
    detect(): Promise<Result<PackageManagersDetection>>
    listInstalled(provider: PackageProviderId): Promise<Result<ProviderInstalledPackages>>
    bootstrap(
      request: BootstrapRequest
    ): Promise<Result<{ provider: AutoProviderId; status: ProviderStatus | null }>>
    install(request: InstallJobRequest): Promise<Result<InstallJobResult>>
    uninstall(request: PackageActionRequest): Promise<Result<InstallJobResult>>
    upgrade(request: PackageActionRequest): Promise<Result<InstallJobResult>>
    cancel(request: CancelJobRequest): Promise<Result<{ cancelled: boolean }>>
    onProgress(listener: (event: InstallProgressEvent) => void): () => void
  }
  readonly storagePaths: {
    get(): Promise<Result<StoragePathState>>
    set(update: StoragePathUpdate): Promise<Result<StoragePathState>>
    reset(): Promise<Result<StoragePathState>>
  }
  readonly mirrors: {
    list(): Promise<Result<MirrorTargetState[]>>
    apply(request: MirrorApplyRequest): Promise<Result<MirrorActionResult>>
    reset(request: MirrorResetRequest): Promise<Result<MirrorActionResult>>
  }
  readonly env: {
    list(): Promise<Result<EnvironmentSnapshot>>
    set(request: SetEnvironmentVariableRequest): Promise<Result<EnvironmentSnapshot>>
    delete(request: { name: string }): Promise<Result<EnvironmentSnapshot>>
    addPath(request: PathEntryRequest): Promise<Result<EnvironmentSnapshot>>
    removePath(request: PathEntryRequest): Promise<Result<EnvironmentSnapshot>>
    selectDirectory(): Promise<Result<{ path: string } | null>>
  }
  readonly presets: {
    list(): Promise<Result<Preset[]>>
    create(request: CreatePresetRequest): Promise<Result<Preset>>
    delete(request: { id: string }): Promise<Result<{ deleted: true }>>
    exportPreset(request: { id: string }): Promise<Result<{ path: string } | null>>
    importPreset(): Promise<Result<Preset | null>>
  }
  readonly logs: {
    list(query?: RunLogQuery): Promise<Result<RunLogEntry[]>>
    clear(): Promise<Result<{ cleared: true }>>
  }
}
