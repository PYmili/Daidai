import { describe, expect, it } from 'vitest'
import { formatPackageRef, type PackageCandidate } from './package-managers'
import { resolvePackageProvider } from './package-resolution'

const bothProviders: PackageCandidate = {
  id: 'vscode',
  defaultProvider: 'scoop',
  packages: {
    scoop: { id: 'vscode', bucket: 'extras' },
    chocolatey: { id: 'vscode' }
  }
}

const chocolateyOnly: PackageCandidate = {
  id: 'docker',
  defaultProvider: 'chocolatey',
  packages: {
    chocolatey: { id: 'docker-desktop' }
  }
}

const scoopDefaultWithChocoFallback: PackageCandidate = {
  id: 'redis',
  defaultProvider: 'scoop',
  packages: {
    chocolatey: { id: 'redis' }
  }
}

const daidaiManual: PackageCandidate = {
  id: 'node',
  defaultProvider: 'scoop',
  packages: {
    scoop: { id: 'nodejs-lts' },
    chocolatey: { id: 'nodejs-lts' },
    daidai: { id: 'nodejs-lts', strategy: 'portable', scope: 'user' }
  }
}

const daidaiMachine: PackageCandidate = {
  id: 'docker',
  defaultProvider: 'chocolatey',
  packages: {
    chocolatey: { id: 'docker-desktop' },
    daidai: { id: 'docker-desktop', strategy: 'installer', scope: 'machine' }
  }
}

const daidaiOnly: PackageCandidate = {
  id: 'custom',
  defaultProvider: 'scoop',
  packages: {
    daidai: { id: 'custom', strategy: 'portable', scope: 'user' }
  }
}

describe('resolvePackageProvider', () => {
  it('uses the default provider in auto mode', () => {
    const result = resolvePackageProvider(bothProviders, 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.provider).toBe('scoop')
      expect(result.packageRef).toEqual({ id: 'vscode', bucket: 'extras' })
      expect(result.requiresElevation).toBe(false)
      expect(result.fallbackUsed).toBe(false)
      expect(result.reason).toBe('auto')
    }
  })

  it('marks Chocolatey selections as requiring elevation', () => {
    const result = resolvePackageProvider(chocolateyOnly, 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.provider).toBe('chocolatey')
      expect(result.requiresElevation).toBe(true)
    }
  })

  it('falls back only in auto mode when the default provider lacks a package', () => {
    const result = resolvePackageProvider(scoopDefaultWithChocoFallback, 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.provider).toBe('chocolatey')
      expect(result.fallbackUsed).toBe(true)
    }
  })

  it('does not fall back when a provider is forced', () => {
    const result = resolvePackageProvider(chocolateyOnly, 'scoop')

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('PACKAGE_UNSUPPORTED')
      expect(result.requestedProvider).toBe('scoop')
      expect(result.availableProviders).toEqual(['chocolatey'])
    }
  })

  it('lets a per-item override beat the global preference', () => {
    const item: PackageCandidate = {
      ...bothProviders,
      providerOverride: 'chocolatey'
    }
    const result = resolvePackageProvider(item, 'scoop')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.provider).toBe('chocolatey')
      expect(result.reason).toBe('override')
      expect(result.requiresElevation).toBe(true)
    }
  })

  it('returns unsupported when the override provider has no package', () => {
    const item: PackageCandidate = {
      ...chocolateyOnly,
      providerOverride: 'scoop'
    }
    const result = resolvePackageProvider(item, 'auto')

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.requestedProvider).toBe('scoop')
    }
  })

  it('never selects Daidai in auto mode', () => {
    const result = resolvePackageProvider(daidaiManual, 'auto')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.provider).toBe('scoop')
    }
  })

  it('requires manual selection when only Daidai has a package', () => {
    const result = resolvePackageProvider(daidaiOnly, 'auto')

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.requestedProvider).toBeNull()
      expect(result.availableProviders).toEqual(['daidai'])
    }
  })

  it('uses Daidai when explicitly selected and reads its scope', () => {
    const userResult = resolvePackageProvider(daidaiManual, 'daidai')
    const machineResult = resolvePackageProvider(daidaiMachine, 'daidai')

    expect(userResult.ok).toBe(true)
    if (userResult.ok) {
      expect(userResult.provider).toBe('daidai')
      expect(userResult.requiresElevation).toBe(false)
      expect(userResult.reason).toBe('preference')
    }

    expect(machineResult.ok).toBe(true)
    if (machineResult.ok) {
      expect(machineResult.provider).toBe('daidai')
      expect(machineResult.requiresElevation).toBe(true)
    }
  })

  it('formats bucket-qualified package references', () => {
    expect(formatPackageRef({ id: 'vscode', bucket: 'extras' })).toBe('extras/vscode')
    expect(formatPackageRef({ id: 'git' })).toBe('git')
  })
})
