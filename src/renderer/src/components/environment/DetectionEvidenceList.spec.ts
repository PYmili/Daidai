import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import DetectionEvidenceList from './DetectionEvidenceList.vue'
import type { DetectionEvidence } from '@shared/environment-scan'

const EVIDENCE: DetectionEvidence[] = [
  {
    source: 'uninstall-registry',
    provider: null,
    name: 'VLC media player',
    version: '3.0.20',
    path: 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe',
    detail: 'VideoLAN'
  },
  {
    source: 'uninstall-registry',
    provider: null,
    name: 'VLC media player',
    version: '3.0.20',
    path: 'C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe',
    detail: 'VideoLAN'
  },
  {
    source: 'package-manager',
    provider: 'scoop',
    name: 'vlc',
    version: '3.0.20',
    path: null,
    detail: null
  }
]

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ')
}

describe('DetectionEvidenceList', () => {
  it('starts collapsed and exposes an accessible disclosure trigger', () => {
    const wrapper = mount(DetectionEvidenceList, {
      props: { evidence: EVIDENCE, itemName: 'VLC' }
    })

    const trigger = wrapper.get('button')

    expect(trigger.text()).toContain('检测依据（3）')
    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[role="region"]').exists()).toBe(false)
  })

  it('expands to show the summary and grouped evidence rows', async () => {
    const wrapper = mount(DetectionEvidenceList, {
      props: { evidence: EVIDENCE, itemName: 'VLC' }
    })

    const trigger = wrapper.get('button')
    await trigger.trigger('click')

    const region = wrapper.get('[role="region"]')
    const text = normalize(region.text())

    expect(trigger.text()).toContain('收起检测依据')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(trigger.attributes('aria-controls')).toBe(region.attributes('id'))
    expect(region.attributes('aria-labelledby')).toBe(trigger.attributes('id'))
    expect(text).toContain('3 条依据')
    expect(text).toContain('主来源：Scoop')
    expect(text).toContain('Scoop')
    expect(text).toContain('系统安装')
    expect(text).toContain('vlc')
    expect(text).toContain('VLC media player')
    expect(text).toContain('3.0.20')
    expect(text).toContain('C:\\Program Files\\VideoLAN\\VLC\\vlc.exe')
    expect(text).toContain('另有 1 条记录')
  })

  it('shows multiple package manager providers separately', async () => {
    const wrapper = mount(DetectionEvidenceList, {
      props: {
        evidence: [
          ...EVIDENCE,
          {
            source: 'package-manager',
            provider: 'chocolatey',
            name: 'vlc',
            version: '3.0.21',
            path: null,
            detail: null
          }
        ],
        itemName: 'VLC'
      }
    })

    await wrapper.get('button').trigger('click')
    const text = normalize(wrapper.get('[role="region"]').text())

    expect(text).toContain('Scoop')
    expect(text).toContain('Chocolatey')
  })

  it('shows an empty state when the scan returned no evidence', async () => {
    const wrapper = mount(DetectionEvidenceList, {
      props: { evidence: [], itemName: 'VLC' }
    })

    expect(wrapper.get('button').text()).toContain('检测依据（0）')
    await wrapper.get('button').trigger('click')

    const text = normalize(wrapper.get('[role="region"]').text())
    expect(text).toContain('本次扫描未返回检测依据。')
    expect(text).not.toContain('主来源')
  })
})
