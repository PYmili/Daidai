<script setup lang="ts">
import { Search, X } from 'lucide-vue-next'
import { Input } from '@/components/ui/input'
import type { StatusFilter } from '@/stores/environment'

const props = defineProps<{
  query: string
  statusFilter: StatusFilter
  counts: Record<StatusFilter, number>
}>()

const emit = defineEmits<{
  'update:query': [value: string]
  'update:status-filter': [value: StatusFilter]
}>()

const filters: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'missing', label: '未安装' },
  { value: 'installed', label: '已安装' }
]
</script>

<template>
  <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div
      class="flex items-center gap-5 overflow-x-auto overflow-y-hidden border-b border-rule sm:overflow-visible"
      role="group"
      aria-label="按安装状态筛选"
    >
      <button
        v-for="filter in filters"
        :key="filter.value"
        type="button"
        class="relative shrink-0 pt-0.5 pb-2 text-[13px] whitespace-nowrap transition-colors"
        :class="props.statusFilter === filter.value ? 'text-ink' : 'text-muted hover:text-ink'"
        :aria-pressed="props.statusFilter === filter.value"
        @click="emit('update:status-filter', filter.value)"
      >
        {{ filter.label }}
        <span class="ml-1.5 font-mono text-[12px] text-muted">{{ counts[filter.value] }}</span>
        <span
          v-if="props.statusFilter === filter.value"
          class="absolute right-0 -bottom-px left-0 h-0.5 bg-accent"
          aria-hidden="true"
        />
      </button>
    </div>

    <div class="relative w-full sm:w-[280px]">
      <Search
        class="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      <Input
        name="software-search"
        :model-value="props.query"
        type="text"
        class="pr-9 pl-9"
        placeholder="搜索名称、说明或包名"
        aria-label="搜索软件"
        @update:model-value="emit('update:query', String($event))"
      />
      <button
        v-if="props.query"
        type="button"
        class="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
        aria-label="清除搜索"
        @click="emit('update:query', '')"
      >
        <X class="size-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
