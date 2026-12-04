import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { SOFTWARE_CATALOG } from '@shared/catalog'
import { DEFAULT_SOFTWARE_SETTINGS } from '@shared/software-settings'
import type { InstalledSoftware } from '@shared/environment-scan'
import { useEnvironmentStore } from './environment'
import { usePackageManagersStore } from './package-managers'

function seedInstalled(ids: readonly string[]): void {
  const manager = usePackageManagersStore()
  const installed: InstalledSoftware[] = ids.map((itemId) => ({
    itemId,
    provider: 'scoop',
    version: '1.0.0',
    source: 'package-manager',
    evidence: []
  }))
  manager.installed = installed
}

function seedEntries(entries: InstalledSoftware[]): void {
  usePackageManagersStore().installed = entries
}

describe('useEnvironmentStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('starts empty and derives counts from the real catalog and scan', () => {
    const store = useEnvironmentStore()

    expect(SOFTWARE_CATALOG.length).toBeGreaterThanOrEqual(40)
    expect(store.selectedCount).toBe(0)
    expect(store.installedCount).toBe(0)
    expect(store.missingCount).toBe(SOFTWARE_CATALOG.length)
    expect(store.filterCounts).toEqual({
      all: SOFTWARE_CATALOG.length,
      missing: SOFTWARE_CATALOG.length,
      installed: 0
    })

    seedInstalled(['git', 'node-lts'])

    expect(store.installedCount).toBe(2)
    expect(store.unmanagedCount).toBe(0)
    expect(store.missingCount).toBe(SOFTWARE_CATALOG.length - 2)
  })

  it('counts installed items without package manager records as unmanaged', () => {
    seedEntries([
      {
        itemId: 'git',
        provider: 'scoop',
        version: '2.50.1',
        source: 'package-manager',
        evidence: []
      },
      {
        itemId: 'vlc',
        provider: null,
        version: null,
        source: 'uninstall-registry',
        evidence: []
      },
      {
        itemId: 'vlc',
        provider: null,
        version: null,
        source: 'app-paths',
        evidence: []
      }
    ])
    const store = useEnvironmentStore()

    expect(store.installedCount).toBe(2)
    expect(store.unmanagedCount).toBe(1)
  })

  it('counts a manually marked item as installed and unmanaged', () => {
    seedEntries([
      {
        itemId: 'zig',
        provider: null,
        version: null,
        source: 'manual',
        evidence: []
      }
    ])
    const store = useEnvironmentStore()

    expect(store.isInstalled('zig')).toBe(true)
    expect(store.installedCount).toBe(1)
    expect(store.unmanagedCount).toBe(1)
    expect(store.filterCounts.installed).toBe(1)
  })

  it('treats an item with package manager and Windows evidence as managed', () => {
    seedEntries([
      {
        itemId: 'git',
        provider: 'scoop',
        version: '2.50.1',
        source: 'package-manager',
        evidence: []
      },
      {
        itemId: 'git',
        provider: null,
        version: '2.50.1',
        source: 'uninstall-registry',
        evidence: []
      }
    ])
    const store = useEnvironmentStore()

    expect(store.installedCount).toBe(1)
    expect(store.unmanagedCount).toBe(0)
  })

  it('toggles missing items and computes elevation', () => {
    const store = useEnvironmentStore()

    store.toggle('docker-desktop')
    expect(store.isSelected('docker-desktop')).toBe(true)
    expect(store.selectedEntries[0]?.resolution.ok).toBe(true)
    expect(store.elevationCount).toBe(1)

    store.toggle('docker-desktop')
    expect(store.isSelected('docker-desktop')).toBe(false)
    expect(store.elevationCount).toBe(0)
  })

  it('does not select installed items', () => {
    seedInstalled(['git'])
    const store = useEnvironmentStore()

    store.toggle('git')
    expect(store.isSelected('git')).toBe(false)
  })

  it('filters by installation status and search query', () => {
    seedInstalled(['git', 'node-lts'])
    const store = useEnvironmentStore()

    store.setStatusFilter('installed')
    expect(
      store.groups
        .flatMap((group) => group.items)
        .map((item) => item.id)
        .sort()
    ).toEqual(['git', 'node-lts'])

    store.setStatusFilter('all')
    store.query = 'node-lts'
    expect(store.groups.flatMap((group) => group.items).map((item) => item.id)).toEqual([
      'node-lts'
    ])

    store.query = 'python'
    expect(store.groups.flatMap((group) => group.items).length).toBeGreaterThan(1)
  })

  it('selects all visible missing items in a category and clears filters', () => {
    const store = useEnvironmentStore()

    store.query = 'node-lts'
    store.toggleCategory('runtime')
    expect(store.isSelected('node-lts')).toBe(true)
    expect(store.isSelected('node-current')).toBe(false)

    store.clearFilters()
    expect(store.query).toBe('')
    expect(store.statusFilter).toBe('all')
  })

  it('persists per-item settings and applies presets without selecting installed items', () => {
    seedInstalled(['git'])
    const store = useEnvironmentStore()

    store.setSettings('git', {
      provider: 'chocolatey',
      version: '2.50.1',
      scope: 'global'
    })
    expect(store.getSettings('git')).toEqual({
      provider: 'chocolatey',
      version: '2.50.1',
      scope: 'global'
    })
    expect(localStorage.getItem('daidai.software-settings')).toContain('2.50.1')

    const selected = store.applyPreset(
      [
        { itemId: 'git', settings: DEFAULT_SOFTWARE_SETTINGS },
        { itemId: 'python', settings: DEFAULT_SOFTWARE_SETTINGS }
      ],
      false
    )

    expect(selected).toBe(1)
    expect(store.isSelected('python')).toBe(true)
    expect(store.isSelected('git')).toBe(false)
  })

  it('blocks install plans when the forced provider has no package', () => {
    const manager = usePackageManagersStore()
    manager.setPreference('scoop')
    const store = useEnvironmentStore()

    store.toggle('docker-desktop')
    expect(store.unavailableSelectedCount).toBe(1)
    expect(store.canInstall).toBe(false)
    expect(store.installPlanErrors[0]?.code).toBe('PACKAGE_UNSUPPORTED')
  })
})
