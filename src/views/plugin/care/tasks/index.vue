<template>
  <CareFrame title="服药任务">
    <template #actions>
      <small class="xz-muted">当前时间 {{ state.clock }}</small>
      <ElRadioGroup v-model="view" @change="switchMode"
        ><ElRadioButton value="list">全部任务</ElRadioButton
        ><ElRadioButton value="day">患者时间表</ElRadioButton></ElRadioGroup
      >
      <ScheduleDate v-if="!filters.period" />
    </template>
    <div class="xz-line mb-3" v-if="view === 'list'">
      <ElRadioGroup class="period-picker" v-model="filters.period" @change="filters.status = ''">
        <ElRadioButton value="">按服药日期</ElRadioButton>
        <ElRadioButton v-for="(n, v) in periods" :key="v" :value="v"
          >{{ v }} <span v-if="n" :class="{ late: v === '已逾期' }">{{ n }}</span></ElRadioButton
        >
      </ElRadioGroup>
      <ElSelect v-model="filters.owner" clearable placeholder="全部负责药师" style="width: 138px"
        ><ElOption v-for="s in state.staff" :key="s" :value="s"
      /></ElSelect>
      <ElButton v-if="state.staff.includes(state.actor)" @click="filters.owner = state.actor"
        >我负责的</ElButton
      >
    </div>
    <div v-if="!filters.period" class="xz-strip xz-status">
      <button
        v-for="s in statuses"
        :key="s"
        :class="{ selected: filters.status === s }"
        @click="filters.status = s"
      >
        <span>{{ s || '全部' }}</span
        ><b>{{ count(s) }}</b>
      </button>
    </div>
    <div v-if="view === 'day'" class="xz-box">
      <div class="xz-filters">
        <ElSelect
          v-model="filters.patientId"
          @change="clearStatus"
          filterable
          placeholder="选择患者"
          style="width: 222px"
          ><ElOption
            v-for="p in state.patients"
            :key="p.id"
            :value="p.id"
            :label="p.name + ' · ' + p.code"
        /></ElSelect>
        <ElSelect
          v-model="filters.drug"
          filterable
          clearable
          placeholder="全部药品"
          style="width: 198px"
          ><ElOption v-for="n in names" :key="n" :value="n"
        /></ElSelect>
        <ElButton @click="clearStatus">全部时点</ElButton>
        <ElButton
          v-if="filters.patientId"
          link
          type="primary"
          @click="profile(filters.patientId, '用药计划')"
          >查看长期计划</ElButton
        >
      </div>
      <div v-if="filters.patientId"
        ><div class="xz-split"
          ><PersonLabel :id="filters.patientId" /><b
            >{{ state.date }} · {{ visible.length }} 条任务</b
          ></div
        ><DaySchedule :rows="visible"
      /></div>
      <ElEmpty v-else description="选择患者后查看该日时间表" />
    </div>
    <CareGrid
      v-else
      :key="route.fullPath"
      section="tasks"
      :filters="filters"
      label="任务明细"
      hint="姓名、手机号或患者编号"
      unit="条"
      @reset="reset"
      @keyword="query = $event"
    >
      <template #filter>
        <ElSelect
          v-model="filters.patientId"
          @change="filters.drug = ''"
          filterable
          clearable
          placeholder="全部患者"
          style="width: 148px"
          ><ElOption
            v-for="p in state.patients"
            :key="p.id"
            :value="p.id"
            :label="p.name + ' · ' + p.code"
        /></ElSelect>
        <ElSelect
          v-model="filters.drug"
          filterable
          clearable
          placeholder="全部药品"
          style="width: 169px"
          ><ElOption v-for="n in names" :key="n" :value="n"
        /></ElSelect>
        <ElSelect
          v-model="filters.delivery"
          clearable
          placeholder="提醒送达状态"
          style="width: 149px"
          ><ElOption v-for="s in deliveries" :key="s" :value="s"
        /></ElSelect>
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
          <small :class="{ 'xz-warn': problem(row) }">{{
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
  import { editableTask, useCarePage, needsReview, taskColors } from '../model'
  import { matchesPatient } from '../services'
  import type { Task } from '../api'
  defineOptions({ name: 'CareTasks' })
  const { restored, state, person, device, showDevice, profile, showTask, pause, refresh } =
    useCarePage()
  const route = useRoute()
  const view = ref(String(route.query.view || 'list')),
    query = ref('')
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
  const problem = (t: Task) =>
    [
      '待同步',
      '同步失败',
      '发送失败',
      '设备离线',
      '无设备',
      '授权受限',
      '下发中',
      '等待回执'
    ].includes(t.delivery)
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
  const matches = computed(() => options.value.filter(matchesFilter))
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
  function switchMode() {
    if (view.value === 'day') {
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
  }
  function reset() {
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
    Object.assign(filters, { status: '', drug: '', delivery: '' })
  }
  watch(
    () => route.fullPath,
    () => {
      if (route.path === '/tasks') {
        previous = undefined
        reset()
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
<style scoped>
  .period-picker :deep(.el-radio-button__inner) {
    padding-inline: 10px;
  }
  .period-picker span {
    font-variant-numeric: tabular-nums;
  }
  .period-picker :deep(.el-radio-button:not(.is-active)) .late {
    color: var(--xz-red);
  }
</style>
