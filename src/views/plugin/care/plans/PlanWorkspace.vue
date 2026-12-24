<template>
  <div class="xz-split mode">
    <ElRadioGroup :model-value="mode" @change="changeTab"
      ><ElRadioButton value="day">今日计划</ElRadioButton
      ><ElRadioButton value="plan">整体方案</ElRadioButton></ElRadioGroup
    >
    <div class="xz-line day-actions" v-if="mode === 'day'">
      <ScheduleDate :patient-id="patient.id" />
      <ElButton v-if="changes.length" @click="reset">放弃修改</ElButton>
      <ElButton
        type="primary"
        :loading="busy"
        :disabled="!changes.length || state.date !== state.today"
        @click="saveDay"
      >
        保存今日调整{{ changes.length ? '（' + changes.length + '）' : '' }}
      </ElButton>
    </div>
    <div class="xz-line plan-actions" v-if="mode === 'plan'">
      <PrescriptionLink
        v-if="can(802)"
        :id="patient.id"
        :number="firstRecord?.number"
        :draft="dirty"
        toolbar
        >处方记录</PrescriptionLink
      >
      <ElButton v-if="can(802)" :disabled="dirty" @click="ui.routineId = patient.id"
        >调整作息</ElButton
      >
      <ElButton
        type="primary"
        :disabled="!dirty || (!current && !meds.length)"
        :loading="busy"
        @click="submit"
        >保存整体方案</ElButton
      >
    </div>
  </div>
  <ElScrollbar
    :key="mode === 'day' ? state.date : mode"
    always
    class="plan-scroll"
    aria-label="提醒方案内容"
  >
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
            >{{
              edits[row.id] ? '未保存 · 修改' : row.changed ? '已调整 · 修改' : '调整本次'
            }}</ElButton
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
          ><small>当前药品</small><b>{{ meds.length }}</b></div
        >
        <div
          ><small>每日提醒点</small><b>{{ points }}</b></div
        >
        <div
          ><small>今日已提醒</small><b>{{ reminded }} 次</b></div
        >
        <div
          ><small>最近调整</small><b>{{ current?.updated?.slice(5, 16) || '—' }}</b></div
        >
      </div>
      <div
        v-if="
          available.length ||
          (can(805) && !patient.primary) ||
          (current && current.start > state.today)
        "
        class="xz-line overall"
      >
        <span v-if="current && current.start > state.today" class="xz-tag blue">
          {{ current.start }} 生效，今日计划不变
        </span>
        <ElButton v-if="available.length" type="primary" link @click="fillPrescription">
          从当前处方带入 {{ available.length }} 种药品
        </ElButton>
        <span v-if="can(805) && !patient.primary" class="xz-warn"
          >未绑定音箱，保存后暂不发送提醒</span
        >
      </div>
      <IntakePlan
        :empty-text="!current && available.length ? '从上方处方带入药品，或手动添加' : undefined"
        v-model:meds="meds"
        v-model:plan="period"
        :routine="patient.routine?.length ? patient.routine : current?.routine || state.routine"
      >
        <template v-if="can(802) && can(803) && !patient.archived" #addOptions>
          <ElDropdownItem :icon="DocumentAdd" @click="addingPrescription = true">
            从新处方添加
          </ElDropdownItem>
        </template>
      </IntakePlan>
      <PrescriptionIntake
        v-if="addingPrescription"
        :patient="patient"
        :draft="dirty"
        @close="addingPrescription = false"
      />
      <div class="xz-line footer" v-if="dirty">
        <small>未保存的修改只影响当前患者的整体方案</small>
        <ElButton @click="reset">放弃修改</ElButton>
      </div>
    </template>
  </ElScrollbar>
  <ElDialog v-model="editing" title="调整本次提醒" width="425px" align-center append-to-body>
    <div class="xz-body">
      <b>{{ patient.name }} · {{ draft.drug }}</b>
      <ElForm class="mt-4" label-position="top">
        <ElFormItem label="今日提醒时间"
          ><ElTimePicker
            v-model="draft.time"
            style="width: 100%"
            :clearable="false"
            value-format="HH:mm"
            format="HH:mm"
        /></ElFormItem>
        <ElFormItem label="本次剂量">
          <MedicineAmount v-model="draft.amount" v-model:unit="draft.unit" label="本次剂量" />
          <small v-if="draft.unparsedDose"
            >原剂量为「{{ draft.unparsedDose }}」，请核对后填写。</small
          >
        </ElFormItem>
      </ElForm>
      <small>仅调整今天这一次，整体方案保持不变。</small>
    </div>
    <template #footer
      ><ElButton @click="editing = false">取消</ElButton
      ><ElButton type="primary" :loading="busy" @click="apply">确定</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { DocumentAdd } from '@element-plus/icons-vue'
  import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
  import { useCare, confirmAction, drugKey, reminderTone, reminderStatus } from '../model'
  import { entry, normalize, prescriptionEntries, type Entry } from '../planning'
  import type { Person, Task } from '../api'
  import ScheduleDate from '../modules/ScheduleDate.vue'
  import IntakePlan from '../modules/IntakePlan.vue'
  import MedicineAmount from '../modules/MedicineAmount.vue'
  import PrescriptionIntake from '../modules/PrescriptionIntake.vue'
  import PrescriptionLink from '../modules/PrescriptionLink.vue'
  const props = defineProps<{ patient: Person }>()
  const { state, ui, can, tasksFor, latestPlan, prescriptionsFor, primary, busy, save } = useCare()
  const speaker = computed(() => primary(props.patient.id))
  const route = useRoute(),
    router = useRouter()
  const mode = computed(() =>
    ['plan', 'overall'].includes(String(route.query.mode)) ? 'plan' : 'day'
  )
  const current = computed(() => latestPlan(props.patient.id))
  const records = computed(() => prescriptionsFor(props.patient.id))
  const prescription = computed(() => records.value.find((r) => r.number === props.patient.rx))
  const firstRecord = computed(
    () =>
      records.value.find((r) => r.number === current.value?.rx) ??
      prescription.value ??
      records.value[0]
  )
  const drug = ref('')
  const addingPrescription = ref(false)
  const editing = ref(false)
  const draft = reactive({ id: '', drug: '', time: '', ...splitDose('') })
  type Adjustment = Pick<Task, 'id' | 'time' | 'dose'>
  const edits = ref<Record<string, Adjustment>>({})
  const changes = computed(() => Object.values(edits.value))
  const tasks = computed(() =>
    tasksFor(props.patient.id)
      .map((t) => ({ ...t, ...edits.value[t.id] }))
      .sort((a, b) => a.time.localeCompare(b.time))
  )
  const drugs = computed(() => [...new Set(tasks.value.map((t) => t.drug))])
  const filtered = computed(() => tasks.value.filter((t) => !drug.value || drug.value === t.drug))
  const pending = computed(() => tasks.value.filter((t) => t.status === '待提醒'))
  const done = computed(() => tasks.value.filter((t) => t.status === '已服用'))
  const reminded = computed(
    () => tasks.value.filter((t) => t.delivery === '已送达' || t.status === '已服用').length
  )
  const period = ref({ title: '日常用药计划', start: '', end: '' })
  const meds = ref<Entry[]>([])
  const points = computed(() => new Set(meds.value.flatMap((m) => m.slots.map((s) => s.time))).size)
  const imported = ref('')
  const available = computed(() => {
    const rx = prescription.value
    if (!rx?.evidence || (current.value && current.value.rx === rx.number)) return []
    const items = rx.evidence.items ?? rx.evidence.original
    return items.filter((m) => !meds.value.some((active) => drugKey(active) === drugKey(m)))
  })
  const initial = ref('')
  const signature = computed(() => JSON.stringify([period.value, meds.value]))
  const dirty = computed(() => changes.value.length > 0 || initial.value !== signature.value)
  function fillPrescription() {
    if (!prescription.value || !available.value.length) return
    if (meds.value.length + available.value.length > 15)
      return ElMessage.warning('每份方案最多添加 15 种药品')
    imported.value = prescription.value.number
    meds.value.push(...prescriptionEntries(available.value, period.value.start))
  }
  function reset() {
    edits.value = {}
    imported.value = ''
    const v = current.value
    period.value = {
      title: v?.title || '日常用药计划',
      start: v && v.start > state.value.today ? v.start : state.value.today,
      end: v?.end || ''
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
        (changes.value.length ? '今日调整' : '当前患者的整体方案') + '尚未保存，离开将丢失修改。',
        '离开提醒方案',
        '放弃修改'
      )))
  onBeforeRouteLeave(guard)
  onBeforeRouteUpdate(async (to, from) => {
    if (
      to.query.patientId === from.query.patientId &&
      to.query.mode === from.query.mode &&
      to.query.date === from.query.date
    )
      return true
    if (!(await guard())) return false
    reset()
    return true
  })
  function splitDose(dose: string) {
    const parts = dose.trim().match(/^(\d+(?:\.\d{1,2})?|\.\d{1,2})\s*([\p{L}]+)?$/u)
    return {
      amount: parts ? Number(parts[1]) : undefined,
      unit: parts?.[2] || '',
      unparsedDose: parts ? '' : dose
    }
  }
  function edit(row: Task) {
    Object.assign(draft, { id: row.id, drug: row.drug, time: row.time, ...splitDose(row.dose) })
    editing.value = true
  }
  function apply() {
    const { id, time, amount, unit } = draft
    if (!time || time <= state.value.clock) return ElMessage.warning('请选择晚于当前时间的提醒时点')
    if (!amount || !Number.isFinite(amount) || amount <= 0)
      return ElMessage.warning('请填写大于 0 的本次剂量')
    if (!unit) return ElMessage.warning('请选择剂量单位')
    const previous = tasksFor(props.patient.id).find((t) => t.id === id)
    const original = splitDose(previous?.dose || '')
    const dose =
      previous && amount === original.amount && unit === original.unit
        ? previous.dose
        : `${amount} ${unit}`
    if (previous?.time === time && previous.dose === dose) delete edits.value[id]
    else edits.value[id] = { id, time, dose }
    editing.value = false
  }
  async function saveDay() {
    if (!changes.value.length || state.value.date !== state.value.today) return
    if (
      await save(
        'tasks/daily',
        { patientId: props.patient.id, date: state.value.date, items: changes.value },
        '今日调整已保存'
      )
    )
      reset()
  }
  async function submit() {
    if (current.value && !meds.value.length) return stop()
    if (
      meds.value.some(
        (m) =>
          !m.amount ||
          !m.unit ||
          !m.startDate ||
          (m.quantity != null && !m.quantityUnit) ||
          m.slots.some((s) => !s.time || !s.guide)
      )
    )
      return ElMessage.warning('请检查各药品的剂量、日期和提醒时间')
    const body = {
      ...period.value,
      ...(imported.value ? { rx: imported.value, evidence: prescription.value?.evidence } : {}),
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
        '已移除全部药品。保存后将停止' + props.patient.name + '的后续提醒，已执行记录保留。',
        '保存空方案',
        '确认保存'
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
  .day-actions,
  .plan-actions,
  .overall {
    flex-wrap: wrap;
    gap: 10px;
  }

  .mode {
    flex: none;
    flex-wrap: wrap;
    padding: 14px 0;
    border-bottom: 1px solid var(--xz-line);
  }

  .plan-scroll {
    flex: 1;
    min-height: 0;
    margin-right: -16px;
  }

  .plan-scroll :deep(.el-scrollbar__view) {
    padding: 0 16px 14px 0;
  }

  .plan-scroll :deep(.el-scrollbar__wrap) {
    overscroll-behavior-y: contain;
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    padding: 12px 16px;
    margin: 16px 0 18px;
    background: var(--xz-pale);
    border-radius: 9px;
  }

  .facts b {
    display: block;
    margin-top: 4px;
    font-size: 18px;
  }

  .slot-row {
    display: grid;
    grid-template-columns: 70px minmax(0, 1fr) 110px 100px;
    gap: 12px;
    align-items: center;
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
