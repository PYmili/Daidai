// @vitest-environment node

import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DAIDAI_INSTALLED_STORE_FILE,
  installedStoreFilePath,
  readRecords,
  removeRecord,
  upsertRecord
} from './installed-store'

const SHA256 = 'e'.repeat(64)

function recordInput(
  id: string,
  version: string
): {
  id: string
  version: string
  name: string
  strategy: 'portable'
  scope: 'user'
  installPath: string
  sha256: string
} {
  return {
    id,
    version,
    name: id,
    strategy: 'portable',
    scope: 'user',
    installPath: `C:\\packages\\${id}\\${version}`,
    sha256: SHA256
  }
}

describe('installed store', () => {
  let store = ''

  beforeEach(async () => {
    store = await mkdtemp(join(tmpdir(), 'daidai-installed-'))
  })

  afterEach(async () => {
    if (store !== '') {
      await rm(store, { recursive: true, force: true })
      store = ''
    }
  })

  it('文件不存在时返回空记录，损坏时拒绝覆盖', async () => {
    expect(await readRecords(store)).toEqual([])

    await writeFile(installedStoreFilePath(store), '{ broken', 'utf8')
    await expect(readRecords(store)).rejects.toThrow('不是合法 JSON')
    expect(await readFile(installedStoreFilePath(store), 'utf8')).toBe('{ broken')
  })

  it('原子写入 version 1 存储并保留记录字段', async () => {
    const record = await upsertRecord(store, {
      ...recordInput('ninja', '1.13.2'),
      installedAt: '2026-12-05T00:00:00.000Z'
    })

    expect(record.history).toEqual([])

    const raw = JSON.parse(await readFile(join(store, DAIDAI_INSTALLED_STORE_FILE), 'utf8')) as {
      version: number
      packages: Array<Record<string, unknown>>
    }

    expect(raw.version).toBe(1)
    expect(raw.packages[0]).toMatchObject({
      id: 'ninja',
      version: '1.13.2',
      name: 'ninja',
      strategy: 'portable',
      scope: 'user',
      installedAt: '2026-12-05T00:00:00.000Z',
      sha256: SHA256
    })
    expect(await readdir(store)).toEqual([DAIDAI_INSTALLED_STORE_FILE])
  })

  it('升级追加 history 且最多保留 20 条', async () => {
    await upsertRecord(store, { ...recordInput('node', 'v0'), installedAt: 't0' })

    for (let index = 1; index <= 25; index += 1) {
      await upsertRecord(store, {
        ...recordInput('node', `v${String(index)}`),
        installedAt: `t${String(index)}`
      })
    }

    const [record] = await readRecords(store)

    expect(record?.version).toBe('v25')
    expect(record?.history).toHaveLength(20)
    expect(record?.history[0]).toEqual({ version: 'v5', installedAt: 't5' })
    expect(record?.history.at(-1)).toEqual({ version: 'v24', installedAt: 't24' })
  })

  it('同一版本重复写入不追加 history', async () => {
    await upsertRecord(store, { ...recordInput('uv', '0.13.13'), installedAt: 't0' })
    await upsertRecord(store, { ...recordInput('uv', '0.13.13'), installedAt: 't1' })

    const [record] = await readRecords(store)
    expect(record?.installedAt).toBe('t1')
    expect(record?.history).toEqual([])
  })

  it('removeRecord 删除指定记录', async () => {
    await upsertRecord(store, recordInput('a', '1.0.0'))
    await upsertRecord(store, recordInput('b', '2.0.0'))

    expect(await removeRecord(store, 'a')).toBe(true)
    expect(await removeRecord(store, 'missing')).toBe(false)
    expect((await readRecords(store)).map((record) => record.id)).toEqual(['b'])
  })

  it('并发写入被串行化，不产生半写 JSON', async () => {
    await mkdir(store, { recursive: true })

    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        upsertRecord(store, recordInput(`pkg-${String(index)}`, '1.0.0'))
      )
    )

    const records = await readRecords(store)
    expect(records).toHaveLength(20)
    expect(new Set(records.map((record) => record.id)).size).toBe(20)
    expect(await readdir(store)).toEqual([DAIDAI_INSTALLED_STORE_FILE])
  })
})
