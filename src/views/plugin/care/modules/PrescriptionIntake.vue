<template>
  <ElDialog
    :model-value="true"
    class="xz-drawer rx-intake"
    append-to-body
    align-center
    width="min(990px, 95vw)"
    :close-on-click-modal="false"
    :before-close="cancel"
  >
    <template #header="{ titleId, titleClass }">
      <div class="xz-line heading">
        <h2 :id="titleId" :class="titleClass">{{ record ? '调整提醒方案' : '新增处方' }}</h2>
        <b>{{ patient.name }}</b>
        <span>{{ patient.gender }} · {{ patient.age }} 岁 · {{ maskPhone(patient.phone) }}</span>
        <span v-if="adjusting" class="xz-muted">{{ number }}</span>
      </div>
    </template>
    <div class="xz-body">
      <ElSteps v-if="!record" :active="adjusting ? 1 : 0" finish-status="success" simple>
        <ElStep title="识别处方" />
        <ElStep title="调整提醒方案" />
      </ElSteps>
      <div ref="scroll" class="content" v-loading="reading || busy">
        <template v-if="!adjusting">
          <IntakePrescription
            :patient-id="patient.id"
            :routine="patient.routine"
            :preview="receipt"
            v-model:details="details"
            v-model:number="number"
            v-model:meds="meds"
            v-model:reading="reading"
            @read="accept"
            @clear="clearReceipt"
          />
        </template>
        <template v-else>
          <div class="xz-split schedule">
            <div class="xz-line">
              <b>生效日期</b>
              <ElRadioGroup v-model="start" aria-label="生效日期">
                <ElRadioButton :value="today" :disabled="scheduled">今天</ElRadioButton>
                <ElRadioButton :value="tomorrow">明天</ElRadioButton>
              </ElRadioGroup>
              <span class="xz-muted">{{ start }}</span>
            </div>
            <div class="xz-line">
              <span>方案截止</span>
              <ElDatePicker
                v-model="end"
                aria-label="方案截止"
                placeholder="长期"
                value-format="YYYY-MM-DD"
                :disabled-date="disabledEnd"
              />
            </div>
          </div>
          <div v-if="warning" class="xz-warn">{{ warning }}</div>
          <PrescriptionChanges v-model="rows" :routine="patient.routine" />
          <p v-if="rows.some((row) => row.kind === '原有')" class="xz-hint"
            >新处方未列出的原有药品默认保留。</p
          >
        </template>
      </div>
    </div>
    <template #footer>
      <div class="xz-split foot">
        <div role="status" class="hint" :class="{ problem: issue || draft }">
          {{
            issue ||
            (draft
              ? '整体方案有未保存的修改，可先存处方，处理完修改后再调整方案。'
              : adjusting
                ? '只更新生效后的提醒，已执行记录保留。'
                : '')
          }}
        </div>
        <div class="xz-line">
          <ElButton :disabled="busy || reading" @click="cancel">取消</ElButton>
          <template v-if="!adjusting">
            <ElButton :disabled="blocked" :loading="busy" @click="submit(false)"
              >仅保存处方</ElButton
            >
            <ElButton type="primary" :disabled="blocked || draft" @click="begin"
              >下一步，调整提醒方案</ElButton
            >
          </template>
          <template v-else>
            <ElButton v-if="!record" :disabled="busy" @click="back">上一步</ElButton>
            <ElButton
              type="primary"
              :loading="busy"
              :disabled="!!issue || draft"
              @click="submit(true)"
            >
              {{ record ? '更新提醒方案' : '保存处方并更新方案' }}
            </ElButton>
          </template>
        </div>
      </div>
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import type { Evidence, IntakeRecognition, Person, Prescription, RxDetails } from '../api'
  import { confirmAction, dayShift, maskPhone, useCare } from '../model'
  import { normalize, prescriptionEntries, type Entry } from '../planning'
  import { comparePrescription, selectedMedicines, type PrescriptionRow } from '../prescriptionPlan'
  import IntakePrescription from './IntakePrescription.vue'
  import PrescriptionChanges from './PrescriptionChanges.vue'

  const props = defineProps<{ patient: Person; record?: Prescription; draft?: boolean }>()
  const emit = defineEmits<{ close: []; saved: [number: string, applied: boolean] }>()
  const { state, busy, save, latestPlan, can, primary } = useCare()
  const { today } = state.value
  const tomorrow = dayShift(today, 1)
  const prior = latestPlan(props.patient.id)
  const scheduled = !!prior && prior.start > today
  const start = ref(scheduled ? prior.start : today)
  const end = ref(prior?.end === '2099-12-31' ? '' : prior?.end || '')
  const disabledEnd = (d: Date) => d < new Date(start.value + 'T00:00:00')
  const receipt = ref<IntakeRecognition & { image?: string; source: string }>()
  const number = ref(props.record?.number || '')
  const emptyDetails = (): RxDetails => ({
    facility: '',
    issued: today,
    department: '',
    prescriber: '',
    diagnosis: ''
  })
  const details = ref(emptyDetails())
  const meds = ref<Entry[]>([])
  const reading = ref(false)
  const adjusting = ref(false)
  const rows = ref<PrescriptionRow[]>([])
  const scroll = ref<HTMLElement>()
  const mismatch = computed(() => {
    const identity = receipt.value?.patient
    return (
      identity &&
      (['name', 'gender', 'age', 'phone'] as const).some(
        (key) => identity[key] !== '' && identity[key] !== props.patient[key]
      )
    )
  })
  const warning = computed(() => {
    const messages = []
    if (scheduled) messages.push('正在调整明天生效的方案。')
    if (
      start.value === today &&
      rows.value.some(
        (row) =>
          !row.before &&
          row.choice === 'apply' &&
          row.next.slots.some((s) => s.time && s.time <= state.value.clock)
      )
    ) {
      messages.push('当前 ' + state.value.clock + '，新增药品已过的时间点今天不补发。')
    }
    if (prior && state.value.planImpact[prior.id]?.exceptions.some((e) => e.date >= start.value))
      messages.push('已单独调整的提醒，匹配到相同时段时会保留。')
    if (can(805) && !primary(props.patient.id)?.online)
      messages.push(
        props.patient.primary ? '音箱离线，恢复连接后同步。' : '未绑定音箱，暂不发送提醒。'
      )
    return messages.join(' ')
  })
  const selected = computed(() => selectedMedicines(rows.value, start.value))
  const issue = computed(() => {
    if (!adjusting.value) {
      if (mismatch.value) return '识别到的患者信息与档案不一致，请更换处方。'
      if (
        number.value &&
        state.value.prescriptions.some(
          (r) =>
            r.number === number.value &&
            state.value.patients.some(
              (p) => p.id === r.patientId && p.hospitalId === props.patient.hospitalId
            )
        )
      )
        return '该处方编号已登记，请查看已有记录。'
      if (meds.value.length && !number.value) return '请填写处方编号。'
      if (receipt.value && !meds.value.length) return '请添加处方药品。'
      if (!details.value.issued || details.value.issued > today) return '开方日期不能晚于今天。'
      return ''
    }
    if (end.value && end.value < start.value) return '截止日期不能早于生效日期。'
    if (rows.value.some((row) => !row.choice)) return '同名药品请先选择处理方式。'
    if (!selected.value.length) return '请至少保留一种药品。'
    if (!rows.value.some((row) => row.choice === 'apply'))
      return props.record
        ? '请选择需要用于方案的药品。'
        : '尚未采用本次处方中的药品，可返回上一步仅保存处方。'
    if (selected.value.length > 15) return '每份方案最多添加 15 种药品。'
    for (const m of selected.value) {
      if (!parseFloat(m.dose) || m.times.some((t) => !t))
        return '请补全' + m.name + '的剂量和提醒时间。'
      if (new Set(m.times).size !== m.times.length) return m.name + '的提醒时间不能重复。'
    }
    return ''
  })
  const blocked = computed(() => reading.value || busy.value || !!issue.value || !meds.value.length)
  async function accept(value: NonNullable<typeof receipt.value>) {
    if (
      receipt.value &&
      !(await confirmAction('将替换这次识别的处方信息和药品。', '更换处方', '更换'))
    )
      return
    const items = prescriptionEntries(value.meds, today)
    if (!receipt.value) {
      for (const added of meds.value) {
        if (!items.some((m) => m.name === added.name && m.spec === added.spec)) items.push(added)
      }
    }
    receipt.value = value
    number.value = value.patient.rx
    details.value = { ...value.details }
    meds.value = items
  }
  async function clearReceipt() {
    if (!(await confirmAction('将清空本次处方的图片、信息和药品。', '移除处方', '移除'))) return
    receipt.value = undefined
    number.value = ''
    details.value = emptyDetails()
    meds.value = []
  }
  function intakeItems() {
    return meds.value.map((m) => {
      const item = normalize(m)
      if (!m.amount) item.dose = ''
      return item
    })
  }
  let compared = ''
  function begin() {
    const evidence = props.record?.evidence
    const items = evidence ? (evidence.items ?? evidence.original) : intakeItems()
    // 返回第一步只改编号或开方资料时，保留第二步调整过的用法和处理方式。
    const key = JSON.stringify(items)
    if (compared !== key) {
      rows.value = comparePrescription(items, prior, props.patient.routine)
      compared = key
    }
    adjusting.value = true
    scroll.value?.scrollTo(0, 0)
  }
  if (props.record) begin()
  function back() {
    adjusting.value = false
    scroll.value?.scrollTo(0, 0)
  }
  async function cancel() {
    if (busy.value || reading.value) return
    if (
      (receipt.value || meds.value.length || adjusting.value) &&
      !(await confirmAction('本次修改不会保存，原提醒方案保持不变。', '退出录入', '放弃修改'))
    )
      return
    emit('close')
  }
  async function submit(apply: boolean) {
    if (busy.value || reading.value || issue.value || (apply && props.draft)) return
    const plan = { id: prior?.id, start: start.value, end: end.value || '', meds: selected.value }
    const base = { patientId: props.patient.id, rx: number.value }
    const r = receipt.value
    // 手动补录的药品没有原始识别值，留存本次最终填入的用法，不混入原方案的其他药品。
    const items = intakeItems().map((item, index) => {
      const row = rows.value[index]
      if (apply && !meds.value[index].dose && row?.choice === 'apply') return normalize(row.next)
      return item
    })
    const evidence: Evidence = {
      source: r?.source || '手动录入',
      image: r?.image,
      recognized: r && { patient: r.patient, details: r.details },
      details: details.value,
      original: r?.meds ?? items,
      items
    }
    const result = await save(
      'patients/prescriptions/save',
      props.record ? { ...base, plan } : { ...base, evidence, plan: apply ? plan : undefined },
      !apply
        ? '处方已保存，提醒方案未变更'
        : (props.record ? '提醒方案已更新' : '处方和提醒方案已保存') +
            '，' +
            (start.value === today ? '今天' : '明天') +
            '生效'
    )
    if (result) {
      emit('saved', number.value, apply)
      emit('close')
    }
  }
</script>
<style scoped>
  :global(.el-dialog.rx-intake > .el-dialog__body) {
    padding: 0 !important;
  }

  :global(.el-dialog.rx-intake > .el-dialog__footer) {
    padding-top: 8px;
  }

  .xz-body :deep(.el-step__head.is-process),
  .xz-body :deep(.el-step__title.is-process) {
    color: var(--xz-blue);
    border-color: var(--xz-blue);
  }

  .heading {
    flex-wrap: wrap;
    padding-right: 30px;
  }

  .heading h2 {
    margin-right: 10px;
    font-size: 18px;
    font-weight: 600;
    color: var(--xz-ink);
  }

  .heading span {
    color: var(--xz-soft);
    overflow-wrap: anywhere;
  }

  .xz-body,
  .foot,
  .heading {
    margin-inline: 8px;
  }

  .xz-body :deep(.el-steps--simple) {
    padding: 11px 15%;
    background: var(--xz-pale);
  }

  .xz-body :deep(.el-step__title) {
    font-size: 14px;
    white-space: nowrap;
  }

  .content {
    min-height: min(260px, 32vh);
    max-height: min(640px, calc(100dvh - 235px));
    padding: 15px 10px 4px 0;
    margin-right: -10px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .schedule,
  .foot {
    flex-wrap: wrap;
    gap: 10px;
  }

  .schedule {
    margin-bottom: 16px;
  }

  .schedule :deep(.el-date-editor) {
    width: 158px;
  }

  .xz-warn {
    margin: 0 0 12px;
  }

  .foot {
    padding: 15px 0 0;
    text-align: left;
    border-top: 1px solid var(--xz-line);
  }

  .hint {
    flex: 1;
    min-width: 180px;
    font-size: 13px;
    color: var(--xz-soft);
  }

  .problem {
    color: var(--xz-orange);
  }

  .foot .xz-line {
    flex-wrap: wrap;
    margin-left: auto;
  }
</style>
