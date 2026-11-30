<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RotateCw } from 'lucide-vue-next'
import PageHeader from '@/components/layout/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { StatusMark } from '@/components/ui/status-mark'
import BootstrapDialog from '@/components/settings/BootstrapDialog.vue'
import { SOFTWARE_CATEGORIES } from '@shared/catalog'
import type {
  AutoProviderId,
  PackageManagerPreference,
  PackageProviderId,
  ProviderStatus
} from '@shared/package-managers'
import { useJobsStore } from '@/stores/jobs'
import { usePackageManagersStore } from '@/stores/package-managers'

const store = usePackageManagersStore()
const jobsStore = useJobsStore()

const bootstrapOpen = ref(false)
const bootstrapProvider = ref<AutoProviderId | null>(null)

const PROVIDERS: readonly {
  id: PackageProviderId
  label: string
  description: string
}[] = [
  {
    id: 'daidai',
    label: 'Daidai',
    description: '内置直装基座；本轮只保留只读状态，直装引擎尚未接入。'
  },
  {
    id: 'scoop',
    label: 'Scoop',
    description: '用户级安装，默认不需要管理员权限；适合运行时、CLI 与编辑器。'
  },
  {
    id: 'chocolatey',
    label: 'Chocolatey',
    description: '机器级安装，执行时需要管理员/UAC；适合数据库与桌面安装器。'
  }
]

const PREFERENCE_OPTIONS: readonly {
  value: AutoProviderId | 'auto'
  label: string
}[] = [
  { value: 'auto', label: '自动' },
  { value: 'scoop', label: 'Scoop' },
  { value: 'chocolatey', label: 'Chocolatey' }
]

const PREFERENCE_LABELS: Record<PackageManagerPreference, string> = {
  auto: '自动',
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

const runningBootstrapProvider = computed<AutoProviderId | null>(() => {
  if (!jobsStore.running || jobsStore.action !== 'bootstrap') {
    return null
  }

  return jobsStore.latestEvent?.itemName === 'Chocolatey' ? 'chocolatey' : 'scoop'
})

function reopenBootstrap(): void {
  const provider = runningBootstrapProvider.value
  if (provider === null) {
    return
  }

  bootstrapProvider.value = provider
  bootstrapOpen.value = true
}

const systemRows = computed(() => {
  const system = store.system
  if (system === null) {
    return []
  }

  return [
    { label: '应用版本', value: system.daidaiVersion },
    { label: '主机名', value: system.hostname },
    { label: 'Windows', value: `${system.osName}（${system.osVersion}）` },
    { label: '架构', value: system.arch },
    { label: '用户数据目录', value: system.userDataPath }
  ]
})

function statusFor(provider: PackageProviderId): ProviderStatus | undefined {
  return store.statusById[provider]
}

function statusText(provider: PackageProviderId): string {
  const status = statusFor(provider)

  if (store.loading && status === undefined) {
    return '检测中…'
  }

  if (!store.detectionAvailable && !store.loading) {
    return '浏览器预览'
  }

  if (status === undefined) {
    return store.hasDetected ? '未检测' : '尚未检测'
  }

  if (status.error !== null) {
    return '检测异常'
  }

  if (status.mode === 'builtin') {
    return '内置（只读）'
  }

  return status.installed ? '已安装' : '未安装'
}

function statusTone(provider: PackageProviderId): 'positive' | 'warning' | 'muted' {
  const status = statusFor(provider)

  if (status?.installed === true) {
    return 'positive'
  }

  if (status?.error !== null && status?.error !== undefined) {
    return 'warning'
  }

  return 'muted'
}

function canInstallBase(provider: AutoProviderId): boolean {
  const status = statusFor(provider)
  return (
    store.detectionAvailable &&
    !store.loading &&
    status !== undefined &&
    !status.installed &&
    !jobsStore.running
  )
}

function openBootstrap(provider: AutoProviderId): void {
  bootstrapProvider.value = provider
  bootstrapOpen.value = true
}

function setPreference(value: AutoProviderId | 'auto'): void {
  store.setPreference(value)
}

onMounted(() => {
  void store.refresh()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader title="设置" description="包管理底座、检测状态、自动映射与系统信息。">
      <template #actions>
        <Button variant="outline" :disabled="store.loading" @click="store.refresh()">
          <RotateCw class="size-3.5" aria-hidden="true" />
          刷新检测
        </Button>
      </template>
    </PageHeader>

    <p
      v-if="!store.detectionAvailable && !store.loading"
      class="mt-4 border border-dashed border-control px-3 py-2 text-[12px] leading-relaxed text-muted"
    >
      浏览器预览无法读取本机包管理器状态；请在 Electron 窗口中查看检测结果。
    </p>

    <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
      {{ store.error }}
    </p>

    <div
      v-if="runningBootstrapProvider"
      class="mt-4 flex flex-wrap items-center gap-3 border-y border-border-soft py-3"
    >
      <span class="text-[13px] text-ink">底座安装进行中。</span>
      <Button variant="outline" size="sm" @click="reopenBootstrap">查看进度</Button>
    </div>

    <section
      class="mt-6 border-y border-border-soft py-5"
      aria-labelledby="package-manager-heading"
    >
      <div
        class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(240px,380px)_minmax(0,1fr)] lg:items-start"
      >
        <div>
          <h2 id="package-manager-heading" class="text-[16px] font-semibold text-ink">
            包管理底座
          </h2>
          <p class="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            选择软件通过哪个包管理器安装。自动模式按软件类别选择 Scoop/Chocolatey；Daidai
            内置直装仅在手动选择时使用。
          </p>
          <p class="mt-4 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            当前已接入真实的底座检测、安装、卸载与升级。机器级操作逐项请求 UAC，取消不会写入。
          </p>
        </div>

        <div class="rounded-[6px] border border-border-soft bg-surface p-4">
          <div class="flex items-center justify-between gap-3">
            <p class="text-[13px] font-medium text-ink">偏好</p>
            <Button variant="outline" size="sm" :disabled="store.loading" @click="store.refresh()">
              <RotateCw class="size-3.5" aria-hidden="true" />
              刷新
            </Button>
          </div>

          <div
            class="mt-3 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="包管理底座偏好"
          >
            <button
              v-for="option in PREFERENCE_OPTIONS"
              :key="option.value"
              type="button"
              class="h-9 rounded-[4px] border px-3 text-[13px] transition-colors"
              :class="
                store.preference === option.value
                  ? 'border-accent text-ink'
                  : 'border-control text-muted hover:border-muted hover:text-ink'
              "
              :aria-pressed="store.preference === option.value"
              :data-testid="`preference-${option.value}`"
              @click="setPreference(option.value)"
            >
              {{ option.label }}
            </button>
            <button
              type="button"
              class="h-9 cursor-not-allowed rounded-[4px] border border-dashed border-control px-3 text-[13px] text-muted/60"
              disabled
              title="Daidai 直装引擎尚未接入"
            >
              Daidai（未接入）
            </button>
          </div>

          <p
            v-if="store.preference === 'daidai'"
            class="mt-2 text-[12px] leading-relaxed text-warning"
          >
            当前偏好仍是 Daidai（历史设置）。请切换到自动或 Scoop/Chocolatey；Daidai
            目录中没有可安装项。
          </p>

          <div class="mt-3 border-y border-rule" aria-live="polite">
            <div
              v-for="provider in PROVIDERS"
              :key="provider.id"
              :data-testid="`provider-${provider.id}`"
              class="flex flex-col gap-2 border-b border-rule py-3 last:border-b-0 sm:flex-row sm:items-start sm:justify-between"
            >
              <div class="min-w-0">
                <p class="text-[13px] font-medium text-ink">{{ provider.label }}</p>
                <p class="mt-0.5 text-[12px] leading-relaxed text-muted">
                  {{ provider.description }}
                </p>
              </div>
              <div class="min-w-0 text-left sm:text-right">
                <StatusMark
                  :label="statusText(provider.id)"
                  :tone="statusTone(provider.id)"
                  :data-testid="`provider-${provider.id}-status`"
                />
                <p
                  v-if="statusFor(provider.id)?.version"
                  class="mt-0.5 font-mono text-[12px] text-muted"
                >
                  {{ statusFor(provider.id)?.version }}
                </p>
                <p
                  v-if="statusFor(provider.id)?.executablePath"
                  class="mt-0.5 max-w-full truncate font-mono text-[12px] text-muted sm:max-w-[320px]"
                  :title="statusFor(provider.id)?.executablePath ?? undefined"
                >
                  {{ statusFor(provider.id)?.executablePath }}
                </p>
                <p
                  v-if="statusFor(provider.id)?.error"
                  class="mt-0.5 max-w-full truncate text-[12px] text-warning sm:max-w-[320px]"
                  :title="statusFor(provider.id)?.error ?? undefined"
                >
                  {{ statusFor(provider.id)?.error }}
                </p>
                <div
                  v-if="provider.id !== 'daidai' && store.detectionAvailable"
                  class="mt-2 flex justify-start sm:justify-end"
                >
                  <Button
                    v-if="canInstallBase(provider.id)"
                    variant="outline"
                    size="sm"
                    :disabled="jobsStore.running"
                    @click="openBootstrap(provider.id)"
                  >
                    {{ provider.id === 'chocolatey' ? '安装 Chocolatey（UAC）' : '安装 Scoop' }}
                  </Button>
                  <span
                    v-else-if="statusFor(provider.id)?.installed"
                    class="text-[12px] text-muted"
                  >
                    已就绪
                  </span>
                  <span
                    v-else-if="store.loading && statusFor(provider.id) === undefined"
                    class="text-[12px] text-muted"
                  >
                    检测中…
                  </span>
                  <span v-else-if="!store.detectionAvailable" class="text-[12px] text-muted">
                    浏览器预览
                  </span>
                  <span v-else class="text-[12px] text-muted">完成检测后可安装</span>
                </div>
              </div>
            </div>
          </div>

          <div v-if="store.providerErrors.length > 0" class="mt-3 space-y-1">
            <p
              v-for="error in store.providerErrors"
              :key="error.provider"
              class="text-[12px] leading-relaxed text-warning"
            >
              {{ error.provider }}：{{ error.error }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-6 border-y border-border-soft py-5" aria-labelledby="mapping-heading">
      <div
        class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(240px,380px)_minmax(0,1fr)] lg:items-start"
      >
        <div>
          <h2 id="mapping-heading" class="text-[16px] font-semibold text-ink">自动模式默认映射</h2>
          <p class="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            选择“自动”时按软件类别使用以下默认值；首选缺少该包时自动回退到另一个底座。Daidai
            不参与自动映射。
          </p>
          <p class="mt-3 text-[12px] text-muted">
            当前偏好：<span class="text-ink">{{ PREFERENCE_LABELS[store.preference] }}</span>
          </p>
        </div>

        <div class="rounded-[6px] border border-border-soft bg-surface">
          <div
            class="grid grid-cols-[1fr_auto] gap-x-4 border-b border-rule px-4 py-2 text-[12px] text-muted"
          >
            <span>软件类别</span>
            <span>默认底座</span>
          </div>
          <ul class="divide-y divide-rule">
            <li
              v-for="mapping in SOFTWARE_CATEGORIES"
              :key="mapping.id"
              class="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0">
                <span class="text-[13px] text-ink">{{ mapping.label }}</span>
                <span class="ml-2 text-[12px] text-muted">{{ mapping.note }}</span>
              </div>
              <span class="shrink-0 text-[13px] text-ink">
                {{ mapping.defaultProvider === 'scoop' ? 'Scoop' : 'Chocolatey' }}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="mt-6 border-y border-border-soft py-5" aria-labelledby="system-heading">
      <div
        class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(240px,380px)_minmax(0,1fr)] lg:items-start"
      >
        <div>
          <h2 id="system-heading" class="text-[16px] font-semibold text-ink">系统信息</h2>
          <p class="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            来自主进程的真实系统信息；用户数据目录保存配置方案、备份与运行记录。
          </p>
        </div>

        <dl class="rounded-[6px] border border-border-soft bg-surface">
          <div
            v-for="row in systemRows"
            :key="row.label"
            class="flex flex-col gap-1 border-b border-rule px-4 py-2.5 last:border-b-0 sm:flex-row sm:items-start sm:justify-between"
          >
            <dt class="text-[12px] text-muted">{{ row.label }}</dt>
            <dd
              class="max-w-full text-left font-mono text-[12px] break-all text-ink sm:max-w-[420px] sm:text-right"
            >
              {{ row.value }}
            </dd>
          </div>
          <div v-if="systemRows.length === 0" class="px-4 py-4 text-[13px] text-muted">
            {{ store.loading ? '正在读取系统信息…' : '尚未完成检测。' }}
          </div>
        </dl>
      </div>
    </section>

    <BootstrapDialog v-model:open="bootstrapOpen" :provider="bootstrapProvider" />
  </div>
</template>
