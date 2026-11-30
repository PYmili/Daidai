<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import {
  detectionSourceWithProvider,
  primaryDetectionEvidence,
  sortDetectionEvidence
} from '@shared/detection'
import type { DetectionEvidence, InstalledSource } from '@shared/environment-scan'

const props = defineProps<{
  evidence: readonly DetectionEvidence[]
  itemName: string
}>()

interface EvidenceGroup {
  readonly source: InstalledSource
  readonly provider: DetectionEvidence['provider']
  readonly evidence: DetectionEvidence
  readonly extraRecordCount: number
  readonly extraPathCount: number
}

const expanded = ref(false)
const uid = useId()
const triggerId = `${uid}-trigger`
const panelId = `${uid}-panel`

const sortedEvidence = computed(() => sortDetectionEvidence(props.evidence))

const primaryLabel = computed(() => {
  const primary = primaryDetectionEvidence(props.evidence)
  return primary === null ? null : detectionSourceWithProvider(primary.source, primary.provider)
})

const groups = computed<EvidenceGroup[]>(() => {
  const bySource = new Map<string, DetectionEvidence[]>()

  for (const entry of sortedEvidence.value) {
    const key = `${entry.source}:${entry.provider ?? ''}`
    const existing = bySource.get(key) ?? []
    existing.push(entry)
    bySource.set(key, existing)
  }

  return Array.from(bySource.values())
    .slice(0, 6)
    .flatMap((entries) => {
      const first = entries[0]
      if (first === undefined) {
        return []
      }

      const representative =
        entries.find((entry) => entry.path !== null && entry.path !== '') ?? first
      const paths = new Set(
        entries
          .map((entry) => entry.path)
          .filter((path): path is string => path !== null && path !== '')
      )
      const extraPathCount = paths.size - (representative.path ? 1 : 0)

      return [
        {
          source: representative.source,
          provider: representative.provider,
          evidence: representative,
          extraRecordCount: entries.length - 1,
          extraPathCount: Math.max(0, extraPathCount)
        }
      ]
    })
})

const triggerLabel = computed(() =>
  expanded.value ? '收起检测依据' : `检测依据（${sortedEvidence.value.length}）`
)
</script>

<template>
  <div class="mt-2">
    <button
      :id="triggerId"
      type="button"
      class="flex min-h-11 w-full items-center justify-between gap-2 text-left text-[12px] text-muted transition-colors hover:text-ink md:h-9 md:min-h-0"
      :aria-expanded="expanded"
      :aria-controls="panelId"
      :aria-label="`${props.itemName} ${triggerLabel}`"
      @click="expanded = !expanded"
    >
      <span>{{ triggerLabel }}</span>
      <ChevronDown
        class="size-3.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none"
        :class="expanded ? 'rotate-180' : ''"
        aria-hidden="true"
      />
    </button>

    <div
      v-if="expanded"
      :id="panelId"
      role="region"
      :aria-labelledby="triggerId"
      class="mt-1 border border-rule px-3 py-2"
    >
      <p v-if="sortedEvidence.length > 0" class="text-[11px] text-muted">
        <span class="font-mono tabular-nums">{{ sortedEvidence.length }}</span> 条依据
        <span v-if="primaryLabel !== null"> · 主来源：{{ primaryLabel }}</span>
      </p>

      <div v-if="groups.length > 0" class="mt-2 divide-y divide-rule">
        <div
          v-for="group in groups"
          :key="`${group.source}:${group.provider ?? ''}`"
          class="py-2 first:pt-0 last:pb-0"
        >
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span class="text-[13px] text-ink">
              {{ detectionSourceWithProvider(group.source, group.provider) }}
            </span>
            <span v-if="group.evidence.name" class="text-[12px] break-words text-muted">
              {{ group.evidence.name }}
            </span>
            <span v-if="group.evidence.version" class="font-mono text-[12px] text-muted">
              <span class="sr-only">版本 </span>{{ group.evidence.version }}
            </span>
            <span
              v-if="group.extraRecordCount > 0 || group.extraPathCount > 0"
              class="text-[11px] text-muted"
            >
              另有 {{ Math.max(group.extraRecordCount, group.extraPathCount) }} 条记录
            </span>
          </div>
          <p
            v-if="group.evidence.path"
            class="mt-0.5 font-mono text-[11px] leading-relaxed break-all text-muted"
            :title="group.evidence.path"
          >
            <span class="sr-only">路径 </span>{{ group.evidence.path }}
          </p>
        </div>
      </div>

      <p v-else class="mt-2 text-[12px] text-muted">本次扫描未返回检测依据。</p>
    </div>
  </div>
</template>
