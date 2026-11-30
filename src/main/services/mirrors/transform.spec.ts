// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  CARGO_BLOCK_END,
  CARGO_BLOCK_START,
  hasForeignCargoSource,
  readCargoMirror,
  readGoProxy,
  readNpmRegistry,
  readPipIndexUrl,
  setCargoMirror,
  setGoProxy,
  setNpmRegistry,
  setPipIndexUrl,
  stripCargoManagedBlock
} from './transform'

describe('mirror transforms', () => {
  it('updates npm registry while preserving other lines', () => {
    const raw = ['# comment', 'registry=https://example.com/old', 'fund=false'].join('\n')
    const next = setNpmRegistry(raw, 'https://registry.npmmirror.com/')

    expect(readNpmRegistry(next)).toBe('https://registry.npmmirror.com/')
    expect(next).toContain('# comment')
    expect(next).toContain('fund=false')
    expect(next.match(/registry=/g)).toHaveLength(1)
  })

  it('creates .npmrc content when missing', () => {
    expect(setNpmRegistry(null, 'https://registry.npmjs.org/')).toBe(
      'registry=https://registry.npmjs.org/\n'
    )
  })

  it('updates pip index-url in the global section only', () => {
    const raw = [
      '[install]',
      'index-url = https://ignored.example/simple',
      '',
      '[global]',
      'timeout = 60',
      'index-url = https://pypi.org/simple'
    ].join('\n')
    const next = setPipIndexUrl(raw, 'https://pypi.tuna.tsinghua.edu.cn/simple')

    expect(readPipIndexUrl(next)).toBe('https://pypi.tuna.tsinghua.edu.cn/simple')
    expect(next).toContain('https://ignored.example/simple')
    expect(next).toContain('timeout = 60')
  })

  it('appends a global section when missing', () => {
    const next = setPipIndexUrl(
      '[install]\nuser = true\n',
      'https://mirrors.aliyun.com/pypi/simple/'
    )
    expect(readPipIndexUrl(next)).toBe('https://mirrors.aliyun.com/pypi/simple/')
    expect(next).toContain('[install]')
  })

  it('writes and reads a managed Cargo block', () => {
    const next = setCargoMirror(
      'profile.release = { lto = true }\n',
      'sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/'
    )

    expect(next).toContain(CARGO_BLOCK_START)
    expect(next).toContain(CARGO_BLOCK_END)
    expect(readCargoMirror(next)).toBe(
      'sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/'
    )
    expect(stripCargoManagedBlock(next)).toContain('profile.release')
  })

  it('refuses to overwrite a foreign Cargo source', () => {
    const raw = '[source.crates-io]\nreplace-with = "custom"\n'

    expect(hasForeignCargoSource(raw)).toBe(true)
    expect(() => setCargoMirror(raw, 'sparse+https://example.com/index/')).toThrow(/source/)
  })

  it('removes the managed Cargo block for the official source', () => {
    const raw = setCargoMirror(null, 'sparse+https://example.com/index/')
    const next = setCargoMirror(raw, '')

    expect(next).not.toContain(CARGO_BLOCK_START)
    expect(readCargoMirror(next)).toBeNull()
  })

  it('updates GOPROXY lines', () => {
    const next = setGoProxy('GOPATH=C:\\Go\n', 'https://goproxy.cn,direct')

    expect(readGoProxy(next)).toBe('https://goproxy.cn,direct')
    expect(next).toContain('GOPATH=C:\\Go')
    expect(next.match(/GOPROXY=/g)).toHaveLength(1)
  })
})
