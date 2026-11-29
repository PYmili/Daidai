<script setup lang="ts">
import { Checkbox } from '@/components/ui/checkbox'
import { formatSize } from '@/lib/format'
import type { SoftwareItem } from '@/data/catalog'

const props = defineProps<{
  item: SoftwareItem
  selected: boolean
}>()

const emit = defineEmits<{ toggle: [id: string] }>()
</script>

<template>
  <div
    class="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 transition-colors md:grid-cols-[18px_minmax(0,1fr)_88px_88px_84px]"
    :class="props.selected ? 'bg-raised/35' : ''"
  >
    <span
      v-if="props.selected"
      class="absolute top-2 bottom-2 left-0 w-px bg-accent"
      aria-hidden="true"
    />

    <Checkbox
      class="row-span-2 self-start md:row-span-1 md:self-center"
      :model-value="props.selected"
      :aria-label="`选择 ${props.item.name}`"
      @update:model-value="emit('toggle', props.item.id)"
    />

    <div class="min-w-0">
      <p class="truncate text-[13px] font-medium text-ink">{{ props.item.name }}</p>
      <p class="truncate text-[13px] text-muted" :title="props.item.description">
        {{ props.item.description }}
      </p>
      <div class="mt-1 flex items-center gap-2 text-[12px] text-muted md:hidden">
        <span class="font-mono">{{ props.item.version }}</span>
        <span aria-hidden="true">·</span>
        <span class="inline-flex items-center gap-1.5">
          <span
            class="size-1.5 rounded-full"
            :class="props.item.installed ? 'bg-positive' : 'bg-control'"
            aria-hidden="true"
          />
          {{ props.item.installed ? '已安装' : '未安装' }}
        </span>
      </div>
    </div>

    <span class="hidden font-mono text-[12px] text-muted tabular-nums md:block">
      {{ props.item.version }}
    </span>
    <span class="hidden text-right font-mono text-[13px] text-muted tabular-nums md:block">
      {{ formatSize(props.item.downloadMb) }}
    </span>
    <span class="hidden md:block">
      <span class="inline-flex items-center gap-1.5 text-[12px] text-muted">
        <span
          class="size-1.5 rounded-full"
          :class="props.item.installed ? 'bg-positive' : 'bg-control'"
          aria-hidden="true"
        />
        {{ props.item.installed ? '已安装' : '未安装' }}
      </span>
    </span>

    <span class="text-right font-mono text-[13px] text-muted tabular-nums md:hidden">
      {{ formatSize(props.item.downloadMb) }}
    </span>
  </div>
</template>
