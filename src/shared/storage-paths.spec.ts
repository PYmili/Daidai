// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  EMPTY_STORAGE_PATH_PREFERENCES,
  defaultStoragePaths,
  isSameStoragePath,
  isStoragePathNested,
  mergeStoragePathPreferences,
  normalizeStoragePath,
  parseStoragePathPreferences,
  parseStoragePathUpdate,
  validateStoragePath,
  type StoragePathValidationContext
} from './storage-paths'

const CONTEXT: StoragePathValidationContext = {
  systemRoot: 'C:\\Windows',
  programFiles: 'C:\\Program Files',
  programFilesX86: 'C:\\Program Files (x86)',
  programData: 'C:\\ProgramData',
  userProfile: 'C:\\Users\\dev',
  otherPaths: ['D:\\Other\\Chocolatey']
}

function message(input: string, context: StoragePathValidationContext = CONTEXT): string | null {
  const result = validateStoragePath(input, context)
  return result.ok ? null : result.error.message
}

describe('defaultStoragePaths', () => {
  it('derives defaults from the provided environment', () => {
    expect(
      defaultStoragePaths({
        userProfile: 'C:\\Users\\dev',
        programData: 'C:\\ProgramData',
        temp: 'C:\\Users\\dev\\AppData\\Local\\Temp'
      })
    ).toEqual({
      scoopRoot: 'C:\\Users\\dev\\scoop',
      scoopGlobalRoot: 'C:\\ProgramData\\scoop',
      chocolateyRoot: 'C:\\ProgramData\\chocolatey',
      scoopCachePath: 'C:\\Users\\dev\\scoop\\cache',
      chocolateyCachePath: 'C:\\Users\\dev\\AppData\\Local\\Temp'
    })
  })

  it('does not duplicate the separator when the base ends with one', () => {
    expect(
      defaultStoragePaths({
        userProfile: 'C:\\Users\\dev\\',
        programData: 'D:\\ProgramData\\',
        temp: 'D:\\Temp'
      }).scoopRoot
    ).toBe('C:\\Users\\dev\\scoop')
  })
})

describe('storage path preferences', () => {
  it('parses valid fields and ignores malformed values', () => {
    expect(
      parseStoragePathPreferences({
        version: 1,
        scoopRoot: 'D:\\Scoop',
        scoopGlobalRoot: '   ',
        chocolateyRoot: 42,
        scoopCachePath: ' E:\\Cache ',
        unknown: 'ignored'
      })
    ).toEqual({
      version: 1,
      scoopRoot: 'D:\\Scoop',
      scoopGlobalRoot: null,
      chocolateyRoot: null,
      scoopCachePath: 'E:\\Cache',
      chocolateyCachePath: null
    })
  })

  it('falls back to empty preferences for non-object input', () => {
    expect(parseStoragePathPreferences(null)).toEqual(EMPTY_STORAGE_PATH_PREFERENCES)
    expect(parseStoragePathPreferences('C:\\Scoop')).toEqual(EMPTY_STORAGE_PATH_PREFERENCES)
  })

  it('parses update objects, treating empty strings as null and omitting unknown fields', () => {
    const result = parseStoragePathUpdate({
      scoopRoot: ' D:\\Scoop ',
      scoopGlobalRoot: '',
      chocolateyRoot: null,
      unexpected: 'x'
    })

    expect(result).toEqual({
      ok: true,
      update: { scoopRoot: 'D:\\Scoop', scoopGlobalRoot: null, chocolateyRoot: null }
    })
  })

  it('rejects non-string update values and non-object requests', () => {
    expect(parseStoragePathUpdate({ scoopRoot: 1 }).ok).toBe(false)
    expect(parseStoragePathUpdate('D:\\Scoop').ok).toBe(false)
  })

  it('merges updates without clearing omitted fields', () => {
    expect(
      mergeStoragePathPreferences(
        {
          version: 1,
          scoopRoot: 'D:\\Scoop',
          scoopGlobalRoot: null,
          chocolateyRoot: 'D:\\Choco',
          scoopCachePath: null,
          chocolateyCachePath: null
        },
        { scoopRoot: null, scoopCachePath: 'E:\\Cache' }
      )
    ).toEqual({
      version: 1,
      scoopRoot: null,
      scoopGlobalRoot: null,
      chocolateyRoot: 'D:\\Choco',
      scoopCachePath: 'E:\\Cache',
      chocolateyCachePath: null
    })
  })
})

describe('validateStoragePath', () => {
  it('accepts a local absolute path', () => {
    expect(validateStoragePath('D:\\Tools\\scoop', CONTEXT)).toEqual({
      ok: true,
      data: 'D:\\Tools\\scoop'
    })
  })

  it('rejects empty, relative, UNC, device and drive-root paths', () => {
    expect(message('   ')).toContain('不能为空')
    expect(message('Tools\\scoop')).toContain('绝对路径')
    expect(message('\\\\server\\share\\scoop')).toContain('UNC')
    expect(message('\\\\?\\D:\\Tools\\scoop')).toContain('UNC')
    expect(message('D:\\')).toContain('盘符根目录')
  })

  it('rejects dot segments, illegal characters, trailing dots and reserved names', () => {
    expect(message('D:\\Tools\\..\\scoop')).toContain('..')
    expect(message('D:\\Tools\\scoop|bad')).toContain('不允许的字符')
    expect(message('D:\\Tools\\scoop.')).toContain('不能以点或空格结尾')
    expect(message('D:\\Tools\\CON')).toContain('保留名')
    expect(message('D:\\Tools\\com1\\cache')).toContain('保留名')
  })

  it('rejects system roots and paths nested inside other package manager roots', () => {
    expect(message('C:\\Windows')).toContain('系统目录根')
    expect(message('C:\\Program Files')).toContain('系统目录根')
    expect(message('C:\\Users\\dev')).toContain('系统目录根')
    expect(message('D:\\Other\\Chocolatey')).toContain('另一个包管理器目录')
    expect(message('D:\\Other\\Chocolatey\\lib')).toContain('不能位于其他包管理器目录内')
  })

  it('rejects paths longer than 180 characters', () => {
    expect(message(`D:\\${'a'.repeat(200)}`)).toContain('180')
  })
})

describe('storage path comparison', () => {
  it('normalizes case, slash direction and trailing separators', () => {
    expect(normalizeStoragePath('D:/Tools/Scoop/')).toBe('d:\\tools\\scoop')
    expect(isSameStoragePath('D:\\Tools\\Scoop', 'd:/tools/scoop/')).toBe(true)
  })

  it('detects descendants without treating siblings as nested', () => {
    expect(isStoragePathNested('D:\\Tools\\Scoop\\apps', 'D:\\Tools\\Scoop')).toBe(true)
    expect(isStoragePathNested('D:\\Tools\\Scoop2', 'D:\\Tools\\Scoop')).toBe(false)
    expect(isStoragePathNested('D:\\Tools\\Scoop', 'D:\\Tools\\Scoop')).toBe(false)
  })
})
