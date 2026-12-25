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
        <template v-for="(s, i) in steps" :key="s.key">
          <i v-if="i" :class="{ past: step >= i }"></i>
          <button
            :class="{ past: step > i, current: step === i }"
            :aria-current="step === i ? 'step' : undefined"
            :disabled="i >= step || busy || reading"
            @click="goStep(i)"
          >
            <span
              ><ElIcon v-if="step > i"><Check /></ElIcon
              ><template v-else>{{ i + 1 }}</template></span
            >{{ s.label }}
          </button>
        </template>
      </nav>
      <div
        ref="content"
        class="intake-content"
        :class="{ 'device-step': current === 'device' }"
        v-loading="reading"
      >
        <IntakePrescription
          v-if="current === 'prescription'"
          v-model:meds="meds"
          :routine="form.routine"
          :preview="receipt"
          v-model:number="rx"
          v-model:details="details"
          v-model:reading="reading"
          @read="accept"
          @clear="clearReceipt"
        />
        <template v-else-if="current === 'patient'">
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
              <div class="age-field">
                <ElInputNumber
                  v-model="form.age"
                  :min="0"
                  :max="120"
                  :precision="0"
                  placeholder="年龄"
                  controls-position="right"
                />
                <span>岁</span>
              </div>
            </ElFormItem>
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
          <section class="intake-section">
            <div class="xz-split section-head">
              <div class="section-title">
                <h3>病史与过敏</h3>
                <span class="section-hint">选填，可点选常见标签快速录入</span>
              </div>
              <ElCheckbox v-model="form.focus">设为重点关注</ElCheckbox>
            </div>
            <HistoryFields v-model:history="form.history" v-model:allergy="form.allergy" columns />
          </section>

          <section ref="familySection" class="intake-section">
            <div class="xz-split section-head">
              <div class="section-title">
                <h3>家属联系人</h3>
                <span v-if="form.family.length" class="xz-count">{{ form.family.length }}</span>
                <span v-else class="section-hint">选填，用于异常提醒与家属联络</span>
              </div>
              <ElButton plain type="primary" :icon="Plus" @click="addFamily">新增联系人</ElButton>
            </div>
            <div v-if="form.family.length" class="family-list">
              <div v-for="(f, i) in form.family" :key="i" class="family-row">
                <ElInput v-model.trim="f.name" maxlength="24" placeholder="联系人姓名" />
                <ElSelect
                  v-model="f.relation"
                  filterable
                  allow-create
                  default-first-option
                  placeholder="与患者关系"
                >
                  <ElOption
                    v-for="r in ['儿子', '女儿', '配偶', '父母', '其他']"
                    :key="r"
                    :value="r"
                  />
                </ElSelect>
                <ElInput v-model.trim="f.phone" maxlength="11" placeholder="联系人手机号" />
                <div class="xz-line family-ops">
                  <span v-if="f.primary" class="xz-tag blue">主要联系人</span>
                  <ElButton v-else link type="primary" @click="chooseMain(i)">设为主要</ElButton>
                  <ElButton link type="danger" @click="removeFamily(i)">移除</ElButton>
                </div>
              </div>
            </div>
            <p v-else class="family-empty">暂未添加家属联系人，可点击右上角「新增联系人」补充</p>
          </section>

          <section ref="routineSection" class="intake-section">
            <div class="xz-split section-head">
              <div class="section-title">
                <h3>生活作息</h3>
                <span class="section-hint">用于自动推算下一步餐前 / 餐后用药提醒时间</span>
              </div>
            </div>
            <div class="routine-band">
              <RoutineFields v-model="form.routine" />
            </div>
          </section>
        </template>
        <template v-else-if="current === 'plan'">
          <b>{{ form.name }}</b>
          <IntakePlan
            v-model:meds="meds"
            v-model:plan="plan"
            :routine="form.routine"
            empty-text="可添加药品，也可直接进入下一步，建档后再设置方案"
          />
        </template>
        <template v-else>
          <dl class="xz-callout intake-review">
            <dt>患者信息</dt>
            <dd
              >{{ form.name }} · {{ form.gender }} · {{ form.age }} 岁 ·
              {{ maskPhone(form.phone) }}</dd
            >
            <dt>用药方案</dt>
            <dd>{{ withPlan ? planSummary : '暂不设置，建档后可补充' }}</dd>
          </dl>
          <template v-if="can(805)">
            <EquipmentSelect v-model="binding" :patient-id="0" :locked-ids="locked" />
            <p v-if="binding.primary" class="xz-hint"
              >保存后为{{ form.name }}分配音箱{{
                withPlan && device(binding.primary)?.online ? '并下发方案' : ''
              }}。患者领取后可自行扫描设备二维码绑定小程序。</p
            >
          </template>
          <p v-else class="xz-hint">当前角色无设备分配权限，可先建档。</p>
        </template>
      </div>
    </div>
    <template #footer>
      <div class="xz-split intake-foot">
        <div class="xz-line">
          <ElButton :disabled="busy || reading" @click="cancel">取消</ElButton>
          <ElButton v-if="step > 0" :disabled="busy || reading" @click="goStep(step - 1)"
            >上一步</ElButton
          >
          <small v-if="current === 'plan' && meds.length" class="plan-summary">{{
            planSummary
          }}</small>
        </div>
        <div class="xz-line">
          <ElButton v-if="current === 'plan' && meds.length" :disabled="busy" @click="next(false)"
            >暂不设置方案</ElButton
          >
          <ElButton
            v-if="current !== 'device'"
            :type="current === 'prescription' && !hasPrescription ? 'default' : 'primary'"
            :disabled="reading || busy"
            @click="next()"
            >{{ nextLabel }}</ElButton
          >
          <template v-else>
            <ElButton v-if="withPlan" :disabled="busy" @click="submit(false)">仅保存档案</ElButton>
            <ElButton type="primary" :loading="busy" @click="submit(withPlan)">
              {{ submitLabel }}
            </ElButton>
          </template>
        </div>
      </div>
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { Check, Plus } from '@element-plus/icons-vue'
  import { ElMessage } from 'element-plus'
  import type { Family, IntakeRecognition, Person, RxDetails } from '../api'
  import { useCare, deviceName, maskPhone, confirmAction, drugKey, slotTime } from '../model'
  import { prescriptionEntries, normalize, type Entry } from '../planning'
  import HistoryFields from './HistoryFields.vue'
  import EquipmentSelect from './EquipmentSelect.vue'
  import RoutineFields from './RoutineFields.vue'
  import IntakePrescription from './IntakePrescription.vue'
  import IntakePlan from './IntakePlan.vue'

  const { state, ui, can, busy, save, device, showPatient } = useCare()
  const context = { ...ui.intake! }
  const selected = device(context.deviceId)
  const steps = [
    { key: 'prescription', label: '处方识别' },
    { key: 'patient', label: '患者信息' },
    { key: 'plan', label: '用药方案' },
    { key: 'device', label: '设备分配' }
  ].filter((s) => can(803) || (s.key !== 'prescription' && s.key !== 'plan'))
  const step = ref(0),
    content = ref<HTMLElement>(),
    familySection = ref<HTMLElement>(),
    routineSection = ref<HTMLElement>()
  const current = computed(() => steps[step.value].key)
  const nextLabel = computed(() => {
    if (current.value === 'prescription')
      return hasPrescription.value ? '下一步，确认患者信息' : '跳过，手动录入'
    return '下一步，' + steps[step.value + 1]?.label
  })
  function goStep(index: number) {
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
    pharmacist: staff,
    firstPharmacist: staff,
    focus: false,
    history: '',
    allergy: '',
    family: [] as Family[],
    routine: [...state.value.routine]
  })
  const form = reactive(newPatient())
  const rx = ref('')
  const receipt = ref<IntakeRecognition & { image?: string; source: string }>()
  const details = ref<RxDetails>({
    facility: '',
    department: '',
    issued: today,
    prescriber: '',
    diagnosis: ''
  })
  const reading = ref(false)
  const meds = ref<Entry[]>([])
  const hasPrescription = computed(() => !!(rx.value || receipt.value || meds.value.length))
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
  const withPlan = ref(false)
  const submitLabel = computed(() => {
    if (binding.value.primary) return '完成建档并分配设备'
    return withPlan.value ? '完成建档并保存方案' : '仅保存档案'
  })
  const planSummary = computed(() => {
    const count = meds.value.reduce((sum, m) => sum + m.slots.length, 0)
    return `${meds.value.length} 种药品 · ${count} 个用药时次`
  })
  const similar = computed(() =>
    state.value.patients.filter((p) => form.phone && p.phone === form.phone)
  )
  const matches = (p: Person) => p.name === form.name && p.phone === form.phone
  async function openExisting(p: Person) {
    if (
      !matches(p) ||
      !(await confirmAction(
        (current.value === 'prescription' ? '该处方已登记在此患者名下。' : '') +
          '本次录入内容不会保存，设备不会分配。',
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
      (receipt.value || rx.value || form.name) &&
      !(await confirmAction(
        '将更新处方图片、编号和识别信息。已添加的药品、联系人和选定音箱会保留。',
        '更新处方',
        '继续'
      ))
    )
      return
    receipt.value = r
    details.value = { ...r.details }
    const { rx: number, ...patient } = r.patient
    rx.value = number
    Object.assign(form, patient)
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
    rx.value = ''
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
      familySection.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return '请确认联系人姓名、关系和手机号，手机号不能重复'
    }
    if (form.routine.some((t, i) => !t || (i > 0 && t <= form.routine[i - 1]))) {
      routineSection.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return '请按时间顺序设置早餐、午餐、晚餐和睡眠时间'
    }
  }
  function next(includePlan = true) {
    if (current.value === 'prescription') {
      if (meds.value.length > 15) return ElMessage.warning('每份方案最多添加 15 种药品')
      if (receipt.value && !rx.value) return ElMessage.warning('请在「处方单」中填写处方编号')
      const conflict = rx.value && state.value.prescriptions.find((r) => r.number === rx.value)
      if (conflict) {
        const existing = similar.value.find((p) => p.id === conflict.patientId && matches(p))
        if (existing) return openExisting(existing)
        return ElMessage.warning('该处方已登记，请在「处方单」中核对处方编号')
      }
    }
    if (current.value === 'patient') {
      const warning = invalidPerson()
      if (warning) return ElMessage.warning(warning)
    }
    if (current.value === 'plan') {
      if (includePlan && meds.value.length) {
        const warning = invalidPlan()
        if (warning) return ElMessage.warning(warning)
      }
      withPlan.value = includePlan && meds.value.length > 0
    }
    goStep(step.value + 1)
  }
  function invalidPlan() {
    if (meds.value.length > 15) return '每份方案最多添加 15 种药品'
    const scheduled = new Set<string>()
    for (const m of meds.value) {
      if (!m.amount || !m.unit.trim() || m.slots.some((s) => !s.time || !s.guide))
        return '请补全 ' + m.name + ' 的用量、用法与提醒时间'
      if (!m.startDate || m.startDate < today) return '请检查药品的开始日期'
      for (const slot of m.slots) {
        const key = m.name + '@' + slot.time
        if (scheduled.has(key)) return m.name + '的提醒时间不能重复'
        scheduled.add(key)
      }
    }
  }
  async function submit(savePlan: boolean) {
    if (busy.value) return
    if (
      !savePlan &&
      meds.value.length &&
      !(await confirmAction(
        (binding.value.primary ? '所选音箱将分配给该患者。' : '') +
          (rx.value ? '已录入的处方会保存。' : '') +
          '本次用药方案不会保存。',
        '暂不创建用药方案',
        binding.value.primary ? '确认保存并分配' : '确认保存档案'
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
        rx: rx.value,
        contact: main ? main.name + '（' + main.relation + '）' : '',
        ...(can(805) ? binding.value : { devices: [], primary: 0 }),
        deviceId: context.deviceId,
        source: receipt.value?.source || '手动建档',
        evidence: receipt.value
          ? {
              image: receipt.value.image,
              recognized: { patient: receipt.value.patient, details: receipt.value.details },
              source: receipt.value.source,
              details: details.value,
              original: receipt.value.meds,
              items: meds.value.map(normalize)
            }
          : undefined,
        plan: savePlan ? { ...plan.value, meds: meds.value.map(normalize) } : undefined
      },
      savePlan ? '已保存患者档案和提醒方案' : '患者档案已创建'
    )
    if (result?.savedId) {
      ui.intake = null
      showPatient(result.savedId)
    }
  }
  async function cancel() {
    if (busy.value || reading.value) return
    if (
      (hasPrescription.value ||
        form.name ||
        current.value === 'plan' ||
        current.value === 'device') &&
      !(await confirmAction('本次录入内容尚未保存，设备不会分配。', '退出录入', '放弃录入'))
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
    gap: 18px;
    align-items: center;
    padding: 10px 18px 22px;
    margin: 0 12px;
    border-bottom: 1px solid var(--xz-line);
  }

  .progress-row button {
    display: flex;
    gap: 9px;
    align-items: center;
    font-size: 15px;
    color: var(--xz-soft);
    white-space: nowrap;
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
    background: var(--xz-pale);
    border: 1px solid var(--xz-line);
    border-radius: 50%;
  }

  .progress-row i {
    flex: 1;
    height: 1px;
    background: var(--xz-line);
  }

  .progress-row i.past {
    background: var(--xz-blue);
  }

  .progress-row button.current {
    font-weight: 600;
    color: var(--xz-blue);
  }

  .progress-row button.current span {
    color: white;
    background: var(--xz-blue);
    border-color: var(--xz-blue);
  }

  .progress-row button.past {
    color: var(--xz-text);
  }

  .progress-row button.past span {
    color: var(--xz-blue);
    background: var(--xz-bg);
    border-color: var(--xz-blue);
  }

  .intake-content {
    min-height: min(390px, 50vh);
    max-height: min(650px, calc(100dvh - 226px));
    padding: 22px 14px 8px;
    overflow: auto;
    scrollbar-gutter: stable;
  }

  .intake-content.device-step {
    min-height: 0;
    padding-bottom: 24px;
  }

  .intake-review {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 12px 20px;
    overflow-wrap: anywhere;
  }

  .intake-review dt {
    color: var(--xz-soft);
  }

  .intake-review dd {
    font-weight: 500;
    color: var(--xz-ink);
  }

  .intake-foot {
    padding-top: 15px;
    border-top: 1px solid var(--xz-line);
  }

  .patient-form {
    column-gap: 28px;
  }

  .age-field {
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }

  .intake-section {
    padding-top: 18px;
    margin-top: 18px;
    border-top: 1px solid var(--xz-line);
  }

  .section-head {
    flex-wrap: wrap;
    margin-bottom: 12px;
  }

  .section-title {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .section-title h3 {
    font-size: 15px;
    font-weight: 600;
    line-height: 22px;
    color: var(--xz-ink);
  }

  .section-hint {
    font-size: 12px;
    color: var(--xz-soft);
  }

  .family-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .family-row {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) minmax(110px, 0.9fr) minmax(150px, 1.15fr) auto;
    gap: 10px;
    align-items: center;
  }

  .family-ops {
    gap: 10px;
    white-space: nowrap;
  }

  .family-empty {
    padding: 12px 16px;
    font-size: 13px;
    color: var(--xz-soft);
    background: var(--xz-pale);
    border: 1px dashed var(--xz-line);
    border-radius: 8px;
  }

  .routine-band {
    padding: 12px 16px 14px;
    background: var(--xz-pale);
    border-radius: 8px;
  }

  .routine-band :deep(.xz-routine) {
    margin: 0;
  }

  @media (width <= 740px) {
    .progress-row {
      gap: 6px;
      padding: 6px 0 12px;
      margin: 0;
    }

    .progress-row button {
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .intake-content {
      padding: 12px 3px;
    }

    .patient-form {
      grid-template-columns: 1fr;
    }

    .family-row {
      grid-template-columns: 1fr 1fr;
    }

    .family-ops {
      grid-column: 1 / -1;
      justify-content: flex-end;
    }

    .routine-band :deep(.xz-routine) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .intake-foot {
      flex-wrap: wrap;
    }

    .plan-summary {
      display: none;
    }
  }
</style>
