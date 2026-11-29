<script setup lang="ts">
import { computed } from 'vue'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle
} from 'reka-ui'
import { X } from 'lucide-vue-next'
import SidebarContent from './SidebarContent.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const open = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-black/60 lg:hidden" />
      <DialogContent
        class="fixed inset-y-0 left-0 z-50 flex w-[min(86vw,320px)] flex-col border-r border-border-soft bg-ground p-4 shadow-2xl lg:hidden"
      >
        <DialogTitle class="sr-only">导航</DialogTitle>
        <DialogDescription class="sr-only">在 Daidai 的各功能页之间切换。</DialogDescription>
        <DialogClose
          class="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
          aria-label="关闭导航"
        >
          <X class="size-4" aria-hidden="true" />
        </DialogClose>
        <SidebarContent @navigate="open = false" />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
