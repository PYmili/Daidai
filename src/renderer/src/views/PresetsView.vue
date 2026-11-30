<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Download, RotateCw, Share2, Trash2, Upload } from 'lucide-vue-next'
import PageHeader from '@/components/layout/PageHeader.vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { MIRROR_TARGETS } from '@shared/mirrors'
import type { Preset, PresetProviderPreference } from '@shared/presets'
import { formatDateTime } from '@/lib/format'
import { useEnvironmentStore } from '@/stores/environment'
import { useMirrorsStore } from '@/stores/mirrors'
import { usePresetsStore } from '@/stores/presets'

const store = usePresetsStore()
const environmentStore = useEnvironmentStore()
const mirrorsStore = useMirrorsStore()

const saveOpen = ref(false)
const saveName = ref('')
const deleteTarget = ref<Preset | null>(null)
const appliedCount = ref<number | null>(null)

const PREFERENCE_LABELS: Record<PresetProviderPreference, string> = {
  auto: '自动',
  scoop: 'Scoop',
  chocolatey: 'Chocolatey'
}

const summary = computed(() => `${store.presets.length} 个配置方案`)

const mirrorChangeCount = computed(
  () =>
    MIRROR_TARGETS.filter((target) => {
      const state = mirrorsStore.stateFor(target.id)
      const official = state?.target.officialOptionId ?? 'official'
      return mirrorsStore.selectionFor(target.id) !== official
    }).length
)

const canSaveCurrent = computed(
  () => environmentStore.selectedCount > 0 || mirrorChangeCount.value > 0
)

const saveDescription = computed(
  () =>
    `当前已选 ${environmentStore.selectedCount} 个软件，${mirrorChangeCount.value} 个镜像目标不是官方源。`
)

function defaultName(): string {
  const now = new Date()
  const date = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
    .format(now)
    .replaceAll('/', '-')

  return `我的环境 ${date}`
}

function openSave(): void {
  saveName.value = defaultName()
  saveOpen.value = true
}

async function save(): Promise<void> {
  const name = saveName.value.trim()
  if (name === '') {
    return
  }

  const saved = await store.create(name)
  if (saved) {
    saveOpen.value = false
  }
}

async function importPreset(): Promise<void> {
  await store.importPreset()
}

async function exportPreset(preset: Preset): Promise<void> {
  await store.exportPreset(preset.id)
}

function applyPreset(preset: Preset): void {
  appliedCount.value = store.applyPreset(preset)
}

async function confirmDelete(): Promise<void> {
  const preset = deleteTarget.value
  if (preset === null) {
    return
  }

  const deleted = await store.remove(preset.id)
  if (deleted) {
    deleteTarget.value = null
  }
}

onMounted(() => {
  void store.refresh()
  void mirrorsStore.refresh()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader
      title="配置分享"
      description="保存当前软件选择、版本与镜像偏好；应用方案只载入选择，不会写入系统。"
    >
      <template #actions>
        <Button variant="outline" :disabled="store.saving" @click="importPreset">
          <Upload class="size-3.5" aria-hidden="true" />
          导入
        </Button>
        <Button :disabled="store.saving" @click="openSave">
          <Share2 class="size-3.5" aria-hidden="true" />
          保存当前配置
        </Button>
      </template>
    </PageHeader>

    <p class="mt-2 font-mono text-[12px] text-muted">{{ summary }}</p>
    <p class="mt-2 max-w-[78ch] text-[12px] leading-relaxed text-muted">
      配置方案保存在应用数据目录；导出为 JSON 后可复制到另一台机器导入。
    </p>

    <p v-if="store.lastMessage" class="mt-3 text-[12px] text-positive" aria-live="polite">
      {{ store.lastMessage }}
    </p>
    <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
      {{ store.error }}
    </p>
    <p
      v-if="!store.apiAvailable"
      class="mt-3 border border-dashed border-control px-3 py-2 text-[12px] leading-relaxed text-muted"
    >
      浏览器预览无法读取或写入配置方案；请在 Daidai 桌面窗口中查看。
    </p>

    <div
      v-if="appliedCount !== null"
      class="mt-4 flex flex-wrap items-center gap-3 border-y border-border-soft py-3"
    >
      <p class="text-[13px] text-ink">已载入 {{ appliedCount }} 项，尚未写入系统。</p>
      <RouterLink
        to="/"
        class="text-[13px] text-accent-ink underline underline-offset-4 hover:text-ink"
      >
        去环境配置页检查
      </RouterLink>
    </div>

    <div class="mt-6 flex items-center justify-between gap-3 border-b border-rule pb-2">
      <h2 class="text-[14px] font-semibold text-ink">
        配置方案
        <span class="ml-1 font-mono text-[12px] font-normal text-muted">
          {{ store.presets.length }}
        </span>
      </h2>
      <Button variant="ghost" size="sm" :disabled="store.loading" @click="store.refresh()">
        <RotateCw class="size-3.5" aria-hidden="true" />
        刷新
      </Button>
    </div>

    <div v-if="store.loading && store.presets.length === 0" class="mt-3 border-y border-rule">
      <div v-for="index in 3" :key="index" class="border-b border-rule px-3 py-4 last:border-b-0">
        <div class="h-4 w-48 bg-raised" aria-hidden="true"></div>
        <div class="mt-2 h-3 w-72 bg-raised" aria-hidden="true"></div>
      </div>
      <span class="sr-only">正在读取配置方案…</span>
    </div>

    <EmptyState
      v-else-if="store.presets.length === 0"
      class="mt-3"
      title="还没有保存的配置方案。"
      description="先在环境配置页选择软件、在镜像源页调整偏好，然后保存当前配置；之后可导出 JSON 在新机器导入。"
    >
      <Button variant="outline" size="sm" @click="openSave">保存当前配置</Button>
    </EmptyState>

    <div v-else class="mt-3 divide-y divide-rule border-y border-rule">
      <div
        v-for="preset in store.presets"
        :key="preset.id"
        class="flex flex-col gap-3 px-3 py-4 sm:flex-row sm:items-center sm:justify-between"
        :data-testid="`preset-${preset.id}`"
      >
        <div class="min-w-0">
          <p class="truncate text-[13px] font-medium text-ink">{{ preset.name }}</p>
          <p class="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[12px] text-muted">
            <span>{{ preset.software.length }} 个软件</span>
            <span aria-hidden="true">·</span>
            <span>{{ preset.mirrors.length }} 个镜像选择</span>
            <span aria-hidden="true">·</span>
            <span>{{ PREFERENCE_LABELS[preset.providerPreference] }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ formatDateTime(preset.updatedAt) }}</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" @click="applyPreset(preset)">应用</Button>
          <Button size="sm" variant="ghost" :disabled="store.saving" @click="exportPreset(preset)">
            <Download class="size-3.5" aria-hidden="true" />
            导出
          </Button>
          <Button
            size="sm"
            variant="ghost"
            class="text-negative hover:text-negative"
            :disabled="store.saving"
            @click="deleteTarget = preset"
          >
            <Trash2 class="size-3.5" aria-hidden="true" />
            删除
          </Button>
        </div>
      </div>
    </div>

    <Dialog v-model:open="saveOpen">
      <DialogContent class="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>保存当前配置</DialogTitle>
          <DialogDescription>
            {{ saveDescription }}
          </DialogDescription>
        </DialogHeader>

        <div class="mt-4">
          <label class="text-[13px] font-medium text-ink" for="preset-name">方案名称</label>
          <Input
            id="preset-name"
            v-model="saveName"
            name="preset-name"
            class="mt-1.5"
            type="text"
            maxlength="80"
            autocomplete="off"
            @keydown.enter.prevent="save"
          />
          <p class="mt-1.5 text-[12px] text-muted">同名方案会自动追加序号；最多 80 个字符。</p>
          <p v-if="!canSaveCurrent" class="mt-2 text-[12px] leading-relaxed text-warning">
            当前没有已选软件，也没有非官方镜像选择；请先配置环境。
          </p>
          <p v-if="store.error" class="mt-2 text-[12px] text-negative" role="alert">
            {{ store.error }}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" @click="saveOpen = false">取消</Button>
          <Button
            :disabled="store.saving || !canSaveCurrent || saveName.trim() === ''"
            @click="save"
          >
            {{ store.saving ? '保存中…' : '保存' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="deleteTarget !== null" @update:open="deleteTarget = null">
      <DialogContent class="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>删除配置方案</DialogTitle>
          <DialogDescription>
            确认删除「{{ deleteTarget?.name }}」？此操作无法撤销。
          </DialogDescription>
        </DialogHeader>
        <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
          {{ store.error }}
        </p>
        <DialogFooter>
          <Button variant="outline" @click="deleteTarget = null">取消</Button>
          <Button variant="destructive" :disabled="store.saving" @click="confirmDelete">
            确认删除
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
