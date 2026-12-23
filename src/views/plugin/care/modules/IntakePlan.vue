<template>
  <div class="intake-plan">
    <div class="xz-split mt-3 mb-3">
      <div class="xz-line"
        ><b>药品与提醒 · {{ meds.length }} 种</b>
        <span class="xz-muted">提醒至</span>
        <ElDatePicker
          v-model="plan.end"
          style="width: 148px"
          value-format="YYYY-MM-DD"
          :clearable="false"
        />
      </div>
      <ElButton
        :icon="Plus"
        type="primary"
        plain
        :disabled="meds.length >= 15"
        @click="pickAt = meds.length"
        >添加药品</ElButton
      >
    </div>
    <MedicineCard
      v-for="(_, i) in meds"
      :key="i"
      v-model="meds[i]"
      :index="i"
      :routine="routine"
      @replace="pickAt = i"
      @remove="meds.splice(i, 1)"
    />
    <ElEmpty
      v-if="!meds.length"
      :description="emptyText || '暂无药品，请从药品库添加'"
      :image-size="86"
    />
    <MedicationPicker v-if="pickAt !== undefined" @close="pickAt = undefined" @pick="pick" />
  </div>
</template>
<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import type { Plan, Product } from '../api'
  import { productEntry, type Entry } from '../planning'
  import MedicineCard from './MedicineCard.vue'
  import MedicationPicker from './MedicationPicker.vue'
  const props = defineProps<{ routine: string[]; emptyText?: string }>()
  const plan = defineModel<Pick<Plan, 'title' | 'start' | 'end'>>('plan', { required: true })
  const meds = defineModel<Entry[]>('meds', { required: true })
  const pickAt = ref<number>()
  function pick(p: Product) {
    if (pickAt.value === undefined) return
    const replacement = productEntry(p, props.routine)
    replacement.startDate = plan.value.start
    meds.value.splice(pickAt.value, 1, replacement)
    pickAt.value = undefined
  }
</script>
<style scoped>
  .intake-plan {
    container-type: inline-size;
  }
  .intake-plan :deep(.rx-fields) {
    grid-template-columns: 1.6fr repeat(5, minmax(0, 1fr));
  }
  .intake-plan :deep(.el-date-editor) {
    width: 100%;
  }
  @container (max-width:800px) {
    .intake-plan :deep(.rx-fields) {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @container (max-width:560px) {
    .intake-plan :deep(.rx-slot) {
      grid-template-columns: 1fr 1fr;
    }
    .intake-plan :deep(.rx-fields) {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
