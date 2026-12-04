// @vitest-environment node

import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DaidaiManifest } from '@shared/daidai-manifest'
import { validateDaidaiManifest } from '@shared/daidai-manifest'
import type { DownloadedFile } from './download'
import {
  getInstalledRecord,
  installDaidaiPackage,
  listInstalledDaidaiPackageIds,
  uninstallDaidaiPackage,
  upgradeDaidaiPackage,
  type DaidaiEngineDependencies,
  type DaidaiEngineProgress
} from './engine'
import { readRecords, upsertRecord } from './installed-store'
import type { InstallerRunResult } from './installer'

const SHA256 = 'f'.repeat(64)
const FIXED_NOW = new Date('2026-12-05T01:00:00.000Z')

function portableManifest(overrides: Record<string, unknown> = {}): DaidaiManifest {
  const result = validateDaidaiManifest({
    schemaVersion: 1,
    id: 'ninja',
    name: 'Ninja',
    version: '1.13.2',
    strategy: 'portable',
    scope: 'user',
    arch: 'x64',
    url: 'https://example.com/ninja.zip',
    sha256: SHA256,
    sizeBytes: 1024,
    stripComponents: 0,
    executables: ['ninja.exe'],
    ...overrides
  })

  if (!result.ok) {
    throw new Error(result.message)
  }

  return result.manifest
}

function installerManifest(overrides: Record<string, unknown> = {}): DaidaiManifest {
  const result = validateDaidaiManifest({
    schemaVersion: 1,
    id: '7zip',
    name: '7-Zip',
    version: '26.06',
    strategy: 'installer',
    installerType: 'nsis',
    scope: 'machine',
    arch: 'x64',
    url: 'https://example.com/7zip.exe',
    sha256: SHA256,
    sizeBytes: 1024,
    silentArgs: ['/S'],
    ...overrides
  })

  if (!result.ok) {
    throw new Error(result.message)
  }

  return result.manifest
}

function fakeDownload(fail = false): NonNullable<DaidaiEngineDependencies['download']> {
  return async (options) => {
    if (fail) {
      throw new Error('下载失败')
    }

    options.onProgress?.({ downloadedBytes: 1024, totalBytes: 1024, percent: 100 })
    const tempDir = await mkdtemp(join(tmpdir(), 'daidai-engine-download-'))

    return {
      filePath: join(tempDir, 'package.zip'),
      tempDir,
      bytes: 1024,
      sha256: SHA256
    } satisfies DownloadedFile
  }
}

function fakeInstaller(result: InstallerRunResult): DaidaiEngineDependencies['runInstaller'] {
  return async () => result
}

describe('installDaidaiPackage', () => {
  let store = ''

  beforeEach(async () => {
    store = await mkdtemp(join(tmpdir(), 'daidai-engine-store-'))
  })

  afterEach(async () => {
    if (store !== '') {
      await rm(store, { recursive: true, force: true })
      store = ''
    }
  })

  it('portable 安装成功后写入 installed.json 并报告进度', async () => {
    const progress: DaidaiEngineProgress[] = []
    const installPath = join(store, 'ninja', '1.13.2')

    const result = await installDaidaiPackage({
      manifest: portableManifest(),
      storePath: store,
      onProgress: (event) => progress.push(event),
      dependencies: {
        download: fakeDownload(),
        installPortable: async () => ({ installPath, executables: ['ninja.exe'] }),
        now: () => FIXED_NOW
      }
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.record).toMatchObject({
        id: 'ninja',
        version: '1.13.2',
        strategy: 'portable',
        scope: 'user',
        installPath,
        installedAt: FIXED_NOW.toISOString(),
        sha256: SHA256
      })
    }

    expect(progress.map((event) => event.phase)).toEqual(
      expect.arrayContaining([
        'preparing',
        'downloading',
        'verifying',
        'extracting',
        'recording',
        'done'
      ])
    )
    expect(await listInstalledDaidaiPackageIds(store)).toEqual(['ninja'])
  })

  it('下载临时文件保留真实扩展名', async () => {
    let fileName = ''
    const download = fakeDownload()

    await installDaidaiPackage({
      manifest: portableManifest(),
      storePath: store,
      dependencies: {
        download: async (options) => {
          fileName = options.fileName ?? ''
          return download(options)
        },
        installPortable: async () => ({
          installPath: join(store, 'ninja', '1.13.2'),
          executables: ['ninja.exe']
        })
      }
    })

    expect(fileName).toBe('ninja-1.13.2.zip')
  })

  it('下载失败或安装器失败不写记录', async () => {
    const downloadFailure = await installDaidaiPackage({
      manifest: portableManifest(),
      storePath: store,
      dependencies: { download: fakeDownload(true), now: () => FIXED_NOW }
    })
    expect(downloadFailure.ok).toBe(false)
    expect(await readRecords(store)).toEqual([])

    const installerFailure = await installDaidaiPackage({
      manifest: installerManifest(),
      storePath: store,
      dependencies: {
        download: fakeDownload(),
        runInstaller: fakeInstaller({
          ok: false,
          cancelled: false,
          exitCode: 1,
          message: '安装器失败',
          output: ''
        }),
        now: () => FIXED_NOW
      }
    })
    expect(installerFailure).toMatchObject({ ok: false, cancelled: false, message: '安装器失败' })
    expect(await readRecords(store)).toEqual([])
  })

  it('UAC 取消不写记录', async () => {
    const result = await installDaidaiPackage({
      manifest: installerManifest(),
      storePath: store,
      dependencies: {
        download: fakeDownload(),
        runInstaller: fakeInstaller({
          ok: false,
          cancelled: true,
          exitCode: 1223,
          message: 'UAC 授权已取消，未执行安装。',
          output: ''
        }),
        now: () => FIXED_NOW
      }
    })

    expect(result).toMatchObject({ ok: false, cancelled: true })
    expect(await readRecords(store)).toEqual([])
  })

  it('installer 成功记录 installPath 为 null', async () => {
    const result = await installDaidaiPackage({
      manifest: installerManifest(),
      storePath: store,
      dependencies: {
        download: fakeDownload(),
        runInstaller: fakeInstaller({
          ok: true,
          cancelled: false,
          exitCode: 0,
          message: '安装完成。',
          output: ''
        }),
        now: () => FIXED_NOW
      }
    })

    expect(result.ok).toBe(true)
    expect(await getInstalledRecord(store, '7zip')).toMatchObject({
      strategy: 'installer',
      scope: 'machine',
      installPath: null
    })
  })
})

describe('uninstallDaidaiPackage', () => {
  let root = ''
  let store = ''

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-engine-uninstall-'))
    store = join(root, 'store')
    await mkdir(store, { recursive: true })
  })

  afterEach(async () => {
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('portable 删除安装目录并移除记录', async () => {
    const installPath = join(store, 'ninja', '1.13.2')
    await mkdir(installPath, { recursive: true })
    await upsertRecord(store, {
      id: 'ninja',
      version: '1.13.2',
      name: 'Ninja',
      strategy: 'portable',
      scope: 'user',
      installPath,
      installedAt: FIXED_NOW.toISOString(),
      sha256: SHA256
    })

    const result = await uninstallDaidaiPackage({ storePath: store, id: 'ninja' })

    expect(result.ok).toBe(true)
    await expect(stat(installPath)).rejects.toThrow()
    expect(await readRecords(store)).toEqual([])
  })

  it('installer 安装返回系统应用列表提示且不删除记录', async () => {
    await upsertRecord(store, {
      id: '7zip',
      version: '26.06',
      name: '7-Zip',
      strategy: 'installer',
      scope: 'machine',
      installPath: null,
      installedAt: FIXED_NOW.toISOString(),
      sha256: SHA256
    })

    const result = await uninstallDaidaiPackage({ storePath: store, id: '7zip' })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain('Windows 应用列表')
    }
    expect(await readRecords(store)).toHaveLength(1)
  })

  it('拒绝删除 Daidai 数据目录之外的路径', async () => {
    const outside = join(root, 'outside')
    await mkdir(outside)
    await upsertRecord(store, {
      id: 'evil',
      version: '1.0.0',
      name: 'evil',
      strategy: 'portable',
      scope: 'user',
      installPath: outside,
      installedAt: FIXED_NOW.toISOString(),
      sha256: SHA256
    })

    const result = await uninstallDaidaiPackage({ storePath: store, id: 'evil' })

    expect(result.ok).toBe(false)
    expect((await stat(outside)).isDirectory()).toBe(true)
    expect(await readRecords(store)).toHaveLength(1)
  })
})

describe('upgradeDaidaiPackage', () => {
  let store = ''

  beforeEach(async () => {
    store = await mkdtemp(join(tmpdir(), 'daidai-engine-upgrade-'))
  })

  afterEach(async () => {
    if (store !== '') {
      await rm(store, { recursive: true, force: true })
      store = ''
    }
  })

  it('使用同 id 清单重新安装、追加 history 并删除旧版本目录', async () => {
    const oldPath = join(store, 'ninja', '1.13.2')
    await mkdir(oldPath, { recursive: true })
    await upsertRecord(store, {
      id: 'ninja',
      version: '1.13.2',
      name: 'Ninja',
      strategy: 'portable',
      scope: 'user',
      installPath: oldPath,
      installedAt: '2026-12-01T00:00:00.000Z',
      sha256: SHA256
    })

    const installPath = join(store, 'ninja', '1.13.3')
    const result = await upgradeDaidaiPackage({
      storePath: store,
      id: 'ninja',
      manifest: portableManifest({ version: '1.13.3' }),
      dependencies: {
        download: fakeDownload(),
        installPortable: async () => ({ installPath, executables: ['ninja.exe'] }),
        now: () => FIXED_NOW
      }
    })

    expect(result.ok).toBe(true)
    const record = await getInstalledRecord(store, 'ninja')
    expect(record?.version).toBe('1.13.3')
    expect(record?.history).toEqual([
      { version: '1.13.2', installedAt: '2026-12-01T00:00:00.000Z' }
    ])
    await expect(stat(oldPath)).rejects.toThrow()
  })

  it('没有清单时返回明确错误', async () => {
    const result = await upgradeDaidaiPackage({ storePath: store, id: 'missing' })

    expect(result).toMatchObject({
      ok: false,
      cancelled: false,
      message: '没有可用的 Daidai 清单：missing'
    })
  })
})
