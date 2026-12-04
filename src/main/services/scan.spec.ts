// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DetectionEvidence, InstalledSoftware } from '@shared/environment-scan'
import type {
  PackageManagersDetection,
  PackageProviderId,
  ProviderInstalledPackages,
  ProviderStatus
} from '@shared/package-managers'
import type { DetectedWindowsSoftware, WindowsInventoryResult } from './installed-apps'
import type { ExecutableMatch } from './package-managers/command'

const mocks = vi.hoisted(() => ({
  detectPackageManagers: vi.fn(),
  listInstalledPackages: vi.fn(),
  refreshProcessPath: vi.fn(),
  locateExecutable: vi.fn(),
  readWindowsInventory: vi.fn(),
  detectWindowsSoftware: vi.fn(),
  getSystemInfo: vi.fn(),
  ensureStoragePaths: vi.fn(),
  listManualInstalled: vi.fn()
}))

vi.mock('./package-managers', () => ({
  detectPackageManagers: mocks.detectPackageManagers,
  listInstalledPackages: mocks.listInstalledPackages
}))

vi.mock('./package-managers/command', () => ({
  refreshProcessPath: mocks.refreshProcessPath,
  locateExecutable: mocks.locateExecutable
}))

vi.mock('./installed-apps', () => ({
  readWindowsInventory: mocks.readWindowsInventory,
  detectWindowsSoftware: mocks.detectWindowsSoftware
}))

vi.mock('./system', () => ({
  getSystemInfo: mocks.getSystemInfo
}))

vi.mock('./package-managers/storage-paths', () => ({
  ensureStoragePaths: mocks.ensureStoragePaths
}))

vi.mock('./manual-installed', () => ({
  listManualInstalled: mocks.listManualInstalled
}))

import { mergeScanInstalled, scanEnvironment, type ProbeMatch } from './scan'

const CONTEXT = {
  daidaiVersion: '0.1.0',
  daidaiStorePath: 'C:\\Users\\test\\AppData\\Roaming\\Daidai\\packages',
  daidaiUserDataPath: 'C:\\Users\\test\\AppData\\Roaming\\Daidai'
}

const CHECKED_AT = '2026-11-30T00:00:00.000Z'

function providerStatus(id: PackageProviderId, installed: boolean): ProviderStatus {
  return {
    id,
    mode: id === 'daidai' ? 'builtin' : 'external',
    installed,
    version: installed ? '1.0.0' : null,
    executablePath: null,
    error: null,
    checkedAt: CHECKED_AT
  }
}

function detection(): PackageManagersDetection {
  return {
    checkedAt: CHECKED_AT,
    providers: [
      providerStatus('scoop', true),
      providerStatus('chocolatey', false),
      providerStatus('daidai', true)
    ]
  }
}

function emptyInventory(): WindowsInventoryResult {
  return {
    inventory: { uninstall: [], appPaths: [], startMenu: [], appx: [] },
    error: null
  }
}

function packageEvidence(provider: PackageProviderId | null): DetectionEvidence {
  return {
    source: 'package-manager',
    provider,
    name: 'git',
    version: '2.50.1',
    path: null,
    detail: null
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.DAIDAI_E2E_SKIP_EXECUTABLE_PROBE
  delete process.env.DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS

  mocks.refreshProcessPath.mockResolvedValue(undefined)
  mocks.ensureStoragePaths.mockResolvedValue(undefined)
  mocks.listManualInstalled.mockResolvedValue([])
  mocks.detectPackageManagers.mockResolvedValue(detection())
  mocks.listInstalledPackages.mockImplementation(
    async (provider: PackageProviderId): Promise<ProviderInstalledPackages> => ({
      provider,
      packages: provider === 'scoop' ? [{ provider: 'scoop', id: 'git', version: '2.50.1' }] : [],
      error: null
    })
  )
  mocks.readWindowsInventory.mockResolvedValue(emptyInventory())
  mocks.detectWindowsSoftware.mockReturnValue([])
  mocks.locateExecutable.mockResolvedValue(null)
  mocks.getSystemInfo.mockReturnValue({
    hostname: 'DEV-PC',
    osName: 'Windows 11 Pro',
    osVersion: '10.0.26300',
    arch: 'x64',
    platform: 'win32',
    daidaiVersion: '0.1.0',
    userDataPath: CONTEXT.daidaiUserDataPath
  })
})

afterEach(() => {
  delete process.env.DAIDAI_E2E_SKIP_EXECUTABLE_PROBE
  delete process.env.DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS
})

describe('mergeScanInstalled', () => {
  it('keeps the package manager entry and separate Windows evidence', () => {
    const windowsMatch: DetectedWindowsSoftware = {
      itemId: 'git',
      evidence: [
        {
          source: 'known-path',
          provider: null,
          name: 'git.exe',
          version: null,
          path: 'C:\\Program Files\\Git\\cmd\\git.exe',
          detail: null
        }
      ]
    }

    const installed: InstalledSoftware[] = mergeScanInstalled(
      [{ itemId: 'git', provider: 'scoop', packageId: 'git', version: '2.50.1' }],
      [windowsMatch],
      []
    )

    expect(installed).toHaveLength(2)
    expect(installed[0]).toMatchObject({ provider: 'scoop', source: 'package-manager' })
    expect(installed[0]?.evidence[0]).toEqual(packageEvidence('scoop'))
    expect(installed[1]).toMatchObject({ provider: null, source: 'known-path', version: null })
    expect(installed[1]?.evidence).toHaveLength(1)
  })

  it('derives the primary source and version from sorted Windows evidence', () => {
    const windowsMatch: DetectedWindowsSoftware = {
      itemId: 'vlc',
      evidence: [
        {
          source: 'known-path',
          provider: null,
          name: 'vlc.exe',
          version: null,
          path: 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe',
          detail: null
        },
        {
          source: 'uninstall-registry',
          provider: null,
          name: 'VLC media player',
          version: '3.0.21',
          path: 'C:\\Program Files\\VideoLAN\\VLC',
          detail: 'VideoLAN'
        }
      ]
    }

    const installed = mergeScanInstalled([], [windowsMatch], [])

    expect(installed).toHaveLength(1)
    expect(installed[0]).toMatchObject({
      provider: null,
      source: 'uninstall-registry',
      version: '3.0.21'
    })
    expect(installed[0]?.evidence[0]?.source).toBe('uninstall-registry')
  })

  it('prioritizes appx evidence over start menu evidence', () => {
    const windowsMatch: DetectedWindowsSoftware = {
      itemId: 'windows-terminal',
      evidence: [
        {
          source: 'start-menu',
          provider: null,
          name: 'Windows Terminal',
          version: null,
          path: 'C:\\Program Files\\WindowsApps\\wt.exe',
          detail: null
        },
        {
          source: 'appx',
          provider: null,
          name: 'Microsoft.WindowsTerminal',
          version: '1.21.2911.0',
          path: 'C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal',
          detail: 'Microsoft Corporation'
        }
      ]
    }

    const installed = mergeScanInstalled([], [windowsMatch], [])

    expect(installed).toHaveLength(1)
    expect(installed[0]).toMatchObject({
      provider: null,
      source: 'appx',
      version: '1.21.2911.0'
    })
    expect(installed[0]?.evidence[0]?.source).toBe('appx')
  })

  it('deduplicates evidence and caps it at six entries', () => {
    const evidence: DetectionEvidence[] = Array.from({ length: 8 }, (_, index) => ({
      source: 'start-menu',
      provider: null,
      name: `Code ${index}`,
      version: null,
      path: `C:\\Apps\\Code\\${index}\\Code.exe`,
      detail: null
    }))
    const duplicate = evidence[0]
    if (duplicate !== undefined) {
      evidence.push({ ...duplicate })
    }

    const installed = mergeScanInstalled([], [{ itemId: 'vscode', evidence }], [])

    expect(installed[0]?.evidence).toHaveLength(6)
  })

  it('adds probe evidence with the matched source', () => {
    const probes: ProbeMatch[] = [
      {
        itemId: 'python',
        probe: 'python',
        match: { path: 'C:\\Python\\python.exe', source: 'executable' }
      }
    ]

    const installed = mergeScanInstalled([], [], probes)

    expect(installed[0]).toMatchObject({ provider: null, source: 'executable', version: null })
    expect(installed[0]?.evidence[0]).toMatchObject({
      source: 'executable',
      name: 'python',
      path: 'C:\\Python\\python.exe'
    })
  })

  it('keeps at most one PATH probe for a shared executable', () => {
    const installed = mergeScanInstalled(
      [],
      [],
      [
        {
          itemId: 'node-lts',
          probe: 'node',
          match: { path: 'C:\\Program Files\\nodejs\\node.exe', source: 'executable' }
        },
        {
          itemId: 'node-current',
          probe: 'node',
          match: { path: 'C:\\Program Files\\nodejs\\node.exe', source: 'executable' }
        }
      ]
    )

    expect(installed).toHaveLength(1)
    expect(installed[0]?.itemId).toBe('node-lts')
  })

  it('skips Windows matches without evidence', () => {
    expect(mergeScanInstalled([], [{ itemId: 'git', evidence: [] }], [])).toEqual([])
  })

  it('adds a manual entry only when no other evidence exists', () => {
    const installed = mergeScanInstalled([], [], [], ['zig'])

    expect(installed).toHaveLength(1)
    expect(installed[0]).toMatchObject({
      itemId: 'zig',
      provider: null,
      version: null,
      source: 'manual'
    })
    expect(installed[0]?.evidence[0]).toMatchObject({ source: 'manual', name: 'Zig' })
  })

  it('does not duplicate items that already have system or package evidence', () => {
    const windowsMatch: DetectedWindowsSoftware = {
      itemId: 'git',
      evidence: [
        {
          source: 'known-path',
          provider: null,
          name: 'git.exe',
          version: null,
          path: 'C:\\Program Files\\Git\\cmd\\git.exe',
          detail: null
        }
      ]
    }

    const installed = mergeScanInstalled(
      [{ itemId: 'git', provider: 'scoop', packageId: 'git', version: '2.50.1' }],
      [windowsMatch],
      [],
      ['git']
    )

    expect(installed).toHaveLength(2)
    expect(installed.map((entry) => entry.source)).toEqual(['package-manager', 'known-path'])
    expect(installed.some((entry) => entry.source === 'manual')).toBe(false)
  })

  it('deduplicates manual ids and ignores unknown catalog ids', () => {
    const installed = mergeScanInstalled([], [], [], ['zig', 'zig', 'not-a-real-item'])

    expect(installed).toHaveLength(1)
    expect(installed[0]?.itemId).toBe('zig')
  })
})

describe('scanEnvironment', () => {
  it('records package manager hits with evidence', async () => {
    const result = await scanEnvironment(CONTEXT)
    const git = result.installed.find((entry) => entry.itemId === 'git')

    expect(git).toMatchObject({ provider: 'scoop', source: 'package-manager', version: '2.50.1' })
    expect(git?.evidence).toEqual([packageEvidence('scoop')])
    expect(result.scanWarnings).toEqual([])
    expect(result.system).toMatchObject({ hostname: 'DEV-PC' })
  })

  it('surfaces Windows inventory errors as scan warnings', async () => {
    mocks.readWindowsInventory.mockResolvedValueOnce({
      inventory: { uninstall: [], appPaths: [], startMenu: [], appx: [] },
      error: 'Windows 系统软件清单读取失败'
    })

    const result = await scanEnvironment(CONTEXT)

    expect(result.scanWarnings).toEqual(['Windows 系统软件清单读取失败'])
    expect(result.providerErrors).toEqual([])
  })

  it('reports provider errors only for installed providers', async () => {
    mocks.listInstalledPackages.mockImplementation(
      async (provider: PackageProviderId): Promise<ProviderInstalledPackages> => ({
        provider,
        packages: [],
        error: provider === 'scoop' ? 'scoop 失败' : null
      })
    )

    const result = await scanEnvironment(CONTEXT)

    expect(result.providerErrors).toEqual([{ provider: 'scoop', error: 'scoop 失败' }])
  })

  it('skips executable probes for items already detected', async () => {
    mocks.detectWindowsSoftware.mockReturnValueOnce([
      {
        itemId: 'vlc',
        evidence: [
          {
            source: 'uninstall-registry',
            provider: null,
            name: 'VLC media player',
            version: '3.0.21',
            path: 'C:\\Program Files\\VideoLAN\\VLC',
            detail: 'VideoLAN'
          }
        ]
      }
    ])

    await scanEnvironment(CONTEXT)

    const probed = mocks.locateExecutable.mock.calls.map((call) => call[0] as string)

    expect(probed).not.toContain('git')
    expect(probed).not.toContain('vlc')
    expect(probed).toContain('python')
  })

  it('merges Appx evidence from the Windows inventory', async () => {
    mocks.detectWindowsSoftware.mockReturnValueOnce([
      {
        itemId: 'windows-terminal',
        evidence: [
          {
            source: 'appx',
            provider: null,
            name: 'Microsoft.WindowsTerminal',
            version: '1.21.2911.0',
            path: 'C:\\Program Files\\WindowsApps\\Microsoft.WindowsTerminal',
            detail: 'Microsoft Corporation'
          }
        ]
      }
    ])

    const result = await scanEnvironment(CONTEXT)
    const terminal = result.installed.find((entry) => entry.itemId === 'windows-terminal')

    expect(terminal).toMatchObject({ provider: null, source: 'appx', version: '1.21.2911.0' })
    expect(terminal?.evidence[0]).toMatchObject({ source: 'appx', version: '1.21.2911.0' })
  })

  it('adds probe matches as installed entries', async () => {
    mocks.listInstalledPackages.mockImplementation(
      async (provider: PackageProviderId): Promise<ProviderInstalledPackages> => ({
        provider,
        packages: [],
        error: null
      })
    )
    mocks.locateExecutable.mockImplementation(
      async (name: string): Promise<ExecutableMatch | null> =>
        name === 'python' ? { path: 'C:\\Python\\python.exe', source: 'executable' } : null
    )

    const result = await scanEnvironment(CONTEXT)
    const python = result.installed.find((entry) => entry.itemId === 'python')

    expect(python).toMatchObject({ provider: null, source: 'executable', version: null })
  })

  it('honors DAIDAI_E2E_SKIP_EXECUTABLE_PROBE', async () => {
    process.env.DAIDAI_E2E_SKIP_EXECUTABLE_PROBE = '1'

    const result = await scanEnvironment(CONTEXT)

    expect(mocks.locateExecutable).not.toHaveBeenCalled()
    expect(result.installed.some((entry) => entry.source === 'executable')).toBe(false)
  })

  it('honors DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS', async () => {
    process.env.DAIDAI_E2E_SKIP_PACKAGE_MANAGER_LISTS = '1'

    const result = await scanEnvironment(CONTEXT)

    expect(mocks.listInstalledPackages).not.toHaveBeenCalled()
    expect(result.installed).toEqual([])
  })

  it('skips probes claimed by a detected shared-probe item', async () => {
    mocks.listInstalledPackages.mockImplementation(
      async (provider: PackageProviderId): Promise<ProviderInstalledPackages> => ({
        provider,
        packages:
          provider === 'scoop' ? [{ provider: 'scoop', id: 'nodejs', version: '25.0.0' }] : [],
        error: null
      })
    )

    await scanEnvironment(CONTEXT)

    const probed = mocks.locateExecutable.mock.calls.map((call) => call[0] as string)

    expect(probed).not.toContain('node')
    expect(probed).toContain('python')
  })

  it('returns manual ids and skips their executable probes', async () => {
    mocks.listManualInstalled.mockResolvedValueOnce(['zig'])

    const result = await scanEnvironment(CONTEXT)
    const probed = mocks.locateExecutable.mock.calls.map((call) => call[0] as string)

    expect(result.manualItemIds).toEqual(['zig'])
    expect(result.installed.find((entry) => entry.itemId === 'zig')).toMatchObject({
      provider: null,
      source: 'manual'
    })
    expect(probed).not.toContain('zig')
    expect(probed).toContain('python')
  })

  it('keeps a manual shared-probe item from lighting its sibling', async () => {
    mocks.listManualInstalled.mockResolvedValueOnce(['node-lts'])

    await scanEnvironment(CONTEXT)

    const probed = mocks.locateExecutable.mock.calls.map((call) => call[0] as string)

    expect(probed).not.toContain('node')
  })
})
