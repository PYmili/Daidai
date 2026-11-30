<script setup lang="ts">
import { computed } from 'vue'
import { Monitor } from 'lucide-vue-next'
import AppMark from './AppMark.vue'
import SidebarNavLink from './SidebarNavLink.vue'
import { PRIMARY_NAV, SECONDARY_NAV } from '@/lib/navigation'
import { usePackageManagersStore } from '@/stores/package-managers'

const emit = defineEmits<{ navigate: [] }>()

const store = usePackageManagersStore()
const electronVersions = window.electron?.process?.versions

const machineName = computed(() => {
  if (store.system !== null) {
    return store.system.hostname
  }

  return store.loading ? '正在检测…' : '未检测本机'
})

const machineMeta = computed(() => {
  if (store.system !== null) {
    return `${store.system.osName} · ${store.system.arch}`
  }

  return 'Windows'
})

const statusLine = computed(() => {
  if (!store.detectionAvailable && !store.loading) {
    return '浏览器预览 · 只读'
  }

  if (store.loading) {
    return '正在检测本机环境'
  }

  if (!store.hasDetected) {
    return '尚未完成检测'
  }

  return `${store.installedItemCount} 项软件已安装`
})
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex items-center gap-2.5 px-1">
      <AppMark :size="26" class="text-accent" />
      <div class="min-w-0">
        <p class="text-[15px] leading-tight font-semibold tracking-[-0.01em]">Daidai</p>
        <p class="text-[12px] leading-tight text-muted">Windows 环境装配</p>
      </div>
    </div>

    <div class="mt-5 flex items-center gap-2 rounded-[4px] border border-border-soft px-3 py-2">
      <Monitor class="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      <div class="min-w-0">
        <p class="truncate text-[12px] leading-tight font-medium">{{ machineName }}</p>
        <p class="truncate text-[12px] leading-tight text-muted">{{ machineMeta }}</p>
      </div>
    </div>

    <nav class="mt-6" aria-label="主导航">
      <p class="px-1 text-[12px] font-medium text-muted">工作台</p>
      <ul class="mt-2 space-y-0.5">
        <li v-for="item in PRIMARY_NAV" :key="item.path">
          <SidebarNavLink :item="item" @navigate="emit('navigate')" />
        </li>
      </ul>
    </nav>

    <div class="mt-auto space-y-4 pt-6">
      <nav aria-label="辅助导航">
        <ul class="space-y-0.5">
          <li v-for="item in SECONDARY_NAV" :key="item.path">
            <SidebarNavLink :item="item" @navigate="emit('navigate')" />
          </li>
        </ul>
      </nav>

      <div class="border-t border-rule px-1 pt-3">
        <p class="font-mono text-[12px] leading-relaxed text-muted">
          <template v-if="electronVersions">
            Electron {{ electronVersions.electron }} · Chromium {{ electronVersions.chrome }}
          </template>
          <template v-else>浏览器预览</template>
        </p>
        <p class="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
          <span
            class="size-1.5 shrink-0 rounded-full"
            :class="store.hasDetected ? 'bg-positive' : 'bg-control'"
            aria-hidden="true"
          />
          {{ statusLine }}
        </p>
      </div>
    </div>
  </div>
</template>
