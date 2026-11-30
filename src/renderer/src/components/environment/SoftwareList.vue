<script setup lang="ts">
import { computed } from 'vue'
import SoftwareRow from './SoftwareRow.vue'
import { EmptyState } from '@/components/ui/empty-state'
import type { SoftwareItem } from '@shared/catalog'
import { useEnvironmentStore } from '@/stores/environment'
import { usePackageManagersStore } from '@/stores/package-managers'

const store = useEnvironmentStore()
const managerStore = usePackageManagersStore()

const emit = defineEmits<{
  settings: [item: SoftwareItem]
}>()

const scanPending = computed(() => managerStore.loading && !managerStore.hasDetected)
const scanUnavailable = computed(() => !managerStore.detectionAvailable && !managerStore.loading)
</script>

<template>
  <div>
    <div
      v-if="store.groups.length > 0"
      class="mt-4 hidden grid-cols-[18px_minmax(0,1fr)_104px_112px_140px_40px] items-center gap-x-3 px-3 pb-1 text-[12px] text-muted md:grid"
    >
      <span aria-hidden="true"></span>
      <span>软件</span>
      <span>安装底座</span>
      <span>版本</span>
      <span>状态 / 来源</span>
      <span class="sr-only">设置</span>
    </div>

    <EmptyState
      v-if="store.groups.length === 0"
      title="没有匹配的软件。"
      description="换一个关键词，或清除当前的安装状态筛选。"
    >
      <button
        type="button"
        class="text-[13px] text-muted underline underline-offset-4 transition-colors hover:text-ink"
        @click="store.clearFilters()"
      >
        清除筛选
      </button>
    </EmptyState>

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
          {{ group.allSelected ? '取消全选' : '全选未安装' }}
        </button>
      </div>

      <div class="divide-y divide-rule">
        <SoftwareRow
          v-for="item in group.items"
          :key="item.id"
          :item="item"
          :selected="store.isSelected(item.id)"
          :installed="managerStore.installedFor(item.id)"
          :resolution="store.resolutionFor(item)"
          :settings="store.getSettings(item.id)"
          :scan-pending="scanPending"
          :scan-unavailable="scanUnavailable"
          @toggle="store.toggle($event)"
          @settings="emit('settings', $event)"
        />
      </div>
    </section>

    <p class="mt-4 text-[12px] leading-relaxed text-muted">
      已安装状态来自包管理器列表、PATH、Windows 卸载注册表、App
      Paths、开始菜单与已知安装目录；点开逐项设置查看检测依据。
    </p>
  </div>
</template>
