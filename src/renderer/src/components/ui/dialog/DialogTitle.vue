<script setup lang="ts">
import { DialogTitle as RekaDialogTitle, type DialogTitleProps } from 'reka-ui'

const props = defineProps<DialogTitleProps>()
</script>

<template>
  <RekaDialogTitle
    v-bind="props"
    class="text-[16px] leading-none font-semibold tracking-[-0.01em] text-ink"
  >
    <slot />
  </RekaDialogTitle>
</template>
