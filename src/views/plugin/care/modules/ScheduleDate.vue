<template>
  <div class="schedule-date">
    <ElButton
      :icon="ArrowLeft"
      :disabled="loading || state.date <= bounds.first"
      aria-label="前一天"
      title="前一天"
      @click="refresh(dayShift(state.date, -1))"
    />
    <ElDatePicker
      :model-value="state.date"
      :clearable="false"
      :disabled="loading || bounds.first === bounds.last"
      :disabled-date="outside"
      value-format="YYYY-MM-DD"
      type="date"
      style="width: 152px"
      @change="refresh($event)"
    />
    <ElButton
      :icon="ArrowRight"
      :disabled="loading || state.date >= bounds.last"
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
  const { state, loading, refresh: load } = useCare()
  const route = useRoute(),
    router = useRouter()
  const props = defineProps<{ patientId?: number }>()
  const bounds = computed(() => {
    const { plans, today } = state.value
    if (!props.patientId) return { first: '2000-01-01', last: '2099-12-31' }
    const records = plans.filter((p) => p.patientId === props.patientId)
    return {
      first: [today, ...records.map((v) => v.start)].sort()[0],
      last: [today, ...records.map((v) => v.end)].sort().at(-1)!
    }
  })
  function outside(day: Date) {
    const date = [
      day.getFullYear(),
      String(day.getMonth() + 1).padStart(2, '0'),
      String(day.getDate()).padStart(2, '0')
    ].join('-')
    return date < bounds.value.first || date > bounds.value.last
  }
  function refresh(date: string) {
    if (['/patients', '/plans'].includes(route.path))
      return router.replace({
        path: route.path,
        query: { ...route.query, date: date === state.value.today ? undefined : date }
      })
    return load(date)
  }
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
