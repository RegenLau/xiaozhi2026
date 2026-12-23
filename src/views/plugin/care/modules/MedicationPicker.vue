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
      <div class="med-scroll">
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
        <ElEmpty v-if="!results.length" :image-size="67" description="没有匹配的药品" />
      </div>
      <ElDivider />
      <div class="xz-line"
        ><ElInput v-model="manual" maxlength="50" placeholder="其他药品名称" /><ElInput
          v-model="spec"
          placeholder="规格"
          maxlength="40"
        /><ElButton
          :disabled="!manual.trim() || !spec.trim()"
          @click="
            $emit('pick', {
              name: manual.trim(),
              spec: spec.trim(),
              maker: '',
              unit: '片',
              pack: '',
              color: ''
            })
          "
          >手动添加</ElButton
        ></div
      >
      <small>包装图仅供参考，请确认药品名称和规格。</small>
    </div>
  </ElDialog>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { Search } from '@element-plus/icons-vue'
  import type { Product } from '../api'
  import { useCare } from '../model'
  defineEmits<{ close: []; pick: [p: Product] }>()
  const { state } = useCare()
  const query = ref(''),
    manual = ref(''),
    spec = ref('')
  const results = computed(() =>
    state.value.products.filter((p) =>
      [p.name, displayLabel(p.maker), p.spec, p.pack]
        .join('')
        .toLowerCase()
        .includes(query.value.trim().toLowerCase())
    )
  )
</script>
