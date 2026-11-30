// @vitest-environment node

import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addPathEntry,
  deleteEnvironmentVariable,
  getEnvironmentSnapshot,
  removePathEntry,
  setEnvironmentVariable
} from './env'

let root = ''
let store = ''

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daidai-env-'))
  store = join(root, 'env.json')
  vi.stubEnv('DAIDAI_E2E_ENV_FILE', store)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

describe('environment variable service (isolated store)', () => {
  it('reads, sets, and deletes user variables', async () => {
    await writeFile(
      store,
      JSON.stringify({
        JAVA_HOME: 'C:\\Java',
        Path: 'C:\\Tools;C:\\Windows'
      }),
      'utf8'
    )

    const snapshot = await getEnvironmentSnapshot()
    expect(snapshot.variables).toEqual([{ name: 'JAVA_HOME', value: 'C:\\Java' }])
    expect(snapshot.pathEntries).toEqual(['C:\\Tools', 'C:\\Windows'])

    await setEnvironmentVariable('GOPATH', 'D:\\Go')
    const next = await getEnvironmentSnapshot()
    expect(next.variables.find((entry) => entry.name === 'GOPATH')?.value).toBe('D:\\Go')

    await deleteEnvironmentVariable('JAVA_HOME')
    const afterDelete = await getEnvironmentSnapshot()
    expect(afterDelete.variables.some((entry) => entry.name === 'JAVA_HOME')).toBe(false)
  })

  it('validates names and values', async () => {
    await expect(setEnvironmentVariable('1BAD', 'x')).rejects.toThrow(/无效/)
    await expect(setEnvironmentVariable('BAD NAME', 'x')).rejects.toThrow(/无效/)
    await expect(setEnvironmentVariable('PATH', 'x')).rejects.toThrow(/PATH/)
  })

  it('adds and removes existing path entries without duplicates', async () => {
    const dir = join(root, 'tools')
    await mkdir(dir)
    await writeFile(store, JSON.stringify({ Path: 'C:\\Windows' }), 'utf8')

    const added = await addPathEntry(dir)
    expect(added.pathEntries).toContain(dir)
    expect(added.pathEntries.filter((entry) => entry === dir)).toHaveLength(1)

    const addedAgain = await addPathEntry(dir)
    expect(addedAgain.pathEntries.filter((entry) => entry === dir)).toHaveLength(1)

    const removed = await removePathEntry(dir)
    expect(removed.pathEntries).not.toContain(dir)
  })

  it('rejects relative or missing directories', async () => {
    await expect(addPathEntry('relative\\bin')).rejects.toThrow(/绝对路径/)
    await expect(addPathEntry(join(root, 'missing'))).rejects.toThrow(/不存在/)
  })
})
