<template>
  <div class="intake-plan">
    <ElForm label-position="top" class="plan-head">
      <ElFormItem label="计划名称" required
        ><ElInput v-model.trim="plan.title" maxlength="40"
      /></ElFormItem>
      <ElFormItem label="生效日期" required
        ><ElDatePicker v-model="plan.start" value-format="YYYY-MM-DD" :clearable="false"
      /></ElFormItem>
      <ElFormItem label="结束日期" required
        ><ElDatePicker v-model="plan.end" value-format="YYYY-MM-DD" :clearable="false"
      /></ElFormItem>
    </ElForm>
    <p v-if="priorEnd" class="xz-hint"
      >已有计划安排至 {{ priorEnd }}，默认接续创建，不覆盖原计划。</p
    >
    <div class="xz-split mt-3 mb-3">
      <div class="xz-line"
        ><b>药品与提醒 · {{ meds.length }} 种</b>
        <span v-if="pending" class="xz-warn">还有 {{ pending }} 种识别药品待确认</span>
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
      description="暂未添加药品，可添加药品或仅保存档案"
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
  const props = defineProps<{ recognizedNames: string[]; routine: string[]; priorEnd?: string }>()
  const plan = defineModel<Pick<Plan, 'title' | 'start' | 'end'>>('plan', { required: true })
  const meds = defineModel<Entry[]>('meds', { required: true })
  const pending = computed(() => meds.value.filter((m) => m.confirmed === false).length)
  const pickAt = ref<number>()
  function pick(p: Product) {
    if (pickAt.value === undefined) return
    const replacement = productEntry(p, props.routine)
    if (meds.value[pickAt.value]?.confirmed !== undefined || props.recognizedNames.includes(p.name))
      replacement.confirmed = false
    meds.value.splice(pickAt.value, 1, replacement)
    pickAt.value = undefined
  }
</script>
<style scoped>
  .plan-head {
    display: grid;
    grid-template-columns: 1.5fr 1fr 1fr;
    gap: 16px;
  }
  .intake-plan :deep(.rx-fields) {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
  .intake-plan :deep(.el-date-editor) {
    width: 100%;
  }
  .xz-warn {
    margin: 0;
  }
  @media (max-width: 740px) {
    .plan-head {
      grid-template-columns: 1fr 1fr;
    }
    .plan-head > :first-child {
      grid-column: 1/-1;
    }
    .intake-plan :deep(.rx-fields) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .intake-plan :deep(.rx-slot) {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
