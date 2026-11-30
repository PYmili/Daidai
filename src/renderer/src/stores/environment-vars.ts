import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { EnvironmentSnapshot } from '@shared/environment-vars'

export const useEnvironmentVarsStore = defineStore('environment-vars', () => {
  const snapshot = ref<EnvironmentSnapshot | null>(null)
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const lastMessage = ref<string | null>(null)

  const apiAvailable = computed(() => window.api?.env !== undefined)

  const variables = computed(() => snapshot.value?.variables ?? [])
  const pathEntries = computed(() => snapshot.value?.pathEntries ?? [])

  function applySnapshot(next: EnvironmentSnapshot): void {
    snapshot.value = {
      ...next,
      variables: [...next.variables],
      pathEntries: [...next.pathEntries]
    }
  }

  async function refresh(): Promise<void> {
    if (loading.value) {
      return
    }

    loading.value = true
    error.value = null

    try {
      const api = window.api?.env
      if (api === undefined) {
        snapshot.value = null
        return
      }

      const result = await api.list()
      if (!result.ok) {
        error.value = result.error.message
        return
      }

      applySnapshot(result.data)
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '环境变量读取失败。'
    } finally {
      loading.value = false
    }
  }

  async function runMutation(
    action: (
      api: NonNullable<Window['api']>['env']
    ) => Promise<
      { ok: true; data: EnvironmentSnapshot } | { ok: false; error: { message: string } }
    >,
    message: string
  ): Promise<boolean> {
    const api = window.api?.env
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return false
    }

    saving.value = true
    error.value = null
    lastMessage.value = null

    try {
      const result = await action(api)

      if (!result.ok) {
        error.value = result.error.message
        return false
      }

      applySnapshot(result.data)
      lastMessage.value = message
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '环境变量写入失败。'
      return false
    } finally {
      saving.value = false
    }
  }

  function setVariable(name: string, value: string | null): Promise<boolean> {
    return runMutation(
      (api) => api.set({ name, value }),
      value === null ? `已删除 ${name}` : `已保存 ${name}`
    )
  }

  function deleteVariable(name: string): Promise<boolean> {
    return runMutation((api) => api.delete({ name }), `已删除 ${name}`)
  }

  function addPath(path: string): Promise<boolean> {
    return runMutation((api) => api.addPath({ path }), '已追加 PATH 条目')
  }

  function removePath(path: string): Promise<boolean> {
    return runMutation((api) => api.removePath({ path }), '已移除 PATH 条目')
  }

  async function selectDirectory(): Promise<string | null> {
    const api = window.api?.env
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return null
    }

    const result = await api.selectDirectory().catch(() => null)
    if (result === null || !result.ok) {
      if (result !== null && !result.ok) {
        error.value = result.error.message
      }
      return null
    }

    return result.data?.path ?? null
  }

  return {
    snapshot,
    loading,
    saving,
    error,
    lastMessage,
    apiAvailable,
    variables,
    pathEntries,
    refresh,
    setVariable,
    deleteVariable,
    addPath,
    removePath,
    selectDirectory
  }
})
