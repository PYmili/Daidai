// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { detectDaidai, parseDaidaiInstalledStore } from './daidai'

describe('daidai provider', () => {
  it('reports a built-in provider status', () => {
    const status = detectDaidai('0.1.0', 'C:\\Users\\test\\AppData\\Roaming\\daidai\\packages')

    expect(status.id).toBe('daidai')
    expect(status.mode).toBe('builtin')
    expect(status.installed).toBe(true)
    expect(status.version).toBe('0.1.0')
    expect(status.executablePath).toContain('daidai')
    expect(status.error).toBeNull()
  })

  it('parses the managed installed store', () => {
    const raw = JSON.stringify({
      packages: [
        { id: 'node', version: '24.11.0' },
        { id: 'python', version: '3.13.5' },
        { id: 42, version: 'ignored' }
      ]
    })

    expect(parseDaidaiInstalledStore(raw)).toEqual([
      { provider: 'daidai', id: 'node', version: '24.11.0' },
      { provider: 'daidai', id: 'python', version: '3.13.5' }
    ])
    expect(parseDaidaiInstalledStore(`\uFEFF${raw}`)).toHaveLength(2)
    expect(parseDaidaiInstalledStore('{}')).toEqual([])
  })
})
