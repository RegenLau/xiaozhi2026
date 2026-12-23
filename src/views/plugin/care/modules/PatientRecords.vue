<template>
  <div v-if="mode === 'rx'">
    <div class="xz-split rx-head">
      <button
        v-if="rows.length"
        type="button"
        class="xz-line"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <ElIcon><ArrowDown v-if="expanded" /><ArrowRight v-else /></ElIcon>
        处方记录 <span class="xz-muted">{{ rows.length }}</span>
      </button>
      <span v-else class="xz-muted">{{ p.archived ? '尚未登记处方' : '处方记录' }}</span>
      <div v-if="!p.archived" class="xz-line">
        <ElButton link type="primary" @click="open = true">登记处方</ElButton>
        <ElButton v-if="can(803) && hasPlan" link type="primary" @click="startIntake(0, p.id)"
          >识别处方</ElButton
        >
      </div>
    </div>
    <template v-if="expanded">
      <div v-for="r in rows" :key="r.number" class="xz-split xz-record">
        <div>
          <b>{{ r.number }}</b> <span v-if="r.number === p.rx" class="xz-tag blue">当前处方</span>
          <small>{{ displayLabel(r.source) }} · {{ r.actor }} · {{ r.at }}</small>
        </div>
        <PrescriptionLink :id="p.id" :number="r.number" />
      </div>
    </template>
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
  import type { Person } from '../api'
  import PrescriptionLink from './PrescriptionLink.vue'
  import { ArrowDown, ArrowRight } from '@element-plus/icons-vue'
  const props = defineProps<{ p: Person; mode: 'rx' | 'history' }>()
  const { state, save, busy, can, schedules, startIntake } = useCare()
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
  const expanded = ref(false)
  const hasPlan = computed(
    () => schedules(props.p.id).length || state.value.drafts.some((d) => d.patientId === props.p.id)
  )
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
      expanded.value = true
      open.value = false
      number.value = ''
      memo.value = ''
    }
  }
</script>
<style scoped>
  .rx-head > button {
    color: var(--xz-ink);
    font-size: 15px;
    font-weight: 600;
    gap: 7px;
    min-height: 34px;
  }
  .rx-head > button:hover {
    color: var(--xz-blue);
  }
</style>
