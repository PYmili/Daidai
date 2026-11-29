// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  buildScoopBucketAddArgs,
  buildScoopInstallArgs,
  buildScoopUninstallArgs,
  buildScoopUpdateArgs,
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
    expect(buildScoopBucketAddArgs('extras')).toEqual(['bucket', 'add', 'extras'])
  })

  it('rejects unsafe package identifiers and buckets', () => {
    expect(() => buildScoopInstallArgs({ id: 'git & whoami' })).toThrow()
    expect(() => buildScoopInstallArgs({ id: 'vscode', bucket: 'extra s' })).toThrow()
    expect(() => buildScoopBucketAddArgs('extras;rm')).toThrow()
  })
})
