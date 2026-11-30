// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  MIRROR_TARGETS,
  activeOptionId,
  findMirrorOption,
  findMirrorTarget,
  isMirrorTargetId
} from './mirrors'

describe('mirror definitions', () => {
  it('has unique targets and options with an official option', () => {
    const ids = MIRROR_TARGETS.map((target) => target.id)
    expect(new Set(ids).size).toBe(ids.length)

    for (const target of MIRROR_TARGETS) {
      const optionIds = target.options.map((option) => option.id)
      expect(new Set(optionIds).size).toBe(optionIds.length)
      expect(optionIds).toContain(target.officialOptionId)
      expect(findMirrorOption(target, target.officialOptionId)).toBeDefined()
    }
  })

  it('detects the active option from a normalized value', () => {
    const node = findMirrorTarget('node')

    expect(activeOptionId(node, 'https://registry.npmmirror.com/')).toBe('npmmirror')
    expect(activeOptionId(node, ' https://registry.npmjs.org/ ')).toBe('official')
    expect(activeOptionId(node, 'https://example.com/custom')).toBeNull()
    expect(activeOptionId(node, null)).toBeNull()
  })

  it('guards target ids', () => {
    expect(isMirrorTargetId('pip')).toBe(true)
    expect(isMirrorTargetId('maven')).toBe(false)
    expect(findMirrorTarget('go').id).toBe('go')
  })
})
