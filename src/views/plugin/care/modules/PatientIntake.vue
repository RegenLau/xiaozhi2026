<template>
  <ElDialog
    class="xz-drawer intake-dialog"
    :model-value="true"
    append-to-body
    align-center
    width="min(1020px,96vw)"
    :title="context.patientId ? '追加处方' : '新增患者'"
    :close-on-click-modal="false"
    :before-close="cancel"
  >
    <template #header="{ titleId, titleClass }">
      <div class="xz-line intake-title">
        <h2 :id="titleId" :class="titleClass">{{ context.patientId ? '追加处方' : '新增患者' }}</h2>
        <span v-if="selected" class="xz-tag blue"
          >已选{{ deviceName(selected) }} · {{ selected.code }} ·
          {{ selected.online ? '在线' : '离线' }}</span
        >
        <span v-if="existing" class="xz-tag blue">{{ existing.name }} · {{ existing.code }}</span>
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
          :target="context.patientId"
          :preview="receipt"
          v-model:details="details"
          v-model:reading="reading"
          @read="accept"
          @clear="clearReceipt"
        />
        <template v-else-if="step === 1">
          <div class="xz-split mb-3">
            <b>{{
              existing ? '核对已有档案' : receipt ? '核对处方中的患者信息' : '录入患者信息'
            }}</b>
            <span v-if="receipt" class="xz-tag blue">处方含 {{ receipt.meds.length }} 种药品</span>
            <ElButton v-else-if="!existing" link type="primary" @click="fillScan"
              >患者扫码</ElButton
            >
          </div>
          <div v-if="existing" class="xz-callout">
            <div class="xz-split">
              <b
                >{{ existing.name }} · {{ existing.gender }} · {{ existing.age }} 岁 ·
                {{ maskPhone(existing.phone) }}</b
              >
              <ElButton v-if="!context.patientId" link type="primary" @click="undoReuse"
                >取消关联</ElButton
              >
            </div>
            <p>沿用原档案资料和知情同意状态，本次仅追加处方、设备或用药计划。</p>
          </div>
          <ElForm label-position="top" class="xz-formgrid patient-form">
            <template v-if="!existing">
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
              <ElFormItem label="出生日期 / 年龄" required>
                <div class="xz-line birth">
                  <ElDatePicker
                    v-model="form.birthday"
                    value-format="YYYY-MM-DD"
                    type="date"
                    placeholder="出生日期（选填）"
                    @change="birthdayChanged"
                  />
                  <ElInputNumber
                    v-model="form.age"
                    :disabled="!!form.birthday"
                    :min="0"
                    :max="120"
                    :precision="0"
                    placeholder="年龄"
                    controls-position="right"
                  />岁
                </div>
              </ElFormItem>
            </template>
            <ElFormItem label="处方编号" :required="!!receipt || !!context.patientId"
              ><ElInput v-model.trim="form.rx" maxlength="35" placeholder="选填"
            /></ElFormItem>
            <ElFormItem v-if="!existing || receipt" :label="existing ? '本次处方诊断' : '诊断信息'"
              ><ElInput v-model="form.diagnosis" maxlength="200" placeholder="选填"
            /></ElFormItem>
          </ElForm>
          <div v-if="similar.length && !existing" class="xz-callout">
            <b>发现可能已有的档案</b><p>请核对姓名和手机号，共用手机号不会自动合并。</p>
            <div class="xz-split mt-2" v-for="p in similar" :key="p.id">
              <span
                >{{ p.name }} · {{ p.code }} · {{ p.gender }} · {{ p.age }} 岁 ·
                {{ maskPhone(p.phone) }}</span
              >
              <span v-if="p.archived" class="xz-warn">已归档</span>
              <ElButton v-else-if="matches(p)" type="primary" plain @click="reuse(p)"
                >使用已有档案</ElButton
              >
              <span v-else class="xz-muted">身份信息不一致</span>
            </div>
          </div>
          <p class="xz-warn" v-if="rxConflict">处方编号已登记，请核对后更换。</p>
          <template v-if="!existing">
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
              <ElCollapseItem name="more" title="证件、病史与过敏信息">
                <ElForm label-position="top" class="xz-formgrid mt-2">
                  <ElFormItem label="身份证号"
                    ><ElInput
                      v-model.trim="form.document"
                      maxlength="22"
                      placeholder="选填，请勿录入真实证件"
                  /></ElFormItem>
                  <ElFormItem label="关注状态"
                    ><ElCheckbox v-model="form.focus">设为重点关注</ElCheckbox></ElFormItem
                  >
                  <ElFormItem label="慢病史"
                    ><ElInput v-model="form.history" maxlength="200"
                  /></ElFormItem>
                  <ElFormItem label="既往病史"
                    ><ElInput v-model="form.past" maxlength="200"
                  /></ElFormItem>
                  <ElFormItem label="过敏史及反应"
                    ><ElInput v-model="form.allergy" maxlength="200"
                  /></ElFormItem>
                </ElForm>
              </ElCollapseItem>
              <ElCollapseItem
                name="family"
                :title="
                  '家属与联系人' + (form.family.length ? ' · ' + form.family.length + ' 人' : '')
                "
              >
                <div v-for="(f, i) in form.family" :key="i" class="xz-line family mb-2">
                  <ElInput v-model.trim="f.name" maxlength="24" placeholder="联系人姓名" /><ElInput
                    v-model.trim="f.relation"
                    maxlength="12"
                    placeholder="与患者关系"
                  />
                  <ElInput v-model.trim="f.phone" maxlength="11" placeholder="联系人手机号" />
                  <ElRadio :model-value="f.primary" :value="true" @change="chooseMain(i)"
                    >主要联系人</ElRadio
                  >
                  <ElButton link type="danger" @click="removeFamily(i)">移除</ElButton>
                </div>
                <ElButton plain type="primary" @click="addFamily">新增联系人</ElButton>
              </ElCollapseItem>
              <ElCollapseItem title="生活作息" name="routine"
                ><RoutineFields v-model="form.routine"
              /></ElCollapseItem>
            </ElCollapse>
          </template>
        </template>
        <template v-else-if="step === 2">
          <div class="xz-split">
            <b>{{ identity.name }} · {{ maskPhone(identity.phone) }}</b>
            <span v-if="selected" class="xz-muted">已带入所选设备，保存后完成绑定</span>
          </div>
          <EquipmentSelect
            v-if="can(805)"
            v-model="binding"
            :patient-id="existingId"
            :locked-ids="locked"
          />
          <p v-else class="xz-hint">当前角色无设备分配权限，沿用档案的设备状态。</p>
          <ElCheckbox
            v-if="can(805) && speaker && !speaker.mini"
            :model-value="scanId === speaker.id"
            @change="scanId = $event ? speaker?.id : undefined"
            >已核对患者信息，扫码绑定音箱小程序</ElCheckbox
          >
          <div class="xz-label">知情同意</div>
          <div v-if="existing" class="xz-hint"
            >{{ existing.consentStatus }} · 如需修改，请到患者档案办理。</div
          >
          <div v-else class="xz-line">
            <ElRadioGroup v-model="form.consentStatus" :disabled="!can(816)">
              <ElRadio value="待确认">待确认</ElRadio>
              <ElRadio value="已确认" :disabled="!policy?.enabled">已确认</ElRadio>
            </ElRadioGroup>
            <small v-if="policy"
              >协议 V{{ policy.version }}{{ policy.enabled ? '' : ' · 已停用' }}</small
            >
          </div>
          <div class="xz-callout mt-4"
            ><b>{{ delivery }}</b
            ><p>可仅保存档案和已录入的处方、设备，稍后再创建用药计划。</p></div
          >
        </template>
        <template v-else>
          <div class="xz-split mb-3"
            ><b>{{ identity.name }} · {{ form.rx || '无处方编号' }}</b
            ><span class="xz-muted">{{ delivery }}</span></div
          >
          <IntakePlan
            :recognized-names="receipt?.meds.map((m) => m.name) || []"
            v-model:meds="meds"
            v-model:plan="plan"
            :routine="identity.routine"
            :prior-end="priorEnd"
          />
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
            >{{ meds.length }} 种药品 · 预计 {{ count }} 次服药任务</small
          >
        </div>
        <div>
          <ElButton
            v-if="step >= 2"
            :type="can(803) ? 'default' : 'primary'"
            :loading="busy"
            @click="submit(false)"
            >{{ existing ? '保存至原档案' : '仅保存档案' }}</ElButton
          >
          <ElButton
            v-if="step < 2 || (step === 2 && can(803))"
            :type="step === 0 && !receipt ? 'default' : 'primary'"
            :disabled="reading || busy"
            @click="next"
            >{{ nextLabel }}</ElButton
          >
          <ElButton v-if="step === 3" type="primary" :loading="busy" @click="submit(true)">{{
            existing ? '保存并创建计划' : '完成建档并创建计划'
          }}</ElButton>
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
  import {
    useCare,
    deviceName,
    maskPhone,
    confirmAction,
    dayShift,
    plannedCount,
    slotTime
  } from '../model'
  import { entry, normalize, type Entry } from '../planning'
  import EquipmentSelect from './EquipmentSelect.vue'
  import RoutineFields from './RoutineFields.vue'
  import IntakePrescription from './IntakePrescription.vue'
  import IntakePlan from './IntakePlan.vue'

  const { state, ui, can, busy, save, person, linked, device, schedules, showPatient } = useCare()
  const context = { ...ui.intake! }
  const selected = device(context.deviceId)
  const steps = ['处方识别', '患者信息', '设备绑定', '用药方案']
  const step = ref(can(803) ? 0 : 1),
    content = ref<HTMLElement>(),
    expanded = ref<string[]>([])
  const nextLabel = computed(
    () =>
      [
        receipt.value ? '下一步，核对患者信息' : '跳过，手动录入',
        '下一步，设备绑定',
        '下一步，用药方案'
      ][step.value]
  )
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
    rx: '',
    diagnosis: '',
    birthday: '',
    document: '',
    pharmacist: staff,
    firstPharmacist: staff,
    focus: false,
    history: '',
    past: '',
    allergy: '',
    consentStatus: '待确认',
    family: [] as Family[],
    routine: [...state.value.routine]
  })
  const form = reactive(newPatient())
  const existingId = ref(context.patientId)
  const existing = computed(() => (existingId.value ? person(existingId.value) : undefined))
  const identity = computed(() => existing.value || form)
  const receipt = ref<IntakeRecognition & { image?: string; source: string }>()
  const details = ref<RxDetails>({
    facility: '',
    department: '',
    issued: today,
    prescriber: '',
    diagnosis: ''
  })
  const reading = ref(false),
    scanId = ref<number>(),
    scanned = ref(false)
  const meds = ref<Entry[]>([])
  const priorEnd = computed(() =>
    existing.value ? schedules(existing.value.id).at(-1)?.end : undefined
  )
  const dates = () => {
    const start = priorEnd.value ? dayShift(priorEnd.value, 1) : today
    return { start, end: dayShift(start, 29) }
  }
  const plan = ref({ title: '日常用药计划', ...dates() })
  const count = computed(() =>
    plannedCount({
      id: 0,
      patientId: existingId.value,
      ...plan.value,
      meds: meds.value.map(normalize),
      cutoff: plan.value.start === today ? state.value.clock : ''
    })
  )
  watch(
    () => identity.value.routine,
    (routine) => {
      for (const m of meds.value)
        for (const s of m.slots) if (s.anchor >= 0) s.time = slotTime(routine, s)
    },
    { deep: true }
  )
  const locked = computed(() => [
    ...(existing.value ? linked(existingId.value).map((d) => d.id) : []),
    ...(selected ? [selected.id] : [])
  ])
  const initialBinding = () => ({
    devices: [...locked.value],
    primary: existing.value?.primary || selected?.id || 0
  })
  const binding = ref(initialBinding())
  const speaker = computed(() => binding.value.devices.map(device).find((d) => d?.kind === '音箱'))
  watch(
    () => speaker.value?.id,
    () => {
      scanId.value = undefined
    }
  )
  const policy = computed(() =>
    state.value.agreements.find(
      (a) =>
        a.ends.includes('患者端') &&
        (binding.value.devices.length
          ? binding.value.devices.some((id) => a.devices.includes(deviceName(device(id))))
          : a.devices.length === 2)
    )
  )
  watch(
    () => policy.value?.version,
    () => {
      form.consentStatus = '待确认'
    }
  )
  const delivery = computed(() => {
    const d = device(binding.value.primary)
    if (!d) return '未绑定主设备，计划暂不下发'
    if (
      identity.value.consentStatus !== '已确认' ||
      !policy.value?.enabled ||
      !policy.value.devices.includes(deviceName(d)) ||
      (existing.value && existing.value.policy !== policy.value.version)
    )
      return '授权受限，确认知情同意后再下发'
    return '主提醒 · ' + d.code + (d.online ? '，创建计划后下发' : '，离线待同步')
  })
  const rxConflict = computed(() => state.value.prescriptions.find((r) => r.number === form.rx))
  const similar = computed(() =>
    state.value.patients.filter(
      (p) =>
        p.id === rxConflict.value?.patientId ||
        (form.phone && p.phone === form.phone) ||
        (form.document && p.document === form.document)
    )
  )
  const matches = (p: Person) =>
    p.name === form.name &&
    p.phone === form.phone &&
    (!form.document || !p.document || form.document === p.document)
  function reuse(p: Person) {
    if (!matches(p) || p.archived) return
    if (selected && linked(p.id).some((d) => d.kind === selected.kind))
      return ElMessage.warning('该患者已绑定同类设备，请从档案更换设备')
    existingId.value = p.id
    binding.value = initialBinding()
    Object.assign(plan.value, dates())
  }
  function undoReuse() {
    existingId.value = context.patientId
    binding.value = initialBinding()
    Object.assign(plan.value, dates())
  }
  async function accept(r: NonNullable<typeof receipt.value>) {
    if (
      (receipt.value || meds.value.length || form.name) &&
      !(await confirmAction(
        '新处方将替换本次录入的患者信息、设备选择和用药方案。入口选定的设备会保留。',
        '替换识别结果',
        '替换'
      ))
    )
      return
    resetInput()
    receipt.value = r
    details.value = { ...r.details }
    Object.assign(form, r.patient, {
      diagnosis: context.patientId ? r.details.diagnosis : displayLabel(r.details.diagnosis),
      birthday: ''
    })
    meds.value = r.meds.map(entry)
  }
  async function clearReceipt() {
    if (
      !(await confirmAction(
        '清空本次患者信息、处方和用药方案，返回手动录入。入口选定的设备会保留。',
        '移除处方',
        '移除'
      ))
    )
      return
    resetInput()
  }
  function resetInput() {
    undoReuse()
    receipt.value = undefined
    Object.assign(form, newPatient())
    scanId.value = undefined
    scanned.value = false
    plan.value.title = '日常用药计划'
    meds.value = []
  }
  async function fillScan() {
    if (
      (form.name || form.phone || form.family.length || form.document || meds.value.length) &&
      !(await confirmAction(
        '使用扫码示例将清空本次录入的患者资料和方案。入口选定的设备会保留。',
        '扫码录入',
        '使用示例'
      ))
    )
      return
    resetInput()
    Object.assign(form, state.value.examples.patient, { birthday: '' })
    scanned.value = true
  }
  function birthdayChanged() {
    const b = form.birthday
    if (b)
      form.age =
        Number(today.slice(0, 4)) - Number(b.slice(0, 4)) - Number(today.slice(5) < b.slice(5))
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
    if (!existing.value) {
      if (
        !form.name ||
        !form.gender ||
        typeof form.age !== 'number' ||
        form.age < 0 ||
        form.age > 120 ||
        !/^1\d{10}$/.test(form.phone)
      )
        return '请填写姓名、性别、年龄和 11 位手机号'
      if (similar.value.some((p) => matches(p) || (form.document && p.document === form.document)))
        return '已有相同身份的患者，请先核对并使用已有档案'
      if (
        form.family.some((f) => !f.name || !f.relation || !/^1\d{10}$/.test(f.phone)) ||
        new Set(form.family.map((f) => f.phone)).size !== form.family.length
      ) {
        expanded.value = ['family']
        return '请核对联系人姓名、关系和手机号，手机号不能重复'
      }
      if (form.routine.some((t, i) => !t || (i > 0 && t <= form.routine[i - 1]))) {
        expanded.value = ['routine']
        return '请按时间顺序设置早餐、午餐、晚餐和睡眠时间'
      }
    }
    if ((receipt.value || context.patientId) && !form.rx) return '请填写处方编号'
    if (rxConflict.value) return '该处方已登记，请核对处方编号'
  }
  function next() {
    if (step.value === 1) {
      const warning = invalidPerson()
      if (warning) return ElMessage.warning(warning)
    }
    goStep(step.value + 1)
  }
  function invalidPlan() {
    if (!plan.value.title || plan.value.start < today || plan.value.end < plan.value.start)
      return '请核对计划名称、生效日期和结束日期'
    if (
      schedules(existingId.value).some(
        (v) => v.end >= plan.value.start && v.start <= plan.value.end
      )
    )
      return '已有同期计划，请调整计划日期'
    if (!meds.value.length) return '请添加药品或仅保存档案'
    for (const m of meds.value) {
      if (!m.amount || !m.unit.trim() || m.slots.some((s) => !s.time || !s.guide))
        return '请补全 ' + m.name + ' 的用量、用法与提醒时间'
      if (m.confirmed === false) {
        content.value
          ?.querySelectorAll('.xz-medicine')
          [meds.value.indexOf(m)]?.scrollIntoView({ block: 'nearest' })
        return '请核对「' + m.name + '」的识别结果'
      }
    }
  }
  async function submit(withPlan: boolean) {
    if (busy.value) return
    if (withPlan) {
      const warning = invalidPlan()
      if (warning) return ElMessage.warning(warning)
    } else if (
      step.value === 3 &&
      meds.value.length &&
      !(await confirmAction(
        '已录入的处方和设备会保存，本次用药计划及其调整不会保存。',
        '暂不创建计划',
        '确认保存档案'
      ))
    )
      return
    const p = identity.value
    const main = p.family.find((f) => f.primary)
    const result = await save(
      'patients/intake/save',
      {
        ...(existing.value
          ? {
              id: existingId.value,
              name: p.name,
              gender: p.gender,
              phone: p.phone,
              document: p.document,
              focus: p.focus,
              allergy: p.allergy,
              history: p.history,
              consentStatus: p.consentStatus
            }
          : { ...form, birthday: form.birthday || '' }),
        age: p.age!,
        rx: form.rx,
        contact: main ? main.name + '（' + main.relation + '）' : '',
        consent: p.consentStatus === '已确认',
        ...(can(805) ? binding.value : { devices: [], primary: 0 }),
        deviceId: context.deviceId,
        scanId: scanId.value,
        checked: !!existing.value || !!scanId.value,
        source: receipt.value?.source || (scanned.value ? '扫码建档' : '手动建档'),
        evidence: receipt.value
          ? {
              image: receipt.value.image,
              source: receipt.value.source,
              details: { ...details.value, diagnosis: form.diagnosis },
              original: receipt.value.meds
            }
          : undefined,
        plan: withPlan ? { ...plan.value, meds: meds.value.map(normalize) } : undefined
      },
      withPlan ? '档案已保存，用药计划已创建' : existing.value ? '已保存至原档案' : '患者档案已创建'
    )
    if (result?.savedId) {
      ui.intake = null
      if (!context.patientId) showPatient(result.savedId)
    }
  }
  async function cancel() {
    if (busy.value || reading.value) return
    if (
      (receipt.value || form.name || step.value > 1) &&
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
