<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatusMark } from '@/components/ui/status-mark'
import DetectionEvidenceList from './DetectionEvidenceList.vue'
import { detectionSourceWithProvider, sortDetectionEvidence } from '@shared/detection'
import type { SoftwareItem } from '@shared/catalog'
import type { InstallScope, PackageProviderId } from '@shared/package-managers'
import {
  installPathPreview,
  resolveSoftware,
  validateVersion,
  type SoftwareProviderChoice
} from '@shared/software-settings'
import { useEnvironmentStore } from '@/stores/environment'
import { useJobsStore } from '@/stores/jobs'
import { usePackageManagersStore } from '@/stores/package-managers'

const props = defineProps<{
  open: boolean
  item: SoftwareItem | null
}>()

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const environmentStore = useEnvironmentStore()
const managerStore = usePackageManagersStore()
const jobsStore = useJobsStore()

const provider = ref<SoftwareProviderChoice>('auto')
const version = ref('')
const scope = ref<InstallScope>('user')
const actionMessage = ref<string | null>(null)
const actionError = ref<string | null>(null)
const actionBusy = ref(false)
const confirmUninstall = ref(false)
const manualBusy = ref(false)
const manualMessage = ref<string | null>(null)
const manualError = ref<string | null>(null)

const PROVIDER_LABELS: Record<PackageProviderId, string> = {
  scoop: 'Scoop',
  chocolatey: 'Chocolatey',
  daidai: 'Daidai'
}

const open = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

const item = computed(() => props.item)

const draftSettings = computed(() => ({
  provider: provider.value,
  version: version.value,
  scope: scope.value
}))

const resolution = computed(() => {
  if (item.value === null) {
    return null
  }

  return managerStore.applyDaidaiManifestAvailability(
    item.value,
    resolveSoftware(item.value, draftSettings.value, managerStore.preference)
  )
})

const resolvedProvider = computed(() => (resolution.value?.ok ? resolution.value.provider : null))

const versionLocked = computed(() => resolvedProvider.value === 'daidai')

const versionValidation = computed(() =>
  versionLocked.value ? { ok: true, value: null, message: null } : validateVersion(version.value)
)

const providerLabel = computed(() =>
  resolvedProvider.value === null ? '不可用' : PROVIDER_LABELS[resolvedProvider.value]
)

const requiresElevation = computed(
  () => resolution.value?.ok === true && resolution.value.requiresElevation
)

const daidaiRef = computed(() => item.value?.packages.daidai)

const daidaiManifest = computed(() => {
  const ref = daidaiRef.value
  return ref === undefined ? null : (managerStore.manifestsById[ref.id] ?? null)
})

const daidaiStrategy = computed(
  () => daidaiManifest.value?.strategy ?? daidaiRef.value?.strategy ?? null
)

const daidaiScope = computed(() => daidaiManifest.value?.scope ?? daidaiRef.value?.scope ?? null)

const daidaiStorePath = computed(() => {
  const userDataPath = managerStore.system?.userDataPath
  return userDataPath === undefined || userDataPath === '' ? undefined : `${userDataPath}\\packages`
})

const pathPreview = computed(() => {
  if (item.value === null || resolvedProvider.value === null) {
    return '—'
  }

  return installPathPreview(item.value, draftSettings.value, resolvedProvider.value, {
    daidaiStorePath: daidaiStorePath.value,
    daidaiVersion: daidaiManifest.value?.version
  })
})

const installed = computed(() =>
  item.value === null ? [] : managerStore.installedFor(item.value.id)
)

const installedPrimary = computed(
  () => installed.value.find((entry) => entry.provider !== null) ?? installed.value[0] ?? null
)

const installedVersion = computed(() => {
  const entryVersion = installed.value.find((entry) => entry.version !== null)?.version ?? null
  if (entryVersion !== null) {
    return entryVersion
  }

  return (
    installed.value.flatMap((entry) => entry.evidence).find((entry) => entry.version !== null)
      ?.version ?? null
  )
})

const installedEvidence = computed(() =>
  sortDetectionEvidence(installed.value.flatMap((entry) => entry.evidence))
)

const installedSourceLabel = computed(() => {
  const primary = installedEvidence.value[0]
  return primary === undefined
    ? null
    : detectionSourceWithProvider(primary.source, primary.provider)
})

const manuallyMarked = computed(
  () => item.value !== null && managerStore.isManuallyMarked(item.value.id)
)

const hasSystemEvidence = computed(() => installed.value.some((entry) => entry.source !== 'manual'))

const showManualSection = computed(
  () => item.value !== null && (!hasSystemEvidence.value || manuallyMarked.value)
)

const scoopRef = computed(() => item.value?.packages.scoop)
const chocolateyRef = computed(() => item.value?.packages.chocolatey)

const scopeLocked = computed(
  () => resolvedProvider.value === 'chocolatey' || resolvedProvider.value === 'daidai'
)

const scopeValue = computed<InstallScope>({
  get() {
    if (resolvedProvider.value === 'daidai') {
      return daidaiScope.value === 'machine' ? 'global' : 'user'
    }

    return scopeLocked.value ? 'global' : scope.value
  },
  set(value) {
    scope.value = value
  }
})

const installedDaidaiInstaller = computed(
  () => installedPrimary.value?.provider === 'daidai' && daidaiStrategy.value === 'installer'
)

const showUninstall = computed(() => {
  const provider = installedPrimary.value?.provider
  return provider !== null && provider !== undefined && !installedDaidaiInstaller.value
})

const resolutionError = computed(() =>
  resolution.value !== null && !resolution.value.ok ? resolution.value.message : null
)

const canSave = computed(
  () => item.value !== null && versionValidation.value.ok && resolution.value?.ok === true
)

function load(): void {
  if (item.value === null) {
    return
  }

  const settings = environmentStore.getSettings(item.value.id)
  provider.value = settings.provider
  version.value = settings.provider === 'daidai' ? '' : settings.version
  scope.value = settings.scope
  actionMessage.value = null
  actionError.value = null
  confirmUninstall.value = false
  manualMessage.value = null
  manualError.value = null
}

watch(
  () => [props.open, item.value?.id],
  () => {
    if (props.open) {
      load()
    }
  }
)

function setVersion(value: string | number): void {
  version.value = String(value)
}

function save(): void {
  if (item.value === null || !canSave.value) {
    return
  }

  environmentStore.setSettings(item.value.id, {
    provider: provider.value,
    version: versionLocked.value ? '' : version.value.trim(),
    scope: scopeValue.value
  })
  open.value = false
}

function reset(): void {
  if (item.value === null) {
    return
  }

  environmentStore.resetSettings(item.value.id)
  load()
  actionMessage.value = '已恢复默认设置'
}

async function upgrade(): Promise<void> {
  if (
    item.value === null ||
    installedPrimary.value?.provider === null ||
    installedPrimary.value === null
  ) {
    return
  }

  const providerId = installedPrimary.value.provider

  actionBusy.value = true
  actionError.value = null
  actionMessage.value = null
  await jobsStore.upgrade(item.value.id, providerId)
  actionBusy.value = false

  if (jobsStore.result?.results[0]?.status === 'done') {
    actionMessage.value = jobsStore.result.results[0].message
  } else {
    actionError.value = jobsStore.error ?? jobsStore.result?.results[0]?.message ?? '升级失败。'
  }
}

async function uninstall(): Promise<void> {
  if (
    item.value === null ||
    installedPrimary.value?.provider === null ||
    installedPrimary.value === null
  ) {
    return
  }

  if (!confirmUninstall.value) {
    confirmUninstall.value = true
    return
  }

  const providerId = installedPrimary.value.provider

  actionBusy.value = true
  actionError.value = null
  actionMessage.value = null
  await jobsStore.uninstall(item.value.id, providerId)
  actionBusy.value = false
  confirmUninstall.value = false

  if (jobsStore.result?.results[0]?.status === 'done') {
    actionMessage.value = jobsStore.result.results[0].message
  } else {
    actionError.value = jobsStore.error ?? jobsStore.result?.results[0]?.message ?? '卸载失败。'
  }
}

async function toggleManualInstalled(): Promise<void> {
  if (item.value === null || manualBusy.value) {
    return
  }

  const nextInstalled = !manuallyMarked.value
  manualBusy.value = true
  manualMessage.value = null
  manualError.value = null

  const error = await managerStore.setManualInstalled(item.value.id, nextInstalled)
  manualBusy.value = false

  if (error === null) {
    manualMessage.value = nextInstalled ? '已标记为已安装' : '已取消手动标记'
  } else {
    manualError.value = error
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[85vh] max-w-[580px] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{{ item?.name ?? '软件设置' }}</DialogTitle>
        <DialogDescription>
          为单个软件选择底座、版本与安装范围。Scoop/Chocolatey 可留空使用最新版；Daidai
          使用清单固定版本。
        </DialogDescription>
      </DialogHeader>

      <div v-if="item" class="mt-4 space-y-5">
        <div v-if="installed.length > 0" class="border-y border-rule py-3">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusMark label="已安装" tone="positive" />
            <span class="font-mono text-[12px] text-muted">
              {{ installedVersion ?? '版本未知' }}
            </span>
            <span v-if="installedSourceLabel" class="text-[12px] text-muted">
              · {{ installedSourceLabel }}
            </span>
          </div>

          <DetectionEvidenceList :evidence="installedEvidence" :item-name="item.name" />

          <div v-if="installedPrimary?.provider" class="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" :disabled="actionBusy" @click="upgrade">
              升级
            </Button>
            <template v-if="showUninstall">
              <Button
                v-if="!confirmUninstall"
                variant="ghost"
                size="sm"
                class="text-negative hover:text-negative"
                :disabled="actionBusy"
                @click="uninstall"
              >
                卸载
              </Button>
              <template v-else>
                <span class="text-[12px] text-warning">确认卸载 {{ item.name }}？</span>
                <Button variant="destructive" size="sm" :disabled="actionBusy" @click="uninstall">
                  确认卸载
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :disabled="actionBusy"
                  @click="confirmUninstall = false"
                >
                  取消
                </Button>
              </template>
            </template>
          </div>
          <p v-if="installedDaidaiInstaller" class="mt-2 text-[12px] leading-relaxed text-muted">
            Daidai 安装器安装的软件不支持在应用内卸载，请在 Windows 应用列表中卸载。
          </p>
          <p
            v-if="installedPrimary?.provider === null"
            class="mt-2 text-[12px] leading-relaxed text-muted"
          >
            未托管：没有包管理器记录，无法在应用内升级或卸载。
          </p>
          <p
            v-if="actionBusy"
            class="mt-2 text-[12px] leading-relaxed text-muted"
            aria-live="polite"
          >
            {{ jobsStore.latestEvent?.message ?? '正在执行…' }}
          </p>
          <p v-if="actionMessage" class="mt-2 text-[12px] text-positive" aria-live="polite">
            {{ actionMessage }}
          </p>
          <p v-if="actionError" class="mt-2 text-[12px] text-negative" role="alert">
            {{ actionError }}
          </p>
        </div>

        <div v-if="showManualSection" class="border-y border-rule py-3">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p class="text-[13px] font-medium text-ink">便携版 / 绿色版</p>
            <StatusMark v-if="manuallyMarked" label="已手动标记" tone="positive" />
          </div>
          <p class="mt-1.5 text-[12px] leading-relaxed text-muted">
            没有注册表/开始菜单/包管理器记录时，可手动确认已安装；不会写入包管理器归属。
          </p>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="manualBusy"
              @click="toggleManualInstalled"
            >
              {{ manuallyMarked ? '取消手动标记' : '标记为已安装' }}
            </Button>
          </div>
          <p v-if="manualBusy" class="mt-2 text-[12px] text-muted" aria-live="polite">正在保存…</p>
          <p v-if="manualMessage" class="mt-2 text-[12px] text-positive" aria-live="polite">
            {{ manualMessage }}
          </p>
          <p v-if="manualError" class="mt-2 text-[12px] text-negative" role="alert">
            {{ manualError }}
          </p>
        </div>

        <div>
          <label class="text-[13px] font-medium text-ink" for="item-provider">安装底座</label>
          <Select
            id="item-provider"
            v-model="provider"
            name="software-provider"
            class="mt-1.5"
            aria-label="安装底座"
          >
            <option value="auto">自动（按软件类别）</option>
            <option value="scoop" :disabled="scoopRef === undefined">Scoop</option>
            <option value="chocolatey" :disabled="chocolateyRef === undefined">Chocolatey</option>
            <option value="daidai" :disabled="daidaiRef === undefined">Daidai</option>
          </Select>
          <p class="mt-1.5 text-[12px] leading-relaxed text-muted">
            自动遵循全局偏好；全局为自动时按类别在 Scoop/Chocolatey 间选择。Daidai
            仅在手动选择时使用，只有带内置清单的软件可选。
          </p>
          <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-muted">
            <span v-if="scoopRef"
              >Scoop: {{ scoopRef.bucket ? `${scoopRef.bucket}/` : '' }}{{ scoopRef.id }}</span
            >
            <span v-if="chocolateyRef">Chocolatey: {{ chocolateyRef.id }}</span>
            <span v-if="daidaiRef">Daidai: {{ daidaiRef.id }}</span>
          </div>
          <p
            v-if="resolutionError"
            class="mt-2 text-[12px] leading-relaxed text-negative"
            role="alert"
          >
            {{ resolutionError }}
          </p>
          <div v-if="resolvedProvider === 'daidai'" class="mt-2 border-y border-rule py-2">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
              <span class="text-muted">清单版本</span>
              <span class="font-mono text-ink">{{ daidaiManifest?.version ?? '未找到' }}</span>
              <span v-if="daidaiStrategy" class="text-muted">
                {{ daidaiStrategy === 'installer' ? '安装器' : '便携包' }}
              </span>
              <span v-if="daidaiScope" class="text-muted">
                {{ daidaiScope === 'machine' ? '机器级' : '用户级' }}
              </span>
            </div>
            <p v-if="daidaiManifest === null" class="mt-1 text-[12px] leading-relaxed text-warning">
              没有找到该软件的内置清单，Daidai 无法安装；请切换底座。
            </p>
          </div>
        </div>

        <div>
          <label class="text-[13px] font-medium text-ink" for="item-version">版本</label>
          <Input
            id="item-version"
            :model-value="versionLocked ? '' : version"
            name="software-version"
            class="mt-1.5 font-mono"
            type="text"
            :placeholder="versionLocked ? '使用 Daidai 清单固定版本' : '留空安装最新版'"
            autocomplete="off"
            spellcheck="false"
            :disabled="versionLocked"
            :aria-invalid="!versionValidation.ok"
            aria-describedby="item-version-help"
            @update:model-value="setVersion"
          />
          <p id="item-version-help" class="mt-1.5 text-[12px] leading-relaxed text-muted">
            <template v-if="versionLocked">
              使用 Daidai 清单固定版本{{
                daidaiManifest ? `（${daidaiManifest.version}）` : ''
              }}；不在应用内改版本。
            </template>
            <template v-else>
              Scoop 使用 pkg@version，Chocolatey 使用
              --version；只允许字母、数字、点、下划线、加号或连字符。
            </template>
          </p>
          <p v-if="!versionValidation.ok" class="mt-1 text-[12px] text-negative" role="alert">
            {{ versionValidation.message }}
          </p>
        </div>

        <div>
          <label class="text-[13px] font-medium text-ink" for="item-scope">安装范围</label>
          <Select
            id="item-scope"
            v-model="scopeValue"
            name="software-scope"
            class="mt-1.5"
            :disabled="scopeLocked"
            aria-label="安装范围"
          >
            <option value="user">当前用户（用户级）</option>
            <option value="global">所有用户（全局，需要管理员）</option>
          </Select>
          <p class="mt-1.5 text-[12px] leading-relaxed text-muted">
            <template v-if="resolvedProvider === 'daidai'">
              Daidai 清单固定为{{ daidaiScope === 'machine' ? '机器级' : '用户级' }}。
            </template>
            <template v-else-if="scopeLocked">Chocolatey 固定为机器级安装，需要 UAC。</template>
            <template v-else>Scoop 全局安装会写入 ProgramData，需要 UAC。</template>
          </p>
        </div>

        <div class="border-y border-rule py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[12px] text-muted">解析后的安装信息</p>
              <p class="mt-0.5 text-[11px] text-muted">安装目标（下次安装/升级）</p>
              <p class="mt-1 font-mono text-[12px] break-all text-ink">{{ pathPreview }}</p>
            </div>
            <Lock
              v-if="requiresElevation"
              class="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
          </div>
          <p class="mt-2 text-[12px] leading-relaxed text-muted">
            底座：{{ providerLabel }}<span v-if="requiresElevation"> · 需要管理员/UAC</span>
          </p>
          <p class="mt-1 text-[11px] leading-relaxed text-muted">
            路径为默认预览；自定义 SCOOP / SCOOP_GLOBAL 时以实际配置为准。
          </p>
        </div>
      </div>

      <DialogFooter>
        <Button variant="ghost" :disabled="!item" @click="reset">重置设置</Button>
        <Button variant="outline" @click="open = false">取消</Button>
        <Button :disabled="!canSave" @click="save">保存</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
