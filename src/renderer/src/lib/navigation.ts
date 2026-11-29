import type { Component } from 'vue'
import { Globe2, ListChecks, ScrollText, Settings, Share2, Variable } from 'lucide-vue-next'

export interface NavItem {
  readonly label: string
  readonly path: string
  readonly icon: Component
}

export const PRIMARY_NAV: readonly NavItem[] = [
  { label: '环境配置', path: '/', icon: ListChecks },
  { label: '镜像源', path: '/mirrors', icon: Globe2 },
  { label: '环境变量', path: '/environment', icon: Variable },
  { label: '配置分享', path: '/presets', icon: Share2 },
  { label: '运行记录', path: '/logs', icon: ScrollText }
]

export const SECONDARY_NAV: readonly NavItem[] = [
  { label: '设置', path: '/settings', icon: Settings }
]
