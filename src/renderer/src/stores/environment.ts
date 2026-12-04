import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  SOFTWARE_CATALOG,
  SOFTWARE_CATEGORIES,
  type SoftwareCategoryId,
  type SoftwareItem
} from '@shared/catalog'
import { buildInstallPlan, type InstallRequestItem } from '@shared/install-plan'
import type { PackageResolution } from '@shared/package-managers'
import {
  DEFAULT_SOFTWARE_SETTINGS,
  normalizeSoftwareSettings,
  resolveSoftware,
  type SoftwareSettings
} from '@shared/software-settings'
import { usePackageManagersStore } from './package-managers'

export const SETTINGS_STORAGE_KEY = 'daidai.software-settings'

export type StatusFilter = 'all' | 'missing' | 'installed'

export interface SoftwareGroup {
  readonly categoryId: SoftwareCategoryId
  readonly label: string
  readonly items: readonly SoftwareItem[]
  readonly selectedCount: number
  readonly allSelected: boolean
}

export interface SelectedEntry {
  readonly item: SoftwareItem
  readonly settings: SoftwareSettings
  readonly resolution: PackageResolution
}

function readSettings(): Record<string, SoftwareSettings> {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (raw === null) {
      return {}
    }

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return {}
    }

    const settings: Record<string, SoftwareSettings> = {}

    for (const [itemId, value] of Object.entries(parsed)) {
      if (SOFTWARE_CATALOG.some((item) => item.id === itemId)) {
        settings[itemId] = normalizeSoftwareSettings(value)
      }
    }

    return settings
  } catch {
    return {}
  }
}

export const useEnvironmentStore = defineStore('environment', () => {
  const managerStore = usePackageManagersStore()

  const query = ref('')
  const statusFilter = ref<StatusFilter>('all')
  const selectedIds = ref<string[]>([])
  const settingsById = ref<Record<string, SoftwareSettings>>(readSettings())

  const normalizedQuery = computed(() => query.value.trim().toLocaleLowerCase('zh-CN'))

  function getSettings(itemId: string): SoftwareSettings {
    return settingsById.value[itemId] ?? DEFAULT_SOFTWARE_SETTINGS
  }

  function persistSettings(): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settingsById.value))
    } catch {
      // localStorage 不可用时只保留内存状态。
    }
  }

  function setSettings(itemId: string, settings: SoftwareSettings): void {
    settingsById.value = {
      ...settingsById.value,
      [itemId]: normalizeSoftwareSettings(settings)
    }
    persistSettings()
  }

  function resetSettings(itemId: string): void {
    const next = { ...settingsById.value }
    delete next[itemId]
    settingsById.value = next
    persistSettings()
  }

  function resolutionFor(item: SoftwareItem): PackageResolution {
    return managerStore.applyDaidaiManifestAvailability(
      item,
      resolveSoftware(item, getSettings(item.id), managerStore.preference)
    )
  }

  function isInstalled(itemId: string): boolean {
    return managerStore.isInstalled(itemId)
  }

  const selectedItems = computed(() =>
    SOFTWARE_CATALOG.filter((item) => selectedIds.value.includes(item.id))
  )

  const selectedEntries = computed<SelectedEntry[]>(() =>
    selectedItems.value.map((item) => ({
      item,
      settings: getSettings(item.id),
      resolution: resolutionFor(item)
    }))
  )

  const selectedCount = computed(() => selectedItems.value.length)

  const installedCount = computed(
    () => SOFTWARE_CATALOG.filter((item) => isInstalled(item.id)).length
  )

  const unmanagedCount = computed(() => {
    let count = 0

    for (const entries of managerStore.installedByItem.values()) {
      if (!entries.some((entry) => entry.provider !== null)) {
        count += 1
      }
    }

    return count
  })

  const missingCount = computed(() => SOFTWARE_CATALOG.length - installedCount.value)

  const filterCounts = computed<Record<StatusFilter, number>>(() => ({
    all: SOFTWARE_CATALOG.length,
    missing: missingCount.value,
    installed: installedCount.value
  }))

  const filteredItems = computed(() =>
    SOFTWARE_CATALOG.filter((item) => {
      const installed = isInstalled(item.id)
      const matchesStatus =
        statusFilter.value === 'all' ||
        (statusFilter.value === 'installed' ? installed : !installed)

      if (!matchesStatus) {
        return false
      }

      if (normalizedQuery.value === '') {
        return true
      }

      const haystack = [
        item.name,
        item.description,
        item.id,
        ...(item.tags ?? []),
        item.packages.scoop?.id ?? '',
        item.packages.chocolatey?.id ?? ''
      ]
        .join(' ')
        .toLocaleLowerCase('zh-CN')

      return haystack.includes(normalizedQuery.value)
    })
  )

  const groups = computed<readonly SoftwareGroup[]>(() =>
    SOFTWARE_CATEGORIES.map((category) => {
      const items = filteredItems.value.filter((item) => item.categoryId === category.id)
      const selectedCountInCategory = items.filter((item) =>
        selectedIds.value.includes(item.id)
      ).length

      return {
        categoryId: category.id,
        label: category.label,
        items,
        selectedCount: selectedCountInCategory,
        allSelected: items.length > 0 && selectedCountInCategory === items.length
      }
    }).filter((group) => group.items.length > 0)
  )

  const unavailableSelectedCount = computed(
    () => selectedEntries.value.filter((entry) => !entry.resolution.ok).length
  )

  const elevationCount = computed(
    () =>
      selectedEntries.value.filter(
        (entry) => entry.resolution.ok && entry.resolution.requiresElevation
      ).length
  )

  const installPlanErrors = computed(() => {
    const request = selectedEntries.value.map((entry) => ({
      itemId: entry.item.id,
      settings: entry.settings
    }))
    const plan = buildInstallPlan(request, managerStore.preference)
    return plan.ok ? [] : plan.errors
  })

  const canInstall = computed(
    () =>
      selectedCount.value > 0 &&
      unavailableSelectedCount.value === 0 &&
      installPlanErrors.value.length === 0
  )

  function isSelected(id: string): boolean {
    return selectedIds.value.includes(id)
  }

  function toggle(id: string): void {
    if (isInstalled(id)) {
      return
    }

    selectedIds.value = isSelected(id)
      ? selectedIds.value.filter((selectedId) => selectedId !== id)
      : [...selectedIds.value, id]
  }

  function remove(id: string): void {
    selectedIds.value = selectedIds.value.filter((selectedId) => selectedId !== id)
  }

  function clearSelection(): void {
    selectedIds.value = []
  }

  function toggleCategory(categoryId: SoftwareCategoryId): void {
    const visibleItems = filteredItems.value.filter(
      (item) => item.categoryId === categoryId && !isInstalled(item.id)
    )
    const visibleIds = visibleItems.map((item) => item.id)
    const allVisibleSelected = visibleItems.every((item) => isSelected(item.id))

    selectedIds.value = allVisibleSelected
      ? selectedIds.value.filter((selectedId) => !visibleIds.includes(selectedId))
      : Array.from(new Set([...selectedIds.value, ...visibleIds]))
  }

  function setStatusFilter(filter: StatusFilter): void {
    statusFilter.value = filter
  }

  function clearFilters(): void {
    query.value = ''
    statusFilter.value = 'all'
  }

  function applyPreset(
    entries: readonly { itemId: string; settings: SoftwareSettings }[],
    selectInstalled: boolean
  ): number {
    const nextSettings = { ...settingsById.value }
    const nextSelected: string[] = []

    for (const entry of entries) {
      const item = SOFTWARE_CATALOG.find((candidate) => candidate.id === entry.itemId)
      if (item === undefined) {
        continue
      }

      nextSettings[item.id] = normalizeSoftwareSettings(entry.settings)

      if (selectInstalled || !isInstalled(item.id)) {
        nextSelected.push(item.id)
      }
    }

    settingsById.value = nextSettings
    selectedIds.value = nextSelected
    persistSettings()

    return nextSelected.length
  }

  function installRequest(): InstallRequestItem[] {
    return selectedEntries.value.map((entry) => ({
      itemId: entry.item.id,
      settings: entry.settings
    }))
  }

  return {
    query,
    statusFilter,
    selectedIds,
    settingsById,
    selectedItems,
    selectedEntries,
    selectedCount,
    installedCount,
    unmanagedCount,
    missingCount,
    filterCounts,
    filteredItems,
    groups,
    unavailableSelectedCount,
    elevationCount,
    canInstall,
    installPlanErrors,
    isSelected,
    isInstalled,
    getSettings,
    setSettings,
    resetSettings,
    resolutionFor,
    toggle,
    remove,
    clearSelection,
    toggleCategory,
    setStatusFilter,
    clearFilters,
    applyPreset,
    installRequest
  }
})
