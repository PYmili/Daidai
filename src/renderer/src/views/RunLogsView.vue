<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ChevronDown, ChevronUp, RotateCw, Trash2 } from 'lucide-vue-next'
import PageHeader from '@/components/layout/PageHeader.vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatusMark } from '@/components/ui/status-mark'
import { RUN_KINDS, RUN_KIND_LABELS, RUN_STATUS_LABELS, type RunStatus } from '@shared/runs'
import { formatLogTime } from '@/lib/format'
import { useRunLogsStore } from '@/stores/run-logs'

const store = useRunLogsStore()

const expandedId = ref<string | null>(null)
const clearOpen = ref(false)

const kindTabs = computed(() => [
  { id: 'all' as const, label: '全部', count: store.counts.all },
  ...RUN_KINDS.filter((kind) => store.counts[kind] > 0).map((kind) => ({
    id: kind,
    label: RUN_KIND_LABELS[kind],
    count: store.counts[kind]
  }))
])

const summary = computed(
  () =>
    `${store.entries.length} 条记录${store.filtered.length === store.entries.length ? '' : ` · 当前显示 ${store.filtered.length} 条`}`
)

function statusTone(status: RunStatus): 'positive' | 'negative' | 'muted' {
  if (status === 'success') return 'positive'
  if (status === 'failed') return 'negative'
  return 'muted'
}

function toggleOutput(id: string): void {
  expandedId.value = expandedId.value === id ? null : id
}

function clearFilters(): void {
  store.setKind('all')
  store.setStatus('all')
  store.setQuery('')
}

async function clearLogs(): Promise<void> {
  const cleared = await store.clear()
  if (cleared) {
    clearOpen.value = false
    expandedId.value = null
    clearFilters()
  }
}

onMounted(() => {
  void store.refresh()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader
      title="运行记录"
      description="安装、底座、镜像、环境变量与配置方案的执行结果；日志最多保留最近 500 条。"
    >
      <template #actions>
        <Button variant="outline" :disabled="store.loading" @click="store.refresh()">
          <RotateCw class="size-3.5" aria-hidden="true" />
          刷新
        </Button>
        <Button
          variant="outline"
          :disabled="store.entries.length === 0 || store.clearing"
          class="text-negative hover:text-negative"
          @click="clearOpen = true"
        >
          <Trash2 class="size-3.5" aria-hidden="true" />
          清空
        </Button>
      </template>
    </PageHeader>

    <p class="mt-2 font-mono text-[12px] text-muted">{{ summary }}</p>

    <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
      {{ store.error }}
    </p>
    <p
      v-if="!store.apiAvailable"
      class="mt-3 border border-dashed border-control px-3 py-2 text-[12px] leading-relaxed text-muted"
    >
      浏览器预览无法读取运行记录；请在 Daidai 桌面窗口中查看。
    </p>

    <div
      class="mt-4 flex items-center gap-5 overflow-x-auto overflow-y-hidden border-b border-rule"
      role="group"
      aria-label="按运行类型筛选"
    >
      <button
        v-for="tab in kindTabs"
        :key="tab.id"
        type="button"
        class="relative shrink-0 pt-0.5 pb-2 text-[13px] whitespace-nowrap transition-colors"
        :class="store.kindFilter === tab.id ? 'text-ink' : 'text-muted hover:text-ink'"
        :aria-pressed="store.kindFilter === tab.id"
        @click="store.setKind(tab.id)"
      >
        {{ tab.label }}
        <span class="ml-1.5 font-mono text-[12px] text-muted">{{ tab.count }}</span>
        <span
          v-if="store.kindFilter === tab.id"
          class="absolute right-0 -bottom-px left-0 h-0.5 bg-accent"
          aria-hidden="true"
        />
      </button>
    </div>

    <div class="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="w-full sm:w-[180px]">
        <Select
          :model-value="store.statusFilter"
          name="run-log-status"
          aria-label="按状态筛选"
          @update:model-value="store.setStatus($event as 'all' | RunStatus)"
        >
          <option value="all">全部状态</option>
          <option value="success">{{ RUN_STATUS_LABELS.success }}</option>
          <option value="failed">{{ RUN_STATUS_LABELS.failed }}</option>
          <option value="cancelled">{{ RUN_STATUS_LABELS.cancelled }}</option>
        </Select>
      </div>
      <div class="relative w-full sm:w-[300px]">
        <Input
          :model-value="store.query"
          name="run-log-search"
          type="text"
          placeholder="搜索标题、详情或输出"
          aria-label="搜索运行记录"
          @update:model-value="store.setQuery(String($event))"
        />
      </div>
    </div>

    <div v-if="store.loading && store.entries.length === 0" class="mt-4 border-y border-rule">
      <div v-for="index in 4" :key="index" class="border-b border-rule px-3 py-4 last:border-b-0">
        <div class="h-4 w-56 bg-raised" aria-hidden="true"></div>
        <div class="mt-2 h-3 w-full max-w-xl bg-raised" aria-hidden="true"></div>
      </div>
      <span class="sr-only">正在读取运行记录…</span>
    </div>

    <EmptyState
      v-else-if="store.filtered.length === 0"
      class="mt-4"
      :title="store.entries.length === 0 ? '还没有运行记录。' : '没有匹配的运行记录。'"
      :description="
        store.entries.length === 0
          ? '安装、镜像或环境变量操作完成后会出现在这里。'
          : '换一个类型、状态或关键词再试。'
      "
    >
      <button
        v-if="store.entries.length > 0"
        type="button"
        class="text-[13px] text-muted underline underline-offset-4 transition-colors hover:text-ink"
        @click="clearFilters"
      >
        清除筛选
      </button>
    </EmptyState>

    <div v-else class="mt-4 divide-y divide-rule border-y border-rule">
      <div
        v-for="entry in store.filtered"
        :key="entry.id"
        class="px-3 py-3"
        :data-testid="`log-${entry.id}`"
      >
        <div class="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
          <div class="flex shrink-0 items-center gap-3 sm:w-[208px]">
            <span class="font-mono text-[12px] text-muted tabular-nums">
              {{ formatLogTime(entry.at) }}
            </span>
            <span class="text-[11px] text-muted">{{ RUN_KIND_LABELS[entry.kind] }}</span>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p class="text-[13px] font-medium text-ink">{{ entry.title }}</p>
              <StatusMark
                :label="RUN_STATUS_LABELS[entry.status]"
                :tone="statusTone(entry.status)"
              />
            </div>
            <p class="mt-0.5 text-[12px] leading-relaxed text-muted">{{ entry.detail }}</p>
            <button
              v-if="entry.output"
              type="button"
              class="mt-1 inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-ink"
              :aria-expanded="expandedId === entry.id"
              @click="toggleOutput(entry.id)"
            >
              {{ expandedId === entry.id ? '收起输出' : '展开输出' }}
              <ChevronUp v-if="expandedId === entry.id" class="size-3" aria-hidden="true" />
              <ChevronDown v-else class="size-3" aria-hidden="true" />
            </button>
            <pre
              v-if="entry.output && expandedId === entry.id"
              class="mt-2 max-h-60 overflow-auto border border-border-soft bg-surface px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted"
              >{{ entry.output }}</pre>
          </div>
        </div>
      </div>
    </div>

    <Dialog v-model:open="clearOpen">
      <DialogContent class="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>清空运行记录</DialogTitle>
          <DialogDescription>
            确认清空全部 {{ store.entries.length }} 条运行记录？此操作无法撤销。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" @click="clearOpen = false">取消</Button>
          <Button variant="destructive" :disabled="store.clearing" @click="clearLogs">
            确认清空
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
