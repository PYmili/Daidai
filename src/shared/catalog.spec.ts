// @vitest-environment node

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  SOFTWARE_CATALOG,
  SOFTWARE_CATEGORIES,
  findSoftwareItem,
  isSoftwareId,
  type SoftwareCategoryId
} from './catalog'
import { validateDaidaiManifest } from './daidai-manifest'

const CATEGORY_IDS = new Set<SoftwareCategoryId>(SOFTWARE_CATEGORIES.map((category) => category.id))
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/
const DAIDAI_ITEM_IDS = ['7zip', 'cmake', 'uv', 'ninja', 'node-lts'] as const

function readManifest(id: string): ReturnType<typeof validateDaidaiManifest> {
  const path = fileURLToPath(
    new URL(`../../resources/daidai-manifests/${id}.json`, import.meta.url)
  )
  return validateDaidaiManifest(JSON.parse(readFileSync(path, 'utf8')) as unknown)
}

describe('software catalog', () => {
  it('contains a broad, unique catalog', () => {
    expect(SOFTWARE_CATALOG.length).toBeGreaterThanOrEqual(40)

    const ids = SOFTWARE_CATALOG.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)

    const names = SOFTWARE_CATALOG.map((item) => item.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('uses valid categories and safe package references', () => {
    for (const item of SOFTWARE_CATALOG) {
      expect(CATEGORY_IDS.has(item.categoryId)).toBe(true)
      expect(item.description.length).toBeGreaterThan(0)

      const refs = [item.packages.scoop, item.packages.chocolatey].filter(
        (ref) => ref !== undefined
      )
      expect(refs.length).toBeGreaterThan(0)

      for (const ref of refs) {
        expect(SAFE_TOKEN.test(ref.id)).toBe(true)
        if (ref.bucket !== undefined) {
          expect(SAFE_TOKEN.test(ref.bucket)).toBe(true)
        }
      }

      const daidai = item.packages.daidai
      if (daidai !== undefined) {
        expect(SAFE_TOKEN.test(daidai.id)).toBe(true)
        expect(['installer', 'portable']).toContain(daidai.strategy)
        expect(['user', 'machine']).toContain(daidai.scope)
      }

      expect(item.packages[item.defaultProvider]).toBeDefined()

      if (item.probe !== undefined) {
        expect(SAFE_TOKEN.test(item.probe)).toBe(true)
      }
    }
  })

  it('declares Daidai refs consistent with the bundled manifests', () => {
    const daidaiItemIds = SOFTWARE_CATALOG.filter((item) => item.packages.daidai !== undefined).map(
      (item) => item.id
    )

    expect(new Set(daidaiItemIds)).toEqual(new Set(DAIDAI_ITEM_IDS))

    for (const id of DAIDAI_ITEM_IDS) {
      const item = findSoftwareItem(id)
      expect(item?.packages.daidai).toBeDefined()

      const manifest = readManifest(id)
      expect(manifest.ok).toBe(true)
      if (!manifest.ok) {
        continue
      }

      expect(item?.packages.daidai).toEqual({
        id: manifest.manifest.id,
        strategy: manifest.manifest.strategy,
        scope: manifest.manifest.scope
      })
    }
  })

  it('resolves catalog ids and rejects unknown values', () => {
    expect(findSoftwareItem('git')?.name).toBe('Git')
    expect(findSoftwareItem('missing')).toBeUndefined()
    expect(isSoftwareId('python')).toBe(true)
    expect(isSoftwareId(42)).toBe(false)
  })
})
