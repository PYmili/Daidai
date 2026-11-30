import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { MIRROR_TARGETS } from '@shared/mirrors'
import type { CreatePresetRequest, Preset } from '@shared/presets'
import type { SoftwareSettings } from '@shared/software-settings'
import { useEnvironmentStore } from './environment'
import { useMirrorsStore } from './mirrors'
import { usePackageManagersStore } from './package-managers'

export const usePresetsStore = defineStore('presets', () => {
  const managerStore = usePackageManagersStore()
  const environmentStore = useEnvironmentStore()
  const mirrorsStore = useMirrorsStore()

  const presets = ref<Preset[]>([])
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const lastMessage = ref<string | null>(null)

  const apiAvailable = computed(() => window.api?.presets !== undefined)

  async function refresh(): Promise<void> {
    if (loading.value) {
      return
    }

    loading.value = true
    error.value = null

    try {
      const api = window.api?.presets
      if (api === undefined) {
        presets.value = []
        return
      }

      const result = await api.list()
      if (!result.ok) {
        error.value = result.error.message
        return
      }

      presets.value = [...result.data]
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '配置方案读取失败。'
    } finally {
      loading.value = false
    }
  }

  function currentRequest(name: string): CreatePresetRequest {
    const preference = managerStore.preference === 'daidai' ? 'auto' : managerStore.preference

    return {
      name,
      providerPreference: preference,
      software: environmentStore.installRequest(),
      mirrors: MIRROR_TARGETS.map((target) => ({
        targetId: target.id,
        optionId: mirrorsStore.selectionFor(target.id)
      }))
    }
  }

  async function create(name: string): Promise<boolean> {
    const api = window.api?.presets
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return false
    }

    saving.value = true
    error.value = null
    lastMessage.value = null

    try {
      const result = await api.create(currentRequest(name))
      if (!result.ok) {
        error.value = result.error.message
        return false
      }

      lastMessage.value = `已保存方案「${result.data.name}」`
      await refresh()
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '配置方案保存失败。'
      return false
    } finally {
      saving.value = false
    }
  }

  async function remove(id: string): Promise<boolean> {
    const api = window.api?.presets
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return false
    }

    saving.value = true
    error.value = null
    lastMessage.value = null

    try {
      const result = await api.delete({ id })
      if (!result.ok) {
        error.value = result.error.message
        return false
      }

      lastMessage.value = '已删除配置方案'
      await refresh()
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '配置方案删除失败。'
      return false
    } finally {
      saving.value = false
    }
  }

  async function exportPreset(id: string): Promise<string | null> {
    const api = window.api?.presets
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return null
    }

    saving.value = true
    error.value = null
    lastMessage.value = null

    try {
      const result = await api.exportPreset({ id })
      if (!result.ok) {
        error.value = result.error.message
        return null
      }

      if (result.data === null) {
        return null
      }

      lastMessage.value = `已导出到 ${result.data.path}`
      return result.data.path
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '配置方案导出失败。'
      return null
    } finally {
      saving.value = false
    }
  }

  async function importPreset(): Promise<Preset | null> {
    const api = window.api?.presets
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return null
    }

    saving.value = true
    error.value = null
    lastMessage.value = null

    try {
      const result = await api.importPreset()
      if (!result.ok) {
        error.value = result.error.message
        return null
      }

      if (result.data === null) {
        return null
      }

      lastMessage.value = `已导入方案「${result.data.name}」`
      await refresh()
      return result.data
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '配置方案导入失败。'
      return null
    } finally {
      saving.value = false
    }
  }

  function applyPreset(preset: Preset): number {
    const entries = preset.software.map((entry) => ({
      itemId: entry.itemId,
      settings: {
        provider: entry.provider,
        version: entry.version,
        scope: entry.scope
      } satisfies SoftwareSettings
    }))

    const selected = environmentStore.applyPreset(entries, false)
    managerStore.setPreference(preset.providerPreference)
    mirrorsStore.applyPresetSelections(preset.mirrors)
    lastMessage.value = `已载入 ${selected} 项，尚未写入系统`

    return selected
  }

  return {
    presets,
    loading,
    saving,
    error,
    lastMessage,
    apiAvailable,
    refresh,
    create,
    remove,
    exportPreset,
    importPreset,
    applyPreset
  }
})
