// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  PRESET_SCHEMA_VERSION,
  buildPresetFromRequest,
  normalizePresetName,
  validatePreset,
  validatePresetStore
} from './presets'
import { DEFAULT_SOFTWARE_SETTINGS } from './software-settings'

const now = '2026-11-30T10:00:00.000Z'

const validPreset = {
  version: PRESET_SCHEMA_VERSION,
  id: 'preset-1',
  name: '前端环境',
  createdAt: now,
  updatedAt: now,
  providerPreference: 'auto',
  software: [
    { itemId: 'node-lts', provider: 'auto', version: '', scope: 'user' },
    { itemId: 'pnpm', provider: 'scoop', version: '10.12.1', scope: 'user' }
  ],
  mirrors: [{ targetId: 'node', optionId: 'npmmirror' }]
}

describe('presets', () => {
  it('validates a complete preset', () => {
    const result = validatePreset(validPreset)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.preset.name).toBe('前端环境')
      expect(result.preset.software).toHaveLength(2)
      expect(result.preset.mirrors).toEqual([{ targetId: 'node', optionId: 'npmmirror' }])
    }
  })

  it('rejects malformed presets', () => {
    expect(validatePreset(null).ok).toBe(false)
    expect(validatePreset({ ...validPreset, version: 2 }).ok).toBe(false)
    expect(validatePreset({ ...validPreset, name: '' }).ok).toBe(false)
    expect(
      validatePreset({
        ...validPreset,
        software: [{ itemId: 'missing', provider: 'auto', version: '', scope: 'user' }]
      }).ok
    ).toBe(false)
    expect(
      validatePreset({
        ...validPreset,
        software: [{ itemId: 'git', provider: 'scoop', version: '1;calc', scope: 'user' }]
      }).ok
    ).toBe(false)
    expect(
      validatePreset({
        ...validPreset,
        software: [
          { itemId: 'git', provider: 'auto', version: '', scope: 'user' },
          { itemId: 'git', provider: 'auto', version: '', scope: 'user' }
        ]
      }).ok
    ).toBe(false)
    expect(
      validatePreset({
        ...validPreset,
        mirrors: [{ targetId: 'node', optionId: 'missing' }]
      }).ok
    ).toBe(false)
  })

  it('builds a preset from a create request', () => {
    const preset = buildPresetFromRequest(
      {
        name: '  后端环境  ',
        providerPreference: 'scoop',
        software: [
          { itemId: 'git', settings: { ...DEFAULT_SOFTWARE_SETTINGS, version: '2.50.1' } }
        ],
        mirrors: [{ targetId: 'pip', optionId: 'tuna' }]
      },
      'preset-2',
      now
    )

    expect(preset.name).toBe('后端环境')
    expect(preset.software).toEqual([
      { itemId: 'git', provider: 'auto', version: '2.50.1', scope: 'user' }
    ])
    expect(validatePreset(preset).ok).toBe(true)
    expect(normalizePresetName('')).toBeNull()
  })

  it('validates a preset store and skips corrupted entries', () => {
    expect(
      validatePresetStore({ version: 1, presets: [validPreset, { broken: true }] })
    ).toHaveLength(1)
    expect(validatePresetStore({ presets: [] })).toBeNull()
  })
})
