<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import type { NavItem } from '@/lib/navigation'

const props = defineProps<{ item: NavItem }>()
const emit = defineEmits<{ navigate: [] }>()

const route = useRoute()
const active = computed(() => route.path === props.item.path)
</script>

<template>
  <RouterLink
    :to="item.path"
    :aria-current="active ? 'page' : undefined"
    class="group flex h-9 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] transition-colors"
    :class="active ? 'font-medium text-ink' : 'text-muted hover:bg-raised/60 hover:text-ink'"
    @click="emit('navigate')"
  >
    <component
      :is="item.icon"
      class="size-4 shrink-0"
      :class="active ? 'text-accent-ink' : 'text-muted group-hover:text-ink'"
      aria-hidden="true"
    />
    <span class="relative">
      {{ item.label }}
      <span
        v-if="active"
        class="absolute -bottom-0.5 left-0 h-px w-full bg-accent"
        aria-hidden="true"
      />
    </span>
  </RouterLink>
</template>
