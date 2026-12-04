// @vitest-environment node

import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  listManualInstalled,
  manualInstalledFilePath,
  readManualInstalledStore,
  setManualInstalled
} from './manual-installed'

let root = ''
let userData = ''

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daidai-manual-installed-'))
  userData = join(root, 'UserData')
  await mkdir(userData, { recursive: true })
  delete process.env.DAIDAI_E2E_MANUAL_INSTALLED_FILE
})

afterEach(async () => {
  delete process.env.DAIDAI_E2E_MANUAL_INSTALLED_FILE
  await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
})

describe('manual installed storage', () => {
  it('returns an empty list when the file is missing', async () => {
    await expect(readManualInstalledStore(userData)).resolves.toEqual({
      version: 1,
      itemIds: []
    })
    await expect(listManualInstalled(userData)).resolves.toEqual([])
  })

  it('writes atomically and lists marked item ids', async () => {
    await setManualInstalled(userData, 'zig', true)

    const file = manualInstalledFilePath(userData)
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))

    expect(parsed).toEqual({ version: 1, itemIds: ['zig'] })
    await expect(access(`${file}.daidai.tmp`)).rejects.toThrow()
    await expect(listManualInstalled(userData)).resolves.toEqual(['zig'])
  })

  it('keeps repeated marks idempotent', async () => {
    await setManualInstalled(userData, 'zig', true)
    await setManualInstalled(userData, 'zig', true)

    await expect(listManualInstalled(userData)).resolves.toEqual(['zig'])
  })

  it('removes a mark and preserves the others', async () => {
    await setManualInstalled(userData, 'zig', true)
    await setManualInstalled(userData, 'cmake', true)
    await setManualInstalled(userData, 'zig', false)

    await expect(listManualInstalled(userData)).resolves.toEqual(['cmake'])
  })

  it('rejects item ids outside the catalog', async () => {
    await expect(setManualInstalled(userData, 'not-a-real-item', true)).rejects.toThrow(/未知/)
    await expect(listManualInstalled(userData)).resolves.toEqual([])
  })

  it('ignores corrupt files and stale catalog item ids', async () => {
    const file = manualInstalledFilePath(userData)

    await writeFile(file, '{ not json', 'utf8')
    await expect(listManualInstalled(userData)).resolves.toEqual([])

    await writeFile(
      file,
      `${JSON.stringify({ version: 1, itemIds: ['zig', 'not-a-real-item'] }, null, 2)}\n`,
      'utf8'
    )
    await expect(listManualInstalled(userData)).resolves.toEqual(['zig'])
  })

  it('honors DAIDAI_E2E_MANUAL_INSTALLED_FILE', async () => {
    const override = join(root, 'Elsewhere', 'manual-installed.json')
    process.env.DAIDAI_E2E_MANUAL_INSTALLED_FILE = override

    await setManualInstalled(userData, 'zig', true)

    expect(manualInstalledFilePath(userData)).toBe(override)
    await expect(readFile(override, 'utf8')).resolves.toContain('"zig"')
    await expect(access(join(userData, 'manual-installed.json'))).rejects.toThrow()
  })
})
