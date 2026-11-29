<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import ReadinessStrip from '@/components/environment/ReadinessStrip.vue'
import EnvironmentToolbar from '@/components/environment/EnvironmentToolbar.vue'
import SoftwareList from '@/components/environment/SoftwareList.vue'
import InstallManifest from '@/components/environment/InstallManifest.vue'
import ConfigPreviewDialog from '@/components/environment/ConfigPreviewDialog.vue'
import { useEnvironmentStore } from '@/stores/environment'

const store = useEnvironmentStore()
const previewOpen = ref(false)

const summary = computed(
  () =>
    `示例本机 · Windows 11 · ${store.filterCounts.all} 项可配置，${store.installedCount} 项已安装`
)
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="min-w-0">
        <h1 class="text-[22px] font-semibold tracking-[-0.02em] text-ink lg:text-[26px]">
          环境配置
        </h1>
        <p class="mt-1.5 text-[13px] text-muted">{{ summary }}</p>
      </div>
      <Button
        class="w-full sm:w-auto"
        :disabled="store.selectedCount === 0"
        @click="previewOpen = true"
      >
        开始配置（{{ store.selectedCount }}）
      </Button>
    </header>

    <ReadinessStrip
      class="mt-6"
      :installed-count="store.installedCount"
      :total-count="store.filterCounts.all"
      :selected-count="store.selectedCount"
      :download-mb="store.totalDownloadMb"
    />

    <div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_344px]">
      <section class="min-w-0" aria-labelledby="software-heading">
        <h2 id="software-heading" class="sr-only">软件列表</h2>
        <EnvironmentToolbar
          :query="store.query"
          :status-filter="store.statusFilter"
          :counts="store.filterCounts"
          @update:query="store.query = $event"
          @update:status-filter="store.setStatusFilter($event)"
        />
        <SoftwareList class="mt-4" />
      </section>

      <InstallManifest />
    </div>

    <ConfigPreviewDialog v-model:open="previewOpen" />
  </div>
</template>
