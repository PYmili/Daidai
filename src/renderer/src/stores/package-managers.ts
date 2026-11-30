import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  EnvironmentScan,
  InstalledSoftware,
  ProviderScanError
} from '@shared/environment-scan'
import type {
  PackageManagerPreference,
  PackageProviderId,
  ProviderStatus
} from '@shared/package-managers'
import type { SystemInfo } from '@shared/system'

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
  const system = ref<SystemInfo | null>(null)
  const providers = ref<ProviderStatus[]>([])
  const installed = ref<InstalledSoftware[]>([])
  const providerErrors = ref<ProviderScanError[]>([])
  const checkedAt = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const detectionAvailable = ref(false)
  const hasDetected = ref(false)

  const statusById = computed<Partial<Record<PackageProviderId, ProviderStatus>>>(() => {
    const map: Partial<Record<PackageProviderId, ProviderStatus>> = {}

    for (const status of providers.value) {
      map[status.id] = status
    }

    return map
  })

  const installedByItem = computed(() => {
    const map = new Map<string, InstalledSoftware[]>()

    for (const entry of installed.value) {
      const existing = map.get(entry.itemId) ?? []
      existing.push(entry)
      map.set(entry.itemId, existing)
    }

    return map
  })

  const installedItemCount = computed(() => installedByItem.value.size)

  function installedFor(itemId: string): readonly InstalledSoftware[] {
    return installedByItem.value.get(itemId) ?? []
  }

  function isInstalled(itemId: string): boolean {
    return installedByItem.value.has(itemId)
  }

  function setPreference(value: PackageManagerPreference): void {
    preference.value = value

    try {
      localStorage.setItem(PREFERENCE_STORAGE_KEY, value)
    } catch {
      // localStorage 不可用时只保留内存状态。
    }
  }

  async function refresh(): Promise<void> {
    if (loading.value) {
      return
    }

    loading.value = true
    error.value = null

    try {
      const api = window.api?.environment

      if (api === undefined) {
        detectionAvailable.value = false
        system.value = null
        providers.value = []
        installed.value = []
        providerErrors.value = []
        checkedAt.value = null
        return
      }

      detectionAvailable.value = true
      const result = await api.scan()

      if (!result.ok) {
        error.value = result.error.message
        return
      }

      const scan: EnvironmentScan = result.data
      system.value = scan.system
      providers.value = [...scan.providers]
      installed.value = [...scan.installed]
      providerErrors.value = [...scan.providerErrors]
      checkedAt.value = scan.checkedAt
      hasDetected.value = true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '环境检测失败。'
    } finally {
      loading.value = false
    }
  }

  return {
    preference,
    system,
    providers,
    installed,
    providerErrors,
    checkedAt,
    loading,
    error,
    detectionAvailable,
    hasDetected,
    statusById,
    installedByItem,
    installedItemCount,
    installedFor,
    isInstalled,
    setPreference,
    refresh
  }
})
