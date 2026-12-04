import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { DaidaiManifestSummary } from '@shared/daidai-manifest'
import type { SoftwareItem } from '@shared/catalog'
import type {
  EnvironmentScan,
  InstalledSoftware,
  ProviderScanError
} from '@shared/environment-scan'
import {
  isDaidaiPackageRef,
  type PackageManagerPreference,
  type PackageProviderId,
  type PackageResolution,
  type ProviderStatus
} from '@shared/package-managers'
import type { StoragePathState, StoragePathUpdate } from '@shared/storage-paths'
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
  const manualItemIds = ref<string[]>([])
  const providerErrors = ref<ProviderScanError[]>([])
  const scanWarnings = ref<string[]>([])
  const checkedAt = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const detectionAvailable = ref(false)
  const hasDetected = ref(false)
  const storageState = ref<StoragePathState | null>(null)
  const storageLoading = ref(false)
  const storageSaving = ref(false)
  const storageError = ref<string | null>(null)
  const storageMessage = ref<string | null>(null)
  const manifests = ref<DaidaiManifestSummary[]>([])
  const manifestWarnings = ref<string[]>([])
  const manifestsLoading = ref(false)
  const manifestsAvailable = ref(false)

  const manifestsById = computed<Record<string, DaidaiManifestSummary>>(() => {
    const map: Record<string, DaidaiManifestSummary> = {}

    for (const manifest of manifests.value) {
      map[manifest.id] = manifest
    }

    return map
  })

  /**
   * 清单缺失/读取失败时把 Daidai 解析结果降为不可用，
   * 避免用户在确认安装后才在任务阶段看到失败。
   */
  function applyDaidaiManifestAvailability(
    item: SoftwareItem,
    resolution: PackageResolution
  ): PackageResolution {
    if (
      !resolution.ok ||
      resolution.provider !== 'daidai' ||
      !manifestsAvailable.value ||
      manifestsLoading.value ||
      !isDaidaiPackageRef(resolution.packageRef) ||
      manifestsById.value[resolution.packageRef.id] !== undefined
    ) {
      return resolution
    }

    return {
      ok: false,
      code: 'PACKAGE_UNSUPPORTED',
      message: `「${item.name}」没有可用的 Daidai 内置清单。`,
      availableProviders: ['scoop', 'chocolatey'],
      requestedProvider: 'daidai'
    }
  }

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

  function isManuallyMarked(itemId: string): boolean {
    return manualItemIds.value.includes(itemId)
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
        manualItemIds.value = []
        providerErrors.value = []
        scanWarnings.value = []
        checkedAt.value = null
        return
      }

      detectionAvailable.value = true
      const result = await api.scan()

      if (!result.ok) {
        error.value = result.error.message
        scanWarnings.value = []
        return
      }

      const scan: EnvironmentScan = result.data
      system.value = scan.system
      providers.value = [...scan.providers]
      installed.value = [...scan.installed]
      manualItemIds.value = [...scan.manualItemIds]
      providerErrors.value = [...scan.providerErrors]
      scanWarnings.value = [...scan.scanWarnings]
      checkedAt.value = scan.checkedAt
      hasDetected.value = true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '环境检测失败。'
      scanWarnings.value = []
    } finally {
      loading.value = false
    }
  }

  async function refreshDaidaiManifests(): Promise<void> {
    const api = window.api?.daidai

    if (api === undefined) {
      manifestsAvailable.value = false
      manifests.value = []
      manifestWarnings.value = []
      manifestsLoading.value = false
      return
    }

    manifestsAvailable.value = true
    manifestsLoading.value = true

    try {
      const result = await api.listManifests()

      if (!result.ok) {
        manifests.value = []
        manifestWarnings.value = [result.error.message]
        return
      }

      manifests.value = [...result.data.manifests]
      manifestWarnings.value = [...result.data.warnings]
    } catch (cause) {
      manifests.value = []
      manifestWarnings.value = [
        cause instanceof Error ? cause.message : 'Daidai 内置清单读取失败。'
      ]
    } finally {
      manifestsLoading.value = false
    }
  }

  async function refreshStoragePaths(): Promise<void> {
    const api = window.api?.storagePaths

    if (api === undefined) {
      storageState.value = null
      return
    }

    storageLoading.value = true
    storageError.value = null
    storageMessage.value = null

    try {
      const result = await api.get()

      if (!result.ok) {
        storageError.value = result.error.message
        return
      }

      storageState.value = result.data
    } catch (cause) {
      storageError.value = cause instanceof Error ? cause.message : '安装位置读取失败。'
    } finally {
      storageLoading.value = false
    }
  }

  async function saveStoragePaths(update: StoragePathUpdate): Promise<string | null> {
    const api = window.api?.storagePaths

    if (api === undefined) {
      return '此功能需要在 Daidai 桌面窗口中运行。'
    }

    storageSaving.value = true
    storageError.value = null
    storageMessage.value = null

    try {
      const result = await api.set(update)

      if (!result.ok) {
        storageError.value = result.error.message
        return result.error.message
      }

      storageState.value = result.data
      storageMessage.value = '已保存'
      return null
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '安装位置保存失败。'
      storageError.value = message
      return message
    } finally {
      storageSaving.value = false
    }
  }

  async function setManualInstalled(itemId: string, installed: boolean): Promise<string | null> {
    const api = window.api?.manual

    if (api === undefined) {
      return '此功能需要在 Daidai 桌面窗口中运行。'
    }

    try {
      const result = await api.set(itemId, installed)

      if (!result.ok) {
        return result.error.message
      }

      manualItemIds.value = [...result.data]
      await refresh()
      return null
    } catch (cause) {
      return cause instanceof Error ? cause.message : '手动标记保存失败。'
    }
  }

  async function resetStoragePaths(): Promise<string | null> {
    const api = window.api?.storagePaths

    if (api === undefined) {
      return '此功能需要在 Daidai 桌面窗口中运行。'
    }

    storageSaving.value = true
    storageError.value = null
    storageMessage.value = null

    try {
      const result = await api.reset()

      if (!result.ok) {
        storageError.value = result.error.message
        return result.error.message
      }

      storageState.value = result.data
      storageMessage.value = '已恢复默认'
      return null
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '安装位置恢复失败。'
      storageError.value = message
      return message
    } finally {
      storageSaving.value = false
    }
  }

  return {
    preference,
    system,
    providers,
    installed,
    manualItemIds,
    providerErrors,
    scanWarnings,
    checkedAt,
    loading,
    error,
    detectionAvailable,
    hasDetected,
    storageState,
    storageLoading,
    storageSaving,
    storageError,
    storageMessage,
    manifests,
    manifestWarnings,
    manifestsById,
    manifestsLoading,
    manifestsAvailable,
    applyDaidaiManifestAvailability,
    statusById,
    installedByItem,
    installedItemCount,
    installedFor,
    isInstalled,
    isManuallyMarked,
    setPreference,
    refresh,
    refreshDaidaiManifests,
    setManualInstalled,
    refreshStoragePaths,
    saveStoragePaths,
    resetStoragePaths
  }
})
