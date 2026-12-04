// @vitest-environment node

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { _resetStoragePathStateForTests } from './package-managers/storage-paths'
import {
  detectScoopInstalledScope,
  parseBootstrapRequest,
  parseCancelRequest,
  parseInstallJobRequest,
  parsePackageActionRequest
} from './install-job'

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
    expect(parsePackageActionRequest({ jobId, itemId: 'git', provider: 'daidai' }).ok).toBe(false)
    expect(parsePackageActionRequest({ jobId, itemId: '', provider: 'scoop' }).ok).toBe(false)
  })

  it('validates bootstrap and cancel requests', () => {
    expect(parseBootstrapRequest({ jobId, provider: 'scoop' }).ok).toBe(true)
    expect(parseBootstrapRequest({ jobId, provider: 'daidai' }).ok).toBe(false)
    expect(parseCancelRequest({ jobId })).toEqual({ jobId })
    expect(parseCancelRequest({ jobId: 'x' })).toBeNull()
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
