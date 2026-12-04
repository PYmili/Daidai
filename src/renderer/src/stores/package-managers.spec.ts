import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { SOFTWARE_CATALOG } from '@shared/catalog'
import type { EnvironmentScan } from '@shared/environment-scan'
import { resolveSoftware } from '@shared/software-settings'
import { PREFERENCE_STORAGE_KEY, usePackageManagersStore } from './package-managers'

function clearWindowApi(): void {
  Object.defineProperty(window, 'api', {
    value: undefined,
    configurable: true
  })
}

function scan(overrides: Partial<EnvironmentScan> = {}): EnvironmentScan {
  return {
    system: {
      hostname: 'DEV-PC',
      osName: 'Windows 11 Pro',
      osVersion: '10.0.26300',
      arch: 'x64',
      platform: 'win32',
      daidaiVersion: '0.1.0',
      userDataPath: 'C:\\Users\\test\\AppData\\Roaming\\Daidai'
    },
    providers: [
      {
        id: 'scoop',
        mode: 'external',
        installed: true,
        version: '0.5.3',
        executablePath: 'C:\\Users\\test\\scoop\\shims\\scoop.cmd',
        error: null,
        checkedAt: '2026-11-30T00:00:00.000Z'
      }
    ],
    installed: [
      {
        itemId: 'git',
        provider: 'scoop',
        version: '2.50.1',
        source: 'package-manager',
        evidence: []
      }
    ],
    manualItemIds: [],
    providerErrors: [],
    scanWarnings: [],
    checkedAt: '2026-11-30T00:00:00.000Z',
    ...overrides
  }
}

describe('usePackageManagersStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    clearWindowApi()
  })

  afterEach(() => {
    clearWindowApi()
    vi.restoreAllMocks()
  })

  it('defaults to auto and persists an explicit preference', () => {
    const store = usePackageManagersStore()

    expect(store.preference).toBe('auto')

    store.setPreference('chocolatey')
    expect(store.preference).toBe('chocolatey')
    expect(localStorage.getItem(PREFERENCE_STORAGE_KEY)).toBe('chocolatey')

    store.setPreference('scoop')
    expect(localStorage.getItem(PREFERENCE_STORAGE_KEY)).toBe('scoop')
  })

  it('degrades to browser preview when window.api is unavailable', async () => {
    const store = usePackageManagersStore()

    await store.refresh()

    expect(store.detectionAvailable).toBe(false)
    expect(store.providers).toEqual([])
    expect(store.loading).toBe(false)
  })

  it('clears Daidai manifests in browser preview', async () => {
    const store = usePackageManagersStore()

    await store.refreshDaidaiManifests()

    expect(store.manifests).toEqual([])
    expect(store.manifestWarnings).toEqual([])
    expect(store.manifestsLoading).toBe(false)
    expect(store.manifestsAvailable).toBe(false)
  })

  it('marks Daidai unavailable when its manifest is missing', async () => {
    Object.defineProperty(window, 'api', {
      value: {
        daidai: {
          listManifests: vi.fn().mockResolvedValue({
            ok: true,
            data: { manifests: [], warnings: [] }
          })
        }
      },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refreshDaidaiManifests()

    const item = SOFTWARE_CATALOG.find((candidate) => candidate.id === 'uv')
    if (item === undefined) throw new Error('missing uv')

    const resolution = resolveSoftware(
      item,
      { provider: 'daidai', version: '', scope: 'user' },
      'auto'
    )
    if (!resolution.ok) throw new Error('Daidai resolution should exist')

    const gated = store.applyDaidaiManifestAvailability(item, resolution)

    expect(gated.ok).toBe(false)
    if (!gated.ok) {
      expect(gated.message).toContain('没有可用的 Daidai 内置清单')
    }
  })

  it('loads Daidai manifest summaries and warnings', async () => {
    const listMock = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        manifests: [
          {
            id: '7zip',
            name: '7-Zip',
            version: '26.06',
            strategy: 'installer',
            scope: 'machine',
            sizeBytes: 1659704
          }
        ],
        warnings: ['broken.json：不是合法 JSON，已跳过。']
      }
    })

    Object.defineProperty(window, 'api', {
      value: { daidai: { listManifests: listMock } },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refreshDaidaiManifests()

    expect(listMock).toHaveBeenCalledOnce()
    expect(store.manifests).toHaveLength(1)
    expect(store.manifestsById['7zip']?.version).toBe('26.06')
    expect(store.manifestWarnings).toEqual(['broken.json：不是合法 JSON，已跳过。'])
    expect(store.manifestsLoading).toBe(false)
  })

  it('surfaces Daidai manifest IPC errors as warnings', async () => {
    const listMock = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'DAIDAI_MANIFESTS_FAILED', message: '清单目录不可读' }
    })

    Object.defineProperty(window, 'api', {
      value: { daidai: { listManifests: listMock } },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refreshDaidaiManifests()

    expect(store.manifests).toEqual([])
    expect(store.manifestWarnings).toEqual(['清单目录不可读'])
  })

  it('stores a real environment scan and indexes installed software', async () => {
    const scanMock = vi.fn().mockResolvedValue({
      ok: true,
      data: scan({ scanWarnings: ['App Paths 读取失败'] })
    })

    Object.defineProperty(window, 'api', {
      value: { environment: { scan: scanMock } },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refresh()

    expect(store.detectionAvailable).toBe(true)
    expect(store.system?.hostname).toBe('DEV-PC')
    expect(store.statusById.scoop?.installed).toBe(true)
    expect(store.isInstalled('git')).toBe(true)
    expect(store.installedFor('git')[0]?.version).toBe('2.50.1')
    expect(store.installedItemCount).toBe(1)
    expect(store.scanWarnings).toEqual(['App Paths 读取失败'])
    expect(scanMock).toHaveBeenCalledOnce()
  })

  it('tracks manual item ids and refreshes after marking', async () => {
    const setMock = vi.fn().mockResolvedValue({ ok: true, data: ['zig'] })
    const scanMock = vi.fn().mockResolvedValue({
      ok: true,
      data: scan({
        manualItemIds: ['zig'],
        installed: [
          {
            itemId: 'zig',
            provider: null,
            version: null,
            source: 'manual',
            evidence: [
              {
                source: 'manual',
                provider: null,
                name: 'Zig',
                version: null,
                path: null,
                detail: null
              }
            ]
          }
        ]
      })
    })

    Object.defineProperty(window, 'api', {
      value: { manual: { set: setMock, get: vi.fn() }, environment: { scan: scanMock } },
      configurable: true
    })

    const store = usePackageManagersStore()
    const error = await store.setManualInstalled('zig', true)

    expect(error).toBeNull()
    expect(setMock).toHaveBeenCalledWith('zig', true)
    expect(store.manualItemIds).toEqual(['zig'])
    expect(store.isManuallyMarked('zig')).toBe(true)
    expect(store.isInstalled('zig')).toBe(true)
    expect(scanMock).toHaveBeenCalledOnce()
  })

  it('returns the manual API error without changing state', async () => {
    const setMock = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'MANUAL_SET_FAILED', message: '保存失败' }
    })

    Object.defineProperty(window, 'api', {
      value: { manual: { set: setMock, get: vi.fn() } },
      configurable: true
    })

    const store = usePackageManagersStore()
    const error = await store.setManualInstalled('zig', true)

    expect(error).toBe('保存失败')
    expect(store.isManuallyMarked('zig')).toBe(false)
  })

  it('surfaces IPC errors without leaving the store loading', async () => {
    const scanMock = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'SCAN_FAILED', message: '检测失败' }
    })

    Object.defineProperty(window, 'api', {
      value: { environment: { scan: scanMock } },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refresh()

    expect(store.error).toBe('检测失败')
    expect(store.scanWarnings).toEqual([])
    expect(store.loading).toBe(false)
  })
})
