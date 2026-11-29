<script setup lang="ts">
import { DialogDescription as RekaDialogDescription, type DialogDescriptionProps } from 'reka-ui'

const props = defineProps<DialogDescriptionProps>()
</script>

<template>
  <RekaDialogDescription v-bind="props" class="text-[13px] leading-relaxed text-muted">
    <slot />
  </RekaDialogDescription>
</template>
