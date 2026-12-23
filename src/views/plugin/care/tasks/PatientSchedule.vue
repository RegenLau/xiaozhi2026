<template>
  <div class="patient-schedule">
    <aside aria-label="患者列表">
      <div class="roster-head">
        <div class="xz-split">
          <b>患者列表</b>
          <span class="xz-muted">共 {{ patients.length }} 人</span>
        </div>
        <ElInput
          v-model="keyword"
          aria-label="搜索患者"
          placeholder="姓名、手机号或患者编号"
          :prefix-icon="Search"
          clearable
        />
      </div>
      <div ref="roster" class="roster">
        <button
          v-for="{ patient, times, alert } in patients"
          :key="patient.id"
          type="button"
          class="patient"
          :aria-pressed="patient.id === patientId"
          @click="patientId = patient.id"
        >
          <span :class="['xz-avatar', 'v' + (patient.id % 5)]" aria-hidden="true">{{
            shortName(patient)
          }}</span>
          <span class="identity">
            <b class="xz-cut" :title="patient.name">{{ patient.name }}</b>
            <small>{{ patient.code }}</small>
          </span>
          <span class="patient-summary">
            <span>当日 {{ times }} 次</span>
            <small v-if="alert" class="attention">{{ alert }}</small>
          </span>
        </button>
      </div>
    </aside>
    <section v-if="selected" aria-label="服药时间轴">
      <div class="xz-split schedule-patient">
        <div class="xz-line">
          <PersonLabel :id="selected.patient.id" />
          <span class="xz-muted"
            >{{ filtering ? '匹配' : '共' }} {{ selected.rows.length }} 条任务</span
          >
        </div>
        <div class="xz-line">
          <ElButton v-if="filtering" link type="primary" @click="emit('showAll')"
            >全部时点</ElButton
          >
          <ElButton link type="primary" @click="profile(selected.patient.id, '用药计划')">
            查看长期计划
          </ElButton>
        </div>
      </div>
      <DaySchedule :key="selected.patient.id" :rows="selected.rows" />
    </section>
    <ElEmpty v-else description="没有符合条件的患者" :image-size="82" />
  </div>
</template>

<script setup lang="ts">
  import { Search } from '@element-plus/icons-vue'
  import { useResizeObserver } from '@vueuse/core'
  import type { Task } from '../api'
  import { hasDeliveryIssue, needsTaskAction, shortName, useCare } from '../model'
  import { matchesPatient } from '../services'
  import DaySchedule from '../modules/DaySchedule.vue'
  import PersonLabel from '../modules/PersonLabel.vue'

  const props = defineProps<{ rows: Task[]; filtering: boolean }>()
  const patientId = defineModel<number>('patientId')
  const keyword = defineModel<string>('keyword', { required: true })
  const emit = defineEmits<{ showAll: [] }>()
  const { state, profile } = useCare()
  const roster = ref<HTMLElement>()

  function byPatient(tasks: Task[]) {
    const grouped = new Map<number, Task[]>()
    for (const task of tasks) {
      const group = grouped.get(task.patientId)
      if (group) group.push(task)
      else grouped.set(task.patientId, [task])
    }
    return grouped
  }
  function alertText(tasks: Task[]) {
    const pending = tasks.find(needsTaskAction)
    if (pending) return pending.followOpen ? '待回访' : pending.status
    if (tasks.some((t) => t.status === '未服用')) return '未服用'
    return tasks.find((t) => t.status !== '已暂停' && hasDeliveryIssue(t))?.delivery
  }
  const daily = computed(() => byPatient(state.value.tasks))
  const candidates = computed(() => {
    const matching = props.filtering ? byPatient(props.rows) : daily.value
    return state.value.patients
      .filter((p) => matchesPatient(state.value, p, keyword.value))
      .map((patient) => {
        const tasks = daily.value.get(patient.id) ?? []
        return {
          patient,
          rows: matching.get(patient.id) ?? [],
          firstTime: tasks[0]?.time,
          times: new Set(tasks.map((t) => t.time)).size,
          alert: alertText(tasks)
        }
      })
      .sort((a, b) => (a.firstTime ?? '24:00').localeCompare(b.firstTime ?? '24:00'))
  })
  const matched = computed(() =>
    props.filtering ? candidates.value.filter((item) => item.rows.length) : candidates.value
  )
  // 切换日期时，即使新日期没有匹配时点，也保留当前患者。
  const keepPatient = ref(false)
  watch(
    [() => state.value.date, matched],
    ([date, items], [lastDate]) => {
      keepPatient.value = !!lastDate && date !== lastDate && !!patientId.value
      if (
        !keepPatient.value &&
        items.length &&
        !items.some((p) => p.patient.id === patientId.value)
      ) {
        patientId.value = items[0].patient.id
      }
    },
    { immediate: true }
  )
  const patients = computed(() =>
    keepPatient.value && props.filtering
      ? candidates.value.filter((p) => p.rows.length || p.patient.id === patientId.value)
      : matched.value
  )
  const selected = computed(() => patients.value.find((p) => p.patient.id === patientId.value))

  function revealSelection() {
    const list = roster.value
    const active = list?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!list || !active) return
    const bounds = list.getBoundingClientRect()
    const row = active.getBoundingClientRect()
    if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom
    if (row.left < bounds.left) list.scrollLeft -= bounds.left - row.left + 14
    else if (row.right > bounds.right) list.scrollLeft += row.right - bounds.right + 14
  }
  useResizeObserver(roster, revealSelection)
  watch(selected, revealSelection, { flush: 'post' })
</script>

<style scoped lang="scss">
  .patient-schedule {
    display: grid;
    grid-template-columns: clamp(250px, 24cqi, 300px) minmax(0, 1fr);
    margin: 0 -18px -16px;
    border-top: 1px solid var(--xz-line);
  }
  aside {
    min-width: 0;
    border-right: 1px solid var(--xz-line);
  }
  .roster-head {
    display: grid;
    gap: 12px;
    padding: 16px 16px 12px;
  }
  .roster {
    max-height: clamp(300px, calc(100vh - 446px), 640px);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0 8px 8px;
  }
  .patient {
    display: flex;
    align-items: center;
    text-align: left;
    gap: 10px;
    width: 100%;
    padding: 9px 10px;
    border-radius: 7px;
    &:hover {
      background: var(--xz-pale);
    }
    &:focus-visible {
      outline: 2px solid var(--xz-blue);
      outline-offset: -2px;
    }
    &[aria-pressed='true'] {
      background: color-mix(in srgb, var(--xz-blue) 9%, var(--xz-bg));
      box-shadow: inset 3px 0 var(--xz-blue);
      b,
      .patient-summary {
        color: var(--xz-blue);
      }
    }
  }
  .identity {
    min-width: 0;
    flex: 1;
    b {
      display: block;
      white-space: nowrap;
    }
  }
  .patient-summary {
    text-align: right;
    font-size: 13px;
    .attention {
      color: var(--xz-orange);
      &::before {
        content: '';
        display: inline-block;
        width: 6px;
        height: 6px;
        margin: 0 5px 2px 0;
        border-radius: 50%;
        background: currentColor;
      }
    }
  }
  section {
    min-width: 0;
    padding: 16px 22px;
    container: schedule / inline-size;
  }
  .schedule-patient {
    flex-wrap: wrap;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--xz-line);
    .xz-line {
      flex-wrap: wrap;
      row-gap: 6px;
    }
  }
  :deep(.schedule-list .xz-time) {
    flex-shrink: 0;
    white-space: nowrap;
  }
  @container schedule (max-width: 620px) {
    :deep(.schedule-list .xz-record) {
      align-items: flex-start;
      flex-direction: column;
    }
    :deep(.schedule-list .xz-record > .xz-line:last-child) {
      flex-wrap: wrap;
      gap: 8px;
    }
  }
  @container list (max-width: 735px) {
    .patient-schedule {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      border-right: none;
      border-bottom: 1px solid var(--xz-line);
    }
    .roster {
      display: flex;
      padding: 0 14px 12px;
      gap: 6px;
    }
    .patient {
      flex: 0 0 150px;
      background: var(--xz-pale);
      .xz-avatar {
        display: none;
      }
    }
    section {
      padding-inline: 16px;
    }
  }
</style>
