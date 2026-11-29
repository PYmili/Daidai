<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { formatSize } from '@/lib/format'
import { useEnvironmentStore } from '@/stores/environment'

type CopyState = 'idle' | 'copied' | 'failed'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const store = useEnvironmentStore()
const copyState = ref<CopyState>('idle')
let copyTimer: ReturnType<typeof setTimeout> | undefined

const open = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

const manifestText = computed(() => {
  const lines = [
    'Daidai 配置清单',
    '本机：示例本机 · Windows 11 · x64',
    `已选：${store.selectedCount} 项`,
    ''
  ]

  for (const item of store.selectedItems) {
    lines.push(
      `- ${item.name} ${item.version}（下载 ${formatSize(item.downloadMb)}，占用 ${formatSize(item.installMb)}）`
    )
  }

  lines.push(
    '',
    `预计下载：${formatSize(store.totalDownloadMb)}`,
    `预计占用：${formatSize(store.totalInstallMb)}`,
    '镜像源：npm npmmirror / PyPI TUNA'
  )

  return lines.join('\n')
})

function fallbackCopy(text: string): boolean {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  document.body.removeChild(textarea)

  return copied
}

async function copyManifest(): Promise<void> {
  let copied = false

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(manifestText.value)
      copied = true
    }
  } catch {
    copied = false
  }

  if (!copied) {
    copied = fallbackCopy(manifestText.value)
  }

  copyState.value = copied ? 'copied' : 'failed'

  if (copyTimer) {
    clearTimeout(copyTimer)
  }

  copyTimer = setTimeout(() => {
    copyState.value = 'idle'
  }, 2000)
}

onBeforeUnmount(() => {
  if (copyTimer) {
    clearTimeout(copyTimer)
  }
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-[560px]">
      <DialogHeader>
        <DialogTitle>配置预览</DialogTitle>
        <DialogDescription>
          安装引擎尚未接入。下面是本轮选择的软件清单，不会修改系统。
        </DialogDescription>
      </DialogHeader>

      <div class="mt-4 max-h-64 overflow-y-auto border-y border-rule py-1">
        <p v-if="store.selectedCount === 0" class="py-4 text-[13px] text-muted">尚未选择软件。</p>
        <ul v-else class="divide-y divide-rule">
          <li
            v-for="item in store.selectedItems"
            :key="item.id"
            class="flex items-center justify-between gap-4 py-2"
          >
            <div class="min-w-0">
              <p class="truncate text-[13px] font-medium text-ink">{{ item.name }}</p>
              <p class="font-mono text-[12px] text-muted">{{ item.version }}</p>
            </div>
            <span class="shrink-0 font-mono text-[13px] text-muted tabular-nums">
              下载 {{ formatSize(item.downloadMb) }}
            </span>
          </li>
        </ul>
      </div>

      <dl class="mt-3 space-y-1.5 text-[13px]">
        <div class="flex items-center justify-between gap-3">
          <dt class="text-muted">预计下载</dt>
          <dd class="font-mono text-ink tabular-nums">
            {{ formatSize(store.totalDownloadMb) }}
          </dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-muted">预计占用</dt>
          <dd class="font-mono text-ink tabular-nums">
            {{ formatSize(store.totalInstallMb) }}
          </dd>
        </div>
        <div class="flex items-center justify-between gap-3">
          <dt class="text-muted">镜像源</dt>
          <dd class="font-mono text-[12px] text-ink">npm npmmirror · PyPI TUNA</dd>
        </div>
      </dl>

      <p class="sr-only" role="status">
        {{ copyState === 'copied' ? '清单已复制' : copyState === 'failed' ? '复制失败' : '' }}
      </p>

      <DialogFooter>
        <DialogClose as-child>
          <Button variant="outline">关闭</Button>
        </DialogClose>
        <Button :disabled="store.selectedCount === 0" @click="copyManifest">
          {{ copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制清单' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
