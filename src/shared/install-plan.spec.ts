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

  it('plans Daidai portable installs from the ref scope without elevation', () => {
    const result = buildInstallPlan([request('uv', { provider: 'daidai' })], 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.plan[0]?.provider).toBe('daidai')
      expect(result.plan[0]?.packageRef).toEqual({
        id: 'uv',
        strategy: 'portable',
        scope: 'user'
      })
      expect(result.plan[0]?.scope).toBe('user')
      expect(result.plan[0]?.requiresElevation).toBe(false)
    }
  })

  it('plans Daidai machine installers as global with elevation', () => {
    const result = buildInstallPlan([request('7zip', { provider: 'daidai' })], 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.plan[0]?.provider).toBe('daidai')
      expect(result.plan[0]?.scope).toBe('global')
      expect(result.plan[0]?.requiresElevation).toBe(true)
    }
  })

  it('never selects Daidai in auto mode', () => {
    const result = buildInstallPlan([request('uv')], 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.plan[0]?.provider).toBe('scoop')
    }
  })

  it('rejects Daidai for unsupported items and ignores version pins', () => {
    const unsupported = buildInstallPlan([request('git', { provider: 'daidai' })], 'auto')
    expect(unsupported.ok).toBe(false)
    if (!unsupported.ok) {
      expect(unsupported.errors.map((error) => error.code)).toEqual(['PACKAGE_UNSUPPORTED'])
    }

    const pinned = buildInstallPlan(
      [request('uv', { provider: 'daidai', version: '1.2 && calc' })],
      'auto'
    )
    expect(pinned.ok).toBe(true)
    if (pinned.ok) {
      expect(pinned.plan[0]?.version).toBeNull()
    }
  })
})
