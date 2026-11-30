// @vitest-environment node

import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CreatePresetRequest } from '@shared/presets'
import { DEFAULT_SOFTWARE_SETTINGS } from '@shared/software-settings'
import { createPreset, deletePreset, exportPreset, importPreset, listPresets } from './presets'

let root = ''

function request(name = '前端环境'): CreatePresetRequest {
  return {
    name,
    providerPreference: 'auto',
    software: [
      {
        itemId: 'node-lts',
        settings: { ...DEFAULT_SOFTWARE_SETTINGS, version: '24.11.0' }
      },
      {
        itemId: 'pnpm',
        settings: { ...DEFAULT_SOFTWARE_SETTINGS, provider: 'scoop' }
      }
    ],
    mirrors: [{ targetId: 'node', optionId: 'npmmirror' }]
  }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daidai-presets-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('preset storage', () => {
  it('creates, lists, and deletes presets', async () => {
    const created = await createPreset(root, request())
    expect(created.software).toHaveLength(2)

    const list = await listPresets(root)
    expect(list).toHaveLength(1)
    expect(list[0]?.name).toBe('前端环境')

    await deletePreset(root, created.id)
    expect(await listPresets(root)).toEqual([])
  })

  it('deduplicates names', async () => {
    await createPreset(root, request())
    const second = await createPreset(root, request())

    expect(second.name).toBe('前端环境 (2)')
  })

  it('exports and imports a preset with a new id and unique name', async () => {
    const created = await createPreset(root, request())
    const file = join(root, 'exported.json')
    await exportPreset(root, created.id, file)

    const imported = await importPreset(root, file)
    expect(imported.id).not.toBe(created.id)
    expect(imported.name).toBe('前端环境 (2)')
    expect(await listPresets(root)).toHaveLength(2)
  })

  it('rejects corrupted imports and duplicate software entries', async () => {
    const file = join(root, 'broken.json')
    await writeFile(file, '{not json', 'utf8')
    await expect(importPreset(root, file)).rejects.toThrow(/JSON/)

    await expect(
      createPreset(root, {
        ...request(),
        software: [
          { itemId: 'git', settings: DEFAULT_SOFTWARE_SETTINGS },
          { itemId: 'git', settings: DEFAULT_SOFTWARE_SETTINGS }
        ]
      })
    ).rejects.toThrow(/重复/)
  })
})
