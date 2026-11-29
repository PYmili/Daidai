<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'

const route = useRoute()

const title = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : 'Daidai'))
const description = computed(() =>
  typeof route.meta.description === 'string' ? route.meta.description : ''
)
</script>

<template>
  <div class="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
    <h1 class="text-[22px] font-semibold tracking-[-0.02em] text-ink lg:text-[26px]">
      {{ title }}
    </h1>
    <p class="mt-1.5 text-[13px] text-muted">{{ description }}</p>

    <div
      class="mt-8 flex min-h-[220px] flex-col items-start justify-center gap-3 rounded-[6px] border border-dashed border-control bg-surface/40 px-6 py-8"
    >
      <p class="text-[13px] text-ink">该模块将在下一阶段接入。</p>
      <p class="max-w-[52ch] text-[13px] leading-relaxed text-muted">
        当前版本先完成应用外壳与环境配置主界面。安装引擎、镜像写入、环境变量和配置方案会在后续迭代中接入真实数据。
      </p>
      <RouterLink
        to="/"
        class="mt-1 inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft class="size-3.5" aria-hidden="true" />
        返回环境配置
      </RouterLink>
    </div>
  </div>
</template>
