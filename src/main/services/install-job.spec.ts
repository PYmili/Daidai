// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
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
    expect(
      parsePackageActionRequest({ jobId, itemId: 'git', provider: 'scoop', scope: 'user' }).ok
    ).toBe(true)
    expect(
      parsePackageActionRequest({ jobId, itemId: 'git', provider: 'daidai', scope: 'user' }).ok
    ).toBe(false)
    expect(
      parsePackageActionRequest({ jobId, itemId: 'git', provider: 'scoop', scope: 'machine' }).ok
    ).toBe(false)
  })

  it('validates bootstrap and cancel requests', () => {
    expect(parseBootstrapRequest({ jobId, provider: 'scoop' }).ok).toBe(true)
    expect(parseBootstrapRequest({ jobId, provider: 'daidai' }).ok).toBe(false)
    expect(parseCancelRequest({ jobId })).toEqual({ jobId })
    expect(parseCancelRequest({ jobId: 'x' })).toBeNull()
  })
})
