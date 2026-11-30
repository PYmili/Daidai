// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { buildInstallPlan, type InstallRequestItem } from './install-plan'
import { DEFAULT_SOFTWARE_SETTINGS } from './software-settings'

function request(
  itemId: string,
  overrides: Partial<typeof DEFAULT_SOFTWARE_SETTINGS> = {}
): InstallRequestItem {
  return {
    itemId,
    settings: { ...DEFAULT_SOFTWARE_SETTINGS, ...overrides }
  }
}

describe('buildInstallPlan', () => {
  it('resolves user-level Scoop installs without elevation', () => {
    const result = buildInstallPlan([request('node-lts', { version: '24.11.0' })], 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.plan).toHaveLength(1)
      expect(result.plan[0]?.provider).toBe('scoop')
      expect(result.plan[0]?.packageRef).toEqual({ id: 'nodejs-lts' })
      expect(result.plan[0]?.version).toBe('24.11.0')
      expect(result.plan[0]?.scope).toBe('user')
      expect(result.plan[0]?.requiresElevation).toBe(false)
    }
  })

  it('marks Chocolatey and Scoop global installs as elevated', () => {
    const result = buildInstallPlan([request('docker-desktop')], 'auto')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.plan[0]?.provider).toBe('chocolatey')
      expect(result.plan[0]?.scope).toBe('global')
      expect(result.plan[0]?.requiresElevation).toBe(true)
    }

    const globalScoop = buildInstallPlan([request('git', { scope: 'global' })], 'scoop')
    expect(globalScoop.ok).toBe(true)
    if (globalScoop.ok) {
      expect(globalScoop.plan[0]?.scope).toBe('global')
      expect(globalScoop.plan[0]?.requiresElevation).toBe(true)
    }
  })

  it('honors a per-item provider override', () => {
    const result = buildInstallPlan([request('git', { provider: 'chocolatey' })], 'scoop')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.plan[0]?.provider).toBe('chocolatey')
    }
  })

  it('rejects unknown items, invalid versions, and unsupported providers together', () => {
    const result = buildInstallPlan(
      [
        request('missing'),
        request('git', { version: '2.50 && calc' }),
        request('docker-desktop', { provider: 'scoop' })
      ],
      'auto'
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.map((error) => error.code)).toEqual([
        'UNKNOWN_ITEM',
        'INVALID_VERSION',
        'PACKAGE_UNSUPPORTED'
      ])
    }
  })

  it('rejects Daidai-preference plans because the engine is not available', () => {
    const result = buildInstallPlan([request('git')], 'daidai')

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors[0]?.code).toBe('PACKAGE_UNSUPPORTED')
    }
  })
})
