<script setup lang="ts">
import { computed, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { StatusMark } from '@/components/ui/status-mark'
import type { AutoProviderId } from '@shared/package-managers'
import { useJobsStore } from '@/stores/jobs'
import { usePackageManagersStore } from '@/stores/package-managers'

const props = defineProps<{
  open: boolean
  provider: AutoProviderId | null
}>()

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const jobsStore = useJobsStore()
const managerStore = usePackageManagersStore()

const open = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

const latest = computed(() => jobsStore.progressItems[0] ?? null)
const finished = computed(() => !jobsStore.running && jobsStore.activeJobId !== null)

const providerLabel = computed(() => (props.provider === 'chocolatey' ? 'Chocolatey' : 'Scoop'))

const resultTone = computed(() => {
  if (jobsStore.error) return 'negative'
  if (latest.value?.phase === 'done') return 'positive'
  if (latest.value?.phase === 'failed') return 'negative'
  if (latest.value?.phase === 'cancelled') return 'muted'
  return 'accent'
})

const resultLabel = computed(() => {
  if (jobsStore.running) return '安装中…'
  if (jobsStore.error) return '失败'
  if (latest.value?.phase === 'done') return '已安装'
  if (latest.value?.phase === 'cancelled') return '已取消'
  if (latest.value?.phase === 'failed') return '失败'
  return '等待'
})

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen || props.provider === null) {
      return
    }

    if (jobsStore.running) {
      return
    }

    jobsStore.reset()
    void jobsStore.bootstrap(props.provider)
  }
)

function close(): void {
  open.value = false
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85vh] max-w-[560px] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>安装 {{ providerLabel }} 底座</DialogTitle>
        <DialogDescription>
          {{
            provider === 'chocolatey'
              ? 'Chocolatey 是机器级安装，会弹出 UAC；取消不会写入。'
              : 'Scoop 安装在当前用户目录，不需要管理员权限。'
          }}
        </DialogDescription>
      </DialogHeader>

      <div class="mt-4 border-y border-rule py-3">
        <div class="flex items-center justify-between gap-3">
          <p class="text-[13px] font-medium text-ink">{{ providerLabel }}</p>
          <StatusMark :label="resultLabel" :tone="resultTone" />
        </div>
        <p class="mt-1.5 text-[12px] leading-relaxed text-muted" aria-live="polite">
          {{ latest?.message ?? '准备执行官方安装脚本…' }}
        </p>
        <p v-if="jobsStore.error" class="mt-2 text-[12px] text-negative" role="alert">
          {{ jobsStore.error }}
        </p>
        <p v-if="jobsStore.running" class="mt-2 text-[12px] leading-relaxed text-warning">
          关闭对话框不会中断安装；请等待当前步骤完成。
        </p>
      </div>

      <dl class="mt-3 space-y-1.5 text-[12px]">
        <div class="flex items-center justify-between gap-3">
          <dt class="text-muted">检测结果</dt>
          <dd class="text-ink">
            {{ managerStore.statusById[provider ?? 'scoop']?.installed ? '已安装' : '未安装' }}
          </dd>
        </div>
        <div
          v-if="managerStore.statusById[provider ?? 'scoop']?.version"
          class="flex items-center justify-between gap-3"
        >
          <dt class="text-muted">版本</dt>
          <dd class="font-mono text-ink">
            {{ managerStore.statusById[provider ?? 'scoop']?.version }}
          </dd>
        </div>
      </dl>

      <DialogFooter>
        <Button v-if="jobsStore.running" variant="outline" @click="jobsStore.cancel()">
          停止（当前步骤完成后生效）
        </Button>
        <Button v-if="finished" @click="close">关闭</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
