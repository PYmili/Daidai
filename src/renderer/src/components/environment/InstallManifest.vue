<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronRight, Lock, X } from 'lucide-vue-next'
import { isDaidaiPackageRef, type PackageProviderId } from '@shared/package-managers'
import { useEnvironmentStore } from '@/stores/environment'
import { usePackageManagersStore } from '@/stores/package-managers'

const store = useEnvironmentStore()
const managerStore = usePackageManagersStore()

const PROVIDER_LABELS: Record<PackageProviderId, string> = {
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

const visibleEntries = computed(() => store.selectedEntries.slice(0, 8))
const remaining = computed(() => store.selectedCount - visibleEntries.value.length)

function providerText(entry: (typeof store.selectedEntries)[number]): string {
  return entry.resolution.ok ? PROVIDER_LABELS[entry.resolution.provider] : '不可用'
}

function scopeText(entry: (typeof store.selectedEntries)[number]): string {
  if (!entry.resolution.ok) {
    return '—'
  }

  if (entry.resolution.provider === 'chocolatey') {
    return '机器级'
  }

  if (entry.resolution.provider === 'daidai' && isDaidaiPackageRef(entry.resolution.packageRef)) {
    return entry.resolution.packageRef.scope === 'machine' ? '机器级' : '用户级'
  }

  return entry.settings.scope === 'global' ? '全局' : '用户级'
}

function versionText(entry: (typeof store.selectedEntries)[number]): string {
  if (entry.resolution.ok && entry.resolution.provider === 'daidai') {
    const ref = entry.item.packages.daidai
    const version = ref === undefined ? undefined : managerStore.manifestsById[ref.id]?.version
    return version ?? '清单版本'
  }

  return entry.settings.version.trim() === '' ? '最新版' : entry.settings.version.trim()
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
          v-for="entry in visibleEntries"
          :key="entry.item.id"
          class="flex items-start gap-3 py-2.5"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-[13px] font-medium text-ink">{{ entry.item.name }}</p>
            <p
              class="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[12px] text-muted"
            >
              <span :class="entry.resolution.ok ? 'text-muted' : 'text-warning'">
                {{ providerText(entry) }}
              </span>
              <span aria-hidden="true">·</span>
              <span>{{ versionText(entry) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ scopeText(entry) }}</span>
              <Lock
                v-if="entry.resolution.ok && entry.resolution.requiresElevation"
                class="size-3 text-warning"
                aria-hidden="true"
              />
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
        v-if="store.unavailableSelectedCount > 0"
        class="mt-2 border-t border-rule pt-2 text-[12px] leading-relaxed text-warning"
      >
        当前底座下有 {{ store.unavailableSelectedCount }} 项不可用，请切换底座或取消选择。
      </p>
    </div>

    <dl class="space-y-1.5 border-t border-rule px-4 py-3 text-[13px]">
      <div class="flex items-center justify-between gap-3">
        <dt class="text-muted">已选</dt>
        <dd class="font-mono text-ink tabular-nums">{{ store.selectedCount }} 项</dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt class="text-muted">需要管理员</dt>
        <dd
          class="font-mono tabular-nums"
          :class="store.elevationCount > 0 ? 'text-warning' : 'text-ink'"
        >
          {{ store.elevationCount }} 项
        </dd>
      </div>
    </dl>

    <div class="border-t border-rule px-4 py-3">
      <RouterLink
        to="/mirrors"
        class="inline-flex items-center gap-1 text-[13px] text-muted transition-colors hover:text-ink"
      >
        调整镜像源
        <ChevronRight class="size-3" aria-hidden="true" />
      </RouterLink>
    </div>

    <p class="border-t border-rule px-4 py-3 text-[12px] leading-relaxed text-muted">
      安装前会逐项校验包名；机器级操作会逐项请求 UAC，取消后不会写入。
    </p>
  </aside>
</template>
