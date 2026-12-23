<template>
  <div v-if="mode === 'rx'">
    <div class="xz-split"
      ><h2>处方记录 · {{ rows.length }}</h2
      ><div v-if="!p.archived" class="xz-line"
        ><ElButton @click="open = true">登记处方</ElButton
        ><ElButton v-if="can(803)" type="primary" @click="startIntake(0, p.id)"
          >识别处方</ElButton
        ></div
      ></div
    >
    <div v-for="r in rows" :key="r.number" class="xz-record">
      <b>{{ r.number }}</b> <span v-if="r.number === p.rx" class="xz-tag blue">当前处方</span>
      <small>{{ displayLabel(r.source) }} · {{ r.actor }} · {{ r.at }}</small
      ><p>{{ r.memo }}</p>
      <details v-if="r.evidence && can(803)">
        <summary>查看处方与原识别结果</summary>
        <div v-if="r.evidence.details">
          <p
            >{{ r.evidence.details.facility }} · {{ r.evidence.details.department }} ·
            {{ r.evidence.details.prescriber }} · {{ r.evidence.details.issued }}</p
          >
          <p v-if="r.evidence.details.diagnosis">{{ r.evidence.details.diagnosis }}</p>
        </div>
        <ElImage
          v-if="r.evidence.image"
          fit="contain"
          style="width: 100%; height: 240px"
          :src="r.evidence.image"
          :preview-src-list="[r.evidence.image]"
          preview-teleported
          alt="处方照片"
        />
        <p v-for="m in r.evidence.original" :key="m.name">{{ line(m) }}</p>
      </details>
      <div v-for="v in associated(r.number)" :key="v.id" class="xz-callout mt-2">
        <b>第 {{ v.version }} 版 · {{ v.title }}</b> {{ v.start }} 至 {{ v.effectiveEnd || v.end }}
        <p v-for="m in v.meds" :key="m.name">{{ line(m) }}</p>
        <details v-if="v.evidence && !r.evidence && can(803)"
          ><summary>原识别结果与处方</summary>
          <img
            v-if="v.evidence.image"
            :src="v.evidence.image"
            style="max-width: 100%; max-height: 300px"
            alt="处方缩略图"
          />
          <p v-for="m in v.evidence.original" :key="m.name">{{ line(m) }}</p></details
        >
      </div>
    </div>
    <ElEmpty v-if="!rows.length" description="尚未登记处方" :image-size="68" />
    <ElDialog title="登记处方" width="500px" v-model="open" append-to-body>
      <ElForm label-position="top"
        ><ElFormItem label="处方编号" required
          ><ElInput v-model.trim="number" maxlength="35"
        /></ElFormItem>
        <ElFormItem label="处方来源"
          ><ElSelect v-model="source"
            ><ElOption
              v-for="s in ['人工登记', '小智音箱', '智慧药盒', '医院系统']"
              :value="s"
              :key="s" /></ElSelect
        ></ElFormItem>
        <ElFormItem label="核对说明"
          ><ElInput type="textarea" v-model="memo" maxlength="200" /></ElFormItem
      ></ElForm>
      <small>设为当前处方。已有计划仍保留原处方关联。</small>
      <template #footer
        ><ElButton @click="open = false">取消</ElButton
        ><ElButton type="primary" :loading="busy" @click="add">保存处方</ElButton></template
      >
    </ElDialog>
  </div>
  <div v-else-if="mode === 'merge'">
    <section v-for="r in incoming" :key="r.id">
      <div class="xz-split"
        ><b>{{ r.source }} · {{ r.original }}</b
        ><span class="xz-tag blue">{{ r.status }}</span></div
      >
      <div class="xz-formgrid mt-3">
        <div class="xz-callout"
          ><b>{{ r.previous ? '关联前档案' : '当前档案' }} · {{ p.code }}</b
          ><p
            >{{ r.previous?.name ?? p.name }} · {{ maskPhone(r.previous?.phone ?? p.phone) }} ·
            {{ r.previous?.diagnosis ?? p.diagnosis }}</p
          >
          <p>处方 {{ r.previous?.rx ?? p.rx }}</p
          ><p v-for="m in r.previous?.meds ?? active?.meds" :key="m.name">{{ line(m) }}</p></div
        >
        <div class="xz-callout"
          ><b>来源档案 · {{ r.original }}</b
          ><p>{{ r.name }} · {{ maskPhone(r.phone) }} · {{ r.diagnosis }}</p> <p>处方 {{ r.rx }}</p
          ><p v-for="m in r.meds" :key="m.name">{{ line(m) }}</p></div
        >
      </div>
      <p class="xz-hint" v-if="r.reviewedBy"
        >{{ r.reviewedBy }} · {{ r.reviewedAt }} · {{ r.status }}计划</p
      >
      <template v-if="r.status === '待核对' && !p.archived">
        <p class="xz-label"
          >{{ p.document === r.document ? '证件号匹配' : '证件号不一致，暂不可关联' }} ·
          {{ r.source }}计划尚未下发</p
        >
        <ElCheckbox v-model="confirmed">已核对患者身份并确认关联</ElCheckbox>
        <ElCheckbox v-model="useDiagnosis">采用来源档案的诊断</ElCheckbox>
        <div class="xz-line mt-3"
          ><ElRadioGroup v-model="choice"
            ><ElRadioButton value="保留当前">保留当前计划</ElRadioButton
            ><ElRadioButton :disabled="!active" value="采用来源"
              >采用来源计划</ElRadioButton
            ></ElRadioGroup
          >
          <ElButton
            type="primary"
            :disabled="!confirmed || !choice || p.document !== r.document"
            :loading="busy"
            @click="merge(r.id)"
            >确认关联</ElButton
          ></div
        >
        <p class="xz-hint"
          >保留来源编号和两份处方。采用来源计划会替换当前周期今天起的未执行安排，已发生任务保留。请在「用药计划」查看新计划的下发回执。</p
        >
      </template>
    </section>
    <ElEmpty v-if="!incoming.length" description="暂无其他来源的档案" />
  </div>
  <div v-else>
    <h2>服务记录</h2>
    <ElTimeline class="mt-4"
      ><ElTimelineItem v-for="(r, i) in events" :key="i" :timestamp="r.at" placement="top"
        ><b>{{ r.actor }}</b> · {{ r.text }}</ElTimelineItem
      ></ElTimeline
    >
    <ElEmpty v-if="!events.length" description="当前权限内暂无服务记录" />
  </div>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { useCare, maskPhone, confirmAction } from '../model'
  import type { Person, Medicine } from '../api'
  const props = defineProps<{ p: Person; mode: 'rx' | 'history' | 'merge' }>()
  const { state, save, busy, schedules, can, startIntake } = useCare()
  const open = ref(false),
    number = ref(''),
    memo = ref(''),
    source = ref('人工登记')
  const confirmed = ref(false),
    choice = ref(''),
    useDiagnosis = ref(false)
  const rows = computed(() => state.value.prescriptions.filter((v) => v.patientId === props.p.id))
  const incoming = computed(() => state.value.incoming.filter((v) => v.patientId === props.p.id))
  const active = computed(() => schedules(props.p.id).find((v) => v.start <= state.value.today))
  const events = computed(() =>
    state.value.timeline
      .filter((v) => v.patientId === props.p.id)
      .sort((a, b) => b.at.localeCompare(a.at))
  )
  function associated(n: string) {
    const a = [...state.value.versions, ...state.value.plans].filter(
      (v) => v.patientId === props.p.id && v.rx === n
    )
    return a.filter((v, i) => a.findIndex((x) => x.id === v.id) === i)
  }
  const line = (m: Medicine) =>
    [m.name, m.spec, m.dose, m.times.join('、')].filter(Boolean).join(' · ')
  async function add() {
    if (
      await save(
        'patients/manage',
        {
          action: 'rx',
          id: props.p.id,
          number: number.value,
          source: source.value,
          memo: memo.value
        },
        '处方已登记'
      )
    ) {
      open.value = false
      number.value = ''
      memo.value = ''
    }
  }
  async function merge(id: number) {
    if (
      !(await confirmAction(
        '关联到 ' + props.p.name + '，' + choice.value + '计划，仅主设备接收提醒。',
        '确认档案与计划',
        '确认关联'
      ))
    )
      return
    await save(
      'patients/manage',
      {
        action: 'merge',
        id: props.p.id,
        sourceId: id,
        choice: choice.value,
        confirmed: confirmed.value,
        useDiagnosis: useDiagnosis.value
      },
      '来源档案已关联'
    )
  }
</script>
