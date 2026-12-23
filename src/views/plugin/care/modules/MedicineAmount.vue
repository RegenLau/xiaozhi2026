<template>
  <div class="amount">
    <ElInputNumber
      v-model="amount"
      :aria-label="label"
      :min="min"
      :precision="quantity ? undefined : 2"
      :controls="false"
      :placeholder="quantity ? '选填' : '剂量'"
    />
    <ElSelect v-model="unit" :aria-label="quantity ? '数量单位' : '剂量单位'" placeholder="单位">
      <ElOption v-for="u in quantity ? quantityUnits : doseUnits" :key="u" :value="u" />
    </ElSelect>
  </div>
</template>

<script setup lang="ts">
  defineProps<{ label: string; min?: number; quantity?: boolean }>()
  const amount = defineModel<number | null>()
  const unit = defineModel<string>('unit')
  const doseUnits = ['片', '粒', '袋', '支', 'ml']
  const quantityUnits = ['盒', '瓶', '板', '袋', '支', '片', '粒']
</script>

<style scoped>
  .amount {
    display: grid;
    width: 100%;
    grid-template-columns: minmax(0, 1fr) 72px;
  }
  .amount :deep(.el-input-number) {
    width: 100%;
    min-width: 0;
  }
  .amount :deep(.el-input__wrapper) {
    border-radius: var(--el-border-radius-base) 0 0 var(--el-border-radius-base);
  }
  .amount :deep(.el-select__wrapper) {
    border-radius: 0 var(--el-border-radius-base) var(--el-border-radius-base) 0;
    margin-left: -1px;
    background: var(--xz-pale);
  }
  .amount :deep(.el-input__wrapper.is-focus) {
    position: relative;
    z-index: 1;
  }
</style>
