import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEnvironmentStore } from './environment'

describe('useEnvironmentStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts with four selected items and derived totals', () => {
    const store = useEnvironmentStore()

    expect(store.selectedCount).toBe(4)
    expect(store.totalDownloadMb).toBe(370)
    expect(store.totalInstallMb).toBe(1264)
    expect(store.installedCount).toBe(4)
    expect(store.missingCount).toBe(10)
    expect(store.filterCounts).toEqual({ all: 14, missing: 10, installed: 4 })
  })

  it('toggles a single item and keeps totals in sync', () => {
    const store = useEnvironmentStore()

    store.toggle('docker')
    expect(store.isSelected('docker')).toBe(true)
    expect(store.totalDownloadMb).toBe(990)

    store.toggle('docker')
    expect(store.isSelected('docker')).toBe(false)
    expect(store.totalDownloadMb).toBe(370)
  })

  it('filters by installation status and search query', () => {
    const store = useEnvironmentStore()

    store.setStatusFilter('installed')
    expect(
      store.groups
        .flatMap((group) => group.items)
        .map((item) => item.id)
        .sort()
    ).toEqual(['git', 'node', 'vscode', 'windows-terminal'])

    store.setStatusFilter('all')
    store.query = 'python'
    expect(
      store.groups
        .flatMap((group) => group.items)
        .map((item) => item.id)
        .sort()
    ).toEqual(['python', 'uv'])
  })

  it('selects all visible items in a category and clears filters', () => {
    const store = useEnvironmentStore()

    store.query = '.net'
    store.toggleCategory('runtime')
    expect(store.isSelected('dotnet')).toBe(true)

    store.clearFilters()
    expect(store.query).toBe('')
    expect(store.statusFilter).toBe('all')
  })
})
