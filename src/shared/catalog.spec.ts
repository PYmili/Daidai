// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  SOFTWARE_CATALOG,
  SOFTWARE_CATEGORIES,
  findSoftwareItem,
  isSoftwareId,
  type SoftwareCategoryId
} from './catalog'

const CATEGORY_IDS = new Set<SoftwareCategoryId>(SOFTWARE_CATEGORIES.map((category) => category.id))
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/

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

      expect(item.packages[item.defaultProvider]).toBeDefined()
      expect(item.packages.daidai).toBeUndefined()

      if (item.probe !== undefined) {
        expect(SAFE_TOKEN.test(item.probe)).toBe(true)
      }
    }
  })

  it('resolves catalog ids and rejects unknown values', () => {
    expect(findSoftwareItem('git')?.name).toBe('Git')
    expect(findSoftwareItem('missing')).toBeUndefined()
    expect(isSoftwareId('python')).toBe(true)
    expect(isSoftwareId(42)).toBe(false)
  })
})
