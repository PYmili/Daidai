<script setup lang="ts">
import { Check, Minus } from 'lucide-vue-next'
import {
  CheckboxIndicator,
  CheckboxRoot,
  type CheckboxRootEmits,
  type CheckboxRootProps
} from 'reka-ui'
import { cn } from '@/lib/utils'

defineOptions({ inheritAttrs: false })

const props = defineProps<CheckboxRootProps & { class?: string }>()
const emit = defineEmits<CheckboxRootEmits>()
</script>

<template>
  <CheckboxRoot
    v-bind="$attrs"
    :id="props.id"
    :model-value="props.modelValue"
    :disabled="props.disabled"
    :name="props.name"
    :required="props.required"
    :class="
      cn(
        'peer size-4 shrink-0 rounded-[3px] border border-control bg-transparent text-accent transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ground focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-accent data-[state=indeterminate]:border-accent',
        props.class
      )
    "
    @update:model-value="emit('update:modelValue', $event)"
  >
    <CheckboxIndicator class="flex items-center justify-center">
      <Minus v-if="props.modelValue === 'indeterminate'" class="size-3" stroke-width="3" />
      <Check v-else class="size-3" stroke-width="3" />
    </CheckboxIndicator>
  </CheckboxRoot>
</template>
