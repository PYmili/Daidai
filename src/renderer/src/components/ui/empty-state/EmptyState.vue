<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <div
    class="flex min-h-[180px] flex-col items-start justify-center gap-2 border border-dashed border-control px-6 py-8"
  >
    <p class="text-[13px] font-medium text-ink">{{ title }}</p>
    <p v-if="description" class="max-w-[62ch] text-[13px] leading-relaxed text-muted">
      {{ description }}
    </p>
    <div v-if="$slots.default" class="mt-2">
      <slot />
    </div>
  </div>
</template>
