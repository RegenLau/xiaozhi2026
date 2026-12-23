<template>
  <div class="xz-split">
    <h2>作息时间</h2>
    <ElButton v-if="can(803)" type="primary" plain @click="ui.routineId = patient.id">
      调整作息
    </ElButton>
  </div>
  <dl class="xz-routine hours">
    <div v-for="(label, i) in mealLabels" :key="label">
      <dt>{{ label }}</dt>
      <dd>{{ patient.routine[i] || '—' }}</dd>
    </div>
  </dl>
  <template v-if="can(803)">
    <h2 class="mt-6">用药提醒</h2>
    <div v-for="row in reminders" :key="row.key" class="xz-record routine-row">
      <div>
        <b>{{ row.med.name }}</b>
        <small>{{ [row.med.spec, row.start].filter(Boolean).join(' · ') }}</small>
      </div>
      <div class="time-list">
        <div v-for="s in row.slots" :key="s.time">
          <b>{{ s.time }}</b>
          <span :class="s.anchor < 0 ? 'xz-muted' : 'linked'">{{ relation(s) }}</span>
        </div>
      </div>
    </div>
    <p class="xz-hint" v-if="reminders.length">
      调整作息只会更新关联的提醒，固定时间和已执行的提醒保持不变。
    </p>
    <ElEmpty v-else :image-size="66" description="暂无用药提醒" />
  </template>
</template>
<script setup lang="ts">
  import type { Person, Slot } from '../api'
  import { drugKey, mealLabels, useCare } from '../model'
  const props = defineProps<{ patient: Person }>()
  const { can, ui, state, schedules } = useCare()
  const reminders = computed(() =>
    schedules(props.patient.id).flatMap((plan) =>
      plan.meds.map((med) => {
        const start = med.startDate || plan.start
        return {
          key: plan.id + '-' + drugKey(med),
          med,
          start:
            plan.end === state.value.today
              ? '仅今天'
              : start > state.value.today
                ? start + ' 起'
                : '',
          slots: med.slots ?? med.times.map((time) => ({ time, anchor: -1, offset: 0 }))
        }
      })
    )
  )
  function relation({ anchor, offset }: Pick<Slot, 'anchor' | 'offset'>) {
    if (anchor < 0) return '固定时间'
    const label = mealLabels[anchor]
    if (!offset) return '随' + label + '调整'
    return label + (offset < 0 ? '前 ' : '后 ') + Math.abs(offset) + ' 分钟'
  }
</script>
<style scoped>
  .hours {
    padding: 14px 0;
    border-radius: 8px;
    background: var(--xz-pale);
    gap: 0;
  }
  .hours div {
    padding-left: clamp(14px, 2vw, 30px);
  }
  .hours div + div {
    border-left: 1px solid var(--xz-line);
  }
  dt {
    color: var(--xz-soft);
    font-size: 13px;
  }
  dd {
    font-size: 20px;
    font-weight: 600;
    color: var(--xz-ink);
  }
  .routine-row {
    display: grid;
    grid-template-columns: minmax(160px, 1fr) 3fr;
    gap: 12px;
    align-items: center;
  }
  .time-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(132px, 1fr));
    gap: 10px;
  }
  .time-list span {
    display: block;
    font-size: 13px;
  }
  .linked {
    color: var(--xz-blue);
  }
  @media (max-width: 768px) {
    .routine-row {
      grid-template-columns: 1fr;
    }
  }
</style>
