<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'

defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
</script>

<template>
  <div class="relative">
    <select
      v-bind="$attrs"
      v-model="model"
      class="h-9 w-full appearance-none rounded-[4px] border border-control bg-surface px-3 pr-8 text-[13px] text-ink transition-colors hover:border-muted focus:border-accent disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-surface [&>option]:text-ink"
    >
      <slot />
    </select>
    <ChevronDown
      class="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted"
      aria-hidden="true"
    />
  </div>
</template>
