import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ReadinessStrip from './ReadinessStrip.vue'

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ')
}

describe('ReadinessStrip', () => {
  it('renders real scan counts, unmanaged split and elevation needs', () => {
    const wrapper = mount(ReadinessStrip, {
      props: {
        installedCount: 4,
        totalCount: 78,
        selectedCount: 3,
        elevationCount: 2,
        unmanagedCount: 1
      }
    })

    const text = normalize(wrapper.text())

    expect(text).toContain('已安装')
    expect(text).toContain('/ 78')
    expect(text).toContain('未安装')
    expect(text).toContain('74')
    expect(text).toContain('已选')
    expect(text).toContain('3')
    expect(text).toContain('需管理员')
    expect(text).toContain('2')
    expect(text).toContain('UAC')
    expect(text).toContain('未托管 1')
    expect(text).toContain('包管理 3')
    expect(text).toContain('已安装 4 项，其中未托管 1 项，包管理 3 项')
  })

  it('keeps the unmanaged split at zero', () => {
    const wrapper = mount(ReadinessStrip, {
      props: {
        installedCount: 0,
        totalCount: 78,
        selectedCount: 0,
        elevationCount: 0,
        unmanagedCount: 0
      }
    })

    const text = normalize(wrapper.text())

    expect(text).toContain('未托管 0')
    expect(text).toContain('包管理 0')
    expect(text).toContain('已安装 0 项，其中未托管 0 项，包管理 0 项')
  })
})
