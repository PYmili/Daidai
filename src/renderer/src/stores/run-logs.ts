import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  RUN_KINDS,
  filterRunLogs,
  type RunKind,
  type RunLogEntry,
  type RunStatus
} from '@shared/runs'

export type RunKindFilter = RunKind | 'all'
export type RunStatusFilter = RunStatus | 'all'

export const useRunLogsStore = defineStore('run-logs', () => {
  const entries = ref<RunLogEntry[]>([])
  const loading = ref(false)
  const clearing = ref(false)
  const error = ref<string | null>(null)
  const kindFilter = ref<RunKindFilter>('all')
  const statusFilter = ref<RunStatusFilter>('all')
  const query = ref('')

  const apiAvailable = computed(() => window.api?.logs !== undefined)

  const filtered = computed(() =>
    filterRunLogs(entries.value, {
      kind: kindFilter.value,
      status: statusFilter.value,
      query: query.value
    })
  )

  const counts = computed<Record<RunKindFilter, number>>(() => {
    const result = { all: entries.value.length } as Record<RunKindFilter, number>

    for (const kind of RUN_KINDS) {
      result[kind] = entries.value.filter((entry) => entry.kind === kind).length
    }

    return result
  })

  async function refresh(): Promise<void> {
    if (loading.value) {
      return
    }

    loading.value = true
    error.value = null

    try {
      const api = window.api?.logs
      if (api === undefined) {
        entries.value = []
        return
      }

      const result = await api.list({ limit: 500 })
      if (!result.ok) {
        error.value = result.error.message
        return
      }

      entries.value = [...result.data]

      if (
        kindFilter.value !== 'all' &&
        !entries.value.some((entry) => entry.kind === kindFilter.value)
      ) {
        kindFilter.value = 'all'
      }
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '运行记录读取失败。'
    } finally {
      loading.value = false
    }
  }

  async function clear(): Promise<boolean> {
    const api = window.api?.logs
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return false
    }

    clearing.value = true
    error.value = null

    try {
      const result = await api.clear()
      if (!result.ok) {
        error.value = result.error.message
        return false
      }

      entries.value = []
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '清空运行记录失败。'
      return false
    } finally {
      clearing.value = false
    }
  }

  function setKind(kind: RunKindFilter): void {
    kindFilter.value = kind
  }

  function setStatus(status: RunStatusFilter): void {
    statusFilter.value = status
  }

  function setQuery(value: string): void {
    query.value = value
  }

  return {
    entries,
    loading,
    clearing,
    error,
    kindFilter,
    statusFilter,
    query,
    apiAvailable,
    filtered,
    counts,
    refresh,
    clear,
    setKind,
    setStatus,
    setQuery
  }
})
