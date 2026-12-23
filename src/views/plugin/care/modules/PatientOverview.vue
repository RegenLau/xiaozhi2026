<template>
  <div :class="{ 'profile-cols': !planOnly && can(803) }">
    <div v-if="can(803)">
      <div class="xz-split">
        <h2 v-if="planOnly">当前用药</h2>
        <ElRadioGroup v-else v-model="view" size="default"
          ><ElRadioButton value="day">{{
            state.date === state.today ? '今日计划' : '当日计划'
          }}</ElRadioButton
          ><ElRadioButton value="plan">全部用药</ElRadioButton></ElRadioGroup
        >
        <ElButton
          v-if="!p.archived"
          type="primary"
          link
          @click="
            go('plans', {
              patientId: p.id,
              mode: view,
              ...(view === 'day' ? { date: state.date } : {})
            })
          "
          >{{ view === 'day' ? '按日查看' : plan ? '编辑方案' : '设置方案' }} ›</ElButton
        >
      </div>
      <template v-if="view === 'day'">
        <ScheduleDate class="mt-3" :patient-id="p.id" />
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
    <div v-if="!planOnly && can(803)">
      <DayTrend v-if="p.week.some((d) => d.due) && !p.archived" :days="p.week" :patient-id="p.id" />
      <ElEmpty v-else description="暂无近 7 天依从率数据" :image-size="64" />
    </div>
  </div>
  <div v-if="!planOnly && can(809)" class="recent">
    <div class="xz-split"
      ><h2>近期对话记录</h2
      ><ElButton link type="primary" @click="go('conversations', { patientId: p.id })"
        >查看全部 ›</ElButton
      ></div
    >
    <div v-for="r in recent" :key="r.id" class="xz-record interaction"
      ><span class="xz-muted">{{ r.at.slice(5, 16) }}</span
      ><b>{{ r.type }}</b
      ><span>{{ r.text }}</span></div
    >
    <ElEmpty v-if="!recent.length" description="暂无对话记录" :image-size="58" />
  </div>
  <div v-if="!can(803) && !can(809)">当前账号可查看基本档案</div>
</template>
<script setup lang="ts">
  import { useCare, reminderTone, reminderStatus } from '../model'
  import type { Person } from '../api'
  import ScheduleDate from './ScheduleDate.vue'
  import DayTrend from './DayTrend.vue'
  const props = defineProps<{ p: Person; planOnly?: boolean }>()
  const { state, can, tasksFor, schedules, go } = useCare()
  const view = ref(props.planOnly ? 'plan' : 'day')
  const plan = computed(() => schedules(props.p.id)[0])
  const rows = computed(() => tasksFor(props.p.id))
  const recent = computed(() =>
    state.value.conversations
      .filter((r) => r.patientId === props.p.id)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 3)
  )
</script>
<style scoped>
  .dose,
  .interaction {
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
  .recent {
    margin-top: 20px;
    border-top: 1px solid var(--xz-line);
    padding-top: 18px;
  }
  .interaction {
    grid-template-columns: 118px 90px 1fr;
  }
  :deep(.xz-trend .xz-split) {
    flex-wrap: wrap;
  }
  :deep(.day-bar) {
    max-width: 27px;
  }
</style>
