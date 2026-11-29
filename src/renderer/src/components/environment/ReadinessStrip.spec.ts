import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ReadinessStrip from './ReadinessStrip.vue'

describe('ReadinessStrip', () => {
  it('renders the computed summary values', () => {
    const wrapper = mount(ReadinessStrip, {
      props: {
        installedCount: 4,
        totalCount: 14,
        selectedCount: 4,
        downloadMb: 370
      }
    })

    const text = wrapper.text()

    expect(text).toContain('已安装')
    expect(text).toContain('/ 14')
    expect(text).toContain('未安装')
    expect(text).toContain('已选')
    expect(text).toContain('370')
    expect(text).toContain('MB')
  })
})
