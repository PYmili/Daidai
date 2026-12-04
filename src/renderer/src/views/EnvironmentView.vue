<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { RotateCw } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import PageHeader from '@/components/layout/PageHeader.vue'
import ReadinessStrip from '@/components/environment/ReadinessStrip.vue'
import EnvironmentToolbar from '@/components/environment/EnvironmentToolbar.vue'
import SoftwareList from '@/components/environment/SoftwareList.vue'
import InstallManifest from '@/components/environment/InstallManifest.vue'
import InstallPlanDialog from '@/components/environment/InstallPlanDialog.vue'
import ItemSettingsDialog from '@/components/environment/ItemSettingsDialog.vue'
import type { SoftwareItem } from '@shared/catalog'
import { SOFTWARE_CATALOG } from '@shared/catalog'
import { useEnvironmentStore } from '@/stores/environment'
import { useJobsStore } from '@/stores/jobs'
import { usePackageManagersStore } from '@/stores/package-managers'

const store = useEnvironmentStore()
const managerStore = usePackageManagersStore()
const jobsStore = useJobsStore()

const installOpen = ref(false)
const settingsOpen = ref(false)
const settingsItem = ref<SoftwareItem | null>(null)

const summary = computed(() => {
  if (!managerStore.detectionAvailable && !managerStore.loading) {
    return '浏览器预览无法读取本机软件状态；请在 Daidai 桌面窗口中查看。'
  }

  const system = managerStore.system
  if (system === null) {
    return managerStore.loading ? '正在读取本机环境…' : '尚未完成本机环境检测。'
  }

  return `${system.hostname} · ${system.osName} · ${system.arch} · ${SOFTWARE_CATALOG.length} 项可配置，${store.installedCount} 项已安装`
})

const canStart = computed(() => store.canInstall && !managerStore.loading && !jobsStore.running)

function refresh(): void {
  void managerStore.refresh()
}

function openSettings(item: SoftwareItem): void {
  settingsItem.value = item
  settingsOpen.value = true
}

function openInstall(): void {
  if (!canStart.value) {
    return
  }

  if (!jobsStore.running) {
    jobsStore.reset()
  }
  installOpen.value = true
}

onMounted(() => {
  void managerStore.refresh()
  void managerStore.refreshDaidaiManifests()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader title="环境配置" :description="summary">
      <template #actions>
        <Button variant="outline" :disabled="managerStore.loading" @click="refresh">
          <RotateCw class="size-3.5" aria-hidden="true" />
          刷新检测
        </Button>
        <Button
          v-if="jobsStore.running && jobsStore.action === 'install'"
          variant="outline"
          @click="installOpen = true"
        >
          查看安装进度
        </Button>
        <Button v-else :disabled="!canStart" @click="openInstall">
          开始安装（{{ store.selectedCount }}）
        </Button>
      </template>
    </PageHeader>

    <p
      v-if="managerStore.preference === 'daidai'"
      class="mt-3 text-[12px] leading-relaxed text-warning"
    >
      当前偏好为 Daidai：只有带内置清单的软件可安装，其他软件会显示不可用。
      <RouterLink
        to="/settings"
        class="text-accent-ink underline underline-offset-4 hover:text-ink"
      >
        去设置页切换
      </RouterLink>
    </p>

    <p
      v-if="store.unavailableSelectedCount > 0"
      class="mt-3 text-[12px] leading-relaxed text-warning"
    >
      当前底座下有 {{ store.unavailableSelectedCount }} 个已选软件不可用，请切换底座或取消选择。
    </p>

    <p
      v-if="store.installPlanErrors.length > 0"
      class="mt-3 text-[12px] leading-relaxed text-negative"
      role="alert"
    >
      安装计划存在 {{ store.installPlanErrors.length }} 个问题，请打开逐项设置修正。
    </p>

    <p v-if="managerStore.error" class="mt-3 text-[12px] text-negative" role="alert">
      {{ managerStore.error }}
    </p>

    <p
      v-else-if="managerStore.providerErrors.length > 0"
      class="mt-3 text-[12px] leading-relaxed text-warning"
    >
      部分底座检测失败：
      <span class="font-mono">{{
        managerStore.providerErrors.map((entry) => entry.provider).join(' / ')
      }}</span>
      ；可到设置页查看详情。
    </p>

    <p
      v-if="managerStore.scanWarnings.length > 0"
      class="mt-3 text-[12px] leading-relaxed break-words text-warning"
    >
      系统软件检测未完全成功：
      <span class="font-mono break-all">{{ managerStore.scanWarnings.join('；') }}</span>
      ；当前仍使用包管理器与 PATH 结果。
    </p>

    <p
      v-if="managerStore.manifestWarnings.length > 0"
      class="mt-3 text-[12px] leading-relaxed break-words text-warning"
      role="alert"
    >
      Daidai 内置清单读取异常：
      <span class="font-mono break-all">{{ managerStore.manifestWarnings.join('；') }}</span>
      ；相关软件会显示不可用。
    </p>

    <ReadinessStrip
      class="mt-6"
      :installed-count="store.installedCount"
      :total-count="SOFTWARE_CATALOG.length"
      :selected-count="store.selectedCount"
      :elevation-count="store.elevationCount"
      :unmanaged-count="store.unmanagedCount"
    />

    <div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_344px]">
      <section class="min-w-0" aria-labelledby="software-heading">
        <h2 id="software-heading" class="sr-only">软件列表</h2>
        <EnvironmentToolbar
          :query="store.query"
          :status-filter="store.statusFilter"
          :counts="store.filterCounts"
          @update:query="store.query = $event"
          @update:status-filter="store.setStatusFilter($event)"
        />
        <SoftwareList class="mt-4" @settings="openSettings" />
      </section>

      <InstallManifest />
    </div>

    <InstallPlanDialog v-model:open="installOpen" />
    <ItemSettingsDialog v-model:open="settingsOpen" :item="settingsItem" />
  </div>
</template>
