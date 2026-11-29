import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  PackageManagerPreference,
  PackageProviderId,
  ProviderStatus
} from '@shared/package-managers'

export const PREFERENCE_STORAGE_KEY = 'daidai.package-manager-preference'

function readPreference(): PackageManagerPreference {
  try {
    const value = localStorage.getItem(PREFERENCE_STORAGE_KEY)
    return value === 'scoop' || value === 'chocolatey' || value === 'daidai' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

export const usePackageManagersStore = defineStore('package-managers', () => {
  const preference = ref<PackageManagerPreference>(readPreference())
  const statuses = ref<ProviderStatus[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const detectionAvailable = ref(false)
  const hasDetected = ref(false)

  const statusById = computed<Partial<Record<PackageProviderId, ProviderStatus>>>(() => {
    const map: Partial<Record<PackageProviderId, ProviderStatus>> = {}

    for (const status of statuses.value) {
      map[status.id] = status
    }

    return map
  })

  function setPreference(value: PackageManagerPreference): void {
    preference.value = value

    try {
      localStorage.setItem(PREFERENCE_STORAGE_KEY, value)
    } catch {
      // localStorage 不可用时只保留内存状态。
    }
  }

  async function refresh(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const api = window.api?.packageManagers

      if (api === undefined) {
        detectionAvailable.value = false
        statuses.value = []
        return
      }

      detectionAvailable.value = true
      const result = await api.detect()

      if (!result.ok) {
        error.value = result.error.message
        return
      }

      statuses.value = [...result.data.providers]
      hasDetected.value = true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '包管理器检测失败。'
    } finally {
      loading.value = false
    }
  }

  return {
    preference,
    statuses,
    loading,
    error,
    detectionAvailable,
    hasDetected,
    statusById,
    setPreference,
    refresh
  }
})
