import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  INITIAL_SELECTED_IDS,
  SOFTWARE_CATALOG,
  SOFTWARE_CATEGORIES,
  type SoftwareCategoryId,
  type SoftwareItem
} from '@/data/catalog'

export type StatusFilter = 'all' | 'missing' | 'installed'

export interface SoftwareGroup {
  readonly categoryId: SoftwareCategoryId
  readonly label: string
  readonly items: readonly SoftwareItem[]
  readonly selectedCount: number
  readonly allSelected: boolean
}

export const useEnvironmentStore = defineStore('environment', () => {
  const query = ref('')
  const statusFilter = ref<StatusFilter>('all')
  const selectedIds = ref<string[]>([...INITIAL_SELECTED_IDS])

  const normalizedQuery = computed(() => query.value.trim().toLocaleLowerCase('zh-CN'))

  const selectedItems = computed(() =>
    SOFTWARE_CATALOG.filter((item) => selectedIds.value.includes(item.id))
  )

  const selectedCount = computed(() => selectedItems.value.length)

  const totalDownloadMb = computed(() =>
    selectedItems.value.reduce((total, item) => total + item.downloadMb, 0)
  )

  const totalInstallMb = computed(() =>
    selectedItems.value.reduce((total, item) => total + item.installMb, 0)
  )

  const installedCount = computed(() => SOFTWARE_CATALOG.filter((item) => item.installed).length)

  const missingCount = computed(() => SOFTWARE_CATALOG.length - installedCount.value)

  const filterCounts = computed<Record<StatusFilter, number>>(() => ({
    all: SOFTWARE_CATALOG.length,
    missing: missingCount.value,
    installed: installedCount.value
  }))

  const filteredItems = computed(() =>
    SOFTWARE_CATALOG.filter((item) => {
      const matchesStatus =
        statusFilter.value === 'all' ||
        (statusFilter.value === 'installed' ? item.installed : !item.installed)
      const haystack = `${item.name} ${item.description} ${item.version}`.toLocaleLowerCase('zh-CN')

      return (
        matchesStatus && (normalizedQuery.value === '' || haystack.includes(normalizedQuery.value))
      )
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

  function isSelected(id: string): boolean {
    return selectedIds.value.includes(id)
  }

  function toggle(id: string): void {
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
    const visibleItems = filteredItems.value.filter((item) => item.categoryId === categoryId)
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

  return {
    query,
    statusFilter,
    selectedIds,
    selectedItems,
    selectedCount,
    totalDownloadMb,
    totalInstallMb,
    installedCount,
    missingCount,
    filterCounts,
    groups,
    isSelected,
    toggle,
    remove,
    clearSelection,
    toggleCategory,
    setStatusFilter,
    clearFilters
  }
})
