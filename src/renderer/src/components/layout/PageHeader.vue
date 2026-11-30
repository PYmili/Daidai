<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div class="min-w-0">
      <h1 class="text-[22px] font-semibold tracking-[-0.02em] text-ink lg:text-[26px]">
        {{ title }}
      </h1>
      <p v-if="description" class="mt-1.5 max-w-[78ch] text-[13px] leading-relaxed text-muted">
        {{ description }}
      </p>
    </div>
    <div
      v-if="$slots.actions"
      class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end"
    >
      <slot name="actions" />
    </div>
  </header>
</template>
