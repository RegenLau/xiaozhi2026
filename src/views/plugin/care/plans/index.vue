<template>
  <CareFrame title="提醒方案" hide-title>
    <PatientPane scroll-content>
      <template #summary="{ patient }">
        <div v-if="['plan', 'overall'].includes(String(route.query.mode))" class="xz-split">
          <span>当前 {{ summary(patient.id).count }} 种药</span>
          <span class="xz-muted">每日 {{ summary(patient.id).points }} 个提醒点</span>
        </div>
        <div v-else class="xz-split"
          ><span
            >{{ state.today === state.date ? '今日' : state.date.slice(5) }}
            {{ new Set(tasksFor(patient.id).map((t) => t.drug)).size }} 种药</span
          >
          <span class="xz-muted">{{ next(patient.id) }}</span></div
        >
      </template>
      <template #default="{ patient }">
        <PlanWorkspace :key="patient.id" :patient="patient" />
      </template>
    </PatientPane>
  </CareFrame>
</template>
<script setup lang="ts">
  import { useCarePage } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import PatientPane from '../modules/PatientPane.vue'
  import PlanWorkspace from './PlanWorkspace.vue'
  defineOptions({ name: 'CarePlans' })
  const { state, tasksFor, schedules } = useCarePage()
  const route = useRoute()
  function summary(id: number) {
    const meds = schedules(id)[0]?.meds || []
    return { count: meds.length, points: new Set(meds.flatMap((m) => m.times)).size }
  }
  function next(id: number) {
    const rows = tasksFor(id)
    const next = rows.find((t) => t.status === '待提醒')
    return next ? '下次 ' + next.time : rows.length ? '无待执行' : '暂无安排'
  }
</script>
