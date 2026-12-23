<template>
  <div class="schedule-date">
    <ElButton
      :icon="ArrowLeft"
      :disabled="loading"
      aria-label="前一天"
      title="前一天"
      @click="refresh(dayShift(state.date, -1))"
    />
    <ElDatePicker
      :model-value="state.date"
      :clearable="false"
      :disabled="loading"
      value-format="YYYY-MM-DD"
      type="date"
      style="width: 152px"
      @change="refresh($event)"
    />
    <ElButton
      :icon="ArrowRight"
      :disabled="loading"
      aria-label="后一天"
      title="后一天"
      @click="refresh(dayShift(state.date, 1))"
    />
    <ElButton :disabled="state.date === state.today || loading" @click="refresh(state.today)"
      >今天</ElButton
    >
  </div>
</template>
<script setup lang="ts">
  import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
  import { dayShift, useCare } from '../model'
  const { state, loading, refresh } = useCare()
</script>
<style scoped>
  .schedule-date {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .schedule-date :deep(.el-button) {
    margin-left: 0 !important;
    padding: 8px 10px;
    height: 36px;
  }
</style>
