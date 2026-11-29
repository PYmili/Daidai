<script setup lang="ts">
import { computed } from 'vue'
import { formatSizeParts } from '@/lib/format'

const props = defineProps<{
  installedCount: number
  totalCount: number
  selectedCount: number
  downloadMb: number
}>()

const download = computed(() => formatSizeParts(props.downloadMb))
</script>

<template>
  <dl
    class="grid grid-cols-2 gap-px overflow-hidden border-y border-border-soft bg-border-soft sm:grid-cols-4"
  >
    <div class="bg-ground px-4 py-3">
      <dt class="text-[12px] text-muted">已安装</dt>
      <dd class="mt-1 font-mono text-[20px] leading-none text-ink tabular-nums">
        {{ installedCount }}<span class="ml-1 text-[12px] text-muted">/ {{ totalCount }}</span>
      </dd>
    </div>
    <div class="bg-ground px-4 py-3">
      <dt class="text-[12px] text-muted">未安装</dt>
      <dd class="mt-1 font-mono text-[20px] leading-none text-ink tabular-nums">
        {{ totalCount - installedCount }}
      </dd>
    </div>
    <div class="bg-ground px-4 py-3">
      <dt class="text-[12px] text-muted">已选</dt>
      <dd class="mt-1 font-mono text-[20px] leading-none text-ink tabular-nums">
        {{ selectedCount }}
      </dd>
    </div>
    <div class="bg-ground px-4 py-3">
      <dt class="text-[12px] text-muted">预计下载</dt>
      <dd class="mt-1 font-mono text-[20px] leading-none text-ink tabular-nums">
        {{ download.value }}<span class="ml-1 text-[12px] text-muted">{{ download.unit }}</span>
      </dd>
    </div>
  </dl>
</template>
