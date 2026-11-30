import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ReadinessStrip from './ReadinessStrip.vue'

describe('ReadinessStrip', () => {
  it('renders real scan counts and elevation needs', () => {
    const wrapper = mount(ReadinessStrip, {
      props: {
        installedCount: 4,
        totalCount: 78,
        selectedCount: 3,
        elevationCount: 2
      }
    })

    const text = wrapper.text()

    expect(text).toContain('已安装')
    expect(text).toContain('/ 78')
    expect(text).toContain('未安装')
    expect(text).toContain('74')
    expect(text).toContain('已选')
    expect(text).toContain('3')
    expect(text).toContain('需管理员')
    expect(text).toContain('2')
    expect(text).toContain('UAC')
  })
})
