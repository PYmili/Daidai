import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { PREFERENCE_STORAGE_KEY, usePackageManagersStore } from './package-managers'

function clearWindowApi(): void {
  Object.defineProperty(window, 'api', {
    value: undefined,
    configurable: true
  })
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

    store.setPreference('daidai')
    expect(store.preference).toBe('daidai')
    expect(localStorage.getItem(PREFERENCE_STORAGE_KEY)).toBe('daidai')
  })

  it('degrades to browser preview when window.api is unavailable', async () => {
    const store = usePackageManagersStore()

    await store.refresh()

    expect(store.detectionAvailable).toBe(false)
    expect(store.statuses).toEqual([])
    expect(store.loading).toBe(false)
  })

  it('stores provider statuses returned by the IPC contract', async () => {
    const detect = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        checkedAt: '2026-11-29T00:00:00.000Z',
        providers: [
          {
            id: 'scoop',
            mode: 'external',
            installed: true,
            version: '0.5.3',
            executablePath: 'C:\\Users\\test\\scoop\\shims\\scoop.cmd',
            error: null,
            checkedAt: '2026-11-29T00:00:00.000Z'
          }
        ]
      }
    })

    Object.defineProperty(window, 'api', {
      value: { packageManagers: { detect, listInstalled: vi.fn() } },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refresh()

    expect(store.detectionAvailable).toBe(true)
    expect(store.statusById.scoop?.installed).toBe(true)
    expect(store.statusById.scoop?.version).toBe('0.5.3')
    expect(detect).toHaveBeenCalledOnce()
  })

  it('surfaces IPC errors without leaving the store loading', async () => {
    const detect = vi.fn().mockResolvedValue({
      ok: false,
      error: { code: 'DETECTION_FAILED', message: '检测失败' }
    })

    Object.defineProperty(window, 'api', {
      value: { packageManagers: { detect, listInstalled: vi.fn() } },
      configurable: true
    })

    const store = usePackageManagersStore()
    await store.refresh()

    expect(store.error).toBe('检测失败')
    expect(store.loading).toBe(false)
  })
})
