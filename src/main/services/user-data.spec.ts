// @vitest-environment node

import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ensureWritableDirectory, resolveUserDataDir } from './user-data'

let root = ''

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daidai-user-data-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('resolveUserDataDir', () => {
  it('prefers the explicit override', () => {
    const result = resolveUserDataDir({
      overrideDir: join(root, 'override'),
      portableDir: join(root, 'portable'),
      defaultDir: join(root, 'default')
    })

    expect(result).toEqual({ dir: resolve(join(root, 'override')), source: 'override' })
  })

  it('ignores empty or whitespace-only override values', () => {
    for (const overrideDir of ['', '   ', '\t']) {
      expect(
        resolveUserDataDir({
          overrideDir,
          portableDir: join(root, 'portable'),
          defaultDir: join(root, 'default')
        })
      ).toEqual({
        dir: resolve(join(root, 'portable', 'DaidaiData')),
        source: 'portable'
      })
    }
  })

  it('uses DaidaiData inside the portable executable directory', () => {
    const result = resolveUserDataDir({
      overrideDir: undefined,
      portableDir: join(root, 'portable'),
      defaultDir: join(root, 'default')
    })

    expect(result).toEqual({
      dir: resolve(join(root, 'portable', 'DaidaiData')),
      source: 'portable'
    })
  })

  it('trims surrounding whitespace before resolving', () => {
    const result = resolveUserDataDir({
      overrideDir: `  ${join(root, 'override')}  `,
      portableDir: undefined,
      defaultDir: join(root, 'default')
    })

    expect(result.dir).toBe(resolve(join(root, 'override')))
    expect(result.source).toBe('override')
  })

  it('resolves relative paths against the current working directory', () => {
    const result = resolveUserDataDir({
      overrideDir: 'daidai-relative-user-data',
      portableDir: undefined,
      defaultDir: join(root, 'default')
    })

    expect(result.dir).toBe(resolve('daidai-relative-user-data'))
    expect(result.dir.startsWith(resolve())).toBe(true)
  })

  it('falls back to the default directory', () => {
    for (const portableDir of [undefined, '', '   ']) {
      expect(
        resolveUserDataDir({
          overrideDir: undefined,
          portableDir,
          defaultDir: join(root, 'default')
        })
      ).toEqual({ dir: resolve(join(root, 'default')), source: 'default' })
    }
  })
})

describe('ensureWritableDirectory', () => {
  it('creates nested directories and removes the probe file', async () => {
    const target = join(root, 'nested', 'userData')

    expect(ensureWritableDirectory(target)).toBe(true)
    expect(await readdir(target)).toEqual([])
  })

  it('returns false when the path cannot be created', async () => {
    const blocker = join(root, 'blocked')
    await writeFile(blocker, '')

    expect(ensureWritableDirectory(join(blocker, 'userData'))).toBe(false)
  })

  it('lets callers fall back to the default when the portable dir is not writable', async () => {
    const blocker = join(root, 'readonly-exe')
    await writeFile(blocker, '')
    const defaultDir = join(root, 'default')

    const resolution = resolveUserDataDir({
      overrideDir: undefined,
      portableDir: join(blocker, 'portable'),
      defaultDir
    })
    expect(resolution.source).toBe('portable')

    const selected = ensureWritableDirectory(resolution.dir) ? resolution.dir : resolve(defaultDir)

    expect(selected).toBe(resolve(defaultDir))
    expect(ensureWritableDirectory(selected)).toBe(true)
  })
})
