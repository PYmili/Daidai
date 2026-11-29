<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronRight, X } from 'lucide-vue-next'
import { resolvePackageProvider } from '@shared/package-resolution'
import type { PackageProviderId, PackageResolution } from '@shared/package-managers'
import { formatSize } from '@/lib/format'
import { useEnvironmentStore } from '@/stores/environment'
import { usePackageManagersStore } from '@/stores/package-managers'

const store = useEnvironmentStore()
const managerStore = usePackageManagersStore()

const selectedResolutions = computed(() =>
  store.selectedItems.map((item) => ({
    item,
    resolution: resolvePackageProvider(item, managerStore.preference)
  }))
)
const visibleSelected = computed(() => selectedResolutions.value.slice(0, 5))
const remaining = computed(() => store.selectedCount - visibleSelected.value.length)
const unavailableCount = computed(
  () => selectedResolutions.value.filter(({ resolution }) => !resolution.ok).length
)

const PROVIDER_LABELS: Record<PackageProviderId, string> = {
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

function providerText(resolution: PackageResolution): string {
  if (!resolution.ok) {
    return '不可用'
  }

  return PROVIDER_LABELS[resolution.provider]
}
</script>

<template>
  <aside
    class="self-start rounded-[6px] border border-border-soft bg-surface"
    aria-labelledby="manifest-title"
  >
    <div class="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
      <h2 id="manifest-title" class="text-[14px] font-semibold text-ink">安装清单</h2>
      <div class="flex items-center gap-3">
        <span class="font-mono text-[12px] text-muted" aria-live="polite">
          {{ store.selectedCount }} 项
        </span>
        <button
          v-if="store.selectedCount > 0"
          type="button"
          class="text-[12px] text-muted transition-colors hover:text-ink"
          @click="store.clearSelection()"
        >
          清空
        </button>
      </div>
    </div>

    <div class="px-4 py-3">
      <p v-if="store.selectedCount === 0" class="py-3 text-[13px] leading-relaxed text-muted">
        尚未选择软件。从左侧勾选要配置的项目。
      </p>
      <ul v-else class="divide-y divide-rule">
        <li
          v-for="entry in visibleSelected"
          :key="entry.item.id"
          class="flex items-start gap-3 py-2.5"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-[13px] font-medium text-ink">{{ entry.item.name }}</p>
            <p class="mt-0.5 font-mono text-[12px] text-muted">
              {{ entry.item.version }} · 占用 {{ formatSize(entry.item.installMb) }} ·
              <span :class="entry.resolution.ok ? 'text-muted' : 'text-warning'">
                {{ providerText(entry.resolution) }}
              </span>
            </p>
          </div>
          <button
            type="button"
            class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
            :aria-label="`移除 ${entry.item.name}`"
            @click="store.remove(entry.item.id)"
          >
            <X class="size-3.5" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <p v-if="remaining > 0" class="pt-2 text-[12px] text-muted">另有 {{ remaining }} 项未展开</p>
      <p
        v-if="unavailableCount > 0"
        class="mt-2 border-t border-rule pt-2 text-[12px] leading-relaxed text-warning"
      >
        当前底座下有 {{ unavailableCount }} 项不可用，请切换底座或取消选择。
      </p>
    </div>

    <dl class="space-y-1.5 border-t border-rule px-4 py-3 text-[13px]">
      <div class="flex items-center justify-between gap-3">
        <dt class="text-muted">预计下载</dt>
        <dd class="font-mono text-ink tabular-nums">{{ formatSize(store.totalDownloadMb) }}</dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt class="text-muted">预计占用</dt>
        <dd class="font-mono text-ink tabular-nums">{{ formatSize(store.totalInstallMb) }}</dd>
      </div>
    </dl>

    <div class="border-t border-rule px-4 py-3">
      <p class="text-[12px] text-muted">镜像源</p>
      <ul class="mt-1.5 space-y-1 text-[13px]">
        <li class="flex items-center justify-between gap-3">
          <span class="text-ink">npm</span>
          <span class="font-mono text-[12px] text-muted">npmmirror</span>
        </li>
        <li class="flex items-center justify-between gap-3">
          <span class="text-ink">PyPI</span>
          <span class="font-mono text-[12px] text-muted">TUNA</span>
        </li>
      </ul>
      <RouterLink
        to="/mirrors"
        class="mt-2 inline-flex items-center gap-1 text-[13px] text-muted transition-colors hover:text-ink"
      >
        调整镜像源
        <ChevronRight class="size-3" aria-hidden="true" />
      </RouterLink>
    </div>

    <p class="border-t border-rule px-4 py-3 text-[12px] leading-relaxed text-muted">
      安装引擎尚未接入，本轮仅生成配置预览。
    </p>
  </aside>
</template>
