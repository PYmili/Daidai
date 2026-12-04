// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  EMPTY_MANUAL_INSTALLED_STORE,
  MANUAL_INSTALLED_VERSION,
  isManualInstalledStore,
  parseManualInstalledSetRequest,
  parseManualInstalledStore,
  serializeManualInstalledStore,
  withManualInstalled
} from './manual-installed'

describe('manual installed store parsing', () => {
  it('accepts a valid store and tolerates unknown fields', () => {
    const value = { version: MANUAL_INSTALLED_VERSION, itemIds: ['zig', 'cmake'], extra: true }

    expect(isManualInstalledStore(value)).toBe(true)
    expect(parseManualInstalledStore(value)).toEqual({ version: 1, itemIds: ['zig', 'cmake'] })
  })

  it('falls back to an empty store for invalid input', () => {
    for (const value of [
      null,
      undefined,
      [],
      {},
      { version: 2, itemIds: ['zig'] },
      { version: 1, itemIds: 'zig' },
      { version: 1, itemIds: [1] }
    ]) {
      expect(parseManualInstalledStore(value)).toEqual(EMPTY_MANUAL_INSTALLED_STORE)
      expect(isManualInstalledStore(value)).toBe(false)
    }
  })

  it('trims, drops invalid entries and deduplicates item ids', () => {
    expect(
      parseManualInstalledStore({
        version: 1,
        itemIds: [' zig ', '', 'zig', 42, 'cmake']
      })
    ).toEqual({ version: 1, itemIds: ['zig', 'cmake'] })
  })
})

describe('manual installed store serialization', () => {
  it('round-trips through JSON with a trailing newline', () => {
    const store = { version: MANUAL_INSTALLED_VERSION, itemIds: ['zig', 'cmake'] } as const
    const serialized = serializeManualInstalledStore(store)

    expect(serialized.endsWith('\n')).toBe(true)
    expect(parseManualInstalledStore(JSON.parse(serialized))).toEqual(store)
  })
})

describe('withManualInstalled', () => {
  it('adds and removes marks idempotently', () => {
    const empty = { version: MANUAL_INSTALLED_VERSION, itemIds: [] } as const

    const marked = withManualInstalled(empty, 'zig', true)
    expect(marked.itemIds).toEqual(['zig'])
    expect(withManualInstalled(marked, 'zig', true).itemIds).toEqual(['zig'])

    const withTwo = withManualInstalled(marked, 'cmake', true)
    expect(withTwo.itemIds).toEqual(['zig', 'cmake'])

    const removed = withManualInstalled(withTwo, 'zig', false)
    expect(removed.itemIds).toEqual(['cmake'])
    expect(withManualInstalled(removed, 'zig', false).itemIds).toEqual(['cmake'])
  })

  it('ignores an empty item id', () => {
    const store = { version: MANUAL_INSTALLED_VERSION, itemIds: ['zig'] } as const

    expect(withManualInstalled(store, '  ', true)).toEqual(store)
  })
})

describe('parseManualInstalledSetRequest', () => {
  it('accepts a trimmed item id with a boolean', () => {
    expect(parseManualInstalledSetRequest({ itemId: ' zig ', installed: true })).toEqual({
      itemId: 'zig',
      installed: true
    })
  })

  it('rejects malformed requests', () => {
    for (const value of [
      null,
      'zig',
      {},
      { itemId: '', installed: true },
      { itemId: '  ', installed: true },
      { itemId: 'zig' },
      { itemId: 'zig', installed: 'true' }
    ]) {
      expect(parseManualInstalledSetRequest(value)).toBeNull()
    }
  })
})
