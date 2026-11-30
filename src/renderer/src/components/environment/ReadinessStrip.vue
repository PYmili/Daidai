<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  installedCount: number
  totalCount: number
  selectedCount: number
  elevationCount: number
  unmanagedCount: number
}>()

const managedCount = computed(() => Math.max(0, props.installedCount - props.unmanagedCount))
</script>

<template>
  <dl
    class="grid grid-cols-2 gap-px overflow-hidden border-y border-border-soft bg-border-soft sm:grid-cols-4"
  >
    <div class="bg-ground px-4 py-3">
      <dt class="text-[12px] text-muted">已安装</dt>
      <dd class="mt-1 font-mono text-[20px] leading-none text-ink tabular-nums">
        <span class="block">
          {{ installedCount }}<span class="ml-1 text-[12px] text-muted">/ {{ totalCount }}</span>
        </span>
        <span class="sr-only">
          已安装 {{ installedCount }} 项，其中未托管 {{ unmanagedCount }} 项，包管理
          {{ managedCount }} 项
        </span>
        <span
          class="mt-1 flex flex-wrap gap-x-2 font-sans text-[11px] leading-relaxed font-normal text-muted"
        >
          <span>未托管 {{ unmanagedCount }}</span>
          <span aria-hidden="true">·</span>
          <span>包管理 {{ managedCount }}</span>
        </span>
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
      <dt class="text-[12px] text-muted">需管理员</dt>
      <dd class="mt-1 flex items-baseline gap-1.5">
        <span class="font-mono text-[20px] leading-none text-ink tabular-nums">
          {{ elevationCount }}
        </span>
        <span v-if="elevationCount > 0" class="text-[12px] text-warning">UAC</span>
      </dd>
    </div>
  </dl>
</template>
