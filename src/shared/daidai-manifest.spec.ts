// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { parseDaidaiManifest, validateDaidaiManifest } from './daidai-manifest'

const SHA256 = 'a'.repeat(64)

function installerManifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id: '7zip',
    name: '7-Zip',
    version: '26.06',
    strategy: 'installer',
    installerType: 'nsis',
    scope: 'machine',
    arch: 'x64',
    url: 'https://www.7-zip.org/a/7z2606-x64.exe',
    sha256: SHA256,
    sizeBytes: 1659704,
    silentArgs: ['/S'],
    ...overrides
  }
}

function portableManifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id: 'ninja',
    name: 'Ninja',
    version: '1.13.2',
    strategy: 'portable',
    scope: 'user',
    arch: 'x64',
    url: 'https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-win.zip',
    sha256: SHA256,
    sizeBytes: 291570,
    stripComponents: 0,
    executables: ['ninja.exe'],
    ...overrides
  }
}

describe('validateDaidaiManifest', () => {
  it('接受合法的 installer 与 portable 清单并补齐默认值', () => {
    const installer = validateDaidaiManifest(installerManifest())
    expect(installer.ok).toBe(true)
    if (installer.ok) {
      expect(installer.manifest.installerType).toBe('nsis')
      expect(installer.manifest.silentArgs).toEqual(['/S'])
    }

    const portable = validateDaidaiManifest(
      portableManifest({ installerType: undefined, silentArgs: undefined })
    )
    expect(portable.ok).toBe(true)
    if (portable.ok) {
      expect(portable.manifest.strategy).toBe('portable')
      expect(portable.manifest.stripComponents).toBe(0)
    }
  })

  it('installer 省略 installerType 时默认为 nsis', () => {
    const result = validateDaidaiManifest(installerManifest({ installerType: undefined }))
    expect(result.ok && result.manifest.installerType).toBe('nsis')
  })

  it('拒绝非法 id', () => {
    for (const id of ['7Zip', '-bad', 'bad id', '', 'a'.repeat(65), 'bad_id']) {
      expect(validateDaidaiManifest(installerManifest({ id })).ok).toBe(false)
    }
  })

  it('拒绝非 HTTPS 或非法 URL', () => {
    expect(
      validateDaidaiManifest(installerManifest({ url: 'http://www.7-zip.org/a/7z.exe' })).ok
    ).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ url: 'not a url' })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ url: 42 })).ok).toBe(false)
  })

  it('拒绝非法 SHA-256 与大小', () => {
    expect(validateDaidaiManifest(installerManifest({ sha256: SHA256.toUpperCase() })).ok).toBe(
      false
    )
    expect(validateDaidaiManifest(installerManifest({ sha256: 'abc' })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ sizeBytes: 0 })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ sizeBytes: -1 })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ sizeBytes: 1.5 })).ok).toBe(false)
    expect(
      validateDaidaiManifest(installerManifest({ sizeBytes: 2 * 1024 * 1024 * 1024 + 1 })).ok
    ).toBe(false)
  })

  it('拒绝非法 installerType 与 installer 的 stripComponents', () => {
    expect(validateDaidaiManifest(installerManifest({ installerType: 'exe' })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ stripComponents: 0 })).ok).toBe(false)
    expect(validateDaidaiManifest(portableManifest({ installerType: 'nsis' })).ok).toBe(false)
    expect(validateDaidaiManifest(portableManifest({ stripComponents: 2 })).ok).toBe(false)
  })

  it('installer 必须声明非空 silentArgs', () => {
    expect(validateDaidaiManifest(installerManifest({ silentArgs: undefined })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ silentArgs: [] })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ silentArgs: [''] })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ silentArgs: ['ok', 1] })).ok).toBe(false)
  })

  it('拒绝可执行文件路径穿越与绝对路径', () => {
    for (const executables of [
      ['../evil.exe'],
      ['C:\\Windows\\evil.exe'],
      ['\\evil.exe'],
      ['dir/./evil.exe'],
      ['dir/../evil.exe'],
      ['bin/..']
    ]) {
      expect(validateDaidaiManifest(portableManifest({ executables })).ok).toBe(false)
    }
  })

  it('拒绝不安全的卸载命令文件路径', () => {
    expect(
      validateDaidaiManifest(installerManifest({ uninstall: { file: '..\\evil.exe', args: [] } }))
        .ok
    ).toBe(false)
    expect(
      validateDaidaiManifest(
        installerManifest({ uninstall: { file: 'uninstall.exe', args: ['/S'] } })
      ).ok
    ).toBe(true)
  })

  it('拒绝非法 signaturePublisher、schemaVersion 与 installDirName', () => {
    expect(validateDaidaiManifest(installerManifest({ signaturePublisher: '  ' })).ok).toBe(false)
    expect(
      validateDaidaiManifest(installerManifest({ signaturePublisher: 'bad\npublisher' })).ok
    ).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ schemaVersion: 2 })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ installDirName: 'Bad Name' })).ok).toBe(false)
    expect(validateDaidaiManifest(installerManifest({ installDirName: '7zip-home' })).ok).toBe(true)
  })

  it('parseDaidaiManifest 对非法输入返回 null', () => {
    expect(parseDaidaiManifest(null)).toBeNull()
    expect(parseDaidaiManifest(installerManifest())?.id).toBe('7zip')
  })
})
