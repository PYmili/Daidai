<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, RotateCw, Trash2 } from 'lucide-vue-next'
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
import { Textarea } from '@/components/ui/textarea'
import {
  isValidEnvironmentName,
  validateEnvironmentValue,
  type EnvironmentVariable
} from '@shared/environment-vars'
import { formatLogTime } from '@/lib/format'
import { useEnvironmentVarsStore } from '@/stores/environment-vars'

const store = useEnvironmentVarsStore()

const search = ref('')
const dialogOpen = ref(false)
const editingName = ref<string | null>(null)
const formName = ref('')
const formValue = ref('')
const nameTouched = ref(false)
const valueTouched = ref(false)
const confirmDeleteName = ref<string | null>(null)
const pathBusy = ref(false)

const isEditing = computed(() => editingName.value !== null)

const filteredVariables = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('zh-CN')
  if (query === '') {
    return store.variables
  }

  return store.variables.filter((variable) =>
    `${variable.name} ${variable.value}`.toLocaleLowerCase('zh-CN').includes(query)
  )
})

const nameError = computed(() => {
  if (isEditing.value) {
    return null
  }

  return isValidEnvironmentName(formName.value)
    ? null
    : '名称只能包含字母、数字、下划线或括号，且不能以数字开头。'
})

const valueError = computed(() => validateEnvironmentValue(formValue.value))

const nameConflict = computed(
  () =>
    !isEditing.value &&
    store.variables.some(
      (variable) =>
        variable.name.toLocaleLowerCase('en-US') ===
        formName.value.trim().toLocaleLowerCase('en-US')
    )
)

const formValid = computed(
  () =>
    !isEditing.value && nameError.value === null && valueError.value === null && !nameConflict.value
)

const summary = computed(() => {
  const checked = store.snapshot?.checkedAt
  return `用户变量 ${store.variables.length} · PATH ${store.pathEntries.length} 项${
    checked ? ` · 检查于 ${formatLogTime(checked)}` : ''
  }`
})

function openCreate(): void {
  editingName.value = null
  formName.value = ''
  formValue.value = ''
  nameTouched.value = false
  valueTouched.value = false
  dialogOpen.value = true
}

function openEdit(variable: EnvironmentVariable): void {
  editingName.value = variable.name
  formName.value = variable.name
  formValue.value = variable.value
  nameTouched.value = true
  valueTouched.value = true
  dialogOpen.value = true
}

async function submit(): Promise<void> {
  nameTouched.value = true
  valueTouched.value = true

  if (isEditing.value) {
    if (valueError.value !== null) {
      return
    }

    const saved = await store.setVariable(formName.value, formValue.value)
    if (saved) {
      dialogOpen.value = false
    }
    return
  }

  if (!formValid.value) {
    return
  }

  const saved = await store.setVariable(formName.value.trim(), formValue.value)
  if (saved) {
    dialogOpen.value = false
  }
}

async function addPath(): Promise<void> {
  pathBusy.value = true
  const path = await store.selectDirectory()
  pathBusy.value = false

  if (path === null) {
    return
  }

  await store.addPath(path)
}

async function removePath(path: string): Promise<void> {
  pathBusy.value = true
  await store.removePath(path)
  pathBusy.value = false
}

async function confirmDelete(): Promise<void> {
  const name = confirmDeleteName.value
  if (name === null) {
    return
  }

  const deleted = await store.deleteVariable(name)
  if (deleted) {
    confirmDeleteName.value = null
  }
}

onMounted(() => {
  void store.refresh()
})
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <PageHeader title="环境变量" :description="summary">
      <template #actions>
        <Button variant="outline" :disabled="store.loading" @click="store.refresh()">
          <RotateCw class="size-3.5" aria-hidden="true" />
          刷新
        </Button>
        <Button @click="openCreate">
          <Plus class="size-3.5" aria-hidden="true" />
          新建变量
        </Button>
      </template>
    </PageHeader>

    <p class="mt-4 max-w-[78ch] text-[12px] leading-relaxed text-muted">
      只读写当前用户（HKCU）的环境变量；新启动的进程才会读取新值。PATH 条目在下方单独管理。
    </p>

    <p v-if="store.lastMessage" class="mt-3 text-[12px] text-positive" aria-live="polite">
      {{ store.lastMessage }}
    </p>
    <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
      {{ store.error }}
    </p>
    <p
      v-if="!store.apiAvailable"
      class="mt-3 border border-dashed border-control px-3 py-2 text-[12px] leading-relaxed text-muted"
    >
      浏览器预览无法读取或写入本机环境变量；请在 Daidai 桌面窗口中查看。
    </p>

    <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <h2 class="text-[14px] font-semibold text-ink">用户变量</h2>
      <div class="relative w-full sm:w-[300px]">
        <Input
          v-model="search"
          name="environment-search"
          type="text"
          placeholder="搜索名称或值"
          aria-label="搜索环境变量"
        />
      </div>
    </div>

    <div
      class="mt-3 hidden grid-cols-[minmax(0,220px)_minmax(0,1fr)_80px] gap-x-4 border-b border-rule px-3 pb-2 text-[12px] text-muted sm:grid"
    >
      <span>名称</span>
      <span>值</span>
      <span class="text-right">操作</span>
    </div>

    <div v-if="store.loading && store.variables.length === 0" class="mt-3 border-y border-rule">
      <div v-for="index in 4" :key="index" class="border-b border-rule px-3 py-4 last:border-b-0">
        <div class="h-4 w-40 bg-raised" aria-hidden="true"></div>
        <div class="mt-2 h-3 w-full max-w-xl bg-raised" aria-hidden="true"></div>
      </div>
      <span class="sr-only">正在读取用户环境变量…</span>
    </div>

    <EmptyState
      v-else-if="filteredVariables.length === 0"
      class="mt-3"
      :title="store.variables.length === 0 ? '还没有用户级环境变量。' : '没有匹配的变量。'"
      :description="
        store.variables.length === 0 ? '新建变量后会写入 HKCU\\Environment。' : '换一个关键词再试。'
      "
    />

    <div v-else class="mt-3 divide-y divide-rule border-y border-rule">
      <div
        v-for="variable in filteredVariables"
        :key="variable.name"
        class="grid grid-cols-1 gap-1 px-3 py-3 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)_80px] sm:items-center sm:gap-x-4"
      >
        <span class="font-mono text-[13px] text-ink">{{ variable.name }}</span>
        <span class="truncate font-mono text-[12px] text-muted" :title="variable.value">
          {{ variable.value || '（空值）' }}
        </span>
        <div class="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            :aria-label="`编辑 ${variable.name}`"
            @click="openEdit(variable)"
          >
            <Pencil class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="text-negative hover:text-negative"
            :aria-label="`删除 ${variable.name}`"
            @click="confirmDeleteName = variable.name"
          >
            <Trash2 class="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>

    <section class="mt-8" aria-labelledby="path-heading">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="path-heading" class="text-[14px] font-semibold text-ink">用户 PATH</h2>
          <p class="mt-0.5 text-[12px] text-muted">
            {{ store.pathEntries.length }} 个条目；只影响当前用户。
          </p>
        </div>
        <Button variant="outline" :disabled="pathBusy || store.saving" @click="addPath">
          <Plus class="size-3.5" aria-hidden="true" />
          添加目录
        </Button>
      </div>

      <div
        v-if="store.loading && store.pathEntries.length === 0"
        class="mt-3 border border-dashed border-control px-4 py-6 text-[13px] text-muted"
      >
        正在读取用户 PATH…
      </div>

      <EmptyState
        v-else-if="store.pathEntries.length === 0"
        class="mt-3"
        title="用户 PATH 为空。"
        description="添加目录后，新启动的终端会从这些位置查找可执行文件。"
      />

      <ol v-else class="mt-3 divide-y divide-rule border-y border-rule">
        <li
          v-for="(entry, index) in store.pathEntries"
          :key="`${index}-${entry}`"
          class="flex items-center gap-3 px-3 py-2.5"
        >
          <span class="w-8 shrink-0 font-mono text-[11px] text-muted tabular-nums">
            {{ index + 1 }}
          </span>
          <span class="min-w-0 flex-1 truncate font-mono text-[12px] text-ink" :title="entry">
            {{ entry }}
          </span>
          <Button
            variant="ghost"
            size="icon"
            class="text-negative hover:text-negative"
            :disabled="pathBusy || store.saving"
            :aria-label="`移除 PATH 条目 ${entry}`"
            @click="removePath(entry)"
          >
            <Trash2 class="size-3.5" aria-hidden="true" />
          </Button>
        </li>
      </ol>
    </section>

    <Dialog v-model:open="dialogOpen">
      <DialogContent class="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{{ isEditing ? `编辑 ${formName}` : '新建环境变量' }}</DialogTitle>
          <DialogDescription> 写入当前用户级环境变量；不会修改系统级设置。 </DialogDescription>
        </DialogHeader>

        <div class="mt-4 space-y-4">
          <div>
            <label class="text-[13px] font-medium text-ink" for="env-name">名称</label>
            <Input
              id="env-name"
              v-model="formName"
              name="environment-name"
              class="mt-1.5 font-mono"
              type="text"
              autocomplete="off"
              spellcheck="false"
              :disabled="isEditing"
              :aria-invalid="nameTouched && (nameError !== null || nameConflict)"
              aria-describedby="env-name-help"
              @blur="nameTouched = true"
            />
            <p id="env-name-help" class="mt-1.5 text-[12px] text-muted">
              {{
                isEditing
                  ? '名称不可修改；如需改名请删除后新建。'
                  : '不能包含空格、分号或以数字开头。'
              }}
            </p>
            <p v-if="nameTouched && nameError" class="mt-1 text-[12px] text-negative" role="alert">
              {{ nameError }}
            </p>
            <p
              v-if="nameTouched && nameConflict"
              class="mt-1 text-[12px] text-negative"
              role="alert"
            >
              已存在同名变量；请直接编辑它。
            </p>
          </div>

          <div>
            <label class="text-[13px] font-medium text-ink" for="env-value">值</label>
            <Textarea
              id="env-value"
              v-model="formValue"
              name="environment-value"
              class="mt-1.5 font-mono"
              spellcheck="false"
              :aria-invalid="valueTouched && valueError !== null"
              aria-describedby="env-value-help"
              @blur="valueTouched = true"
            />
            <p id="env-value-help" class="mt-1.5 text-[12px] text-muted">
              可以留空；新进程才会读取新值。
            </p>
            <p
              v-if="valueTouched && valueError"
              class="mt-1 text-[12px] text-negative"
              role="alert"
            >
              {{ valueError }}
            </p>
          </div>
        </div>

        <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
          {{ store.error }}
        </p>

        <DialogFooter>
          <Button variant="outline" @click="dialogOpen = false">取消</Button>
          <Button
            :disabled="store.saving || valueError !== null || (!isEditing && !formValid)"
            @click="submit"
          >
            {{ store.saving ? '保存中…' : '保存' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="confirmDeleteName !== null" @update:open="confirmDeleteName = null">
      <DialogContent class="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>删除环境变量</DialogTitle>
          <DialogDescription>
            确认删除 <span class="font-mono text-ink">{{ confirmDeleteName }}</span>？
            此操作会立即写入当前用户注册表，无法撤销。
          </DialogDescription>
        </DialogHeader>
        <p v-if="store.error" class="mt-3 text-[12px] text-negative" role="alert">
          {{ store.error }}
        </p>
        <DialogFooter>
          <Button variant="outline" @click="confirmDeleteName = null">取消</Button>
          <Button variant="destructive" :disabled="store.saving" @click="confirmDelete">
            确认删除
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
