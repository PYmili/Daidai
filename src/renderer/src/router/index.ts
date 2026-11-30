import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import EnvironmentView from '@/views/EnvironmentView.vue'
import EnvironmentVarsView from '@/views/EnvironmentVarsView.vue'
import MirrorsView from '@/views/MirrorsView.vue'
import PresetsView from '@/views/PresetsView.vue'
import RunLogsView from '@/views/RunLogsView.vue'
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
    component: MirrorsView,
    meta: {
      title: '镜像源',
      description: '修改 Node、pip、Cargo 与 Go 的用户级下载源。'
    } satisfies PageMeta
  },
  {
    path: '/environment',
    name: 'env-vars',
    component: EnvironmentVarsView,
    meta: {
      title: '环境变量',
      description: '管理当前用户的环境变量与 PATH 条目。'
    } satisfies PageMeta
  },
  {
    path: '/presets',
    name: 'presets',
    component: PresetsView,
    meta: {
      title: '配置分享',
      description: '保存、导入或导出配置方案，在新机器上复现环境。'
    } satisfies PageMeta
  },
  {
    path: '/logs',
    name: 'logs',
    component: RunLogsView,
    meta: {
      title: '运行记录',
      description: '查看安装、底座、镜像、环境变量与配置操作的执行记录。'
    } satisfies PageMeta
  },
  {
    path: '/settings',
    name: 'settings',
    component: SettingsView,
    meta: {
      title: '设置',
      description: '包管理底座、检测状态、自动映射与系统信息。'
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
