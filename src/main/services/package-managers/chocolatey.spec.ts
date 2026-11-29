// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  buildChocolateyInstallArgs,
  buildChocolateyUninstallArgs,
  buildChocolateyUpgradeArgs,
  parseChocolateyList,
  parseChocolateyVersion
} from './chocolatey'

describe('chocolatey provider', () => {
  it('parses the version string', () => {
    expect(parseChocolateyVersion('2.5.1')).toBe('2.5.1')
    expect(parseChocolateyVersion('Chocolatey v2.5.1')).toBe('2.5.1')
    expect(parseChocolateyVersion('unknown')).toBeNull()
  })

  it('parses limit-output package lists', () => {
    const raw = ['git|2.50.1', 'vscode|1.103.0', '', 'Chocolatey v2.5.1'].join('\r\n')

    expect(parseChocolateyList(raw)).toEqual([
      { provider: 'chocolatey', id: 'git', version: '2.50.1' },
      { provider: 'chocolatey', id: 'vscode', version: '1.103.0' }
    ])
    expect(parseChocolateyList(`\uFEFF${raw}`)).toHaveLength(2)
  })

  it('builds install, uninstall and upgrade commands', () => {
    const vscode = { id: 'vscode' }

    expect(buildChocolateyInstallArgs(vscode)).toEqual([
      'install',
      'vscode',
      '--yes',
      '--no-progress'
    ])
    expect(buildChocolateyUninstallArgs(vscode)).toEqual(['uninstall', 'vscode', '--yes'])
    expect(buildChocolateyUpgradeArgs(vscode)).toEqual([
      'upgrade',
      'vscode',
      '--yes',
      '--no-progress'
    ])
  })

  it('rejects unsafe package identifiers', () => {
    expect(() => buildChocolateyInstallArgs({ id: 'git&&calc' })).toThrow()
  })
})
