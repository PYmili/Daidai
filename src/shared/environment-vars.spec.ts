// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  isValidEnvironmentName,
  isReservedPathName,
  mergePathEntry,
  removePathEntry,
  splitPathEntries,
  validateEnvironmentValue,
  validatePathEntry
} from './environment-vars'

describe('environment variable validation', () => {
  it('accepts common names and rejects shell-unsafe names', () => {
    expect(isValidEnvironmentName('JAVA_HOME')).toBe(true)
    expect(isValidEnvironmentName('ProgramFiles(x86)')).toBe(true)
    expect(isValidEnvironmentName('_DAIDAI')).toBe(true)
    expect(isValidEnvironmentName('1BAD')).toBe(false)
    expect(isValidEnvironmentName('BAD NAME')).toBe(false)
    expect(isValidEnvironmentName('BAD;NAME')).toBe(false)
    expect(isValidEnvironmentName('')).toBe(false)
  })

  it('validates values and path entries', () => {
    expect(validateEnvironmentValue('C:\\Program Files\\Java')).toBeNull()
    expect(validateEnvironmentValue('a\0b')).not.toBeNull()
    expect(validateEnvironmentValue('x'.repeat(40_000))).not.toBeNull()

    expect(validatePathEntry('C:\\Tools\\bin')).toBeNull()
    expect(validatePathEntry('D:/Tools/bin')).toBeNull()
    expect(validatePathEntry('\\\\server\\share\\bin')).toBeNull()
    expect(validatePathEntry('relative\\bin')).not.toBeNull()
    expect(validatePathEntry('C:\\a;b')).not.toBeNull()
    expect(validatePathEntry('')).not.toBeNull()
  })

  it('splits, merges, and removes PATH entries case-insensitively', () => {
    expect(splitPathEntries('C:\\A;;D:\\B;')).toEqual(['C:\\A', 'D:\\B'])
    expect(splitPathEntries(null)).toEqual([])

    const merged = mergePathEntry(['C:\\A'], 'D:\\B')
    expect(merged).toEqual(['C:\\A', 'D:\\B'])
    expect(mergePathEntry(merged, 'd:\\b')).toEqual(merged)

    expect(removePathEntry(['C:\\A', 'D:\\B'], 'd:\\b')).toEqual(['C:\\A'])
    expect(isReservedPathName('Path')).toBe(true)
    expect(isReservedPathName('PATH')).toBe(true)
    expect(isReservedPathName('GOPATH')).toBe(false)
  })
})
