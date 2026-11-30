import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SoftwareRow from './SoftwareRow.vue'
import { SOFTWARE_CATALOG, type SoftwareItem } from '@shared/catalog'
import type { InstalledSoftware } from '@shared/environment-scan'
import type { PackageResolution } from '@shared/package-managers'
import { DEFAULT_SOFTWARE_SETTINGS } from '@shared/software-settings'

const RESOLUTION: PackageResolution = {
  ok: true,
  provider: 'chocolatey',
  packageRef: { id: 'vlc' },
  requiresElevation: true,
  fallbackUsed: false,
  reason: 'auto'
}

function findItem(): SoftwareItem {
  const item = SOFTWARE_CATALOG.find((candidate) => candidate.id === 'vlc')
  if (item === undefined) {
    throw new Error('VLC is missing from the software catalog fixture')
  }
  return item
}

function isCheckboxDisabled(attributes: Record<string, string>): boolean {
  return attributes.disabled !== undefined || attributes['data-disabled'] !== undefined
}

describe('SoftwareRow', () => {
  it('shows the primary detection source, evidence version and disables selection', () => {
    const installed: InstalledSoftware[] = [
      {
        itemId: 'vlc',
        provider: null,
        version: null,
        source: 'uninstall-registry',
        evidence: [
          {
            source: 'uninstall-registry',
            provider: null,
            name: 'VLC media player',
            version: '3.0.20',
            path: 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe',
            detail: 'VideoLAN'
          }
        ]
      }
    ]

    const wrapper = mount(SoftwareRow, {
      props: {
        item: findItem(),
        selected: false,
        installed,
        resolution: RESOLUTION,
        settings: DEFAULT_SOFTWARE_SETTINGS,
        scanPending: false,
        scanUnavailable: false
      }
    })

    expect(wrapper.text()).toContain('已安装 · 系统安装')
    expect(wrapper.text()).toContain('3.0.20')
    expect(wrapper.find('[title*="VLC media player"]').exists()).toBe(true)
    expect(isCheckboxDisabled(wrapper.get('[role="checkbox"]').attributes())).toBe(true)
    expect(wrapper.get('[role="checkbox"]').attributes('title')).toContain('无法在应用内升级或卸载')
  })

  it('shows the missing state with the configured version and allows selection', () => {
    const wrapper = mount(SoftwareRow, {
      props: {
        item: findItem(),
        selected: false,
        installed: [],
        resolution: RESOLUTION,
        settings: DEFAULT_SOFTWARE_SETTINGS,
        scanPending: false,
        scanUnavailable: false
      }
    })

    expect(wrapper.text()).toContain('未安装')
    expect(wrapper.text()).toContain('最新版')
    expect(isCheckboxDisabled(wrapper.get('[role="checkbox"]').attributes())).toBe(false)
  })
})
