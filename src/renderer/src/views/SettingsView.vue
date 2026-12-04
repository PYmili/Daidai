<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RotateCw } from 'lucide-vue-next'
import PageHeader from '@/components/layout/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { StatusMark } from '@/components/ui/status-mark'
import BootstrapDialog from '@/components/settings/BootstrapDialog.vue'
import { SOFTWARE_CATEGORIES } from '@shared/catalog'
import type {
  AutoProviderId,
  PackageManagerPreference,
  PackageProviderId,
  ProviderStatus
} from '@shared/package-managers'
import type {
  StoragePathFieldState,
  StoragePathKey,
  StoragePathSource,
  StoragePathUpdate
} from '@shared/storage-paths'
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
    description: '内置直装；首批 5 个清单。'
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
  value: PackageManagerPreference
  label: string
}[] = [
  { value: 'auto', label: '自动' },
  { value: 'scoop', label: 'Scoop' },
  { value: 'chocolatey', label: 'Chocolatey' },
  { value: 'daidai', label: 'Daidai' }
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
    return store.manifests.length > 0 ? `内置 · ${store.manifests.length} 个清单` : '内置'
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

function setPreference(value: PackageManagerPreference): void {
  store.setPreference(value)
}

const storageDrafts = reactive<Record<StoragePathKey, string>>({
  scoopRoot: '',
  scoopGlobalRoot: '',
  chocolateyRoot: '',
  scoopCachePath: '',
  chocolateyCachePath: ''
})

const storageErrors = reactive<Partial<Record<StoragePathKey, string>>>({})

const storageFields = computed<readonly StoragePathFieldState[]>(
  () => store.storageState?.fields ?? []
)

watch(
  () => store.storageState,
  (state) => {
    if (state === null) {
      return
    }

    for (const field of state.fields) {
      storageDrafts[field.key] = field.preferredPath ?? field.path
      delete storageErrors[field.key]
    }
  },
  { immediate: true }
)

const SOURCE_LABELS: Record<StoragePathSource, string> = {
  preference: '自定义',
  env: '环境变量',
  config: '配置文件',
  default: '默认'
}

function sourceLabel(source: StoragePathSource): string {
  return SOURCE_LABELS[source]
}

function manifestStrategyLabel(strategy: 'installer' | 'portable'): string {
  return strategy === 'installer' ? '安装器' : '便携包'
}

function manifestScopeLabel(scope: 'machine' | 'user'): string {
  return scope === 'machine' ? '机器级' : '用户级'
}

function draftFor(key: StoragePathKey): string {
  return storageDrafts[key] ?? ''
}

function setDraft(key: StoragePathKey, value: string | number): void {
  storageDrafts[key] = String(value)
}

function currentUpdate(): StoragePathUpdate {
  const state = store.storageState
  const byKey = new Map<StoragePathKey, StoragePathFieldState>(
    state?.fields.map((field) => [field.key, field]) ?? []
  )

  return {
    scoopRoot: byKey.get('scoopRoot')?.preferredPath ?? null,
    scoopGlobalRoot: byKey.get('scoopGlobalRoot')?.preferredPath ?? null,
    chocolateyRoot: byKey.get('chocolateyRoot')?.preferredPath ?? null,
    scoopCachePath: byKey.get('scoopCachePath')?.preferredPath ?? null,
    chocolateyCachePath: byKey.get('chocolateyCachePath')?.preferredPath ?? null
  }
}

function withFieldValue(
  update: StoragePathUpdate,
  key: StoragePathKey,
  value: string | null
): StoragePathUpdate {
  return { ...update, [key]: value }
}

async function applyField(field: StoragePathFieldState): Promise<void> {
  delete storageErrors[field.key]
  const value = draftFor(field.key).trim()
  const error = await store.saveStoragePaths(
    withFieldValue(currentUpdate(), field.key, value === '' ? null : value)
  )

  if (error !== null) {
    storageErrors[field.key] = error
  }
}

async function pickDirectory(field: StoragePathFieldState): Promise<void> {
  const result = await window.api?.env.selectDirectory()

  if (result !== undefined && result.ok && result.data !== null) {
    storageDrafts[field.key] = result.data.path
  }
}

async function resetStoragePaths(): Promise<void> {
  for (const field of storageFields.value) {
    delete storageErrors[field.key]
  }

  await store.resetStoragePaths()
}

function refreshAll(): void {
  void store.refresh()
  void store.refreshDaidaiManifests()
  void store.refreshStoragePaths()
}

onMounted(() => {
  refreshAll()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader title="设置" description="包管理底座、检测状态、自动映射与系统信息。">
      <template #actions>
        <Button variant="outline" :disabled="store.loading" @click="refreshAll">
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
            <Button variant="outline" size="sm" :disabled="store.loading" @click="refreshAll">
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
          </div>

          <div class="mt-3 border-y border-rule" aria-live="polite">
            <template v-for="provider in PROVIDERS" :key="provider.id">
              <div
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

              <div
                v-if="provider.id === 'daidai'"
                data-testid="daidai-manifests"
                class="border-b border-rule py-3"
              >
                <p class="text-[12px] text-muted">内置清单</p>
                <p
                  v-if="store.manifestsLoading && store.manifests.length === 0"
                  class="mt-1 text-[12px] leading-relaxed text-muted"
                  aria-live="polite"
                >
                  正在读取内置清单…
                </p>
                <p
                  v-else-if="!store.manifestsAvailable"
                  class="mt-1 text-[12px] leading-relaxed text-muted"
                >
                  浏览器预览无法读取内置清单；请在 Electron 窗口中查看。
                </p>
                <p
                  v-else-if="store.manifests.length === 0"
                  class="mt-1 text-[12px] leading-relaxed text-muted"
                >
                  未找到内置清单。
                </p>
                <ul v-else class="mt-1 divide-y divide-rule border-y border-rule">
                  <li
                    v-for="manifest in store.manifests"
                    :key="manifest.id"
                    class="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div class="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <span class="truncate text-[13px] text-ink">{{ manifest.name }}</span>
                      <span class="font-mono text-[12px] text-muted tabular-nums">
                        {{ manifest.version }}
                      </span>
                    </div>
                    <div class="flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                      <span>{{ manifestStrategyLabel(manifest.strategy) }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ manifestScopeLabel(manifest.scope) }}</span>
                    </div>
                  </li>
                </ul>
                <div v-if="store.manifestWarnings.length > 0" class="mt-2 space-y-1">
                  <p
                    v-for="warning in store.manifestWarnings"
                    :key="warning"
                    class="text-[12px] leading-relaxed text-warning"
                    role="alert"
                  >
                    {{ warning }}
                  </p>
                </div>
              </div>
            </template>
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

    <section class="mt-6 border-y border-border-soft py-5" aria-labelledby="storage-heading">
      <div
        class="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(240px,380px)_minmax(0,1fr)] lg:items-start"
      >
        <div>
          <h2 id="storage-heading" class="text-[16px] font-semibold text-ink">安装位置</h2>
          <p class="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            检测 Scoop 与 Chocolatey
            当前使用的根目录和缓存目录。根目录只在底座未安装时可修改；已有软件不会被移动。
          </p>
          <p class="mt-4 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            偏好保存在 Daidai 用户数据目录。机器级路径会在底座安装脚本或逐项安装的 UAC
            中应用，取消不会写入。
          </p>
        </div>

        <div class="rounded-[6px] border border-border-soft bg-surface">
          <div
            v-if="store.storageLoading && store.storageState === null"
            class="px-4 py-4 text-[13px] text-muted"
            aria-live="polite"
          >
            正在读取安装位置…
          </div>
          <div
            v-else-if="store.storageState === null"
            class="px-4 py-4 text-[13px] leading-relaxed text-muted"
          >
            浏览器预览无法读取安装位置；请在 Daidai 桌面窗口中查看。
          </div>
          <template v-else>
            <div
              v-for="field in storageFields"
              :key="field.key"
              :data-testid="`storage-${field.key}`"
              class="border-b border-rule px-4 py-4 last:border-b-0"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-[13px] font-medium text-ink">{{ field.label }}</p>
                  <p class="mt-0.5 text-[12px] leading-relaxed text-muted">
                    {{ field.description }}
                  </p>
                </div>
                <StatusMark :label="sourceLabel(field.source)" tone="muted" />
              </div>

              <p class="mt-2 truncate font-mono text-[12px] text-ink" :title="field.path">
                {{ field.path }}
              </p>
              <p
                v-if="field.preferredPath !== null && field.preferredPath !== field.path"
                class="mt-1 truncate font-mono text-[11px] text-muted"
                :title="field.preferredPath"
              >
                偏好：{{ field.preferredPath }}（未生效）
              </p>
              <p
                v-if="!field.editable && field.readOnlyReason"
                class="mt-1 text-[12px] leading-relaxed text-muted"
              >
                {{ field.readOnlyReason }}
              </p>

              <div v-else class="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <label :for="`storage-input-${field.key}`" class="sr-only">
                  {{ field.label }}
                </label>
                <Input
                  :id="`storage-input-${field.key}`"
                  :model-value="draftFor(field.key)"
                  class="min-w-0 flex-1 font-mono"
                  :aria-describedby="
                    storageErrors[field.key] ? `storage-error-${field.key}` : undefined
                  "
                  :aria-invalid="storageErrors[field.key] !== undefined"
                  :disabled="store.storageSaving"
                  @update:model-value="setDraft(field.key, $event)"
                />
                <div class="flex shrink-0 gap-2">
                  <Button
                    variant="outline"
                    :disabled="store.storageSaving"
                    :aria-label="`选择 ${field.label} 目录`"
                    @click="pickDirectory(field)"
                  >
                    选择目录
                  </Button>
                  <Button
                    :disabled="store.storageSaving"
                    :aria-label="`应用 ${field.label}`"
                    @click="applyField(field)"
                  >
                    应用
                  </Button>
                </div>
              </div>

              <p
                v-if="storageErrors[field.key]"
                :id="`storage-error-${field.key}`"
                class="mt-1.5 text-[12px] leading-relaxed text-negative"
                role="alert"
              >
                {{ storageErrors[field.key] }}
              </p>
              <p
                v-if="field.editable && field.requiresElevation"
                class="mt-1.5 text-[12px] leading-relaxed text-warning"
              >
                {{
                  field.kind === 'cache'
                    ? 'Daidai 安装/升级会通过 --cache-location 使用该目录；写入 Chocolatey 全局配置需要管理员。'
                    : '安装底座时会通过提权脚本写入 ChocolateyInstall；取消不会写入。'
                }}
              </p>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <p class="text-[12px] text-positive" aria-live="polite">
                {{ store.storageMessage ?? '' }}
              </p>
              <Button
                variant="ghost"
                size="sm"
                :disabled="store.storageSaving"
                @click="resetStoragePaths"
              >
                恢复默认
              </Button>
            </div>

            <p
              v-if="store.storageError"
              class="px-4 pb-3 text-[12px] text-negative"
              aria-live="polite"
            >
              {{ store.storageError }}
            </p>
          </template>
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
