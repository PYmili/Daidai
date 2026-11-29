import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import EnvironmentView from '@/views/EnvironmentView.vue'
import PlaceholderView from '@/views/PlaceholderView.vue'
import SettingsView from '@/views/SettingsView.vue'

export interface PageMeta {
  readonly title: string
  readonly description: string
}

const routes: readonly RouteRecordRaw[] = [
  {
    path: '/',
    name: 'environment',
    component: EnvironmentView,
    meta: {
      title: '环境配置',
      description: '选择要安装的软件，生成这台机器的配置清单。'
    } satisfies PageMeta
  },
  {
    path: '/mirrors',
    name: 'mirrors',
    component: PlaceholderView,
    meta: {
      title: '镜像源',
      description: '为 npm、PyPI、Cargo 等包管理器设置国内下载源。'
    } satisfies PageMeta
  },
  {
    path: '/environment',
    name: 'env-vars',
    component: PlaceholderView,
    meta: {
      title: '环境变量',
      description: '管理 PATH 与开发工具所需的基础环境变量。'
    } satisfies PageMeta
  },
  {
    path: '/presets',
    name: 'presets',
    component: PlaceholderView,
    meta: {
      title: '配置分享',
      description: '导入或导出配置方案，在新机器上复现同一套环境。'
    } satisfies PageMeta
  },
  {
    path: '/logs',
    name: 'logs',
    component: PlaceholderView,
    meta: {
      title: '运行记录',
      description: '查看安装、镜像和配置写入的执行记录。'
    } satisfies PageMeta
  },
  {
    path: '/settings',
    name: 'settings',
    component: SettingsView,
    meta: {
      title: '设置',
      description: '包管理底座、检测状态与默认选择。'
    } satisfies PageMeta
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

export const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.afterEach((to) => {
  const title = to.meta.title

  document.title = typeof title === 'string' ? `${title} · Daidai` : 'Daidai'
})
