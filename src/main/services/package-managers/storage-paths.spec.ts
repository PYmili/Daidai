// @vitest-environment node

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StoragePathKey } from '@shared/storage-paths'
import {
  _resetStoragePathStateForTests,
  currentStoragePaths,
  getStoragePathState,
  resetStoragePathPreferences,
  setStoragePathPreferences,
  storagePathsFilePath
} from './storage-paths'

const ENVIRONMENT_KEYS = [
  'USERPROFILE',
  'ProgramData',
  'TEMP',
  'TMP',
  'SystemRoot',
  'ProgramFiles',
  'ProgramFiles(x86)',
  'SCOOP',
  'SCOOP_GLOBAL',
  'ChocolateyInstall',
  'SCOOP_CACHE',
  'DAIDAI_E2E_STORAGE_PATHS_FILE',
  'DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY'
] as const

let root = ''
let userData = ''
let userProfile = ''
let programData = ''
let temp = ''

function field(key: StoragePathKey): Promise<{
  path: string
  source: string
  editable: boolean
  preferredPath: string | null
}> {
  return getStoragePathState(userData).then((state) => {
    const found = state.fields.find((entry) => entry.key === key)
    if (found === undefined) {
      throw new Error(`missing field ${key}`)
    }

    return found
  })
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daidai-storage-paths-'))
  userData = join(root, 'UserData')
  userProfile = join(root, 'UserProfile')
  programData = join(root, 'ProgramData')
  temp = join(root, 'Temp')

  await Promise.all([
    mkdir(userData, { recursive: true }),
    mkdir(userProfile, { recursive: true }),
    mkdir(programData, { recursive: true }),
    mkdir(temp, { recursive: true })
  ])

  vi.stubEnv('USERPROFILE', userProfile)
  vi.stubEnv('ProgramData', programData)
  vi.stubEnv('TEMP', temp)
  vi.stubEnv('TMP', temp)
  vi.stubEnv('SystemRoot', join(root, 'Windows'))
  vi.stubEnv('ProgramFiles', join(root, 'Program Files'))
  vi.stubEnv('ProgramFiles(x86)', join(root, 'Program Files (x86)'))

  for (const key of ENVIRONMENT_KEYS) {
    if (key === 'USERPROFILE' || key === 'ProgramData' || key === 'TEMP' || key === 'TMP') {
      continue
    }

    if (key === 'SystemRoot' || key === 'ProgramFiles' || key === 'ProgramFiles(x86)') {
      continue
    }

    vi.stubEnv(key, '')
  }

  delete process.env.DAIDAI_E2E_STORAGE_PATHS_FILE
  delete process.env.DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY
  _resetStoragePathStateForTests()
})

afterEach(async () => {
  vi.unstubAllEnvs()
  _resetStoragePathStateForTests()
  await rm(root, { recursive: true, force: true })
})

describe('storage path detection', () => {
  it('uses defaults when no environment or config value is present', async () => {
    const state = await getStoragePathState(userData)
    const scoop = state.fields.find((entry) => entry.key === 'scoopRoot')
    const chocolatey = state.fields.find((entry) => entry.key === 'chocolateyRoot')

    expect(state.scoopInstalled).toBe(false)
    expect(state.chocolateyInstalled).toBe(false)
    expect(scoop?.path).toBe(join(userProfile, 'scoop'))
    expect(scoop?.source).toBe('default')
    expect(scoop?.editable).toBe(true)
    expect(chocolatey?.path).toBe(join(programData, 'chocolatey'))
  })

  it('reads Scoop config paths and lets environment variables win', async () => {
    const configPath = join(userProfile, '.config', 'scoop', 'config.json')
    await mkdir(join(userProfile, '.config', 'scoop'), { recursive: true })
    await writeFile(
      configPath,
      JSON.stringify({
        root_path: join(root, 'ConfigScoop'),
        global_path: join(root, 'ConfigGlobal'),
        cache_path: join(root, 'ConfigCache')
      }),
      'utf8'
    )

    expect((await field('scoopRoot')).path).toBe(join(root, 'ConfigScoop'))
    expect((await field('scoopRoot')).source).toBe('config')
    expect((await field('scoopGlobalRoot')).source).toBe('config')
    expect((await field('scoopCachePath')).source).toBe('config')

    vi.stubEnv('SCOOP', join(root, 'EnvScoop'))
    vi.stubEnv('SCOOP_GLOBAL', join(root, 'EnvGlobal'))
    vi.stubEnv('SCOOP_CACHE', join(root, 'EnvCache'))

    expect((await field('scoopRoot')).path).toBe(join(root, 'EnvScoop'))
    expect((await field('scoopRoot')).source).toBe('env')
    expect((await field('scoopGlobalRoot')).source).toBe('env')
    expect((await field('scoopCachePath')).source).toBe('env')
  })

  it('reads cacheLocation from the Chocolatey XML config', async () => {
    const chocolateyRoot = join(programData, 'chocolatey')
    const configPath = join(chocolateyRoot, 'config', 'chocolatey.config')
    await mkdir(join(chocolateyRoot, 'config'), { recursive: true })
    await writeFile(
      configPath,
      [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<configuration>',
        '  <config>',
        '    <add key="cacheLocation" value="' + join(root, 'ChocoCache') + '" />',
        '  </config>',
        '</configuration>'
      ].join('\n'),
      'utf8'
    )

    expect((await field('chocolateyCachePath')).path).toBe(join(root, 'ChocoCache'))
    expect((await field('chocolateyCachePath')).source).toBe('config')
  })

  it('locks root directories once the provider is installed', async () => {
    const scoopRoot = join(root, 'Tools', 'Scoop')
    await mkdir(join(scoopRoot, 'shims'), { recursive: true })
    await writeFile(join(scoopRoot, 'shims', 'scoop.cmd'), '', 'utf8')
    vi.stubEnv('SCOOP', scoopRoot)

    const state = await getStoragePathState(userData)
    const scoop = state.fields.find((entry) => entry.key === 'scoopRoot')

    expect(state.scoopInstalled).toBe(true)
    expect(scoop?.editable).toBe(false)
    expect(scoop?.readOnlyReason).toContain('只读')

    await expect(
      setStoragePathPreferences(userData, { scoopRoot: join(root, 'Tools', 'OtherScoop') })
    ).rejects.toThrow(/已锁定/)

    // 缓存目录不受安装状态限制。
    const cache = join(root, 'Tools', 'ScoopCache')
    await setStoragePathPreferences(userData, { scoopCachePath: cache })
    expect((await field('scoopCachePath')).path).toBe(cache)
  })
})

describe('storage path preferences', () => {
  it('persists a custom root, applies it to the process environment, and resets', async () => {
    const target = join(root, 'Tools', 'CustomScoop')

    const saved = await setStoragePathPreferences(userData, { scoopRoot: target })
    const scoop = saved.fields.find((entry) => entry.key === 'scoopRoot')

    expect(scoop?.path).toBe(target)
    expect(scoop?.source).toBe('preference')
    expect(process.env.SCOOP).toBe(target)
    expect(currentStoragePaths().scoopRoot).toBe(target)

    const raw = await readFile(storagePathsFilePath(userData), 'utf8')
    expect(JSON.parse(raw)).toMatchObject({ version: 1, scoopRoot: target })

    await resetStoragePathPreferences(userData)
    const reset = await field('scoopRoot')

    expect(reset.path).toBe(join(userProfile, 'scoop'))
    expect(reset.preferredPath).toBeNull()
    expect(reset.source).toBe('default')
    expect(JSON.parse(await readFile(storagePathsFilePath(userData), 'utf8'))).toMatchObject({
      version: 1,
      scoopRoot: null
    })
  })

  it('does not apply preferences to the process environment when the E2E switch is set', async () => {
    const target = join(root, 'Tools', 'CustomScoop')
    vi.stubEnv('DAIDAI_E2E_SKIP_STORAGE_PATH_APPLY', '1')

    const state = await setStoragePathPreferences(userData, { scoopRoot: target })
    const scoop = state.fields.find((entry) => entry.key === 'scoopRoot')

    expect(scoop?.path).toBe(target)
    expect(scoop?.source).toBe('preference')
    expect(process.env.SCOOP).toBe('')
  })

  it('rejects non-empty root directories but allows empty ones and cache directories', async () => {
    const nonEmpty = join(root, 'Tools', 'Existing')
    await mkdir(nonEmpty, { recursive: true })
    await writeFile(join(nonEmpty, 'keep.txt'), 'data', 'utf8')

    await expect(setStoragePathPreferences(userData, { scoopRoot: nonEmpty })).rejects.toThrow(
      /非空/
    )

    const empty = join(root, 'Tools', 'Empty')
    await mkdir(empty)
    await setStoragePathPreferences(userData, { scoopRoot: empty })
    expect((await field('scoopRoot')).path).toBe(empty)

    const cacheDir = join(root, 'Tools', 'CacheWithFiles')
    await mkdir(cacheDir, { recursive: true })
    await writeFile(join(cacheDir, 'package.zip'), 'data', 'utf8')
    await setStoragePathPreferences(userData, { scoopCachePath: cacheDir })
    expect((await field('scoopCachePath')).path).toBe(cacheDir)
  })

  it('rejects paths nested inside another package manager root', async () => {
    const chocolateyRoot = join(root, 'Tools', 'Chocolatey')
    vi.stubEnv('ChocolateyInstall', chocolateyRoot)

    await expect(
      setStoragePathPreferences(userData, {
        scoopRoot: join(chocolateyRoot, 'nested', 'scoop')
      })
    ).rejects.toThrow(/其他包管理器目录内/)
  })

  it('rejects malformed paths from the update without touching the preferences file', async () => {
    await expect(
      setStoragePathPreferences(userData, { scoopRoot: 'relative\\scoop' })
    ).rejects.toThrow(/绝对路径/)

    await expect(readFile(storagePathsFilePath(userData), 'utf8')).rejects.toThrow()
    expect((await field('scoopRoot')).preferredPath).toBeNull()
  })
})
