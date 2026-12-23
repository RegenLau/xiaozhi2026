<template>
  <section v-if="can(804)" class="today">
    <div>
      <div class="xz-split">
        <h2>今日服药安排</h2>
        <ElButton link type="primary" @click="emit('open', '服药记录')"
          >服药记录 <ElIcon><ArrowRight /></ElIcon
        ></ElButton>
      </div>
      <div v-if="tasks.length" class="today-list">
        <div v-for="t in tasks" :key="t.id" class="dose">
          <b class="time">{{ t.time }}</b>
          <div>
            <b>{{ t.drug }}</b>
            <small>{{ [t.spec, t.dose, t.guide].filter(Boolean).join(' · ') }}</small>
            <small v-if="t.due && (t.status === '待跟进' || t.followOpen)" class="xz-warn"
              >回访 {{ t.due.slice(5) }}</small
            >
            <small v-if="t.status === '待提醒' && hasDeliveryIssue(t)" class="xz-warn">{{
              t.delivery
            }}</small>
          </div>
          <span :class="['xz-dot', taskColors[t.status]]">{{ t.status }}</span>
          <ElButton
            link
            type="primary"
            @click="showTask(t, !t.followOpen && needsReview(t.status) ? 'verify' : 'detail')"
            >{{
              t.followOpen
                ? '回访'
                : t.status === '待跟进'
                  ? '跟进'
                  : t.status === '待核实'
                    ? '核实'
                    : '详情'
            }}</ElButton
          >
        </div>
      </div>
      <div v-else class="empty-day">
        <ElIcon><Calendar /></ElIcon>
        <b>今日无服药任务</b>
        <small v-if="nextPlan">{{ nextPlan.start }} 开始下一份计划</small>
      </div>
    </div>
    <DayTrend v-if="p.week.some((day) => day.due)" :days="p.week" :patient-id="p.id" />
    <div v-else>
      <h2>近 7 天服药情况</h2>
      <div class="empty-day"
        ><ElIcon><TrendCharts /></ElIcon><b>近 7 天暂无到期记录</b></div
      >
    </div>
  </section>
  <section v-if="can(803)" class="active-plan">
    <div class="xz-split">
      <div class="xz-line"
        ><h2>当前用药</h2>
        <span v-if="plan" class="xz-muted">{{ plan.meds.length }} 种</span>
        <span v-if="plan?.sync && plan.sync !== '已同步'" class="xz-tag orange">{{
          plan.sync
        }}</span>
      </div>
      <ElButton link type="primary" @click="emit('open', '用药计划')"
        >查看用药计划 <ElIcon><ArrowRight /></ElIcon
      ></ElButton>
    </div>
    <table v-if="plan" aria-label="当前用药">
      <thead
        ><tr
          ><th>药品名称</th><th>规格</th><th>单次用量</th><th>服用频次</th><th>提醒时间</th></tr
        ></thead
      >
      <tbody
        ><tr v-for="m in plan.meds" :key="drugKey(m)">
          <td
            ><b>{{ m.name }}</b></td
          >
          <td>{{ m.spec || '—' }}</td>
          <td>{{ m.dose }}</td>
          <td>每日 {{ m.times.length }} 次</td>
          <td>{{ m.times.join('、') }}</td>
        </tr></tbody
      >
    </table>
    <p v-else class="no-plan">{{
      p.archived
        ? '档案已归档'
        : nextPlan
          ? '暂无生效计划，下一份计划将于 ' + nextPlan.start + ' 生效'
          : hasDraft
            ? '已有计划草稿，尚未启用'
            : '暂无生效中的用药计划'
    }}</p>
  </section>
  <p v-if="!can(803) && !can(804)" class="no-plan">当前账号无用药信息查看权限</p>
</template>
<script setup lang="ts">
  import { Calendar, ArrowRight, TrendCharts } from '@element-plus/icons-vue'
  import type { Person, Task } from '../api'
  import { useCare, needsReview, taskColors, hasDeliveryIssue, drugKey } from '../model'
  import DayTrend from './DayTrend.vue'
  const props = defineProps<{ p: Person; tasks: Task[] }>()
  const emit = defineEmits<{ open: [tab: '服药记录' | '用药计划'] }>()
  const { state, can, showTask, schedules } = useCare()
  const plans = computed(() => schedules(props.p.id))
  const plan = computed(() => plans.value.find((v) => v.start <= state.value.today))
  const nextPlan = computed(() => plans.value.find((v) => v.start > state.value.today))
  const hasDraft = computed(() => state.value.drafts.some((d) => d.patientId === props.p.id))
</script>
<style scoped>
  .today {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 26px;
  }
  .today > div + div {
    padding-left: 26px;
    border-left: 1px solid var(--xz-line);
    min-width: 0;
  }
  .today-list {
    margin-top: 8px;
    max-height: 290px;
    overflow: auto;
    padding-right: 4px;
  }
  .dose {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) auto 34px;
    gap: 12px;
    align-items: center;
    padding-block: 12px;
  }
  .dose + .dose {
    border-top: 1px solid var(--xz-line);
  }
  .dose .time {
    font-size: 16px;
    font-variant-numeric: tabular-nums;
  }
  .dose .xz-warn {
    color: var(--xz-orange);
  }
  .dose .el-button {
    justify-self: end;
  }
  .today :deep(.day-chart) {
    height: 155px;
    margin: 12px 0;
  }
  .today :deep(.day-bar) {
    width: 34%;
    max-width: 26px;
  }
  .today :deep(.xz-trend .xz-split) {
    flex-wrap: wrap;
    gap: 6px;
  }
  .today :deep(.xz-trend .xz-line) {
    gap: 9px;
  }
  .today :deep(.xz-trend .xz-split b) {
    font-size: 16px;
  }
  .today + .active-plan {
    border-top: 1px solid var(--xz-line);
    margin-top: 20px;
    padding-top: 18px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    text-align: left;
    margin-top: 14px;
    font-variant-numeric: tabular-nums;
  }
  th {
    background: var(--xz-pale);
    font-size: 13px;
    font-weight: 500;
    color: var(--xz-soft);
    padding: 9px 13px;
  }
  th:first-child {
    width: 28%;
  }
  th:last-child {
    width: 29%;
  }
  td {
    padding: 14px 13px;
    border-bottom: 1px solid var(--xz-line);
  }
  .empty-day,
  .no-plan {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    color: var(--xz-soft);
    gap: 5px;
    padding: 34px 0;
  }
  .empty-day {
    min-height: 195px;
  }
  .empty-day .el-icon {
    font-size: 28px;
    margin-bottom: 8px;
  }
  @media (max-width: 1250px) {
    .today {
      gap: 16px;
    }
    .today > div + div {
      padding-left: 16px;
    }
    .dose {
      gap: 8px;
      grid-template-columns: 48px minmax(0, 1fr) auto 30px;
    }
  }
  @media (max-width: 1100px) {
    .today {
      grid-template-columns: 1fr;
    }
    .today > div + div {
      padding: 16px 0 0;
      border-left: none;
      border-top: 1px solid var(--xz-line);
    }
  }
</style>
