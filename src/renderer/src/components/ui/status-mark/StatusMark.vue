<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    tone?: 'positive' | 'negative' | 'warning' | 'muted' | 'accent'
    truncate?: boolean
    title?: string
  }>(),
  { tone: 'muted', truncate: false }
)

const toneClasses = computed(() => {
  switch (props.tone) {
    case 'positive':
      return { text: 'text-positive', dot: 'bg-positive' }
    case 'negative':
      return { text: 'text-negative', dot: 'bg-negative' }
    case 'warning':
      return { text: 'text-warning', dot: 'bg-warning' }
    case 'accent':
      return { text: 'text-accent-ink', dot: 'bg-accent' }
    default:
      return { text: 'text-muted', dot: 'bg-control' }
  }
})
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 text-[12px]"
    :class="[toneClasses.text, props.truncate ? 'w-full min-w-0 overflow-hidden' : '']"
    :title="props.title"
  >
    <span class="size-1.5 shrink-0 rounded-full" :class="toneClasses.dot" aria-hidden="true" />
    <span :class="props.truncate ? 'min-w-0 truncate' : ''">{{ props.label }}</span>
  </span>
</template>
