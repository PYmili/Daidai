<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
</script>

<template>
  <textarea
    v-bind="$attrs"
    v-model="model"
    class="min-h-[88px] w-full resize-y rounded-[4px] border border-control bg-surface px-3 py-2 text-[13px] leading-relaxed text-ink transition-colors placeholder:text-muted/70 hover:border-muted focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
  ></textarea>
</template>
