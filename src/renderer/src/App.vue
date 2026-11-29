<script setup lang="ts">
import { ref } from 'vue'
import { RouterView } from 'vue-router'
import { Menu } from 'lucide-vue-next'
import AppMark from '@/components/layout/AppMark.vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import MobileNav from '@/components/layout/MobileNav.vue'

const mobileNavOpen = ref(false)
</script>

<template>
  <div class="flex h-dvh overflow-hidden bg-ground text-ink">
    <AppSidebar class="hidden lg:flex" />

    <div class="flex min-w-0 flex-1 flex-col">
      <header
        class="flex h-14 shrink-0 items-center justify-between border-b border-border-soft px-4 lg:hidden"
      >
        <div class="flex items-center gap-2.5">
          <AppMark :size="24" class="text-accent" />
          <span class="text-[15px] font-semibold tracking-[-0.01em]">Daidai</span>
        </div>
        <button
          type="button"
          class="flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
          aria-label="打开导航"
          :aria-expanded="mobileNavOpen"
          @click="mobileNavOpen = true"
        >
          <Menu class="size-5" aria-hidden="true" />
        </button>
      </header>

      <main class="min-h-0 flex-1 overflow-y-auto">
        <RouterView />
      </main>
    </div>

    <MobileNav v-model:open="mobileNavOpen" />
  </div>
</template>
