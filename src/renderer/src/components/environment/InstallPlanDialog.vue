<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Lock } from 'lucide-vue-next'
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
import type { DaidaiManifestSummary } from '@shared/daidai-manifest'
import type { InstallPhase } from '@shared/install-job'
import { isDaidaiPackageRef, type PackageProviderId } from '@shared/package-managers'
import { installPathPreview } from '@shared/software-settings'
import { useEnvironmentStore } from '@/stores/environment'
import { useJobsStore } from '@/stores/jobs'
import { usePackageManagersStore } from '@/stores/package-managers'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const environmentStore = useEnvironmentStore()
const managerStore = usePackageManagersStore()
const jobsStore = useJobsStore()

const PROVIDER_LABELS: Record<PackageProviderId, string> = {
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

const PHASE_LABELS: Record<InstallPhase, string> = {
  queued: '等待',
  preparing: '准备',
  elevating: '等待 UAC',
  running: '执行中',
  verifying: '校验',
  done: '完成',
  failed: '失败',
  cancelled: '已取消',
  skipped: '跳过'
}

const open = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

const started = computed(
  () =>
    jobsStore.running ||
    jobsStore.result !== null ||
    jobsStore.error !== null ||
    jobsStore.events.length > 0
)

const finished = computed(() => !jobsStore.running && started.value)

const total = computed(() => jobsStore.latestEvent?.total ?? environmentStore.selectedCount)

const completed = computed(
  () => jobsStore.doneCount + jobsStore.failedCount + jobsStore.cancelledCount
)

const overallLabel = computed(() => {
  if (jobsStore.running) {
    return completed.value === 0
      ? '准备安装…'
      : `正在执行 ${Math.min(completed.value + 1, total.value)} / ${total.value}`
  }

  return `已完成 ${jobsStore.doneCount} · 失败 ${jobsStore.failedCount} · 取消 ${jobsStore.cancelledCount}`
})

function providerLabel(entry: (typeof environmentStore.selectedEntries)[number]): string {
  return entry.resolution.ok ? PROVIDER_LABELS[entry.resolution.provider] : '不可用'
}

function scopeLabel(entry: (typeof environmentStore.selectedEntries)[number]): string {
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

function manifestFor(
  entry: (typeof environmentStore.selectedEntries)[number]
): DaidaiManifestSummary | undefined {
  const ref = entry.item.packages.daidai
  return ref === undefined ? undefined : managerStore.manifestsById[ref.id]
}

function versionLabel(entry: (typeof environmentStore.selectedEntries)[number]): string {
  if (entry.resolution.ok && entry.resolution.provider === 'daidai') {
    return manifestFor(entry)?.version ?? '清单版本'
  }

  return entry.settings.version.trim() === '' ? '最新版' : entry.settings.version.trim()
}

function daidaiPathOptions(entry: (typeof environmentStore.selectedEntries)[number]): {
  daidaiStorePath?: string
  daidaiVersion?: string
} {
  const userDataPath = managerStore.system?.userDataPath
  const version = manifestFor(entry)?.version

  return {
    ...(userDataPath === undefined || userDataPath === ''
      ? {}
      : { daidaiStorePath: `${userDataPath}\\packages` }),
    ...(version === undefined ? {} : { daidaiVersion: version })
  }
}

function pathLabel(entry: (typeof environmentStore.selectedEntries)[number]): string {
  return entry.resolution.ok
    ? installPathPreview(
        entry.item,
        entry.settings,
        entry.resolution.provider,
        daidaiPathOptions(entry)
      )
    : '—'
}

function phaseTone(phase: InstallPhase): 'positive' | 'negative' | 'warning' | 'muted' | 'accent' {
  switch (phase) {
    case 'done':
      return 'positive'
    case 'failed':
      return 'negative'
    case 'cancelled':
      return 'muted'
    case 'elevating':
      return 'warning'
    case 'running':
    case 'preparing':
    case 'verifying':
      return 'accent'
    default:
      return 'muted'
  }
}

async function start(): Promise<void> {
  await jobsStore.install(environmentStore.installRequest(), managerStore.preference)
}

async function cancel(): Promise<void> {
  await jobsStore.cancel()
}

function close(): void {
  open.value = false

  if (finished.value) {
    jobsStore.reset()
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85vh] max-w-[640px] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{{ started ? '安装进度' : '确认安装' }}</DialogTitle>
        <DialogDescription>
          {{
            started
              ? '机器级操作会逐项请求 UAC；停止只会在当前项目完成后生效。'
              : '核对底座、版本与安装范围。安装前会逐项校验包名。'
          }}
        </DialogDescription>
      </DialogHeader>

      <template v-if="!started">
        <div class="mt-4 max-h-72 overflow-y-auto border-y border-rule py-1">
          <p v-if="environmentStore.selectedCount === 0" class="py-4 text-[13px] text-muted">
            尚未选择软件。
          </p>
          <ul v-else class="divide-y divide-rule">
            <li
              v-for="entry in environmentStore.selectedEntries"
              :key="entry.item.id"
              class="py-2.5"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate text-[13px] font-medium text-ink">{{ entry.item.name }}</p>
                  <p
                    class="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[12px] text-muted"
                  >
                    <span :class="entry.resolution.ok ? 'text-muted' : 'text-warning'">
                      {{ providerLabel(entry) }}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{{ versionLabel(entry) }}</span>
                    <span aria-hidden="true">·</span>
                    <span>{{ scopeLabel(entry) }}</span>
                  </p>
                  <p class="mt-0.5 font-mono text-[11px] break-all text-muted">
                    {{ pathLabel(entry) }}
                  </p>
                </div>
                <Lock
                  v-if="entry.resolution.ok && entry.resolution.requiresElevation"
                  class="mt-0.5 size-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
              </div>
            </li>
          </ul>
        </div>

        <p
          v-if="environmentStore.elevationCount > 0"
          class="mt-3 text-[12px] leading-relaxed text-warning"
        >
          {{ environmentStore.elevationCount }} 项需要管理员权限；会逐项弹出 UAC。取消 UAC
          会停止后续机器级操作，已完成项保留。
        </p>

        <ul
          v-if="environmentStore.installPlanErrors.length > 0"
          class="mt-3 space-y-1 border border-negative/40 px-3 py-2 text-[12px] leading-relaxed text-negative"
        >
          <li v-for="error in environmentStore.installPlanErrors" :key="error.itemId">
            {{ error.message }}
          </li>
        </ul>

        <DialogFooter>
          <Button variant="outline" @click="close">取消</Button>
          <Button :disabled="!environmentStore.canInstall || jobsStore.running" @click="start">
            开始安装（{{ environmentStore.selectedCount }}）
          </Button>
        </DialogFooter>
      </template>

      <template v-else>
        <div class="mt-4">
          <div class="flex items-baseline justify-between gap-3 border-b border-rule pb-2">
            <p class="text-[13px] text-ink" aria-live="polite">{{ overallLabel }}</p>
            <p class="font-mono text-[12px] text-muted tabular-nums">
              {{ Math.min(completed, total) }} / {{ total }}
            </p>
          </div>

          <ul class="divide-y divide-rule">
            <li v-for="item in jobsStore.progressItems" :key="item.itemId" class="py-2.5">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate text-[13px] font-medium text-ink">{{ item.itemName }}</p>
                  <p class="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted">
                    {{ item.message }}
                  </p>
                </div>
                <StatusMark
                  :label="PHASE_LABELS[item.phase]"
                  :tone="phaseTone(item.phase)"
                  class="shrink-0"
                />
              </div>
            </li>
          </ul>

          <p v-if="jobsStore.progressItems.length === 0" class="py-4 text-[13px] text-muted">
            正在准备安装…
          </p>

          <p v-if="jobsStore.running" class="mt-3 text-[12px] leading-relaxed text-muted">
            关闭弹窗不会中断安装；请使用“停止”按钮。
          </p>

          <p
            v-if="jobsStore.cancelRequested && jobsStore.running"
            class="mt-3 text-[12px] leading-relaxed text-warning"
          >
            已请求停止；将在当前项目完成后停止，不会中断正在执行的操作。
          </p>

          <p v-if="jobsStore.error" class="mt-3 text-[12px] text-negative" role="alert">
            {{ jobsStore.error }}
          </p>

          <p
            v-if="finished && jobsStore.failedCount > 0"
            class="mt-3 text-[12px] leading-relaxed text-negative"
          >
            有 {{ jobsStore.failedCount }} 项失败；展开运行记录查看详细输出。
          </p>
        </div>

        <DialogFooter>
          <Button v-if="jobsStore.running" variant="outline" @click="cancel">
            停止（当前项完成后生效）
          </Button>
          <RouterLink
            v-if="finished"
            to="/logs"
            class="inline-flex h-9 items-center justify-center rounded-control px-4 text-[13px] text-muted transition-colors hover:bg-raised hover:text-ink"
            @click="close"
          >
            查看运行记录
          </RouterLink>
          <Button v-if="finished" @click="close">关闭</Button>
        </DialogFooter>
      </template>
    </DialogContent>
  </Dialog>
</template>
