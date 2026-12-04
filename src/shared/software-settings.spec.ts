// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { findSoftwareItem } from './catalog'
import {
  DEFAULT_SOFTWARE_SETTINGS,
  SOFTWARE_PROVIDER_CHOICES,
  effectiveScope,
  installPathPreview,
  isSoftwareProviderChoice,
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

  it('accepts daidai as a provider choice', () => {
    expect(SOFTWARE_PROVIDER_CHOICES).toContain('daidai')
    expect(isSoftwareProviderChoice('daidai')).toBe(true)
    expect(isSoftwareProviderChoice('winget')).toBe(false)
  })

  it('normalizes untrusted settings', () => {
    expect(normalizeSoftwareSettings(null)).toEqual(DEFAULT_SOFTWARE_SETTINGS)
    expect(
      normalizeSoftwareSettings({ provider: 'scoop', version: ' 3.13.5 ', scope: 'global' })
    ).toEqual({ provider: 'scoop', version: '3.13.5', scope: 'global' })
    expect(normalizeSoftwareSettings({ provider: 'daidai', version: 3, scope: 'machine' })).toEqual(
      {
        provider: 'daidai',
        version: '',
        scope: 'user'
      }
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
    expect(effectiveScope('daidai', 'user')).toBe('user')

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

  it('previews Daidai data directories without claiming the engine is unavailable', () => {
    const node = findSoftwareItem('node-lts')
    const cmake = findSoftwareItem('cmake')
    if (node === undefined || cmake === undefined) throw new Error('missing catalog items')

    const portable = installPathPreview(
      node,
      { provider: 'daidai', version: '', scope: 'user' },
      'daidai',
      { daidaiStorePath: 'C:\\data\\packages', daidaiVersion: '26.14.0' }
    )

    expect(portable).toBe('C:\\data\\packages\\node-lts\\26.14.0')
    expect(portable).not.toContain('未接入')

    expect(
      installPathPreview(node, { provider: 'daidai', version: '', scope: 'user' }, 'daidai')
    ).toContain('%APPDATA%\\Daidai\\packages')

    expect(
      installPathPreview(cmake, { provider: 'daidai', version: '', scope: 'user' }, 'daidai')
    ).toContain('安装器')
  })
})
