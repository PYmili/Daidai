<script setup lang="ts">
import { computed } from 'vue'
import { Lock, SlidersHorizontal } from 'lucide-vue-next'
import { Checkbox } from '@/components/ui/checkbox'
import { StatusMark } from '@/components/ui/status-mark'
import { Button } from '@/components/ui/button'
import type { SoftwareItem } from '@shared/catalog'
import type { InstalledSoftware } from '@shared/environment-scan'
import type { PackageProviderId, PackageResolution } from '@shared/package-managers'
import type { SoftwareSettings } from '@shared/software-settings'

const props = defineProps<{
  item: SoftwareItem
  selected: boolean
  installed: readonly InstalledSoftware[]
  resolution: PackageResolution
  settings: SoftwareSettings
  scanPending: boolean
  scanUnavailable: boolean
}>()

const emit = defineEmits<{
  toggle: [id: string]
  settings: [item: SoftwareItem]
}>()

const PROVIDER_LABELS: Record<PackageProviderId, string> = {
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

const isInstalled = computed(() => props.installed.length > 0)

const installedPrimary = computed(
  () => props.installed.find((entry) => entry.provider !== null) ?? props.installed[0] ?? null
)

const installedVersion = computed(
  () => props.installed.find((entry) => entry.version !== null)?.version ?? null
)

const installedProviderLabel = computed(() => {
  const entry = installedPrimary.value
  if (entry === null) {
    return null
  }

  return entry.provider === null ? '未托管' : PROVIDER_LABELS[entry.provider]
})

const providerLabel = computed(() =>
  props.resolution.ok ? PROVIDER_LABELS[props.resolution.provider] : '不可用'
)

const providerUnavailable = computed(() => !props.resolution.ok)

const requiresElevation = computed(() => props.resolution.ok && props.resolution.requiresElevation)

const scopeLabel = computed(() => {
  if (!props.resolution.ok) {
    return null
  }

  if (props.resolution.provider === 'chocolatey') {
    return '机器级'
  }

  return props.settings.scope === 'global' ? '全局' : '用户级'
})

const versionText = computed(() => {
  if (installedVersion.value !== null) {
    return installedVersion.value
  }

  if (props.scanPending || props.scanUnavailable || isInstalled.value) {
    return '—'
  }

  return props.settings.version.trim() === '' ? '最新版' : props.settings.version.trim()
})

const statusLabel = computed(() => {
  if (props.scanPending && !isInstalled.value) {
    return '检测中…'
  }

  if (props.scanUnavailable && !isInstalled.value) {
    return '未检测'
  }

  if (!isInstalled.value) {
    return '未安装'
  }

  return installedProviderLabel.value === '未托管'
    ? '已安装（未托管）'
    : `已安装 · ${installedProviderLabel.value ?? ''}`
})

const statusTone = computed<'positive' | 'muted'>(() => (isInstalled.value ? 'positive' : 'muted'))

function openSettings(): void {
  emit('settings', props.item)
}
</script>

<template>
  <div
    class="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 transition-colors md:grid-cols-[18px_minmax(0,1fr)_104px_112px_140px_40px]"
    :class="props.selected ? 'bg-raised/35' : ''"
    :data-testid="`software-${props.item.id}`"
  >
    <span
      v-if="props.selected"
      class="absolute top-2 bottom-2 left-0 w-px bg-accent"
      aria-hidden="true"
    />

    <Checkbox
      class="row-span-2 self-start md:row-span-1 md:self-center"
      :model-value="props.selected"
      :disabled="isInstalled || props.scanPending || props.scanUnavailable"
      :aria-label="`选择 ${props.item.name}`"
      :title="
        isInstalled
          ? '已安装项不会重复选中；可在设置中升级或卸载'
          : props.scanPending
            ? '正在读取本机安装状态'
            : props.scanUnavailable
              ? '浏览器预览无法读取本机安装状态'
              : undefined
      "
      @update:model-value="emit('toggle', props.item.id)"
    />

    <div class="min-w-0">
      <p class="truncate text-[13px] font-medium text-ink">{{ props.item.name }}</p>
      <p class="truncate text-[13px] text-muted" :title="props.item.description">
        {{ props.item.description }}
      </p>
      <div
        class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted md:hidden"
      >
        <span class="font-mono">{{ versionText }}</span>
        <span aria-hidden="true">·</span>
        <StatusMark :label="statusLabel" :tone="statusTone" />
        <span aria-hidden="true">·</span>
        <span
          class="inline-flex items-center gap-1"
          :class="providerUnavailable ? 'text-warning' : 'text-muted'"
        >
          <Lock v-if="requiresElevation" class="size-3 shrink-0" aria-hidden="true" />
          {{ providerLabel }}
        </span>
      </div>
    </div>

    <div class="hidden min-w-0 md:block">
      <span
        class="inline-flex items-center gap-1 text-[12px]"
        :class="providerUnavailable ? 'text-warning' : 'text-muted'"
        :title="
          providerUnavailable
            ? '当前底座没有该软件包'
            : requiresElevation
              ? '需要管理员权限'
              : undefined
        "
      >
        <Lock v-if="requiresElevation" class="size-3 shrink-0" aria-hidden="true" />
        {{ providerLabel }}
      </span>
      <p v-if="scopeLabel" class="mt-0.5 text-[11px] text-muted">{{ scopeLabel }}</p>
    </div>

    <span class="hidden font-mono text-[12px] text-muted tabular-nums md:block">
      {{ versionText }}
    </span>

    <div class="hidden md:block">
      <StatusMark :label="statusLabel" :tone="statusTone" />
    </div>

    <Button
      variant="ghost"
      size="icon"
      class="justify-self-end"
      :aria-label="`设置 ${props.item.name}`"
      @click="openSettings"
    >
      <SlidersHorizontal class="size-4" aria-hidden="true" />
    </Button>
  </div>
</template>
