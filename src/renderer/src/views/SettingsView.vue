<script setup lang="ts">
import { onMounted } from 'vue'
import { Button } from '@/components/ui/button'
import { usePackageManagersStore } from '@/stores/package-managers'
import type {
  PackageManagerPreference,
  PackageProviderId,
  ProviderStatus
} from '@shared/package-managers'

const store = usePackageManagersStore()

const PROVIDERS: readonly {
  id: PackageProviderId
  label: string
  description: string
}[] = [
  {
    id: 'daidai',
    label: 'Daidai',
    description: '内置直装引擎，按清单管理；用户级或机器级按软件声明。'
  },
  {
    id: 'scoop',
    label: 'Scoop',
    description: '用户级安装，默认不需要管理员权限。'
  },
  {
    id: 'chocolatey',
    label: 'Chocolatey',
    description: '机器级安装，执行时需要管理员/UAC。'
  }
]

const PREFERENCE_OPTIONS: readonly {
  value: PackageManagerPreference
  label: string
}[] = [
  { value: 'auto', label: '自动' },
  { value: 'daidai', label: 'Daidai' },
  { value: 'scoop', label: 'Scoop' },
  { value: 'chocolatey', label: 'Chocolatey' }
]

const DEFAULT_MAPPINGS: readonly {
  category: string
  provider: PackageProviderId
  note: string
}[] = [
  { category: '运行时', provider: 'scoop', note: '用户级、无需 UAC' },
  { category: '版本与包管理', provider: 'scoop', note: 'CLI 工具为主' },
  { category: '编辑器与终端', provider: 'scoop', note: 'extras 提供 VS Code / Windows Terminal' },
  { category: '构建工具', provider: 'scoop', note: 'CLI 工具为主' },
  { category: '容器与数据库', provider: 'chocolatey', note: '系统服务/安装器，需要 UAC' }
]

function statusFor(provider: PackageProviderId): ProviderStatus | undefined {
  return store.statusById[provider]
}

function statusText(provider: PackageProviderId): string {
  if (store.loading) {
    return '检测中…'
  }

  if (!store.detectionAvailable) {
    return '浏览器预览'
  }

  const status = statusFor(provider)

  if (status === undefined) {
    return store.hasDetected ? '未检测' : '尚未检测'
  }

  if (status.error !== null) {
    return '检测异常'
  }

  if (status.mode === 'builtin') {
    return '内置'
  }

  return status.installed ? '已安装' : '未安装'
}

function statusTone(provider: PackageProviderId): string {
  const status = statusFor(provider)

  if (status?.installed === true) {
    return 'text-positive'
  }

  if (status?.error !== null && status?.error !== undefined) {
    return 'text-warning'
  }

  return 'text-muted'
}

onMounted(() => {
  void store.refresh()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <header>
      <h1 class="text-[22px] font-semibold tracking-[-0.02em] text-ink lg:text-[26px]">设置</h1>
      <p class="mt-1.5 text-[13px] text-muted">包管理底座、检测状态与默认选择。</p>
    </header>

    <section
      class="mt-6 border-y border-border-soft py-5"
      aria-labelledby="package-manager-heading"
    >
      <div class="grid gap-5 lg:grid-cols-[minmax(240px,380px)_minmax(0,1fr)] lg:items-start">
        <div>
          <h2 id="package-manager-heading" class="text-[16px] font-semibold text-ink">
            包管理底座
          </h2>
          <p class="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            选择软件通过哪个包管理器安装。自动模式按软件类型选择 Scoop/Chocolatey；Daidai
            内置直装仅在手动选择时使用。
          </p>
          <p class="mt-4 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            当前阶段只做只读检测，不会安装或修改系统。Scoop/Chocolatey 的一键安装与 Daidai
            内置安装引擎将在后续接入。
          </p>
        </div>

        <div class="rounded-[6px] border border-border-soft bg-surface p-4">
          <div class="flex items-center justify-between gap-3">
            <p class="text-[13px] font-medium text-ink">偏好</p>
            <Button variant="outline" size="sm" :disabled="store.loading" @click="store.refresh()">
              刷新检测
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
              @click="store.setPreference(option.value)"
            >
              {{ option.label }}
            </button>
          </div>

          <p
            v-if="!store.detectionAvailable && !store.loading"
            class="mt-3 border border-dashed border-control px-3 py-2 text-[13px] text-muted"
          >
            浏览器预览无法读取本机包管理器状态；请在 Electron 窗口中查看检测结果。
          </p>

          <p v-if="store.error" class="mt-3 text-[13px] text-negative" role="alert">
            {{ store.error }}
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
                <p class="mt-0.5 text-[12px] text-muted">{{ provider.description }}</p>
              </div>
              <div class="min-w-0 text-left sm:text-right">
                <p
                  class="text-[13px]"
                  :class="statusTone(provider.id)"
                  :data-testid="`provider-${provider.id}-status`"
                >
                  {{ statusText(provider.id) }}
                </p>
                <p
                  v-if="statusFor(provider.id)?.version"
                  class="mt-0.5 font-mono text-[12px] text-muted"
                >
                  {{ statusFor(provider.id)?.version }}
                </p>
                <p
                  v-if="statusFor(provider.id)?.executablePath"
                  class="mt-0.5 max-w-[320px] truncate font-mono text-[12px] text-muted"
                  :title="statusFor(provider.id)?.executablePath ?? undefined"
                >
                  {{ statusFor(provider.id)?.executablePath }}
                </p>
                <p
                  v-if="statusFor(provider.id)?.error"
                  class="mt-0.5 max-w-[320px] truncate text-[12px] text-warning"
                  :title="statusFor(provider.id)?.error ?? undefined"
                >
                  {{ statusFor(provider.id)?.error }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="mt-6 border-y border-border-soft py-5" aria-labelledby="override-heading">
      <h2 id="override-heading" class="text-[16px] font-semibold text-ink">单项覆盖</h2>
      <p class="mt-1 max-w-[62ch] text-[13px] leading-relaxed text-muted">
        解析器已支持为单个软件覆盖全局底座；交互控件将在安装阶段加入软件列表。强制选择缺少对应包的
        provider 时，该软件会标记为“不可用”。
      </p>
    </section>

    <section class="mt-6 border-y border-border-soft py-5" aria-labelledby="mapping-heading">
      <div class="grid gap-5 lg:grid-cols-[minmax(240px,380px)_minmax(0,1fr)] lg:items-start">
        <div>
          <h2 id="mapping-heading" class="text-[16px] font-semibold text-ink">自动模式默认映射</h2>
          <p class="mt-1 max-w-[42ch] text-[13px] leading-relaxed text-muted">
            选择“自动”时按软件类型使用以下默认值；首选缺少该包时自动回退到另一个底座。Daidai
            不参与自动映射，需要时手动选择。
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
              v-for="mapping in DEFAULT_MAPPINGS"
              :key="mapping.category"
              class="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0">
                <span class="text-[13px] text-ink">{{ mapping.category }}</span>
                <span class="ml-2 text-[12px] text-muted">{{ mapping.note }}</span>
              </div>
              <span class="shrink-0 text-[13px] text-ink">
                {{ mapping.provider === 'scoop' ? 'Scoop' : 'Chocolatey' }}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>
