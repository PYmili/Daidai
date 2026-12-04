// @vitest-environment node

import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DaidaiManifestConflictError,
  _resetDaidaiManifestStoreForTests,
  findManifest,
  listManifestSummaries,
  loadDaidaiManifestStoreFromDirectory,
  loadManifestsFromDirectory,
  manifestDirectoryCandidates,
  manifestStoreWarnings
} from './manifest-store'

const SHA256 = 'b'.repeat(64)

function manifest(id: string, version = '1.0.0'): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id,
    name: id,
    version,
    strategy: 'portable',
    scope: 'user',
    arch: 'x64',
    url: `https://example.com/${id}.zip`,
    sha256: SHA256,
    sizeBytes: 1024,
    stripComponents: 0,
    executables: [`${id}.exe`]
  }
}

describe('loadManifestsFromDirectory', () => {
  let root = ''

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-manifests-'))
  })

  afterEach(async () => {
    _resetDaidaiManifestStoreForTests()
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('加载合法清单并跳过坏文件', async () => {
    await writeFile(join(root, 'a.json'), JSON.stringify(manifest('alpha')), 'utf8')
    await writeFile(join(root, 'b.json'), JSON.stringify(manifest('beta', '2.0.0')), 'utf8')
    await writeFile(join(root, 'broken.json'), '{ not json', 'utf8')
    await writeFile(join(root, 'invalid.json'), JSON.stringify(manifest('BadId')), 'utf8')
    await writeFile(join(root, 'notes.txt'), 'ignored', 'utf8')

    const loaded = await loadManifestsFromDirectory(root)

    expect(loaded.manifests.map((entry) => entry.id)).toEqual(['alpha', 'beta'])
    expect(loaded.warnings).toHaveLength(2)
    expect(loaded.warnings[0]).toContain('broken.json')
    expect(loaded.warnings[1]).toContain('invalid.json')
  })

  it('重复 id 抛冲突错误', async () => {
    await writeFile(join(root, 'a.json'), JSON.stringify(manifest('alpha', '1.0.0')), 'utf8')
    await writeFile(join(root, 'b.json'), JSON.stringify(manifest('alpha', '2.0.0')), 'utf8')

    await expect(loadManifestsFromDirectory(root)).rejects.toBeInstanceOf(
      DaidaiManifestConflictError
    )
  })

  it('目录不可读时抛出，便于调用方回退', async () => {
    await expect(loadManifestsFromDirectory(join(root, 'missing'))).rejects.toThrow()
  })
})

describe('manifest store cache', () => {
  let root = ''

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'daidai-manifests-'))
  })

  afterEach(async () => {
    _resetDaidaiManifestStoreForTests()
    if (root !== '') {
      await rm(root, { recursive: true, force: true })
      root = ''
    }
  })

  it('提供摘要、按 id 查找与警告', async () => {
    await writeFile(join(root, 'ninja.json'), JSON.stringify(manifest('ninja')), 'utf8')
    await writeFile(join(root, 'bad.json'), '[]', 'utf8')

    await loadDaidaiManifestStoreFromDirectory(root)

    expect(listManifestSummaries()).toEqual([
      {
        id: 'ninja',
        name: 'ninja',
        version: '1.0.0',
        strategy: 'portable',
        scope: 'user',
        sizeBytes: 1024
      }
    ])
    expect(findManifest('ninja')?.url).toBe('https://example.com/ninja.zip')
    expect(findManifest('missing')).toBeNull()
    expect(manifestStoreWarnings()[0]).toContain('bad.json')
  })

  it('冲突时清空清单并记录警告', async () => {
    await writeFile(join(root, 'a.json'), JSON.stringify(manifest('alpha', '1.0.0')), 'utf8')
    await writeFile(join(root, 'b.json'), JSON.stringify(manifest('alpha', '2.0.0')), 'utf8')

    await loadDaidaiManifestStoreFromDirectory(root)

    expect(findManifest('alpha')).toBeNull()
    expect(manifestStoreWarnings()[0]).toContain('id 重复')
  })
})

describe('仓库内置清单', () => {
  it('resources/daidai-manifests 中的真实清单全部通过校验', async () => {
    const loaded = await loadManifestsFromDirectory(
      join(process.cwd(), 'resources', 'daidai-manifests')
    )

    expect(loaded.warnings).toEqual([])
    expect(loaded.manifests.map((entry) => entry.id).sort()).toEqual([
      '7zip',
      'cmake',
      'ninja',
      'node-lts',
      'uv'
    ])
  })
})

describe('manifestDirectoryCandidates', () => {
  it('优先 appPath，再回退 asar.unpacked 且去重', () => {
    expect(
      manifestDirectoryCandidates({
        appPath: 'D:\\app\\resources\\app.asar',
        resourcesPath: 'D:\\app\\resources'
      })
    ).toEqual([
      join('D:\\app\\resources\\app.asar', 'resources', 'daidai-manifests'),
      join('D:\\app\\resources', 'app.asar.unpacked', 'resources', 'daidai-manifests')
    ])

    expect(manifestDirectoryCandidates({ appPath: null, resourcesPath: null })).toEqual([])
  })
})
