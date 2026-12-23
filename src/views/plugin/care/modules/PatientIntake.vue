<template>
  <ElDialog
    class="xz-drawer intake-dialog"
    :model-value="true"
    append-to-body
    align-center
    width="min(1020px,96vw)"
    title="新增患者"
    :close-on-click-modal="false"
    :before-close="cancel"
  >
    <template #header="{ titleId, titleClass }">
      <div class="xz-line intake-title">
        <h2 :id="titleId" :class="titleClass">新增患者</h2>
        <span v-if="selected" class="xz-tag blue"
          >已选{{ deviceName(selected) }} · {{ selected.code }} ·
          {{ selected.online ? '在线' : '离线' }}</span
        >
      </div>
    </template>
    <div class="xz-body intake">
      <nav aria-label="建档步骤" class="progress-row">
        <template v-for="(s, i) in steps" :key="s">
          <i v-if="i" :class="{ past: step >= i }"></i>
          <button
            :class="{ past: step > i, current: step === i }"
            :aria-current="step === i ? 'step' : undefined"
            :disabled="i >= step || busy || reading || (i === 0 && !can(803))"
            @click="goStep(i)"
          >
            <span
              ><ElIcon v-if="step > i"><Check /></ElIcon
              ><template v-else>{{ i + 1 }}</template></span
            >{{ s }}
          </button>
        </template>
      </nav>
      <div ref="content" class="intake-content" v-loading="reading">
        <IntakePrescription
          v-if="step === 0"
          v-model:meds="meds"
          :routine="form.routine"
          :preview="receipt"
          v-model:details="details"
          v-model:reading="reading"
          @read="accept"
          @clear="clearReceipt"
        />
        <template v-else-if="step === 1">
          <div class="xz-split mb-3">
            <b>{{ receipt ? '确认处方中的患者信息' : '录入患者信息' }}</b>
            <span v-if="meds.length" class="xz-tag blue">已添加 {{ meds.length }} 种药品</span>
          </div>
          <ElForm label-position="top" class="xz-formgrid patient-form">
            <ElFormItem label="患者姓名" required
              ><ElInput v-model.trim="form.name" maxlength="24" placeholder="请输入患者姓名"
            /></ElFormItem>
            <ElFormItem label="手机号" required
              ><ElInput v-model.trim="form.phone" maxlength="11" placeholder="请输入 11 位手机号"
            /></ElFormItem>
            <ElFormItem label="性别" required
              ><ElRadioGroup v-model="form.gender"
                ><ElRadio value="男">男</ElRadio><ElRadio value="女">女</ElRadio></ElRadioGroup
              ></ElFormItem
            >
            <ElFormItem label="年龄" required>
              <ElInputNumber
                v-model="form.age"
                :min="0"
                :max="120"
                :precision="0"
                placeholder="年龄"
                controls-position="right"
              />
              岁
            </ElFormItem>
            <ElFormItem label="处方编号" :required="!!receipt"
              ><ElInput
                v-model.trim="form.rx"
                maxlength="35"
                :placeholder="receipt ? '请输入本次处方编号' : '选填'"
            /></ElFormItem>
            <ElFormItem label="诊断信息"
              ><ElInput v-model="form.diagnosis" maxlength="200" placeholder="选填"
            /></ElFormItem>
          </ElForm>
          <div v-if="similar.length" class="xz-callout">
            <b>发现可能已有的档案</b><p>请确认姓名和手机号，共用手机号不会自动合并。</p>
            <div class="xz-split mt-2" v-for="p in similar" :key="p.id">
              <span
                >{{ p.name }} · {{ p.code }} · {{ p.gender }} · {{ p.age }} 岁 ·
                {{ maskPhone(p.phone) }}</span
              >
              <ElButton v-if="matches(p)" type="primary" plain @click="openExisting(p)"
                >查看已有档案</ElButton
              >
              <span v-else class="xz-muted">身份信息不一致</span>
            </div>
          </div>
          <p class="xz-warn" v-if="rxConflict">处方编号已登记，请确认后更换。</p>
          <ElForm label-position="top" class="xz-formgrid patient-form">
            <ElFormItem label="管理药师"
              ><ElSelect v-model="form.pharmacist" :disabled="state.scope === '本人管理'"
                ><ElOption v-for="s in state.staff" :key="s" :value="s" /></ElSelect
            ></ElFormItem>
            <ElFormItem label="首次接诊药师"
              ><ElSelect v-model="form.firstPharmacist"
                ><ElOption v-for="s in state.staff" :key="s" :value="s" /></ElSelect
            ></ElFormItem>
          </ElForm>
          <ElCollapse v-model="expanded">
            <ElCollapseItem name="more" title="病史与过敏">
              <HistoryFields v-model:history="form.history" v-model:allergy="form.allergy" />
              <ElCheckbox v-model="form.focus">设为重点关注</ElCheckbox>
            </ElCollapseItem>
            <ElCollapseItem
              name="family"
              :title="'联系人' + (form.family.length ? ' · ' + form.family.length + ' 人' : '')"
            >
              <div v-for="(f, i) in form.family" :key="i" class="xz-line family mb-2">
                <ElInput v-model.trim="f.name" maxlength="24" placeholder="联系人姓名" /><ElInput
                  v-model.trim="f.relation"
                  maxlength="12"
                  placeholder="与患者关系"
                />
                <ElInput v-model.trim="f.phone" maxlength="11" placeholder="联系人手机号" />
                <ElButton link type="danger" @click="removeFamily(i)">移除</ElButton>
              </div>
              <ElButton plain type="primary" @click="addFamily">新增联系人</ElButton>
            </ElCollapseItem>
            <ElCollapseItem title="生活作息" name="routine"
              ><RoutineFields v-model="form.routine"
            /></ElCollapseItem>
          </ElCollapse>
        </template>
        <template v-else-if="step === 2">
          <div class="xz-split">
            <b>{{ form.name }} · {{ maskPhone(form.phone) }}</b>
            <span v-if="selected" class="xz-muted">已带入所选设备，保存后完成绑定</span>
          </div>
          <EquipmentSelect v-if="can(805)" v-model="binding" :patient-id="0" :locked-ids="locked" />
          <p v-else class="xz-hint">当前角色无设备分配权限，可先建档。</p>
          <div v-if="can(805) && speaker" class="mini-panel">
            <div class="xz-split">
              <b>患者小程序</b>
              <span v-if="speaker.mini && speaker.patientId" class="xz-dot green">已绑定</span>
              <div v-else-if="ticket" class="xz-line">
                <span class="xz-dot green">已扫码，保存后绑定</span>
                <ElButton link @click="skip">取消关联</ElButton>
              </div>
              <ElButton v-else-if="!scanning" type="primary" plain @click="scanning = true"
                >出示绑定码</ElButton
              >
              <ElButton v-else link @click="skip">跳过患者扫码</ElButton>
            </div>
            <MiniBinding
              v-if="scanning"
              :key="speaker.id"
              :device-id="speaker.id"
              :patient-id="0"
              @scanned="scanned"
            />
            <p v-else-if="!ticket && !speaker.patientId" class="xz-hint">
              可跳过扫码，稍后从患者详情补绑。
            </p>
          </div>
          <p class="xz-hint mt-4">仅保存档案时保留处方和设备，暂不创建提醒。</p>
        </template>
        <template v-else>
          <div class="xz-split mb-3"
            ><b>{{ form.name }} · {{ form.rx || '无处方编号' }}</b
            ><span class="xz-muted">{{ delivery }}</span></div
          >
          <IntakePlan v-model:meds="meds" v-model:plan="plan" :routine="form.routine" />
        </template>
      </div>
    </div>
    <template #footer>
      <div class="xz-split intake-foot">
        <div class="xz-line">
          <ElButton :disabled="busy || reading" @click="cancel">取消</ElButton>
          <ElButton
            v-if="step > (can(803) ? 0 : 1)"
            :disabled="busy || reading"
            @click="goStep(step - 1)"
            >上一步</ElButton
          >
          <small v-if="step === 3 && meds.length" class="plan-summary"
            >{{ meds.length }} 种药品 ·
            {{ meds.reduce((sum, m) => sum + m.slots.length, 0) }} 个用药时次</small
          >
        </div>
        <div>
          <ElButton
            v-if="step >= 2"
            :type="can(803) ? 'default' : 'primary'"
            :loading="busy"
            @click="submit(false)"
            >仅保存档案</ElButton
          >
          <ElButton
            v-if="step < 2 || (step === 2 && can(803))"
            :type="step === 0 && !receipt && !meds.length ? 'default' : 'primary'"
            :disabled="reading || busy"
            @click="next"
            >{{ nextLabel }}</ElButton
          >
          <ElButton v-if="step === 3" type="primary" :loading="busy" @click="submit(true)"
            >完成建档并保存方案</ElButton
          >
        </div>
      </div>
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { Check } from '@element-plus/icons-vue'
  import { ElMessage } from 'element-plus'
  import type { Family, IntakeRecognition, Person, RxDetails } from '../api'
  import { useCare, deviceName, maskPhone, confirmAction, drugKey, slotTime } from '../model'
  import { prescriptionEntries, normalize, type Entry } from '../planning'
  import MiniBinding from './MiniBinding.vue'
  import HistoryFields from './HistoryFields.vue'
  import EquipmentSelect from './EquipmentSelect.vue'
  import RoutineFields from './RoutineFields.vue'
  import IntakePrescription from './IntakePrescription.vue'
  import IntakePlan from './IntakePlan.vue'

  const { state, ui, can, busy, save, device, showPatient } = useCare()
  const context = { ...ui.intake! }
  const selected = device(context.deviceId)
  const steps = ['处方识别', '患者信息', '设备绑定', '用药方案']
  const step = ref(can(803) ? 0 : 1),
    content = ref<HTMLElement>(),
    expanded = ref<string[]>([])
  const nextLabel = computed(
    () =>
      [
        receipt.value || meds.value.length ? '下一步，确认患者信息' : '跳过，手动录入',
        '下一步，设备绑定',
        '下一步，用药方案'
      ][step.value]
  )
  function goStep(index: number) {
    if (index !== 2) scanning.value = false
    step.value = index
    nextTick(() => content.value?.scrollTo({ top: 0 }))
  }
  const today = state.value.today
  const staff = state.value.staff.includes(state.value.actor)
    ? state.value.actor
    : state.value.staff[0]
  const newPatient = () => ({
    name: '',
    phone: '',
    gender: '',
    age: undefined as number | undefined,
    rx: '',
    diagnosis: '',
    pharmacist: staff,
    firstPharmacist: staff,
    focus: false,
    history: '',
    allergy: '',
    family: [] as Family[],
    routine: [...state.value.routine]
  })
  const form = reactive(newPatient())
  const receipt = ref<IntakeRecognition & { image?: string; source: string }>()
  const details = ref<RxDetails>({
    facility: '',
    department: '',
    issued: today,
    prescriber: '',
    diagnosis: ''
  })
  const reading = ref(false),
    scanning = ref(false),
    ticket = ref('')
  function skip() {
    ticket.value = ''
    scanning.value = false
  }
  function scanned(value: string) {
    ticket.value = value
    scanning.value = false
  }
  const meds = ref<Entry[]>([])
  const dates = () => ({ start: today, end: '' })
  const plan = ref({ title: '日常用药计划', ...dates() })
  watch(
    () => form.routine,
    (routine) => {
      for (const m of meds.value)
        for (const s of m.slots) if (s.anchor >= 0) s.time = slotTime(routine, s)
    },
    { deep: true }
  )
  const locked = selected ? [selected.id] : []
  const binding = ref({ devices: [...locked], primary: selected?.id || 0 })
  const speaker = computed(() => binding.value.devices.map(device).find((d) => d?.kind === '音箱'))
  watch([() => speaker.value?.id, () => form.phone, () => form.name], skip)
  const delivery = computed(() => {
    const d = device(binding.value.primary)
    if (!d) return '未绑定音箱，暂不发送提醒'
    return '小智音箱 · ' + d.code + (d.online ? '，保存方案后下发' : '，离线待同步')
  })
  const rxConflict = computed(() => state.value.prescriptions.find((r) => r.number === form.rx))
  const similar = computed(() =>
    state.value.patients.filter(
      (p) => p.id === rxConflict.value?.patientId || (form.phone && p.phone === form.phone)
    )
  )
  const matches = (p: Person) => p.name === form.name && p.phone === form.phone
  async function openExisting(p: Person) {
    if (
      !matches(p) ||
      !(await confirmAction(
        '本次录入内容不会保存，设备不会绑定。',
        '打开已有档案',
        '放弃录入并查看'
      ))
    )
      return
    ui.intake = null
    showPatient(p.id)
  }
  async function accept(r: NonNullable<typeof receipt.value>) {
    if (
      (receipt.value || form.name) &&
      !(await confirmAction(
        '将更新处方图片、编号和识别信息。已添加的药品、联系人和选定音箱会保留。',
        '更新处方',
        '继续'
      ))
    )
      return
    receipt.value = r
    details.value = { ...r.details }
    Object.assign(form, r.patient)
    form.rx = r.patient.rx
    form.diagnosis = displayLabel(r.details.diagnosis)
    for (const m of prescriptionEntries(r.meds, today)) {
      if (!meds.value.some((old) => drugKey(old) === drugKey(m))) meds.value.push(m)
    }
  }
  async function clearReceipt() {
    if (
      !(await confirmAction(
        '移除本次处方图片和编号，保留已录入的患者信息和药品。',
        '移除处方',
        '移除'
      ))
    )
      return
    receipt.value = undefined
    form.rx = ''
  }
  function chooseMain(i: number) {
    form.family.forEach((f, index) => (f.primary = index === i))
  }
  function addFamily() {
    form.family.push({
      name: '',
      phone: '',
      relation: '',
      bound: false,
      primary: !form.family.length
    })
  }
  function removeFamily(i: number) {
    if (form.family.splice(i, 1)[0].primary) chooseMain(0)
  }
  function invalidPerson() {
    if (
      !form.name ||
      !form.gender ||
      typeof form.age !== 'number' ||
      form.age < 0 ||
      form.age > 120 ||
      !/^1\d{10}$/.test(form.phone)
    )
      return '请填写姓名、性别、年龄和 11 位手机号'
    if (similar.value.some(matches)) return '该患者已有档案，请勿重复建档'
    if (
      form.family.some((f) => !f.name || !f.relation || !/^1\d{10}$/.test(f.phone)) ||
      new Set(form.family.map((f) => f.phone)).size !== form.family.length
    ) {
      expanded.value = ['family']
      return '请确认联系人姓名、关系和手机号，手机号不能重复'
    }
    if (form.routine.some((t, i) => !t || (i > 0 && t <= form.routine[i - 1]))) {
      expanded.value = ['routine']
      return '请按时间顺序设置早餐、午餐、晚餐和睡眠时间'
    }
    if (receipt.value && !form.rx) return '请填写处方编号'
    if (rxConflict.value) return '该处方已登记，请确认处方编号'
  }
  function next() {
    if (step.value === 0 && meds.value.length > 15)
      return ElMessage.warning('每份方案最多添加 15 种药品')
    if (step.value === 1) {
      const warning = invalidPerson()
      if (warning) return ElMessage.warning(warning)
    }
    goStep(step.value + 1)
  }
  function invalidPlan() {
    if (!meds.value.length) return '请添加药品或仅保存档案'
    if (meds.value.length > 15) return '每份方案最多添加 15 种药品'
    for (const m of meds.value) {
      if (!m.amount || !m.unit.trim() || m.slots.some((s) => !s.time || !s.guide))
        return '请补全 ' + m.name + ' 的用量、用法与提醒时间'
      if (!m.startDate || m.startDate < today) return '请检查药品的开始日期'
    }
  }
  async function submit(withPlan: boolean) {
    if (busy.value) return
    if (withPlan) {
      const warning = invalidPlan()
      if (warning) return ElMessage.warning(warning)
    } else if (
      ((step.value === 3 && meds.value.length) || (meds.value.length && !receipt.value)) &&
      !(await confirmAction(
        '已录入的处方和设备会保存，本次提醒方案及其调整不会保存。',
        '暂不创建提醒方案',
        '确认保存档案'
      ))
    )
      return
    const p = form
    const main = p.family.find((f) => f.primary)
    const result = await save(
      'patients/intake/save',
      {
        ...form,
        age: p.age!,
        rx: form.rx,
        contact: main ? main.name + '（' + main.relation + '）' : '',
        ...(can(805) ? binding.value : { devices: [], primary: 0 }),
        deviceId: context.deviceId,
        checked: !!ticket.value,
        ...(ticket.value ? { scanId: speaker.value?.id, ticket: ticket.value } : {}),
        source: receipt.value?.source || '手动建档',
        evidence: receipt.value
          ? {
              image: receipt.value.image,
              recognized: { patient: receipt.value.patient, details: receipt.value.details },
              source: receipt.value.source,
              details: { ...details.value, diagnosis: form.diagnosis },
              original: receipt.value.meds,
              items: meds.value.map(normalize)
            }
          : undefined,
        plan: withPlan ? { ...plan.value, meds: meds.value.map(normalize) } : undefined
      },
      withPlan ? '已保存患者档案和提醒方案' : '患者档案已创建'
    )
    if (result?.savedId) {
      ui.intake = null
      showPatient(result.savedId)
    }
  }
  async function cancel() {
    if (busy.value || reading.value) return
    if (
      (receipt.value || form.name || meds.value.length || step.value > 1) &&
      !(await confirmAction('本次录入内容尚未保存，设备不会绑定。', '退出录入', '放弃录入'))
    )
      return
    ui.intake = null
  }
</script>
<style scoped>
  :global(.el-dialog.intake-dialog > .el-dialog__body) {
    padding: 0 !important;
  }
  :global(.el-dialog.intake-dialog > .el-dialog__footer) {
    padding-top: 6px;
  }
  .patient-form :deep(.el-form-item__label) {
    margin-bottom: 6px !important;
  }
  .intake-title h2 {
    font-size: 19px;
    font-weight: 600;
    color: var(--xz-ink);
  }
  .intake-title,
  .intake-foot {
    padding: 3px 12px;
  }
  .progress-row {
    display: flex;
    align-items: center;
    gap: 18px;
    margin: 0 12px;
    padding: 10px 18px 22px;
    border-bottom: 1px solid var(--xz-line);
  }
  .progress-row button {
    display: flex;
    align-items: center;
    gap: 9px;
    white-space: nowrap;
    color: var(--xz-soft);
    font-size: 15px;
  }
  .progress-row button:disabled {
    cursor: default;
  }
  .progress-row button span {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    font-size: 14px;
    border: 1px solid var(--xz-line);
    border-radius: 50%;
    background: var(--xz-pale);
  }
  .progress-row i {
    height: 1px;
    background: var(--xz-line);
    flex: 1;
  }
  .progress-row i.past {
    background: var(--xz-blue);
  }
  .progress-row button.current {
    color: var(--xz-blue);
    font-weight: 600;
  }
  .progress-row button.current span {
    background: var(--xz-blue);
    border-color: var(--xz-blue);
    color: white;
  }
  .progress-row button.past {
    color: var(--xz-text);
  }
  .progress-row button.past span {
    color: var(--xz-blue);
    border-color: var(--xz-blue);
    background: var(--xz-bg);
  }
  .intake-content {
    max-height: min(650px, calc(100dvh - 226px));
    min-height: min(390px, 50vh);
    overflow: auto;
    padding: 22px 14px 8px;
    scrollbar-gutter: stable;
  }
  .intake-foot {
    padding-top: 15px;
    border-top: 1px solid var(--xz-line);
  }
  .patient-form {
    column-gap: 30px;
  }
  .mini-panel {
    margin-top: 20px;
    padding-top: 18px;
    border-top: 1px solid var(--xz-line);
  }
  .birth {
    width: 100%;
  }
  .birth :deep(.el-input-number) {
    max-width: 117px;
  }
  .birth :deep(.el-date-editor) {
    flex: 1;
    min-width: 0;
  }
  .family :deep(.el-input) {
    max-width: 210px;
  }
  @media (max-width: 740px) {
    .progress-row {
      gap: 6px;
      padding: 6px 0 12px;
      margin: 0;
    }
    .progress-row button {
      flex-direction: column;
      font-size: 12px;
      gap: 4px;
    }
    .intake-content {
      padding: 12px 3px;
    }
    .patient-form {
      grid-template-columns: 1fr;
    }
    .family,
    .intake-foot {
      flex-wrap: wrap;
    }
    .plan-summary {
      display: none;
    }
  }
</style>
