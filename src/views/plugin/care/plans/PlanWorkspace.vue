<template>
  <div class="xz-split mode">
    <ElRadioGroup :model-value="mode" @change="changeTab"
      ><ElRadioButton value="day">今日计划</ElRadioButton
      ><ElRadioButton value="plan">整体方案</ElRadioButton></ElRadioGroup
    >
    <ScheduleDate v-if="mode === 'day'" />
    <div class="xz-line" v-if="mode === 'plan'">
      <ElButton v-if="can(802)" :disabled="dirty" @click="ui.routineId = patient.id"
        >调整作息</ElButton
      >
      <ElButton type="primary" :disabled="!dirty || !meds.length" :loading="busy" @click="submit"
        >保存整体方案</ElButton
      >
    </div>
  </div>
  <template v-if="mode === 'day'">
    <div class="facts">
      <div
        ><small>待执行</small><b>{{ pending.length }}</b></div
      >
      <div
        ><small>已完成</small><b>{{ done.length }}</b></div
      >
      <div
        ><small>异常 / 未打卡</small><b>{{ tasks.length - pending.length - done.length }}</b></div
      >
      <div
        ><small>下一提醒</small><b>{{ pending[0]?.time || '—' }}</b></div
      >
    </div>
    <div class="xz-split"
      ><h2>{{ state.date === state.today ? '今日' : state.date.slice(5) + ' ' }}提醒时间表</h2>
      <ElSelect v-model="drug" clearable placeholder="全部用药" style="width: 180px"
        ><ElOption v-for="d in drugs" :key="d" :value="d"
      /></ElSelect>
    </div>
    <small
      v-if="state.date === state.today && pending.length && can(805) && !speaker?.online"
      class="xz-warn"
      >{{ speaker ? '音箱离线，恢复连接后才能同步提醒' : '未绑定音箱，提醒暂时无法发送' }}</small
    >
    <small v-if="state.date !== state.today">{{
      state.date < state.today ? '历史日期仅支持查看' : '后续安排请在整体方案中修改'
    }}</small>
    <template v-for="row in filtered" :key="row.id">
      <div class="xz-record slot-row">
        <strong>{{ row.time }}</strong>
        <div
          ><b>{{ row.drug }}</b
          ><small>{{ [row.spec, row.dose, row.guide].filter(Boolean).join(' · ') }}</small></div
        >
        <span :class="['xz-dot', reminderTone(row)]">{{ reminderStatus(row) }}</span>
        <ElButton
          link
          type="primary"
          v-if="state.date === state.today && row.status === '待提醒'"
          @click="edit(row)"
          >{{ row.changed ? '已调整 · 修改' : '调整本次' }}</ElButton
        >
        <span v-else class="xz-muted">{{
          row.status === '已服用' ? row.method : row.delivery === '设备离线' ? '音箱离线' : ''
        }}</span>
      </div>
    </template>
    <ElEmpty
      v-if="!filtered.length"
      :image-size="95"
      :description="drug ? '没有匹配的用药提醒' : '当天暂无提醒安排'"
    >
      <ElButton v-if="!current" type="primary" @click="changeTab('plan')">设置整体方案</ElButton>
    </ElEmpty>
  </template>
  <template v-else>
    <div class="facts">
      <div
        ><small>最早开始</small><b>{{ earliest || '—' }}</b></div
      >
      <div
        ><small>药品种数</small><b>{{ meds.length }}</b></div
      >
      <div
        ><small>每日提醒点</small><b>{{ points }}</b></div
      >
      <div
        ><small>今日已提醒</small><b>{{ reminded }} 次</b></div
      >
    </div>
    <div class="xz-split overall">
      <div class="xz-line">
        <span v-if="current" class="xz-muted"
          >最近调整 · {{ current.updated?.slice(0, 16) || '—' }}</span
        >
        <template v-else-if="prescription">
          <span>处方 {{ prescription.number }}</span>
          <PrescriptionLink :id="patient.id" :number="prescription.number" />
          <ElButton v-if="!meds.length" type="primary" link @click="fillPrescription"
            >从处方带入 {{ prescription.evidence?.original.length }} 种药品</ElButton
          >
        </template>
        <span v-if="can(805) && !patient.primary" class="xz-warn"
          >未绑定音箱，保存后暂不发送提醒</span
        >
      </div>
      <ElButton v-if="current" type="danger" link :disabled="dirty" @click="stop"
        >停止提醒</ElButton
      >
    </div>
    <IntakePlan
      :empty-text="!current && prescription ? '从上方处方带入药品，或手动添加' : undefined"
      v-model:meds="meds"
      v-model:plan="period"
      :routine="patient.routine?.length ? patient.routine : current?.routine || state.routine"
    />
    <div class="xz-line footer" v-if="dirty">
      <small>未保存的修改只影响当前患者的整体方案</small>
      <ElButton @click="reset">放弃修改</ElButton>
    </div>
  </template>
  <ElDialog v-model="editing" title="调整本次提醒" width="425px" align-center append-to-body>
    <div class="xz-body">
      <b>{{ patient.name }} · {{ draft.drug }}</b>
      <ElForm class="mt-4" label-position="top">
        <ElFormItem label="今日提醒时间"
          ><ElTimePicker
            v-model="draft.time"
            :clearable="false"
            value-format="HH:mm"
            format="HH:mm"
        /></ElFormItem>
        <ElFormItem label="本次剂量"
          ><ElInput v-model.trim="draft.dose" maxlength="30"
        /></ElFormItem>
      </ElForm>
      <small>仅调整今天这一次，整体方案保持不变。</small>
    </div>
    <template #footer
      ><ElButton @click="editing = false">取消</ElButton
      ><ElButton type="primary" :loading="busy" @click="apply">保存今日调整</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
  import { useCare, dayShift, confirmAction, reminderTone, reminderStatus } from '../model'
  import { entry, normalize, prescriptionEntries, type Entry } from '../planning'
  import type { Person, Task } from '../api'
  import ScheduleDate from '../modules/ScheduleDate.vue'
  import IntakePlan from '../modules/IntakePlan.vue'
  import PrescriptionLink from '../modules/PrescriptionLink.vue'
  const props = defineProps<{ patient: Person }>()
  const { state, ui, can, tasksFor, schedules, primary, busy, save, refresh } = useCare()
  const speaker = computed(() => primary(props.patient.id))
  const route = useRoute(),
    router = useRouter()
  const mode = computed(() => (route.query.mode === 'plan' ? 'plan' : 'day'))
  const current = computed(() => schedules(props.patient.id)[0])
  const prescription = computed(() =>
    state.value.prescriptions.find(
      (r) =>
        r.patientId === props.patient.id &&
        r.number === props.patient.rx &&
        r.evidence?.original.length
    )
  )
  const drug = ref('')
  const editing = ref(false)
  const draft = reactive({ id: '', drug: '', time: '', dose: '' })
  const tasks = computed(() => tasksFor(props.patient.id))
  const drugs = computed(() => [...new Set(tasks.value.map((t) => t.drug))])
  const filtered = computed(() => tasks.value.filter((t) => !drug.value || drug.value === t.drug))
  const pending = computed(() => tasks.value.filter((t) => t.status === '待提醒'))
  const done = computed(() => tasks.value.filter((t) => t.status === '已服用'))
  const reminded = computed(
    () => tasks.value.filter((t) => t.delivery === '已送达' || t.status === '已服用').length
  )
  const period = ref({ title: '日常用药计划', start: '', end: '' })
  const meds = ref<Entry[]>([])
  const earliest = computed(() => meds.value.map((m) => m.startDate || '').sort()[0])
  const points = computed(() => new Set(meds.value.flatMap((m) => m.slots.map((s) => s.time))).size)
  const initial = ref('')
  const signature = computed(() => JSON.stringify([period.value, meds.value]))
  const dirty = computed(() => initial.value !== signature.value)
  function fillPrescription() {
    const original = prescription.value?.evidence?.original
    if (!original || current.value || meds.value.length) return
    meds.value = prescriptionEntries(original, period.value.start)
  }
  function reset() {
    const v = current.value
    period.value = {
      title: v?.title || '日常用药计划',
      start: state.value.today,
      end: v?.end || dayShift(state.value.today, 29)
    }
    meds.value = v?.meds.map((m) => ({ ...entry(m), startDate: m.startDate || v.start })) || []
    initial.value = signature.value
  }
  reset()
  watch(
    () => [current.value?.id, props.patient.routine?.join()] as const,
    () => {
      if (!dirty.value) reset()
    }
  )
  watch(
    () => state.value.date,
    () => {
      drug.value = ''
    }
  )
  function changeTab(value: string | number | boolean | undefined) {
    router.replace({
      path: route.path,
      query: {
        ...route.query,
        patientId: props.patient.id,
        mode: String(value),
        date: value === 'plan' ? undefined : state.value.date
      }
    })
  }
  const guard = async () =>
    !busy.value &&
    (!dirty.value ||
      (await confirmAction(
        '当前患者的整体方案尚未保存，离开将丢失修改。',
        '离开提醒方案',
        '放弃修改'
      )))
  onBeforeRouteLeave(guard)
  onBeforeRouteUpdate(async (to, from) => {
    if (to.query.patientId === from.query.patientId && to.query.mode === from.query.mode)
      return true
    if (!(await guard())) return false
    reset()
    return true
  })
  watch(mode, async (m) => {
    if (m === 'plan' && state.value.date !== state.value.today) await refresh(state.value.today)
  })
  function edit(row: Task) {
    Object.assign(draft, { id: row.id, drug: row.drug, time: row.time, dose: row.dose })
    editing.value = true
  }
  async function apply() {
    if (!draft.dose || draft.time <= state.value.clock)
      return ElMessage.warning('请填写剂量并选择晚于当前时间的提醒时点')
    const result = await save(
      'tasks/update',
      {
        action: 'adjust',
        id: draft.id,
        date: state.value.today,
        patientId: props.patient.id,
        time: draft.time,
        dose: draft.dose
      },
      '今日调整已保存'
    )
    if (result) editing.value = false
  }
  async function submit() {
    if (
      meds.value.some(
        (m) =>
          !m.amount ||
          !m.unit ||
          !m.startDate ||
          m.startDate > period.value.end ||
          m.slots.some((s) => !s.time || !s.guide)
      )
    )
      return ElMessage.warning('请检查各药品的剂量、日期和提醒时间')
    const body = {
      ...period.value,
      patientId: props.patient.id,
      meds: meds.value.map(normalize),
      dispatch: true
    }
    const result = current.value
      ? await save('plans/update', { ...body, id: current.value.id }, '整体方案已保存')
      : await save('plans/save', body, '整体方案已保存')
    if (result) reset()
  }
  async function stop() {
    if (
      !current.value ||
      !(await confirmAction(
        '将停止' + props.patient.name + '后续所有用药提醒，已发生的记录会保留。',
        '停止提醒',
        '确认停止'
      ))
    )
      return
    if (
      await save(
        'plans/manage',
        { patientId: props.patient.id, id: current.value.id, action: 'stop' },
        '已停止后续提醒'
      )
    )
      reset()
  }
</script>
<style scoped>
  .mode {
    margin-top: 18px;
    flex-wrap: wrap;
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    padding: 16px 20px;
    margin: 18px 0 24px;
    background: var(--xz-pale);
    border-radius: 9px;
    gap: 8px;
  }
  .facts b {
    font-size: 18px;
    display: block;
    margin-top: 4px;
  }
  .slot-row {
    display: grid;
    grid-template-columns: 70px minmax(0, 1fr) 110px 100px;
    align-items: center;
    gap: 12px;
  }
  .slot-row strong {
    font-size: 18px;
  }
  .slot-row .el-button {
    justify-self: start;
  }
  .overall {
    margin-bottom: 14px;
  }
  .footer {
    justify-content: flex-end;
    margin-top: 14px;
  }
</style>
