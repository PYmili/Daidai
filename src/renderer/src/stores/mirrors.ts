import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { MIRROR_TARGETS, type MirrorTargetId, type MirrorTargetState } from '@shared/mirrors'

export const useMirrorsStore = defineStore('mirrors', () => {
  const states = ref<MirrorTargetState[]>([])
  const selections = ref<Partial<Record<MirrorTargetId, string>>>({})
  const loading = ref(false)
  const applyingTargetId = ref<MirrorTargetId | null>(null)
  const error = ref<string | null>(null)
  const lastMessage = ref<string | null>(null)

  const apiAvailable = computed(() => window.api?.mirrors !== undefined)

  const officialCount = computed(
    () =>
      states.value.filter((state) => state.activeOptionId === state.target.officialOptionId).length
  )

  const switchedCount = computed(() => states.value.length - officialCount.value)

  function seedSelections(force: boolean): void {
    const next = { ...selections.value }

    for (const state of states.value) {
      if (force || next[state.target.id] === undefined) {
        next[state.target.id] = state.activeOptionId ?? state.target.officialOptionId
      }
    }

    selections.value = next
  }

  function stateFor(targetId: MirrorTargetId): MirrorTargetState | undefined {
    return states.value.find((state) => state.target.id === targetId)
  }

  function selectionFor(targetId: MirrorTargetId): string {
    const state = stateFor(targetId)
    return (
      selections.value[targetId] ??
      state?.activeOptionId ??
      state?.target.officialOptionId ??
      'official'
    )
  }

  function setSelection(targetId: MirrorTargetId, optionId: string): void {
    selections.value = { ...selections.value, [targetId]: optionId }
  }

  async function refresh(forceSeed = false): Promise<void> {
    if (loading.value) {
      return
    }

    loading.value = true
    error.value = null

    try {
      const api = window.api?.mirrors
      if (api === undefined) {
        states.value = []
        return
      }

      const result = await api.list()
      if (!result.ok) {
        error.value = result.error.message
        return
      }

      states.value = [...result.data]
      seedSelections(forceSeed)
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '镜像源读取失败。'
    } finally {
      loading.value = false
    }
  }

  async function apply(targetId: MirrorTargetId): Promise<boolean> {
    const api = window.api?.mirrors
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return false
    }

    const optionId = selectionFor(targetId)
    applyingTargetId.value = targetId
    error.value = null
    lastMessage.value = null

    try {
      const result = await api.apply({ targetId, optionId })
      if (!result.ok) {
        error.value = result.error.message
        return false
      }

      lastMessage.value = result.data.message
      await refresh()
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '镜像源写入失败。'
      return false
    } finally {
      applyingTargetId.value = null
    }
  }

  async function reset(targetId: MirrorTargetId): Promise<boolean> {
    const api = window.api?.mirrors
    if (api === undefined) {
      error.value = '此功能需要在 Daidai 桌面窗口中运行。'
      return false
    }

    applyingTargetId.value = targetId
    error.value = null
    lastMessage.value = null

    try {
      const result = await api.reset({ targetId })
      if (!result.ok) {
        error.value = result.error.message
        return false
      }

      lastMessage.value = result.data.message
      selections.value = { ...selections.value, [targetId]: 'official' }
      await refresh()
      return true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '恢复官方源失败。'
      return false
    } finally {
      applyingTargetId.value = null
    }
  }

  function applyPresetSelections(
    list: readonly { targetId: MirrorTargetId; optionId: string }[]
  ): void {
    const next = { ...selections.value }

    for (const entry of list) {
      if (MIRROR_TARGETS.some((target) => target.id === entry.targetId)) {
        next[entry.targetId] = entry.optionId
      }
    }

    selections.value = next
  }

  function officialOptionFor(targetId: MirrorTargetId): string {
    return stateFor(targetId)?.target.officialOptionId ?? 'official'
  }

  return {
    states,
    selections,
    loading,
    applyingTargetId,
    error,
    lastMessage,
    apiAvailable,
    officialCount,
    switchedCount,
    stateFor,
    selectionFor,
    setSelection,
    refresh,
    apply,
    reset,
    applyPresetSelections,
    officialOptionFor
  }
})
