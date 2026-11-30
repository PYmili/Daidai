import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatLogTime, formatSize, formatSizeParts } from './format'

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

describe('date formatting', () => {
  it('formats log, date and datetime values', () => {
    expect(formatLogTime('2026-11-30T10:05:06.000Z')).toMatch(/\d{2}:\d{2}:\d{2}/)
    expect(formatDate('2026-11-30T10:05:06.000Z')).toContain('2026')
    expect(formatDateTime('2026-11-30T10:05:06.000Z')).toContain('2026')
  })

  it('returns the original value for invalid dates', () => {
    expect(formatLogTime('not-a-date')).toBe('not-a-date')
    expect(formatDate('not-a-date')).toBe('not-a-date')
  })
})
