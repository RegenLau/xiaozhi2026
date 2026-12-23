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
              v-for="s in ['人工登记', '小智音箱', '医院系统']"
              :value="s"
              :key="s" /></ElSelect
        ></ElFormItem>
        <ElFormItem label="处方备注"
          ><ElInput type="textarea" v-model="memo" maxlength="200" /></ElFormItem
      ></ElForm>
      <small>设为当前处方。已有计划仍保留原处方关联。</small>
      <template #footer
        ><ElButton @click="open = false">取消</ElButton
        ><ElButton type="primary" :loading="busy" @click="add">保存处方</ElButton></template
      >
    </ElDialog>
  </div>
  <div v-else>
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
  import { useCare } from '../model'
  import type { Person, Medicine } from '../api'
  const props = defineProps<{ p: Person; mode: 'rx' | 'history' }>()
  const { state, save, busy, can, startIntake } = useCare()
  const open = ref(false),
    number = ref(''),
    memo = ref(''),
    source = ref('人工登记')
  const rows = computed(() => state.value.prescriptions.filter((v) => v.patientId === props.p.id))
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
</script>
