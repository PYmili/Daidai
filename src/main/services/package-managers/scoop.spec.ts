// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  buildScoopBucketAddArgs,
  buildScoopInfoArgs,
  buildScoopInstallArgs,
  buildScoopUninstallArgs,
  buildScoopUpdateArgs,
  parseScoopBucketNames,
  parseScoopExport,
  parseScoopVersion
} from './scoop'

describe('scoop provider', () => {
  it('parses the version string', () => {
    expect(parseScoopVersion('Scoop version: v0.5.3')).toBe('0.5.3')
    expect(parseScoopVersion('unknown')).toBeNull()
  })

  it('parses scoop export JSON', () => {
    const raw = JSON.stringify({
      buckets: [{ Name: 'main' }],
      apps: [
        { Name: 'git', Version: '2.50.1', Bucket: 'main' },
        { Name: 'vscode', Version: '1.103.0', Bucket: 'extras' },
        { Name: 42, Version: 'ignored' }
      ]
    })

    expect(parseScoopExport(raw)).toEqual([
      { provider: 'scoop', id: 'git', version: '2.50.1' },
      { provider: 'scoop', id: 'vscode', version: '1.103.0' }
    ])
    expect(parseScoopExport(`\uFEFF${raw}`)).toHaveLength(2)
    expect(parseScoopExport('{}')).toEqual([])
  })

  it('builds commands with bucket-qualified names', () => {
    const vscode = { id: 'vscode', bucket: 'extras' }

    expect(buildScoopInstallArgs(vscode)).toEqual(['install', 'extras/vscode'])
    expect(buildScoopUninstallArgs(vscode)).toEqual(['uninstall', 'extras/vscode'])
    expect(buildScoopUpdateArgs(vscode)).toEqual(['update', 'extras/vscode'])
    expect(buildScoopInfoArgs(vscode)).toEqual(['info', 'extras/vscode'])
    expect(buildScoopBucketAddArgs('extras')).toEqual(['bucket', 'add', 'extras'])
  })

  it('adds version pins and global scope', () => {
    expect(buildScoopInstallArgs({ id: 'git' }, { version: '2.50.1' })).toEqual([
      'install',
      'git@2.50.1'
    ])
    expect(buildScoopInstallArgs({ id: 'git' }, { version: '2.50.1', global: true })).toEqual([
      'install',
      'git@2.50.1',
      '--global'
    ])
    expect(buildScoopUninstallArgs({ id: 'git' }, { global: true })).toEqual([
      'uninstall',
      'git',
      '--global'
    ])
    expect(buildScoopUpdateArgs({ id: 'git' }, { global: true })).toEqual([
      'update',
      'git',
      '--global'
    ])
  })

  it('parses bucket names and skips the header', () => {
    const raw = [
      'Name   Source                                    Updated             Manifests',
      'main   https://github.com/ScoopInstaller/Main    2026-11-30 10:00:00       1300',
      'extras https://github.com/ScoopInstaller/Extras  2026-11-30 10:00:00       2100'
    ].join('\r\n')

    expect(parseScoopBucketNames(raw)).toEqual(['main', 'extras'])
  })

  it('rejects unsafe package identifiers, buckets, and versions', () => {
    expect(() => buildScoopInstallArgs({ id: 'git & whoami' })).toThrow()
    expect(() => buildScoopInstallArgs({ id: 'vscode', bucket: 'extra s' })).toThrow()
    expect(() => buildScoopBucketAddArgs('extras;rm')).toThrow()
    expect(() => buildScoopInstallArgs({ id: 'git' }, { version: '1;calc' })).toThrow()
  })
})
