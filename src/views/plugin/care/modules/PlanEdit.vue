<template>
  <ElDrawer
    :model-value="true"
    size="min(1120px,96vw)"
    class="xz-drawer rx-drawer"
    :title="
      draft ? '继续编辑草稿' : active ? '调整长期方案' : future ? '新建后续计划' : '创建用药计划'
    "
    :close-on-click-modal="false"
    :before-close="exitEditor"
  >
    <div class="xz-body">
      <div class="rx-steps">
        <button
          v-for="(s, i) in ['患者与周期', '药品与提醒', '核对并保存']"
          :key="s"
          :class="{ on: step === i }"
          :disabled="i > step && (!ready || (i === 2 && !meds.length))"
          @click="advance(i)"
          ><i>{{ i + 1 }}</i
          >{{ s }}</button
        >
      </div>
      <div class="rx-layout">
        <div>
          <template v-if="step === 0">
            <div class="xz-label">选择患者</div>
            <ElSelect
              v-model="patientId"
              filterable
              :disabled="!!ui.planPatient || locked"
              placeholder="选择患者或搜索编号"
              @change="choose"
            >
              <ElOption
                v-for="p in state.patients.filter((p) => !p.archived)"
                :key="p.id"
                :label="p.name + ' · ' + p.code"
                :value="p.id"
              />
            </ElSelect>
            <template v-if="patient">
              <div v-if="existing.length && !locked" class="xz-callout mt-4">
                <b>已有用药计划</b
                ><div class="xz-record xz-split" v-for="p in existing" :key="p.id"
                  ><div
                    ><b>{{ p.title }}</b
                    ><small>{{ p.start }} 至 {{ p.end }} · {{ p.meds.length }} 种药</small></div
                  >
                  <div
                    ><ElButton type="primary" link @click="inspect = p">查看方案</ElButton
                    ><ElButton type="primary" plain @click="begin(p)">调整方案</ElButton></div
                  ></div
                >
                <ElButton type="primary" class="mt-3" @click="begin()">新建后续计划</ElButton>
              </div>
              <template v-if="ready">
                <div class="xz-label">关联处方</div
                ><ElSelect v-model="rx" clearable placeholder="无关联处方"
                  ><ElOption
                    v-for="r in state.prescriptions.filter((r) => r.patientId === patientId)"
                    :value="r.number"
                    :label="r.number + ' · ' + displayLabel(r.source)"
                    :key="r.number"
                /></ElSelect>
                <div class="xz-label">计划名称</div><ElInput v-model="title" maxlength="40" />
                <div class="xz-formgrid">
                  <div
                    ><div class="xz-label">{{ active ? '变更生效日' : '开始日期' }}</div
                    ><ElDatePicker
                      v-model="start"
                      value-format="YYYY-MM-DD"
                      style="width: 100%"
                      :disabled-date="before"
                      :clearable="false"
                      @change="dateChanged"
                  /></div>
                  <div
                    ><div class="xz-label">结束日期</div
                    ><ElDatePicker
                      v-model="end"
                      value-format="YYYY-MM-DD"
                      style="width: 100%"
                      :disabled-date="beforeEnd"
                      :clearable="false"
                  /></div>
                </div>
                <div class="xz-label">本计划的作息</div><RoutineFields v-model="routine" />
                <p class="xz-hint">从档案带入。修改仅影响本计划关联作息的时点，固定时间不变。</p>
                <div class="xz-label">主提醒设备</div>
                <ElRadioGroup
                  v-if="linked(patient.id).length"
                  v-model="primaryId"
                  :disabled="start !== today"
                >
                  <ElRadio v-for="d in linked(patient.id)" :key="d.id" :value="d.id"
                    >{{ deviceName(d) }} · {{ d.code }} · {{ d.online ? '在线' : '离线' }}</ElRadio
                  >
                </ElRadioGroup>
                <p v-if="!primaryId" class="xz-warn"
                  >未绑定设备，保存后不会下发。可先存草稿，再从档案绑定。</p
                >
                <p v-else-if="start !== today" class="xz-hint">未来计划沿用届时的主设备。</p>
                <p v-else class="xz-hint"
                  >切换主设备将随本次方案一起保存，取消或暂存草稿不改变设备。</p
                >
              </template>
            </template>
          </template>
          <template v-else-if="step === 1">
            <div class="xz-split">
              <b class="xz-big">用药明细</b
              ><div class="xz-line">
                <ElButton @click="openScan">处方识别</ElButton>
                <ElButton type="primary" :icon="Plus" @click="showPicker(-1)"
                  >添加药品</ElButton
                ></div
              >
            </div>
            <div v-if="!meds.length" class="rx-empty">
              <ElIcon :size="39"><DocumentAdd /></ElIcon><b>从药品库选择或核对处方</b>
              <ElButton v-if="archivedRx" type="primary" plain @click="loadArchive"
                >带入已保存处方 · {{ archivedRx.original.length }} 种药品</ElButton
              >
              <ElButton v-else link type="primary" :loading="reading" @click="scan(true)"
                >使用示例处方</ElButton
              >
            </div>
            <MedicineCard
              v-for="(_, i) in meds"
              :key="i"
              :index="i"
              :routine="routine"
              v-model="meds[i]"
              @replace="showPicker(i)"
              @remove="meds.splice(i, 1)"
            />
            <p class="xz-hint">餐前和餐后按作息偏移 30 分钟，可逐项调整。请勿用于实际用药。</p>
          </template>
          <template v-else>
            <h3 class="xz-big">{{ title }}</h3>
            <p>{{ start }} 至 {{ end }} · {{ estimate }} 条预计任务</p>
            <div class="xz-callout mt-4">
              <b>{{
                primaryId
                  ? deviceName(device(primaryId)) + ' · ' + device(primaryId)?.code
                  : '未指定主设备'
              }}</b>
              <p>{{
                !primaryId
                  ? '保存后任务留在后台，绑定主设备后才能下发。'
                  : device(primaryId)?.online
                    ? !patient?.consent
                      ? '患者未确认授权，任务留在后台。'
                      : '保存后下发，可在计划中检查回执。'
                    : '主设备离线，保存为待同步，辅助设备不会接替。'
              }}</p>
              <ElCheckbox v-if="!primaryId" v-model="bindNext">保存后继续绑定设备</ElCheckbox>
              <template v-if="active">
                <p>从 {{ start }} 起替换第 {{ active.version }} 版的后续安排，已发生任务不变。</p>
                <p
                  >每日 {{ timeList(active).length }} 次 → {{ timeline.length }} 次。{{ impact }}</p
                >
              </template>
              <p v-if="primaryId !== patient?.primary" class="xz-warn"
                >确认时同步更换患者主设备，后续任务将使用新设备。</p
              >
            </div>
            <ChangeImpact
              v-model="skip"
              :body="preview"
              :exceptions="(effects?.exceptions || []).filter((s) => s.date >= start)"
              @valid="valid = $event"
              @count="firstCount = $event"
            />
            <p v-if="evidence" class="xz-hint"
              >识别来源 · {{ evidence.source }} · 核对后保留原识别结果与计划明细</p
            >
            <div v-for="(m, i) in preview.meds" :key="i" class="xz-record">
              <b>{{ m.name }} · {{ m.spec }}</b
              ><small
                >每次 {{ m.dose }} · 每日 {{ m.times.length }} 次 · 剩余量
                {{ m.remaining == null ? '未填写' : m.remaining + ' ' + m.stockUnit }}</small
              >
              <p>{{ m.slots?.map((s) => s.time + ' ' + s.guide).join('  ·  ') }}</p>
            </div>
            <details v-if="active" class="mt-4"
              ><summary>查看变更前的安排</summary
              ><p v-for="m in active.meds" :key="m.name + m.times.join()"
                >{{ m.name }} · {{ m.dose }} · {{ m.times.join('、') }}</p
              ></details
            >
          </template>
        </div>
        <aside class="rx-aside">
          <b>{{ patient?.name || '待选择患者' }}</b>
          <small v-if="patient"
            >{{ patient.code }} · {{ patient.age }} 岁 · {{ patient.pharmacist }}</small
          >
          <div v-if="patient" class="rx-patient"
            ><p>诊断 {{ patient.diagnosis || '未填写' }}</p
            ><p :class="{ 'xz-warn': patient.allergy }"
              >过敏 {{ patient.allergy || '未填写' }}</p
            ></div
          >
          <div class="xz-split"
            ><b>每日时间表</b
            ><span class="xz-muted">{{ meds.length }} 种药 · {{ timeline.length }} 次</span></div
          >
          <div v-for="(t, i) in timeline" :key="i" class="rx-day"
            ><b>{{ t.time || '待填' }}</b
            ><div
              >{{ t.med.name
              }}<small
                >{{ t.med.dose.trim() === t.med.unit ? '剂量待填' : t.med.dose }} ·
                {{ t.guide }}</small
              ></div
            ></div
          >
          <p v-if="!timeline.length" class="xz-hint mt-4">添加药品后，按提醒时间排序显示。</p>
          <p v-if="ready" class="xz-hint mt-4"
            >{{
              start === today ? '今天按 ' + state.clock + ' 后的实际提醒时间执行。' : ''
            }}预计生成 {{ estimate }} 条任务。</p
          >
        </aside>
      </div>
    </div>
    <template #footer>
      <div class="xz-split"
        ><ElButton @click="exitEditor">取消</ElButton>
        <div
          ><ElButton v-if="step" @click="step--">上一步</ElButton>
          <ElButton v-if="ready" :disabled="busy || reading" @click="submit(true)"
            >保存草稿</ElButton
          >
          <ElButton
            v-if="step < 2"
            type="primary"
            :disabled="!ready || reading"
            @click="advance(step + 1)"
            >{{ step === 0 ? '下一步，录入药品' : '核对计划' }}</ElButton
          >
          <ElButton
            v-else
            type="primary"
            :disabled="!valid"
            :loading="busy"
            @click="submit(false)"
            >{{ active ? '保存长期方案' : '确认创建计划' }}</ElButton
          >
        </div></div
      >
    </template>
    <MedicationPicker v-if="picking" @close="picking = false" @pick="pick" />
    <PrescriptionCamera
      v-if="camera"
      @close="camera = false"
      @upload="uploadFile?.click()"
      @photo="usePhoto"
    />
    <ElDialog
      v-model="scanOpen"
      @closed="clearImage"
      title="处方识别"
      width="480px"
      align-center
      append-to-body
    >
      <div class="xz-body"
        ><div class="xz-split"
          ><span>请勿拍摄或上传真实患者资料。</span
          ><ElButton type="primary" plain :disabled="reading" @click="camera = true"
            >拍摄处方</ElButton
          ></div
        >
        <label class="rx-file"
          ><input
            type="file"
            ref="uploadFile"
            accept="image/png,image/jpeg,image/webp"
            @change="fileChanged"
          /><img
            v-if="imageUrl"
            :src="imageUrl"
            alt="本地处方预览"
            @error="fileError"
          />选择处方图片</label
        >
        <p v-if="scanError" class="xz-warn">{{ scanError }}</p>
        <p class="xz-hint">识别结果使用预设样例。保存后缩略图仅存于本机。</p
        ><ElCheckbox v-model="fail">测试识别失败流程</ElCheckbox>
      </div>
      <template #footer
        ><ElButton :loading="reading" @click="scan(true)">使用示例处方</ElButton
        ><ElButton :disabled="!imageUrl" type="primary" :loading="reading" @click="scan(false)"
          >提交识别</ElButton
        ></template
      >
    </ElDialog>
    <ElDialog
      :model-value="!!inspect"
      title="方案明细"
      width="480px"
      align-center
      append-to-body
      @close="inspect = undefined"
    >
      <p v-for="m in inspect?.meds" :key="m.name + m.times.join()" class="xz-record"
        >{{ m.name }} · {{ m.spec }} · {{ m.dose }} · {{ m.times.join('、') }}</p
      >
    </ElDialog>
  </ElDrawer>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { ElMessage } from 'element-plus'
  import { Plus, DocumentAdd } from '@element-plus/icons-vue'
  import {
    useCare,
    deviceName,
    dayShift,
    timeList,
    plannedCount,
    slotTime,
    confirmAction
  } from '../model'
  import ChangeImpact from './ChangeImpact.vue'
  import PrescriptionCamera from './PrescriptionCamera.vue'
  import { loadPrescriptionImage } from '../prescriptionImage'
  import { recognize, type Plan, type Product } from '../api'
  import { entry, productEntry, normalize, type Entry } from '../planning'
  import MedicationPicker from './MedicationPicker.vue'
  import MedicineCard from './MedicineCard.vue'
  import RoutineFields from './RoutineFields.vue'
  const { state, ui, schedules, busy, save, linked, person, device, binding } = useCare()
  const rx = ref(''),
    evidence = ref<Plan['evidence']>(),
    firstCount = ref<number>(),
    valid = ref(false),
    skip = ref<string[]>([])
  const bindNext = ref(false)
  const today = state.value.today
  const draft = state.value.drafts.find((d) => d.id === ui.draftId)
  const patientId = ref<number | undefined>(draft?.patientId || ui.planPatient || undefined)
  const patient = computed(() => person(patientId.value || 0))
  const existing = computed(() => schedules(patientId.value || 0))
  const archivedRx = computed(
    () =>
      state.value.prescriptions.find(
        (r) => r.patientId === patientId.value && r.number === rx.value
      )?.evidence
  )
  function loadArchive() {
    if (!archivedRx.value || meds.value.length) return
    evidence.value = archivedRx.value
    meds.value = archivedRx.value.original.map((m) => entry({ ...m, confirmed: false }))
  }
  const active = ref<Plan>()
  const title = ref('日常用药计划'),
    start = ref(today),
    end = ref(dayShift(today, 29))
  const routine = ref([...state.value.routine]),
    primaryId = ref(0),
    locked = ref(false),
    future = ref(false)
  const step = ref(ui.single === -2 ? 0 : 1),
    meds = ref<Entry[]>([])
  const inspect = ref<Plan>()
  const ready = computed(() => !!patient.value && locked.value)
  const minimum = computed(() =>
    active.value && active.value.start > today
      ? active.value.start
      : future.value && existing.value.length
        ? dayShift(existing.value.at(-1)!.end, 1)
        : today
  )
  const before = (d: Date) => d < new Date(minimum.value + 'T00:00:00')
  const beforeEnd = (d: Date) => d < new Date(start.value + 'T00:00:00')
  function dateChanged() {
    if (start.value !== today) primaryId.value = patient.value?.primary || 0
  }
  function choose() {
    if (!patient.value) return
    const initial = existing.value.find((v) => v.id === (draft?.baseId || ui.planId))
    if (draft || initial || !existing.value.length) begin(initial)
  }
  function begin(p?: Plan) {
    if (!patient.value) return
    active.value = p
    rx.value = draft?.rx ?? p?.rx ?? patient.value.rx
    evidence.value = draft?.evidence || p?.evidence
    skip.value = draft?.skip || []
    future.value = !p && !!existing.value.length
    locked.value = true
    start.value = draft?.start || minimum.value
    end.value = draft?.end || p?.end || dayShift(start.value, 29)
    title.value = draft?.title || p?.title || '日常用药计划'
    routine.value = [...(draft?.routine || p?.routine || patient.value.routine)]
    primaryId.value = patient.value.primary
    if (
      draft &&
      start.value === today &&
      linked(patient.value.id).some((d) => d.id === draft.primary)
    )
      primaryId.value = draft.primary!
    meds.value = (draft?.meds || p?.meds || []).map(entry)
  }
  choose()
  const preview = computed<Plan>(() => ({
    id: active.value?.id || 0,
    rx: rx.value,
    evidence: evidence.value,
    skip: skip.value,
    dispatch: true,
    title: title.value,
    patientId: patientId.value || 0,
    meds: meds.value.map(normalize),
    start: start.value,
    end: end.value,
    cutoff: start.value === today ? state.value.clock : '',
    routine: routine.value,
    primary: primaryId.value,
    baseId: active.value?.id,
    baseUpdated: active.value?.updated,
    draftId: draft?.id
  }))
  const estimate = computed(() =>
    plannedCount({
      ...preview.value,
      firstCount: step.value === 2 && valid.value ? firstCount.value : undefined
    })
  )
  const timeline = computed(() => timeList(preview.value))
  const effects = computed(() => state.value.planImpact[active.value?.id || 0])
  const impact = computed(() =>
    start.value === today ? '已执行的时段不会重复提醒。' : '今天的任务保持不变。'
  )
  watch(
    routine,
    () => {
      for (const m of meds.value)
        for (const s of m.slots) if (s.anchor !== -1) s.time = slotTime(routine.value, s)
    },
    { deep: true }
  )
  const picking = ref(ui.single === -1),
    replacing = ref(-1)
  onMounted(() => {
    if (ui.single >= 0)
      nextTick(() =>
        document
          .querySelectorAll('.rx-layout .xz-medicine')
          [ui.single]?.scrollIntoView({ block: 'center' })
      )
  })
  function showPicker(i: number) {
    replacing.value = i
    picking.value = true
  }
  function pick(p: Product) {
    const item = productEntry(p, routine.value)
    if (replacing.value >= 0) meds.value.splice(replacing.value, 1, item)
    else meds.value.push(item)
    picking.value = false
  }
  const scanOpen = ref(false),
    reading = ref(false),
    fail = ref(false),
    scanError = ref(''),
    imageUrl = ref(''),
    mime = ref('')
  const camera = ref(false),
    uploadFile = ref<HTMLInputElement>()
  function usePhoto(image: string) {
    clearImage()
    scanError.value = ''
    mime.value = 'image/jpeg'
    imageUrl.value = image
  }
  function clearImage() {
    if (imageUrl.value.startsWith('blob:')) URL.revokeObjectURL(imageUrl.value)
    imageUrl.value = ''
  }
  onBeforeUnmount(clearImage)
  function openScan() {
    fail.value = false
    scanError.value = ''
    scanOpen.value = true
  }
  function fileError() {
    clearImage()
    scanError.value = '图片无法读取，请重新选择'
  }
  function fileChanged(e: Event) {
    const input = e.target as HTMLInputElement
    const f = input.files?.[0]
    input.value = ''
    if (!f) return
    clearImage()
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024)
      return fileError()
    scanError.value = ''
    mime.value = f.type
    imageUrl.value = URL.createObjectURL(f)
  }
  async function scan(example: boolean) {
    if (reading.value) return
    const fromDialog = scanOpen.value
    reading.value = true
    scanError.value = ''
    try {
      const samples = await recognize({ example, type: mime.value })
      if (fromDialog && !scanOpen.value) return
      if (scanOpen.value && fail.value) {
        scanError.value = '识别失败，请重试或改用药品库。'
        return
      }
      const added = samples.filter((m) => !meds.value.some((v) => v.name === m.name))
      if (!added.length) {
        ElMessage.info('示例药品已在列表中')
        return
      }
      const captured = imageUrl.value.startsWith('data:')
      const image =
        !example && imageUrl.value
          ? captured
            ? imageUrl.value
            : await loadPrescriptionImage(imageUrl.value)
          : undefined
      evidence.value = {
        image,
        source: example ? '示例处方' : captured ? '拍摄处方' : '本地图片缩略图',
        original: samples
      }
      meds.value.push(
        ...added.map((m) => entry({ ...state.value.products.find((p) => p.name === m.name), ...m }))
      )
      if (added.length < samples.length) ElMessage.warning('已跳过同名药品，请核对规格')
      scanOpen.value = false
      clearImage()
    } catch {
      scanError.value = '未能读取识别结果，请重试'
      scanOpen.value = true
    } finally {
      reading.value = false
    }
  }
  function validate(full: boolean) {
    if (
      !ready.value ||
      !title.value.trim() ||
      !start.value ||
      start.value < minimum.value ||
      end.value < start.value
    )
      return '请检查计划名称和生效时间'
    if (routine.value.some((v, i) => !v || (i && v <= routine.value[i - 1])))
      return '请按顺序填写作息时间'
    if (!full) return ''
    if (draft?.baseId && !active.value) return '原计划已调整或停用，不能直接应用该草稿'
    if (!meds.value.length) return '请添加药品'
    if (meds.value.length > 15) return '每个方案最多添加 15 种药品'
    if (active.value && start.value > dayShift(active.value.end, 1))
      return '变更生效日期已超过原周期，请新建后续计划'
    if (
      existing.value.some(
        (v) => v.id !== active.value?.id && v.start <= end.value && v.end >= start.value
      )
    )
      return '与其他计划的日期重叠，请调整生效周期'
    if (
      meds.value.some(
        (m) =>
          !m.amount || !m.unit || m.slots.some((s) => !s.time || !s.guide) || m.confirmed === false
      )
    )
      return '请填写剂量、提醒时点并逐项核对识别结果'
    const keys = timeline.value.map((t) => t.time + t.med.name)
    if (new Set(keys).size !== keys.length) return '同一药品的提醒时间不能重复'
    if (!active.value && !plannedCount(preview.value))
      return '此周期内没有后续任务，请调整结束日期或提醒时间'
    return ''
  }
  function advance(i: number) {
    if (reading.value) return
    if (i > step.value) {
      const msg = validate(i === 2)
      if (msg) return ElMessage.warning(msg)
    }
    valid.value = false
    step.value = i
  }
  const initial = JSON.stringify(preview.value)
  async function exitEditor() {
    if (
      JSON.stringify(preview.value) !== initial &&
      !(await confirmAction('尚未保存的计划修改将丢失。', '退出计划编辑', '放弃修改'))
    )
      return
    ui.plan = false
  }
  async function submit(asDraft: boolean) {
    const msg = validate(!asDraft)
    if (msg) return ElMessage.warning(msg)
    const p = preview.value
    if (asDraft) {
      if (
        await save(
          'plans/manage',
          { id: draft?.id, patientId: p.patientId, action: 'draft', content: p },
          '草稿已保存，可从用药计划继续编辑'
        )
      )
        ui.plan = false
      return
    }
    if (
      (active.value || primaryId.value !== patient.value?.primary) &&
      !(await confirmAction(
        '确认从 ' +
          start.value +
          ' 起应用所列安排，已发生的任务保持不变。' +
          (primaryId.value !== patient.value?.primary ? '同时变更患者主设备。' : ''),
        '确认计划变更',
        '确认保存'
      ))
    )
      return
    const result = active.value
      ? await save('plans/update', p, '长期方案已更新')
      : await save('plans/save', p, '用药计划已创建')
    if (result) {
      ui.plan = false
      const plan = result.plans.find((v) => v.patientId === p.patientId && v.start === p.start)
      if (plan) ElMessage.info('本期 ' + plannedCount(plan) + ' 条任务 · ' + plan.sync)
      if (!primaryId.value && bindNext.value) binding(p.patientId)
    }
  }
</script>
