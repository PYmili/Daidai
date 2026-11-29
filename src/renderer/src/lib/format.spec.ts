import { describe, expect, it } from 'vitest'
import { formatSize, formatSizeParts } from './format'

describe('formatSize', () => {
  it('keeps megabytes below 1024', () => {
    expect(formatSizeParts(370)).toEqual({ value: '370', unit: 'MB' })
    expect(formatSize(370)).toBe('370 MB')
  })

  it('switches to gigabytes at 1024 MB', () => {
    expect(formatSizeParts(1264)).toEqual({ value: '1.2', unit: 'GB' })
    expect(formatSize(1024)).toBe('1.0 GB')
  })
})
