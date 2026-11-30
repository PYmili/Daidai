// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { findSoftwareItem } from './catalog'
import {
  DEFAULT_SOFTWARE_SETTINGS,
  effectiveScope,
  installPathPreview,
  normalizeSoftwareSettings,
  resolveSoftware,
  validateVersion
} from './software-settings'

describe('software settings', () => {
  it('validates version pins', () => {
    expect(validateVersion('')).toEqual({ ok: true, value: null, message: null })
    expect(validateVersion(' 24.11.0 ')).toEqual({
      ok: true,
      value: '24.11.0',
      message: null
    })
    expect(validateVersion('1.2.3-beta.1+build').ok).toBe(true)
    expect(validateVersion('1.2 && calc').ok).toBe(false)
    expect(validateVersion('1.2;whoami').ok).toBe(false)
  })

  it('normalizes untrusted settings', () => {
    expect(normalizeSoftwareSettings(null)).toEqual(DEFAULT_SOFTWARE_SETTINGS)
    expect(
      normalizeSoftwareSettings({ provider: 'scoop', version: ' 3.13.5 ', scope: 'global' })
    ).toEqual({ provider: 'scoop', version: '3.13.5', scope: 'global' })
    expect(normalizeSoftwareSettings({ provider: 'daidai', version: 3, scope: 'machine' })).toEqual(
      DEFAULT_SOFTWARE_SETTINGS
    )
  })

  it('resolves a per-item provider override', () => {
    const node = findSoftwareItem('node-lts')
    if (node === undefined) throw new Error('missing node-lts')

    const resolution = resolveSoftware(
      node,
      { provider: 'chocolatey', version: '', scope: 'user' },
      'scoop'
    )

    expect(resolution.ok).toBe(true)
    if (resolution.ok) {
      expect(resolution.provider).toBe('chocolatey')
      expect(resolution.requiresElevation).toBe(true)
      expect(resolution.reason).toBe('override')
    }
  })

  it('marks Scoop global installs for elevation in UI resolution', () => {
    const node = findSoftwareItem('node-lts')
    if (node === undefined) throw new Error('missing node-lts')

    const resolution = resolveSoftware(
      node,
      { provider: 'scoop', version: '', scope: 'global' },
      'auto'
    )

    expect(resolution.ok).toBe(true)
    if (resolution.ok) {
      expect(resolution.requiresElevation).toBe(true)
    }
  })

  it('computes effective scope and path previews', () => {
    const node = findSoftwareItem('node-lts')
    if (node === undefined) throw new Error('missing node-lts')

    expect(effectiveScope('chocolatey', 'user')).toBe('global')
    expect(effectiveScope('scoop', 'user')).toBe('user')

    expect(
      installPathPreview(node, { provider: 'auto', version: '', scope: 'user' }, 'scoop')
    ).toContain('scoop')

    expect(
      installPathPreview(node, { provider: 'auto', version: '', scope: 'global' }, 'scoop')
    ).toContain('C:\\ProgramData\\scoop')

    expect(
      installPathPreview(node, { provider: 'auto', version: '', scope: 'user' }, 'chocolatey')
    ).toContain('Chocolatey')
  })
})
