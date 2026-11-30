import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { InstallRequestItem } from '@shared/install-plan'
import type { InstallAction, InstallJobResult, InstallProgressEvent } from '@shared/install-job'
import type {
  AutoProviderId,
  InstallScope,
  PackageManagerPreference,
  ProviderStatus
} from '@shared/package-managers'
import { usePackageManagersStore } from './package-managers'

export type JobAction = InstallAction

export interface JobProgressItem {
  readonly itemId: string
  readonly itemName: string
  readonly phase: InstallProgressEvent['phase']
  readonly message: string
  readonly index: number
  readonly total: number
}

function newJobId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `job-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`
}

export const useJobsStore = defineStore('jobs', () => {
  const managerStore = usePackageManagersStore()

  const activeJobId = ref<string | null>(null)
  const action = ref<JobAction | null>(null)
  const events = ref<InstallProgressEvent[]>([])
  const running = ref(false)
  const cancelRequested = ref(false)
  const result = ref<InstallJobResult | null>(null)
  const bootstrapStatus = ref<ProviderStatus | null>(null)
  const error = ref<string | null>(null)

  let unsubscribe: (() => void) | null = null

  const progressItems = computed<JobProgressItem[]>(() => {
    const map = new Map<string, InstallProgressEvent>()

    for (const event of events.value) {
      map.set(event.itemId, event)
    }

    return [...map.values()]
      .sort((a, b) => a.index - b.index)
      .map((event) => ({
        itemId: event.itemId,
        itemName: event.itemName,
        phase: event.phase,
        message: event.message,
        index: event.index,
        total: event.total
      }))
  })

  const latestEvent = computed<InstallProgressEvent | null>(
    () => events.value[events.value.length - 1] ?? null
  )

  const doneCount = computed(
    () => progressItems.value.filter((item) => item.phase === 'done').length
  )
  const failedCount = computed(
    () => progressItems.value.filter((item) => item.phase === 'failed').length
  )
  const cancelledCount = computed(
    () => progressItems.value.filter((item) => item.phase === 'cancelled').length
  )

  function ensureSubscription(): void {
    if (unsubscribe !== null) {
      return
    }

    const api = window.api?.packageManagers
    if (api?.onProgress === undefined) {
      return
    }

    unsubscribe = api.onProgress((event) => {
      if (event.jobId !== activeJobId.value) {
        return
      }

      events.value = [...events.value, event]
    })
  }

  function requireApi(): NonNullable<Window['api']>['packageManagers'] | null {
    const api = window.api?.packageManagers

    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return null
    }

    return api
  }

  function begin(nextAction: JobAction): string {
    ensureSubscription()
    const jobId = newJobId()
    activeJobId.value = jobId
    action.value = nextAction
    events.value = []
    result.value = null
    bootstrapStatus.value = null
    error.value = null
    cancelRequested.value = false
    running.value = true
    return jobId
  }

  async function finish(): Promise<void> {
    running.value = false
    await managerStore.refresh()
  }

  async function install(
    items: readonly InstallRequestItem[],
    preference: PackageManagerPreference
  ): Promise<boolean> {
    const api = requireApi()
    if (api === null) {
      return false
    }

    const jobId = begin('install')

    try {
      const response = await api.install({ jobId, preference, items })

      if (!response.ok) {
        error.value = response.error.message
        return false
      }

      result.value = response.data
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '安装任务失败。'
      return false
    } finally {
      await finish()
    }
  }

  async function uninstall(
    itemId: string,
    provider: AutoProviderId,
    scope: InstallScope
  ): Promise<boolean> {
    const api = requireApi()
    if (api === null) {
      return false
    }

    const jobId = begin('uninstall')

    try {
      const response = await api.uninstall({ jobId, itemId, provider, scope })

      if (!response.ok) {
        error.value = response.error.message
        return false
      }

      result.value = response.data
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '卸载任务失败。'
      return false
    } finally {
      await finish()
    }
  }

  async function upgrade(
    itemId: string,
    provider: AutoProviderId,
    scope: InstallScope
  ): Promise<boolean> {
    const api = requireApi()
    if (api === null) {
      return false
    }

    const jobId = begin('upgrade')

    try {
      const response = await api.upgrade({ jobId, itemId, provider, scope })

      if (!response.ok) {
        error.value = response.error.message
        return false
      }

      result.value = response.data
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '升级任务失败。'
      return false
    } finally {
      await finish()
    }
  }

  async function bootstrap(provider: AutoProviderId): Promise<boolean> {
    const api = requireApi()
    if (api === null) {
      return false
    }

    const jobId = begin('bootstrap')

    try {
      const response = await api.bootstrap({ jobId, provider })

      if (!response.ok) {
        error.value = response.error.message
        return false
      }

      bootstrapStatus.value = response.data.status
      return response.data.status?.installed === true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '底座安装失败。'
      return false
    } finally {
      await finish()
    }
  }

  async function cancel(): Promise<void> {
    const api = window.api?.packageManagers
    const jobId = activeJobId.value

    if (api === undefined || jobId === null || !running.value) {
      return
    }

    cancelRequested.value = true
    const response = await api.cancel({ jobId }).catch(() => null)

    if (response !== null && !response.ok) {
      error.value = response.error.message
    }
  }

  function reset(): void {
    activeJobId.value = null
    action.value = null
    events.value = []
    running.value = false
    cancelRequested.value = false
    result.value = null
    bootstrapStatus.value = null
    error.value = null
  }

  return {
    activeJobId,
    action,
    events,
    running,
    cancelRequested,
    result,
    bootstrapStatus,
    error,
    progressItems,
    latestEvent,
    doneCount,
    failedCount,
    cancelledCount,
    install,
    uninstall,
    upgrade,
    bootstrap,
    cancel,
    reset
  }
})
