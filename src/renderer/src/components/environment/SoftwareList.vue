<script setup lang="ts">
import { computed } from 'vue'
import SoftwareRow from './SoftwareRow.vue'
import { SOFTWARE_CATALOG, type SoftwareItem } from '@/data/catalog'
import { useEnvironmentStore } from '@/stores/environment'
import { usePackageManagersStore } from '@/stores/package-managers'
import { resolvePackageProvider } from '@shared/package-resolution'
import type { PackageProviderId, PackageResolution } from '@shared/package-managers'

const store = useEnvironmentStore()
const managerStore = usePackageManagersStore()

const resolutions = computed(() => {
  const map = new Map<string, PackageResolution>()

  for (const item of SOFTWARE_CATALOG) {
    map.set(item.id, resolvePackageProvider(item, managerStore.preference))
  }

  return map
})

const PROVIDER_LABELS: Record<PackageProviderId, string> = {
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

function providerLabel(provider: PackageProviderId): string {
  return PROVIDER_LABELS[provider]
}

function providerProps(item: SoftwareItem): {
  providerLabel: string
  providerRequiresElevation: boolean
  providerUnavailable: boolean
} {
  const resolution = resolutions.value.get(item.id)

  if (resolution === undefined || !resolution.ok) {
    return {
      providerLabel: '不可用',
      providerRequiresElevation: false,
      providerUnavailable: true
    }
  }

  return {
    providerLabel: providerLabel(resolution.provider),
    providerRequiresElevation: resolution.requiresElevation,
    providerUnavailable: false
  }
}
</script>

<template>
  <div>
    <div
      v-if="store.groups.length > 0"
      class="mt-4 hidden grid-cols-[18px_minmax(0,1fr)_88px_88px_84px_84px] items-center gap-x-3 px-3 pb-1 text-[12px] text-muted md:grid"
    >
      <span aria-hidden="true"></span>
      <span>软件</span>
      <span>版本</span>
      <span class="text-right">下载</span>
      <span>底座</span>
      <span>状态</span>
    </div>

    <div
      v-if="store.groups.length === 0"
      class="border border-dashed border-control px-4 py-8 text-center"
    >
      <p class="text-[13px] text-ink">没有匹配的软件。</p>
      <p class="mt-1 text-[13px] text-muted">换一个关键词，或清除当前的安装状态筛选。</p>
      <button
        type="button"
        class="mt-3 text-[13px] text-muted underline underline-offset-4 transition-colors hover:text-ink"
        @click="store.clearFilters()"
      >
        清除筛选
      </button>
    </div>

    <section
      v-for="group in store.groups"
      :key="group.categoryId"
      class="mt-6 first:mt-4"
      :aria-labelledby="`software-group-${group.categoryId}`"
    >
      <div class="flex items-center justify-between gap-3 border-b border-rule pb-2">
        <h2 :id="`software-group-${group.categoryId}`" class="text-[14px] font-semibold text-ink">
          {{ group.label }}
          <span class="ml-1 font-mono text-[12px] font-normal text-muted">
            {{ group.items.length }}
          </span>
        </h2>
        <button
          type="button"
          class="text-[12px] text-muted transition-colors hover:text-ink"
          :aria-pressed="group.allSelected"
          @click="store.toggleCategory(group.categoryId)"
        >
          {{ group.allSelected ? '取消全选' : '全选' }}
        </button>
      </div>

      <div class="divide-y divide-rule">
        <SoftwareRow
          v-for="item in group.items"
          :key="item.id"
          :item="item"
          :selected="store.isSelected(item.id)"
          v-bind="providerProps(item)"
          @toggle="store.toggle($event)"
        />
      </div>
    </section>

    <p class="mt-4 text-[12px] text-muted">示例数据 · 接入系统探测后自动更新</p>
  </div>
</template>
