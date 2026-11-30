<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RotateCw } from 'lucide-vue-next'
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
import { Select } from '@/components/ui/select'
import { StatusMark } from '@/components/ui/status-mark'
import { findMirrorOption, type MirrorTargetId, type MirrorTargetState } from '@shared/mirrors'
import { useMirrorsStore } from '@/stores/mirrors'

const store = useMirrorsStore()

const confirmOpen = ref(false)
const pendingTargetId = ref<MirrorTargetId | null>(null)

const summary = computed(() => {
  if (store.states.length === 0) {
    return '读取用户级镜像配置；写入前会备份原文件。'
  }

  return `${store.states.length} 个目标 · 官方源 ${store.officialCount} · 已切换 ${store.switchedCount}`
})

const pendingState = computed<MirrorTargetState | null>(() => {
  if (pendingTargetId.value === null) {
    return null
  }

  return store.stateFor(pendingTargetId.value) ?? null
})

const pendingOption = computed(() => {
  if (pendingState.value === null) {
    return null
  }

  return (
    findMirrorOption(pendingState.value.target, store.selectionFor(pendingState.value.target.id)) ??
    null
  )
})

function currentOptionLabel(state: MirrorTargetState): string {
  if (state.activeOptionId === null) {
    return '自定义 / 未识别'
  }

  return findMirrorOption(state.target, state.activeOptionId)?.label ?? state.activeOptionId
}

function selectedValue(state: MirrorTargetState): string {
  return store.selectionFor(state.target.id)
}

function canApply(state: MirrorTargetState): boolean {
  return (
    store.applyingTargetId === null &&
    state.error === null &&
    selectedValue(state) !== state.activeOptionId
  )
}

function openConfirm(targetId: MirrorTargetId): void {
  pendingTargetId.value = targetId
  confirmOpen.value = true
}

async function confirmApply(): Promise<void> {
  const targetId = pendingTargetId.value
  if (targetId === null) {
    return
  }

  await store.apply(targetId)
  confirmOpen.value = false
  pendingTargetId.value = null
}

function reset(targetId: MirrorTargetId): void {
  void store.reset(targetId)
}

function optionValueLabel(state: MirrorTargetState, optionId: string): string {
  return findMirrorOption(state.target, optionId)?.value ?? ''
}

onMounted(() => {
  void store.refresh()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader title="镜像源" :description="summary">
      <template #actions>
        <Button variant="outline" :disabled="store.loading" @click="store.refresh()">
          <RotateCw class="size-3.5" aria-hidden="true" />
          刷新
        </Button>
      </template>
    </PageHeader>

    <p class="mt-4 max-w-[78ch] text-[12px] leading-relaxed text-muted">
      只修改当前用户的配置文件；写入前会把原文件备份到应用数据目录。应用后新进程才会读取新配置。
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
      浏览器预览无法读取或写入本机镜像配置；请在 Daidai 桌面窗口中查看。
    </p>

    <div v-if="store.loading && store.states.length === 0" class="mt-6 border-y border-rule">
      <div v-for="index in 4" :key="index" class="border-b border-rule px-3 py-4 last:border-b-0">
        <div class="h-4 w-40 bg-raised" aria-hidden="true"></div>
        <div class="mt-3 h-3 w-full max-w-xl bg-raised" aria-hidden="true"></div>
      </div>
      <span class="sr-only">正在读取镜像配置…</span>
    </div>

    <EmptyState
      v-else-if="store.states.length === 0 && !store.loading"
      class="mt-6"
      title="没有可读取的镜像配置。"
      description="启动 Daidai 桌面窗口后刷新，或检查当前用户目录是否可访问。"
    />

    <div v-else class="mt-6 border-y border-rule">
      <div
        v-for="state in store.states"
        :key="state.target.id"
        class="grid grid-cols-1 gap-3 border-b border-rule px-3 py-4 last:border-b-0 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-center"
        :data-testid="`mirror-${state.target.id}`"
      >
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 class="text-[13px] font-medium text-ink">{{ state.target.label }}</h2>
            <StatusMark
              :label="
                state.activeOptionId === state.target.officialOptionId
                  ? '官方源'
                  : currentOptionLabel(state)
              "
              :tone="state.activeOptionId === state.target.officialOptionId ? 'muted' : 'accent'"
            />
          </div>
          <p class="mt-0.5 text-[12px] leading-relaxed text-muted">
            {{ state.target.description }}
          </p>
          <p class="mt-1 font-mono text-[11px] text-muted" :title="state.configPath">
            {{ state.configPath }}
          </p>
          <p class="mt-1 truncate font-mono text-[12px] text-ink" :title="state.currentValue ?? ''">
            当前：{{ state.currentValue ?? '—' }}
          </p>
          <p v-if="state.error" class="mt-1 text-[12px] leading-relaxed text-warning" role="alert">
            {{ state.error }}
          </p>
        </div>

        <div class="flex flex-col gap-1.5">
          <Select
            :model-value="selectedValue(state)"
            :name="`mirror-${state.target.id}`"
            :aria-label="`${state.target.label} 镜像源`"
            :disabled="store.applyingTargetId !== null || state.error !== null"
            @update:model-value="store.setSelection(state.target.id, $event)"
          >
            <option v-for="option in state.target.options" :key="option.id" :value="option.id">
              {{ option.label }}
            </option>
          </Select>
          <p
            class="truncate font-mono text-[11px] text-muted"
            :title="optionValueLabel(state, selectedValue(state))"
          >
            {{ optionValueLabel(state, selectedValue(state)) || '恢复 crates.io 官方源' }}
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 md:flex-col md:items-stretch">
          <Button size="sm" :disabled="!canApply(state)" @click="openConfirm(state.target.id)">
            {{ store.applyingTargetId === state.target.id ? '写入中…' : '应用' }}
          </Button>
          <Button
            v-if="state.activeOptionId !== state.target.officialOptionId"
            variant="ghost"
            size="sm"
            :disabled="store.applyingTargetId !== null || state.error !== null"
            @click="reset(state.target.id)"
          >
            恢复官方源
          </Button>
        </div>
      </div>
    </div>

    <Dialog v-model:open="confirmOpen">
      <DialogContent class="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>应用镜像源</DialogTitle>
          <DialogDescription>
            写入前会备份原文件；这是当前用户级配置，不会修改系统级设置。
          </DialogDescription>
        </DialogHeader>

        <dl v-if="pendingState && pendingOption" class="mt-4 space-y-2 text-[13px]">
          <div class="flex items-start justify-between gap-4">
            <dt class="text-muted">目标</dt>
            <dd class="text-right text-ink">{{ pendingState.target.label }}</dd>
          </div>
          <div class="flex items-start justify-between gap-4">
            <dt class="text-muted">配置文件</dt>
            <dd class="max-w-[320px] text-right font-mono text-[12px] break-all text-ink">
              {{ pendingState.configPath }}
            </dd>
          </div>
          <div class="flex items-start justify-between gap-4">
            <dt class="text-muted">当前值</dt>
            <dd class="max-w-[320px] text-right font-mono text-[12px] break-all text-muted">
              {{ pendingState.currentValue ?? '—' }}
            </dd>
          </div>
          <div class="flex items-start justify-between gap-4">
            <dt class="text-muted">新值</dt>
            <dd class="max-w-[320px] text-right font-mono text-[12px] break-all text-ink">
              {{ pendingOption.value || '移除 Daidai 管理块，恢复官方源' }}
            </dd>
          </div>
        </dl>

        <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
          {{ store.error }}
        </p>

        <DialogFooter>
          <Button variant="outline" @click="confirmOpen = false">取消</Button>
          <Button :disabled="store.applyingTargetId !== null" @click="confirmApply">
            {{ store.applyingTargetId !== null ? '写入中…' : '确认应用' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
