<template>
  <div class="profile-cols">
    <div class="overview-schedule">
      <div class="xz-split view-tools">
        <ElRadioGroup v-model="view" size="default" aria-label="用药范围">
          <ElRadioButton value="day">{{
            state.date === state.today ? '今日用药' : '当日用药'
          }}</ElRadioButton>
          <ElRadioButton value="plan">全部用药</ElRadioButton>
        </ElRadioGroup>
        <ScheduleDate v-if="view === 'day'" :patient-id="p.id" />
      </div>
      <template v-if="view === 'day'">
        <div class="xz-split day-summary" v-if="rows.length">
          <span
            >已完成 {{ rows.filter((t) => t.status === '已服用').length }} /
            {{ rows.length }} 次</span
          >
          <ElButton type="primary" link @click="go('plans', { patientId: p.id, date: state.date })"
            >{{ state.date === state.today ? '今日计划' : '查看计划' }} ›</ElButton
          >
        </div>
        <div v-for="t in rows" :key="t.id" class="xz-record dose">
          <strong>{{ t.time }}</strong
          ><div
            ><b>{{ t.drug }}</b
            ><small>{{ [t.spec, t.dose, t.guide].filter(Boolean).join(' · ') }}</small></div
          >
          <span :class="['xz-dot', reminderTone(t)]">{{ reminderStatus(t) }}</span>
        </div>
        <ElEmpty v-if="!rows.length" description="当天暂无提醒" :image-size="76" />
      </template>
      <template v-else>
        <span v-if="plan && plan.start > state.today" class="xz-tag blue"
          >{{ plan.start }} 生效，今日计划不变</span
        >
        <div v-for="m in plan?.meds" :key="m.name + m.spec" class="xz-split xz-record">
          <div
            ><b>{{ m.name }}</b
            ><small>{{
              [
                m.spec,
                m.quantity ? m.quantity + (m.quantityUnit || '盒') : '',
                '每次 ' + m.dose,
                '每日 ' + m.times.length + ' 次'
              ]
                .filter(Boolean)
                .join(' · ')
            }}</small>
            <small>{{ m.startDate || plan?.start }} 起执行</small></div
          >
          <div class="times"
            ><span v-for="s in m.slots" :key="s.time">{{ s.time }} {{ s.guide }}</span></div
          >
        </div>
        <ElEmpty v-if="!plan" description="暂无提醒方案" :image-size="76" />
      </template>
    </div>
    <div>
      <DayTrend
        v-if="p.week.some((d) => d.due) && !p.archived"
        :days="p.week"
        :patient-id="p.id"
        :ratio="currentRatio(p)"
      />
      <ElEmpty v-else description="暂无近 7 天依从率数据" :image-size="64" />
    </div>
  </div>
</template>
<script setup lang="ts">
  import { useCare, reminderTone, reminderStatus, currentRatio } from '../model'
  import type { Person } from '../api'
  import ScheduleDate from './ScheduleDate.vue'
  import DayTrend from './DayTrend.vue'
  const props = defineProps<{ p: Person }>()
  const { state, tasksFor, latestPlan, go } = useCare()
  const route = useRoute()
  const router = useRouter()
  const view = computed({
    get: () =>
      route.query.medication === 'all' || route.query.section === '提醒方案' ? 'plan' : 'day',
    set: (mode: string) =>
      router.replace({
        path: route.path,
        query: {
          ...route.query,
          section: '用药概览',
          medication: mode === 'plan' ? 'all' : undefined
        }
      })
  })
  const plan = computed(() => latestPlan(props.p.id))
  const rows = computed(() => tasksFor(props.p.id))
</script>
<style scoped>
  .view-tools {
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 6px;
  }
  .day-summary {
    color: var(--xz-soft);
    font-size: 13px;
    margin-top: 14px;
  }
  .dose {
    display: grid;
    align-items: center;
    gap: 14px;
    grid-template-columns: 58px minmax(0, 1fr) auto;
  }
  .dose strong {
    font-size: 16px;
  }
  .times {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  :deep(.xz-trend .xz-split) {
    flex-wrap: wrap;
  }
  :deep(.day-bar) {
    max-width: 27px;
  }
</style>
