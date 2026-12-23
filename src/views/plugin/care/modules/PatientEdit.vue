<template>
  <ElDrawer
    class="xz-drawer"
    :model-value="true"
    :title="original ? '编辑患者档案' : '新增患者'"
    size="min(760px,96vw)"
    :close-on-click-modal="false"
    @close="ui.editing = false"
  >
    <div class="xz-body">
      <template v-if="!original">
        <div class="xz-split"
          ><ElRadioGroup v-model="mode" @change="toggleMode"
            ><ElRadioButton value="手动建档">手动建档</ElRadioButton
            ><ElRadioButton value="扫码建档">扫码建档</ElRadioButton></ElRadioGroup
          >
          <small>仅录入虚构资料</small></div
        >
        <div v-if="mode === '扫码建档'" class="xz-callout mt-4">
          <div class="xz-split"><b>① 确认设备</b><small>保存后才绑定</small></div>
          <div class="xz-line mt-2">
            <ElSelect
              filterable
              placeholder="输入设备编号或选择待分配设备"
              :model-value="scanId"
              @change="scan"
            >
              <ElOption
                v-for="d in state.devices.filter((v) => !v.patientId)"
                :key="d.id"
                :value="d.id"
                :label="d.code + ' · ' + d.alias"
              />
            </ElSelect>
            <ElButton :disabled="!scanId" @click="fillExample">② 患者扫码</ElButton>
            <ElSelect
              v-if="scanId"
              style="width: 190px"
              placeholder="选择已有患者"
              filterable
              @change="fillExisting"
              ><ElOption
                v-for="p in state.patients.filter((v) => !v.archived)"
                :key="p.id"
                :value="p.id"
                :label="p.name + ' · ' + p.code"
            /></ElSelect>
          </div>
          <ElCheckbox v-if="scanned" v-model="checked">③ 已核对示例患者信息及处方编号</ElCheckbox>
          <p v-if="scanned" class="xz-hint"
            >{{ form.name }} · {{ form.rx }}
            {{ device(scanId || 0)?.kind === '音箱' ? ' · 将同时绑定小程序' : '' }}</p
          >
        </div>
        <p v-if="mode === '手动建档' && scanned" class="xz-warn"
          >已保留扫码资料和设备。手动建档不会绑定小程序，请核对资料。</p
        >
      </template>
      <ElTabs v-model="section" class="mt-3">
        <ElTabPane label="基本档案" name="基本档案">
          <ElForm label-position="top" class="xz-formgrid">
            <ElFormItem label="患者姓名" required
              ><ElInput v-model="form.name" maxlength="24" placeholder="请输入患者姓名"
            /></ElFormItem>
            <ElFormItem label="手机号" required
              ><ElInput v-model="form.phone" maxlength="11" placeholder="请输入 11 位手机号"
            /></ElFormItem>
            <ElFormItem label="性别" required
              ><ElRadioGroup v-model="form.gender"
                ><ElRadio value="男">男</ElRadio><ElRadio value="女">女</ElRadio></ElRadioGroup
              ></ElFormItem
            >
            <ElFormItem label="出生日期 / 年龄" required
              ><div class="xz-line"
                ><ElDatePicker
                  v-model="form.birthday"
                  value-format="YYYY-MM-DD"
                  type="date"
                  style="width: 162px"
                  placeholder="出生日期"
                  @change="birthdayChanged" /><ElInputNumber
                  v-model="form.age"
                  :disabled="!!form.birthday"
                  :min="0"
                  :max="120"
                  :precision="0"
                  placeholder="岁"
                  style="width: 102px"
                  controls-position="right" /></div
            ></ElFormItem>
            <ElFormItem label="身份证号"
              ><ElInput v-model="form.document" maxlength="22" placeholder="选填，请勿录入真实证件"
            /></ElFormItem>
            <ElFormItem label="处方编号"
              ><ElInput v-model="form.rx" maxlength="35" placeholder="选填"
            /></ElFormItem>
            <ElFormItem label="管理药师"
              ><ElSelect v-model="form.pharmacist"
                ><ElOption v-for="s in state.staff" :key="s" :value="s" /></ElSelect
            ></ElFormItem>
            <ElFormItem label="首次接诊药师"
              ><ElSelect v-model="form.firstPharmacist"
                ><ElOption v-for="s in state.staff" :key="s" :value="s" /></ElSelect
            ></ElFormItem>
            <ElFormItem label="知情同意"
              ><ElSelect :disabled="!can(816)" v-model="form.consentStatus"
                ><ElOption
                  v-for="s in ['待确认', '已确认', '已撤回']"
                  :disabled="s === '已确认' && !policy?.enabled"
                  :key="s"
                  :value="s" /></ElSelect
              ><small
                >V{{ policy?.version }} ·
                {{ policy?.enabled ? policy?.ends.join('、') : '协议已停用' }}</small
              ></ElFormItem
            >
            <ElFormItem
              v-if="form.consentStatus === '已撤回' && original?.consentStatus !== '已撤回'"
              label="撤回原因"
              required
              ><ElInput v-model="reason" maxlength="180"
            /></ElFormItem>
            <ElFormItem label="关注状态"
              ><ElCheckbox v-model="form.focus">设为重点关注</ElCheckbox></ElFormItem
            >
          </ElForm>
          <div v-if="similar.length" class="xz-warn"
            >可能已有档案。共用手机号不会自动合并。
            <ElButton
              link
              type="primary"
              v-for="p in similar"
              :key="p.id"
              @click="openExisting(p.id)"
              >{{ p.name }} · {{ p.code }} 查看档案</ElButton
            >
          </div>
          <div class="xz-line mt-2" v-if="!original && can(805) && binding.devices.length">
            <ElButton
              v-for="v in similar.filter((v) => !v.archived)"
              :key="v.id"
              type="primary"
              plain
              @click="reuse(v.id)"
              >使用 {{ v.name }} · {{ v.code }} 的档案并绑定</ElButton
            >
          </div>
          <EquipmentSelect v-if="!original && can(805)" v-model="binding" :patient-id="0" />
        </ElTabPane>
        <ElTabPane label="家属与联系人" name="家属与联系人">
          <div class="xz-split"
            ><b>联系人 {{ form.family.length }} 人</b
            ><ElButton type="primary" plain @click="addFamily">新增联系人</ElButton></div
          >
          <div v-for="(f, i) in form.family" :key="i" class="xz-medicine">
            <div class="xz-line">
              <ElInput v-model="f.name" placeholder="联系人姓名" maxlength="24" />
              <ElSelect
                v-model="f.relation"
                filterable
                allow-create
                default-first-option
                placeholder="关系"
                ><ElOption
                  v-for="r in ['儿子', '女儿', '配偶', '父母', '其他']"
                  :key="r"
                  :value="r"
              /></ElSelect>
              <ElInput v-model="f.phone" maxlength="11" placeholder="手机号" />
            </div>
            <div class="xz-split mt-3"
              ><div class="xz-line"
                ><ElRadio :model-value="f.primary" :value="true" @change="mainFamily(i)"
                  >主要联系人</ElRadio
                ><small>{{ f.bound ? '家属端已绑定' : '保存后可从家属页发起邀请' }}</small></div
              ><ElButton type="danger" link @click="removeFamily(i)">移除</ElButton></div
            >
          </div>
          <ElEmpty v-if="!form.family.length" description="尚未添加联系人" :image-size="76" />
        </ElTabPane>
        <ElTabPane label="病史与过敏" name="病史与过敏">
          <ElForm label-position="top"
            ><ElFormItem v-for="(v, k) in fields" :key="k" :label="v"
              ><ElInput
                v-model="form[k]"
                maxlength="200"
                type="textarea"
                :rows="2"
                :placeholder="'填写' + v" /></ElFormItem
          ></ElForm>
        </ElTabPane>
        <ElTabPane v-if="!original" label="生活作息" name="生活作息"
          ><RoutineFields v-model="form.routine" /><p class="xz-hint"
            >创建计划时会带入这些时间，可在计划内单独调整。</p
          ></ElTabPane
        >
      </ElTabs>
    </div>
    <template #footer
      ><ElButton v-if="original" type="primary" plain :loading="busy" @click="saveSection"
        >仅保存{{ section }}</ElButton
      ><ElButton @click="ui.editing = false">取消</ElButton
      ><ElButton
        :loading="busy"
        @click="saveForm(false)"
        :type="original ? 'primary' : 'default'"
        >{{ original ? '保存修改' : '保存档案' }}</ElButton
      ><ElButton v-if="!original && can(803)" type="primary" :loading="busy" @click="saveForm(true)"
        >保存并创建计划</ElButton
      ></template
    >
  </ElDrawer>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useCare, confirmAction } from '../model'
  import EquipmentSelect from './EquipmentSelect.vue'
  import RoutineFields from './RoutineFields.vue'
  import type { Family } from '../api'
  const { can, linked, profile, state, ui, save, person, device, planFor, showPatient, busy } =
    useCare()
  const original = person(ui.editId)
  const section = ref(ui.archiveTab),
    mode = ref('手动建档')
  const scanId = ref<number | undefined>(ui.preselected || undefined),
    scanned = ref(false),
    checked = ref(false)
  const fields = {
    diagnosis: '诊断信息',
    history: '慢病史',
    past: '既往病史',
    allergy: '过敏史及反应'
  }
  const form = reactive({
    name: '',
    phone: '',
    gender: '',
    age: undefined as number | undefined,
    rx: '',
    contact: '',
    focus: false,
    history: '',
    allergy: '',
    consent: false,
    document: '',
    birthday: '',
    diagnosis: '',
    past: '',
    firstPharmacist: state.value.staff[0],
    pharmacist: state.value.staff[0],
    consentStatus: '待确认',
    ...original,
    family: original?.family.map((f) => ({ ...f })) || ([] as Family[]),
    routine: [...(original?.routine || state.value.routine)]
  })
  const binding = ref({ devices: ui.preselected ? [ui.preselected] : [], primary: ui.preselected })
  const reason = ref('')
  const policy = computed(() =>
    state.value.agreements.find(
      (a) =>
        a.ends.includes('患者端') &&
        (original
          ? a.version === original.policy
          : binding.value.devices.length
            ? binding.value.devices.some((id) =>
                a.devices.includes(device(id)?.kind === '音箱' ? '小智音箱' : '智慧药盒')
              )
            : a.devices.length === 2)
    )
  )
  const similar = computed(() =>
    state.value.patients.filter(
      (p) =>
        p.id !== ui.editId &&
        ((form.rx &&
          state.value.prescriptions.some(
            (r) => r.patientId === p.id && r.number === form.rx.trim()
          )) ||
          p.phone === form.phone ||
          p.name === form.name.trim() ||
          (form.document && p.document === form.document))
    )
  )
  function birthdayChanged() {
    const b = form.birthday,
      t = state.value.today
    if (b)
      form.age = Number(t.slice(0, 4)) - Number(b.slice(0, 4)) - Number(t.slice(5) < b.slice(5))
  }
  function mainFamily(index: number) {
    form.family.forEach((f, i) => (f.primary = i === index))
  }
  function addFamily() {
    form.family.push({
      name: '',
      phone: '',
      relation: '',
      primary: !form.family.length,
      bound: false
    })
  }
  function removeFamily(i: number) {
    const primary = form.family[i].primary
    form.family.splice(i, 1)
    if (primary) mainFamily(0)
  }
  function fillExisting(id: number) {
    const p = person(id)!
    Object.assign(form, {
      name: p.name,
      age: p.age,
      phone: p.phone,
      gender: p.gender,
      birthday: p.birthday,
      rx: p.rx
    })
    scanned.value = true
    checked.value = false
  }
  async function reuse(id: number) {
    const p = person(id)!
    const scanMode = mode.value === '扫码建档'
    if (scanMode && (!checked.value || !scanned.value))
      return ElMessage.warning('请先完成扫码和处方核对')
    if (
      p.name !== form.name.trim() ||
      p.phone !== form.phone ||
      (form.document && p.document && p.document !== form.document)
    )
      return ElMessage.warning('患者资料不一致，请先核对身份')
    const ids = [...linked(id).map((d) => d.id), ...binding.value.devices]
    if (new Set(ids.map((i) => device(i)?.kind)).size !== ids.length)
      return ElMessage.warning('已有同类设备，请从档案更换设备')
    if (
      !(await confirmAction(
        '核对 ' + p.name + ' · ' + p.code + '，关联所选设备，保留已有主设备与档案资料。',
        '复用已有档案',
        '确认绑定'
      ))
    )
      return
    if (
      await save(
        'patients/manage',
        {
          action: 'reuse',
          id,
          devices: ids,
          primary: p.primary || binding.value.primary,
          checked: true,
          number: form.rx,
          scanId: scanMode ? scanId.value : undefined
        },
        '已绑定到原档案'
      )
    ) {
      ui.editing = false
      profile(id, '绑定设备')
    }
  }
  async function saveSection() {
    const current = person(ui.editId)!
    const family = section.value === '家属与联系人'
    const history = section.value === '病史与过敏'
    const diseases = (v: typeof form) => ({
      past: v.past,
      history: v.history,
      allergy: v.allergy,
      diagnosis: v.diagnosis
    })
    const part = family
      ? { ...current, family: form.family, contact: form.family.find((f) => f.primary)?.name || '' }
      : history
        ? { ...current, ...diseases({ ...current, ...form }) }
        : {
            ...current,
            ...form,
            ...diseases(current),
            family: current.family,
            contact: current.contact
          }
    if (
      part.consentStatus === '已撤回' &&
      current.consentStatus !== '已撤回' &&
      !reason.value.trim()
    )
      return ElMessage.warning('请填写撤回原因')
    if (part.age === undefined) return ElMessage.warning('请补充年龄')
    await save(
      'patients/update',
      { ...part, age: part.age, section: section.value, reason: reason.value },
      section.value + '已保存'
    )
  }
  function openExisting(id: number) {
    showPatient(id, '档案')
  }
  function scan(id: number) {
    const ids = binding.value.devices.filter((n) => device(n)?.kind !== device(id)?.kind)
    ids.push(id)
    binding.value = {
      devices: ids,
      primary: ids.includes(binding.value.primary) ? binding.value.primary : id
    }
    if (scanId.value !== id) {
      scanned.value = false
      checked.value = false
    }
    scanId.value = id
  }
  function toggleMode() {
    section.value = '基本档案'
  }
  watch([mode, () => binding.value.devices], () => {
    if (mode.value !== '扫码建档' || binding.value.devices.includes(scanId.value || 0)) return
    const oldKind = device(scanId.value || 0)?.kind
    scanId.value =
      binding.value.devices.find((id) => device(id)?.kind === oldKind) ||
      binding.value.primary ||
      undefined
    scanned.value = false
    checked.value = false
  })
  async function fillExample() {
    if (
      form.name &&
      !scanned.value &&
      !(await confirmAction(
        '示例将替换姓名、性别、年龄、手机号与处方编号。',
        '使用扫码资料',
        '使用示例'
      ))
    )
      return
    Object.assign(form, state.value.examples.patient, { birthday: '' })
    checked.value = false
    scanned.value = true
  }
  watch(
    () => [form.name, form.rx, form.phone, form.gender, form.age, form.birthday],
    () => {
      checked.value = false
    }
  )
  async function saveForm(plan: boolean) {
    if (
      !form.name.trim() ||
      !form.gender ||
      typeof form.age !== 'number' ||
      !/^1\d{10}$/.test(form.phone)
    ) {
      section.value = '基本档案'
      return ElMessage.warning('请填写姓名、性别、年龄和 11 位手机号')
    }
    const scanMode = mode.value === '扫码建档'
    if (
      scanMode &&
      (!scanned.value || !checked.value || !binding.value.devices.includes(scanId.value!))
    ) {
      section.value = '基本档案'
      return ElMessage.warning('请完成扫码、核对处方并保留所选设备')
    }
    if (!original && form.routine.some((v, i) => !v || (i > 0 && v <= form.routine[i - 1]))) {
      section.value = '生活作息'
      return ElMessage.warning('请依次填写早餐、午餐、晚餐及睡眠时间')
    }
    if (form.family.some((f) => !f.name.trim() || !f.relation || !/^1\d{10}$/.test(f.phone))) {
      section.value = '家属与联系人'
      return ElMessage.warning('请补充联系人姓名、关系和手机号')
    }
    if (
      form.consentStatus === '已撤回' &&
      original?.consentStatus !== '已撤回' &&
      !reason.value.trim()
    )
      return ElMessage.warning('请填写撤回原因')
    const main = form.family.find((f) => f.primary)
    const body = {
      ...form,
      birthday: form.birthday || '',
      age: form.age,
      contact: main ? main.name + '（' + main.relation + '）' : '',
      consent: form.consentStatus === '已确认'
    }
    const result = original
      ? await save(
          'patients/update',
          { ...body, id: original.id, reason: reason.value },
          '档案已更新'
        )
      : await save(
          'patients/save',
          {
            ...body,
            ...binding.value,
            source: mode.value,
            scanId: scanMode ? scanId.value : undefined,
            checked: checked.value
          },
          '患者档案已创建'
        )
    if (result?.savedId) {
      ui.editing = false
      if (plan) planFor(result.savedId)
      else if (!original) showPatient(result.savedId)
    }
  }
</script>
