<template>
  <CareFrame title="服药任务" hide-title>
    <CareGrid
      :key="route.fullPath + ':' + view"
      class="task-grid"
      :content-total="isDay ? visible.length : undefined"
      section="tasks"
      :filters="filters"
      label="任务状态"
      :more-count="[filters.period, filters.delivery, filters.owner].filter(Boolean).length"
      hint="姓名、手机号或患者编号"
      unit="条"
      @reset="isDay ? clearStatus() : reset()"
      @keyword="applyKeyword"
    >
      <template #filter>
        <ElFormItem label="患者"
          ><ElSelect
            :teleported="false"
            v-model="filters.patientId"
            @change="changePatient"
            filterable
            :clearable="!isDay"
            :placeholder="isDay ? '选择患者' : '全部患者'"
            ><ElOption
              v-for="p in patientOptions"
              :key="p.id"
              :value="p.id"
              :label="p.name + ' · ' + p.code" /></ElSelect
        ></ElFormItem>
        <ElFormItem label="药品"
          ><ElSelect
            :teleported="false"
            v-model="filters.drug"
            filterable
            clearable
            placeholder="全部药品"
            ><ElOption v-for="n in names" :key="n" :value="n" /></ElSelect
        ></ElFormItem>
      </template>
      <template #more>
        <ElFormItem v-if="!isDay" label="任务范围">
          <ElSelect
            :teleported="false"
            v-model="filters.period"
            :empty-values="[null, undefined]"
            @change="filters.status = ''"
          >
            <ElOption label="按服药日期" value="" />
            <ElOption v-for="(count, period) in periods" :key="period" :value="period">
              <div class="flex items-center justify-between gap-2">
                <span>{{ period }}</span>
                <span :class="period === '已逾期' && count ? 'text-danger' : 'text-g-600'">{{
                  count
                }}</span>
              </div>
            </ElOption>
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="提醒送达"
          ><ElSelect :teleported="false" v-model="filters.delivery" clearable placeholder="全部状态"
            ><ElOption v-for="s in deliveries" :key="s" :value="s" /></ElSelect
        ></ElFormItem>
        <ElFormItem label="负责药师">
          <ElSelect
            :teleported="false"
            v-model="filters.owner"
            clearable
            placeholder="全部负责药师"
          >
            <ElOption v-for="s in state.staff" :key="s" :value="s" />
          </ElSelect>
        </ElFormItem>
        <ElButton v-if="state.staff.includes(state.actor)" @click="filters.owner = state.actor"
          >我负责的</ElButton
        >
      </template>
      <template v-if="!filters.period" #tabs>
        <button
          v-for="s in statuses"
          :key="s"
          type="button"
          :aria-pressed="filters.status === s"
          @click="filters.status = s"
        >
          {{ s || '全部' }} <span>{{ count(s) }}</span>
        </button>
      </template>
      <template #actions>
        <ElRadioGroup :model-value="view" @update:model-value="switchMode"
          ><ElRadioButton value="list">全部任务</ElRadioButton
          ><ElRadioButton value="day">患者时间表</ElRadioButton></ElRadioGroup
        >
      </template>
      <template #extra>
        <ScheduleDate v-if="!filters.period" />
        <ElTag v-else closable @close="filters.period = ''">{{ filters.period }}</ElTag>
        <small class="xz-muted">当前时间 {{ state.clock }}</small>
      </template>
      <template v-if="isDay" #content>
        <template v-if="filters.patientId">
          <div class="xz-split schedule-patient">
            <PersonLabel :id="filters.patientId" />
            <div class="xz-line">
              <ElButton link type="primary" @click="clearStatus">全部时点</ElButton>
              <ElButton link type="primary" @click="profile(filters.patientId, '用药计划')"
                >查看长期计划</ElButton
              >
            </div>
          </div>
          <DaySchedule :rows="visible" />
        </template>
        <ElEmpty
          v-else
          :description="patientOptions.length ? '选择患者后查看该日时间表' : '没有符合条件的患者'"
        />
      </template>
      <ElTableColumn label="时间" min-width="87"
        ><template #default="{ row }"
          ><small v-if="filters.period">{{ row.date }}</small
          ><b>{{ row.time }}</b
          ><small v-if="row.changed">已调整</small></template
        ></ElTableColumn
      >
      <ElTableColumn label="患者" min-width="131"
        ><template #default="{ row }"><PersonLabel :id="row.patientId" /></template
      ></ElTableColumn>
      <ElTableColumn label="药品 / 每次剂量" min-width="169"
        ><template #default="{ row }"
          ><b>{{ row.drug }}</b
          ><small>{{ row.dose }} · {{ row.guide }} · 每日{{ row.freq }}次</small></template
        ></ElTableColumn
      >
      <ElTableColumn label="设备 / 送达" min-width="124"
        ><template #default="{ row }">
          <button v-if="device(row.deviceId)" @click="showDevice(row.deviceId)">{{
            device(row.deviceId)?.code
          }}</button
          ><span v-else>未绑定</span>
          <small :class="{ 'xz-warn': hasDeliveryIssue(row) }">{{
            row.status === '已暂停' ? '已暂停' : row.delivery
          }}</small>
        </template></ElTableColumn
      >
      <ElTableColumn label="服药状态" min-width="102"
        ><template #default="{ row }"
          ><span :class="['xz-badge', taskColors[row.status]]">{{ row.status }}</span
          ><small v-if="row.method !== '未打卡'">{{ row.method }}</small></template
        ></ElTableColumn
      >
      <ElTableColumn label="反馈 / 下次跟进" min-width="158">
        <template #default="{ row }">
          <div class="xz-cut" :title="row.reason || row.note || row.feedback">{{
            row.reason || row.note || row.feedback || '—'
          }}</div>
          <small
            v-if="row.due"
            :title="row.due + ' · ' + row.owner"
            :class="{ red: row.due < state.today + ' ' + state.clock }"
          >
            {{ row.due.startsWith(state.today) ? '今天 ' + row.due.slice(11) : row.due.slice(5) }} ·
            {{ row.owner }}</small
          >
        </template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="170" fixed="right"
        ><template #default="{ row }">
          <ElButton link type="primary" @click="showTask(row)">{{
            row.followOpen ? '回访处理' : '详情'
          }}</ElButton>
          <ElButton
            v-if="needsReview(row.status)"
            link
            type="primary"
            @click="showTask(row, 'verify')"
            >{{ row.status === '待跟进' ? '继续跟进' : '核实情况' }}</ElButton
          >
          <template v-if="editableTask(row, state)">
            <ElButton link type="primary" @click="showTask(row, 'adjust')">调整</ElButton>
            <ElButton link type="primary" @click="pause(row)">{{
              row.status === '待提醒' ? '暂停' : '恢复'
            }}</ElButton>
          </template>
        </template></ElTableColumn
      >
    </CareGrid>
  </CareFrame>
</template>
<script setup lang="ts">
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  import PersonLabel from '../modules/PersonLabel.vue'
  import ScheduleDate from '../modules/ScheduleDate.vue'
  import DaySchedule from '../modules/DaySchedule.vue'
  import { editableTask, useCarePage, needsReview, taskColors, hasDeliveryIssue } from '../model'
  import { matchesPatient } from '../services'
  import type { Task } from '../api'
  defineOptions({ name: 'CareTasks' })
  const { restored, grid, state, person, device, showDevice, profile, showTask, pause, refresh } =
    useCarePage()
  const route = useRoute()
  const view = toRef(grid, 'view'),
    query = ref('')
  const isDay = computed(() => view.value === 'day')
  const filters = reactive({
    period: String(route.query.period || ''),
    owner: String(route.query.owner || ''),
    status: String(route.query.status || ''),
    patientId: Number(route.query.patientId) || undefined,
    drug: '',
    delivery: String(route.query.delivery || '')
  })
  if (restored) {
    Object.assign(filters, restored.filters)
    query.value = restored.keyword
  }
  const patientOptions = computed(() =>
    isDay.value && query.value
      ? state.value.patients.filter((p) => matchesPatient(state.value, p, query.value))
      : state.value.patients
  )
  let lastPatientId: number | undefined
  function applyKeyword(value: string) {
    query.value = value
    if (!isDay.value) return
    if (!value) {
      filters.patientId ??= lastPatientId
      lastPatientId = undefined
      return
    }
    if (patientOptions.value.some((p) => p.id === filters.patientId)) return
    if (filters.patientId) lastPatientId = filters.patientId
    filters.patientId = patientOptions.value.length === 1 ? patientOptions.value[0].id : undefined
    clearStatus()
  }
  function changePatient() {
    if (isDay.value) clearStatus()
    else filters.drug = ''
  }
  const statuses = ['', '优先处理', '待核实', '待跟进', '待提醒', '已服用', '未服用', '已暂停']
  const periods = computed(() => {
    const pendingReview = state.value.pendingReview.filter(matchesFilter)
    const followUps = state.value.followUps.filter(matchesFilter)
    const total = (period: string) => followUps.filter((t) => t.period === period).length
    return {
      全部待办: pendingReview.length + followUps.length,
      全部待核实: pendingReview.length,
      全部回访: followUps.length,
      今日回访: total('今日回访'),
      已逾期: total('已逾期'),
      后续回访: total('后续回访')
    }
  })
  const options = computed(() => {
    const { pendingReview, followUps, tasks } = state.value
    if (!filters.period) return tasks
    if (filters.period === '全部待核实') return pendingReview
    if (filters.period === '全部待办') return [...pendingReview, ...followUps]
    return followUps.filter((t) => filters.period === '全部回访' || t.period === filters.period)
  })
  const deliveries = computed(() => [...new Set(options.value.map((t) => t.delivery))])
  const names = computed(() => [
    ...new Set(
      options.value
        .filter((t) => !filters.patientId || t.patientId === filters.patientId)
        .map((t) => t.drug)
    )
  ])
  function matchesFilter(t: Task) {
    const p = person(t.patientId)
    return (
      (!filters.owner || (t.owner || p?.pharmacist) === filters.owner) &&
      (!filters.patientId || filters.patientId === t.patientId) &&
      (!filters.drug || t.drug === filters.drug) &&
      (!filters.delivery || t.delivery === filters.delivery) &&
      !!p &&
      matchesPatient(state.value, p, query.value)
    )
  }
  const matches = computed(() =>
    isDay.value && !filters.patientId ? [] : options.value.filter(matchesFilter)
  )
  watch([() => route.query.taskId, () => state.value?.date], ([id]) => {
    if (!id || route.path !== '/tasks' || state.value?.date !== route.query.date) return
    const target = state.value.tasks.find((t) => t.id === id)
    if (target) {
      filters.patientId = target.patientId
      showTask(target)
    }
  })
  const subset = (s: string) =>
    matches.value.filter((t) => (s === '优先处理' ? needsReview(t.status) : !s || t.status === s))
  const count = (s: string) => subset(s).length
  const visible = computed(() => subset(filters.status))
  let previous: { filters: typeof filters; keyword: string; date: string } | undefined
  function switchMode(value: string | number | boolean | undefined) {
    if (value === 'day') {
      previous = { filters: { ...filters }, keyword: query.value, date: state.value.date }
      const first = visible.value[0]
      const selected = filters.patientId || first?.patientId
      if (filters.period && first && first.date !== state.value.date) refresh(first.date)
      reset()
      filters.patientId = selected
    } else if (previous) {
      Object.assign(filters, previous.filters)
      query.value = previous.keyword
      if (state.value.date !== previous.date) refresh(previous.date)
      previous = undefined
    } else reset()
    grid.keyword = query.value
    view.value = value === 'day' ? 'day' : 'list'
  }
  function reset() {
    lastPatientId = undefined
    Object.assign(filters, {
      period: '',
      owner: '',
      status: '',
      patientId: undefined,
      drug: '',
      delivery: ''
    })
    query.value = ''
  }
  function clearStatus() {
    Object.assign(filters, { status: '', drug: '', delivery: '', owner: '' })
  }
  watch(
    () => route.fullPath,
    () => {
      if (route.path === '/tasks') {
        previous = undefined
        reset()
        grid.keyword = ''
        filters.period = String(route.query.period || '')
        filters.owner = String(route.query.owner || '')
        filters.patientId = Number(route.query.patientId) || undefined
        filters.status = String(route.query.status || '')
        filters.delivery = String(route.query.delivery || '')
        view.value = String(route.query.view || 'list')
        if (state.value) refresh(String(route.query.date || state.value.today))
      }
    }
  )
</script>

<style scoped lang="scss">
  .task-grid :deep(#art-table-header .xz-line > span.xz-muted) {
    min-width: 3.75em;
  }
  .schedule-patient {
    flex-wrap: wrap;
    padding-top: 12px;
    border-top: 1px solid var(--xz-line);
  }
  :deep(.schedule-list .xz-time) {
    flex-shrink: 0;
    white-space: nowrap;
  }
  @container list (max-width: 735px) {
    :deep(.schedule-list .xz-record) {
      align-items: flex-start;
      flex-direction: column;
    }
    :deep(.schedule-list .xz-record > .xz-line:last-child) {
      flex-wrap: wrap;
      gap: 8px;
    }
  }
</style>
