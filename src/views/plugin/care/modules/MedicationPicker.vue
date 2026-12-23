<template>
  <ElDialog
    :model-value="true"
    title="从药品库添加"
    width="700px"
    align-center
    append-to-body
    class="xz-archive"
    @close="$emit('close')"
  >
    <div class="xz-body">
      <ElInput
        v-model="query"
        clearable
        placeholder="搜索通用名、规格或厂家"
        :prefix-icon="Search"
        autofocus
      />
      <div class="med-scroll" v-loading="loading">
        <button
          v-for="p in results"
          :key="p.name + p.spec"
          class="med-pick"
          @click="$emit('pick', p)"
        >
          <span class="med-pack" :style="{ '--pack': p.color }"
            ><span>{{ p.name.slice(0, 4) }}</span
            ><i></i>{{ p.spec }}</span
          >
          <span
            ><b>{{ p.name }}</b> {{ p.spec }} · {{ p.pack
            }}<small>{{ displayLabel(p.maker) }}</small></span
          >
          <span class="xz-tag blue">选择</span>
        </button>
        <ElEmpty
          v-if="!loading && !results.length"
          :image-size="67"
          :description="failed ? '药品库读取失败，请重新搜索' : '没有匹配的药品'"
        />
      </div>
      <small>包装图仅供参考，请确认药品名称和规格。</small>
    </div>
  </ElDialog>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { Search } from '@element-plus/icons-vue'
  import type { Product } from '../api'
  import { searchProducts } from '../api/xiaozhi'
  defineEmits<{ close: []; pick: [p: Product] }>()
  const query = ref('')
  const loading = ref(false),
    failed = ref(false)
  const results = ref<Product[]>([])
  watch(
    query,
    (value, _, cleanup) => {
      let active = true
      loading.value = true
      results.value = []
      failed.value = false
      const timer = setTimeout(
        async () => {
          try {
            const rows = await searchProducts(value.trim())
            if (active) results.value = rows
          } catch {
            if (active) failed.value = true
          } finally {
            if (active) loading.value = false
          }
        },
        value ? 180 : 0
      )
      cleanup(() => {
        active = false
        clearTimeout(timer)
      })
    },
    { immediate: true }
  )
</script>
