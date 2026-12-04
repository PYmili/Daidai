// @vitest-environment node

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DaidaiInstalledRecord } from '@shared/daidai-installed'
import type { DaidaiManifest } from '@shared/daidai-manifest'
import type { InstallProgressEvent } from '@shared/install-job'
import { buildInstallPlan, type InstallPlanItem } from '@shared/install-plan'
import { getInstalledRecord, installDaidaiPackage } from './daidai/engine'
import { findManifest } from './daidai/manifest-store'
import { _resetStoragePathStateForTests } from './package-managers/storage-paths'
import type { PackageManagerDetectionContext } from './package-managers'
import {
  detectScoopInstalledScope,
  parseBootstrapRequest,
  parseCancelRequest,
  parseInstallJobRequest,
  parsePackageActionRequest,
  runDaidaiInstall
} from './install-job'

vi.mock('./daidai/manifest-store', () => ({
  ensureDaidaiManifestStore: vi.fn(async () => undefined),
  findManifest: vi.fn()
}))

vi.mock('./daidai/engine', () => ({
  installDaidaiPackage: vi.fn(),
  uninstallDaidaiPackage: vi.fn(),
  upgradeDaidaiPackage: vi.fn(),
  getInstalledRecord: vi.fn()
}))

const UV_MANIFEST: DaidaiManifest = {
  schemaVersion: 1,
  id: 'uv',
  name: 'uv',
  version: '0.13.13',
  strategy: 'portable',
  scope: 'user',
  arch: 'x64',
  url: 'https://example.com/uv.zip',
  sha256: 'a'.repeat(64),
  sizeBytes: 1024,
  stripComponents: 0,
  executables: ['uv.exe']
}

const DAIDAI_CONTEXT: PackageManagerDetectionContext = {
  daidaiVersion: '0.1.0',
  daidaiStorePath: 'C:\\data\\packages',
  daidaiUserDataPath: 'C:\\data'
}

const INSTALLED_UV: DaidaiInstalledRecord = {
  id: 'uv',
  version: '0.13.13',
  name: 'uv',
  strategy: 'portable',
  scope: 'user',
  installPath: 'C:\\data\\packages\\uv\\0.13.13',
  installedAt: '2026-12-05T00:00:00.000Z',
  sha256: 'a'.repeat(64),
  history: []
}

function daidaiPlan(version = ''): InstallPlanItem {
  const result = buildInstallPlan(
    [{ itemId: 'uv', settings: { provider: 'daidai', version, scope: 'user' } }],
    'auto'
  )

  if (!result.ok) {
    throw new Error(result.errors.map((error) => error.message).join('\n'))
  }

  const plan = result.plan[0]
  if (plan === undefined) {
    throw new Error('missing daidai plan item')
  }

  return plan
}

function collectProgress(events: InstallProgressEvent[]) {
  return (event: InstallProgressEvent): void => {
    events.push(event)
  }
}

describe('install job request parsing', () => {
  const jobId = 'job-12345678'

  it('accepts a valid install request and normalizes settings', () => {
    const result = parseInstallJobRequest({
      jobId,
      preference: 'auto',
      items: [
        {
          itemId: 'git',
          settings: { provider: 'scoop', version: ' 2.50.1 ', scope: 'user' }
        }
      ]
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.request.items[0]?.settings).toEqual({
        provider: 'scoop',
        version: '2.50.1',
        scope: 'user'
      })
    }
  })

  it('rejects invalid job ids, preferences, items, and oversized queues', () => {
    expect(parseInstallJobRequest({ jobId: 'x', preference: 'auto', items: [] }).ok).toBe(false)
    expect(parseInstallJobRequest({ jobId, preference: 'winget', items: [{}] }).ok).toBe(false)
    expect(parseInstallJobRequest({ jobId, preference: 'auto', items: [] }).ok).toBe(false)
    expect(
      parseInstallJobRequest({
        jobId,
        preference: 'auto',
        items: Array.from({ length: 101 }, () => ({ itemId: 'git', settings: {} }))
      }).ok
    ).toBe(false)
  })

  it('validates package action requests', () => {
    expect(parsePackageActionRequest({ jobId, itemId: 'git', provider: 'scoop' }).ok).toBe(true)
    expect(parsePackageActionRequest({ jobId, itemId: 'uv', provider: 'daidai' }).ok).toBe(true)
    expect(parsePackageActionRequest({ jobId, itemId: '', provider: 'scoop' }).ok).toBe(false)
    expect(parsePackageActionRequest({ jobId, itemId: 'uv', provider: 'winget' }).ok).toBe(false)
  })

  it('validates bootstrap and cancel requests', () => {
    expect(parseBootstrapRequest({ jobId, provider: 'scoop' }).ok).toBe(true)
    expect(parseBootstrapRequest({ jobId, provider: 'daidai' }).ok).toBe(false)
    expect(parseCancelRequest({ jobId })).toEqual({ jobId })
    expect(parseCancelRequest({ jobId: 'x' })).toBeNull()
  })
})

describe('Daidai install execution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fails before download when the manifest is missing', async () => {
    vi.mocked(findManifest).mockReturnValue(null)

    await expect(
      runDaidaiInstall(daidaiPlan(), DAIDAI_CONTEXT, collectProgress([]), 'job-12345678', 1, 1)
    ).rejects.toThrow('没有可用的 Daidai 清单')

    expect(installDaidaiPackage).not.toHaveBeenCalled()
  })

  it('rejects a version lock that disagrees with the manifest', async () => {
    vi.mocked(findManifest).mockReturnValue(UV_MANIFEST)

    await expect(
      runDaidaiInstall(
        { ...daidaiPlan(), version: '9.9.9' },
        DAIDAI_CONTEXT,
        collectProgress([]),
        'job-12345678',
        1,
        1
      )
    ).rejects.toThrow('不一致')

    expect(installDaidaiPackage).not.toHaveBeenCalled()
  })

  it('installs through the engine and maps progress phases with percentages', async () => {
    vi.mocked(findManifest).mockReturnValue(UV_MANIFEST)
    vi.mocked(installDaidaiPackage).mockImplementation(async (options) => {
      options.onProgress?.({ phase: 'preparing', message: '准备下载 uv 0.13.13', percent: 0 })
      options.onProgress?.({ phase: 'downloading', message: '下载 uv：50%', percent: 50 })
      options.onProgress?.({ phase: 'extracting', message: '解压便携包', percent: null })
      options.onProgress?.({ phase: 'done', message: 'uv 安装完成', percent: 100 })
      return { ok: true, record: INSTALLED_UV }
    })
    vi.mocked(getInstalledRecord).mockResolvedValue(INSTALLED_UV)

    const events: InstallProgressEvent[] = []
    const outcome = await runDaidaiInstall(
      daidaiPlan(),
      DAIDAI_CONTEXT,
      collectProgress(events),
      'job-12345678',
      1,
      1
    )

    expect(outcome.status).toBe('done')
    expect(outcome.version).toBe('0.13.13')
    expect(installDaidaiPackage).toHaveBeenCalledWith({
      manifest: UV_MANIFEST,
      storePath: DAIDAI_CONTEXT.daidaiStorePath,
      onProgress: expect.any(Function)
    })
    expect(getInstalledRecord).toHaveBeenCalledWith(DAIDAI_CONTEXT.daidaiStorePath, 'uv')

    expect(events.some((event) => event.phase === 'preparing')).toBe(true)
    expect(events.some((event) => event.phase === 'running' && event.message.includes('50%'))).toBe(
      true
    )
    expect(events.some((event) => event.phase === 'verifying')).toBe(true)
    expect(events[events.length - 1]?.phase).toBe('verifying')
  })

  it('returns failed when the engine reports a non-cancelled failure', async () => {
    vi.mocked(findManifest).mockReturnValue(UV_MANIFEST)
    vi.mocked(installDaidaiPackage).mockResolvedValue({
      ok: false,
      cancelled: false,
      message: 'SHA-256 校验失败'
    })

    const outcome = await runDaidaiInstall(
      daidaiPlan(),
      DAIDAI_CONTEXT,
      collectProgress([]),
      'job-12345678',
      1,
      1
    )

    expect(outcome.status).toBe('failed')
    expect(outcome.message).toContain('SHA-256')
    expect(getInstalledRecord).not.toHaveBeenCalled()
  })

  it('converts engine cancellation into a cancelled job error', async () => {
    vi.mocked(findManifest).mockReturnValue(UV_MANIFEST)
    vi.mocked(installDaidaiPackage).mockResolvedValue({
      ok: false,
      cancelled: true,
      message: 'UAC 授权已取消。'
    })

    await expect(
      runDaidaiInstall(daidaiPlan(), DAIDAI_CONTEXT, collectProgress([]), 'job-12345678', 1, 1)
    ).rejects.toMatchObject({ name: 'JobCancelledError' })
  })
})

describe('Scoop installed scope detection', () => {
  let root = ''

  beforeEach(() => {
    _resetStoragePathStateForTests()
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('detects global apps from SCOOP_GLOBAL and defaults to user', async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-scoop-'))
    vi.stubEnv('SCOOP_GLOBAL', root)

    expect(detectScoopInstalledScope({ id: 'git' })).toBe('user')

    await mkdir(join(root, 'apps', 'git'), { recursive: true })
    expect(detectScoopInstalledScope({ id: 'git' })).toBe('global')
  })
})
