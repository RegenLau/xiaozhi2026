<template>
  <ElDialog
    :model-value="true"
    :title="row ? '缺药上报详情' : '登记缺药'"
    width="555px"
    class="xz-archive"
    align-center
    :close-on-click-modal="false"
    @close="close"
  >
    <div class="xz-body">
      <template v-if="row">
        <div class="xz-callout">
          <div class="xz-split"
            ><b>{{ person(row.patientId)?.name }} · {{ row.drug }} {{ row.spec }}</b
            ><span :class="['xz-tag', row.status === '待处理' ? 'orange' : 'blue']">{{
              row.status
            }}</span></div
          >
          <p>上报余量 {{ row.remaining }} · 预计可用 {{ row.days }} 天</p>
          <small>{{ row.at }} · {{ row.source }}</small></div
        >
        <div class="xz-split"
          ><b>关联计划</b
          ><ElButton link type="primary" @click="profile(row.patientId, '用药计划')"
            >查看用药计划</ElButton
          ></div
        >
        <div class="xz-hint" v-for="v in related" :key="v.id"
          >{{ v.title }} · {{ v.start }} 至 {{ v.end }}</div
        >
        <small v-if="!related.length">未匹配到当前或后续用药计划</small>
        <div v-if="can(808)" class="xz-label xz-split">
          <b>缺药提醒</b>
          <ElButton
            v-if="row.status !== '已处理'"
            type="primary"
            link
            :disabled="!!note || !!outcome"
            @click="openService('messages', row.patientId, 0, row.drug, '', '', 0, row.id)"
            >创建缺药提醒</ElButton
          >
        </div>
        <div
          v-for="m in state.messages.filter((m) => m.stockId === ui.itemId)"
          :key="m.id"
          class="xz-split"
        >
          <small>{{ m.at }} · {{ m.receiver }} · {{ m.channel }}</small>
          <ElButton
            type="primary"
            link
            :disabled="!!note || !!outcome"
            @click="openService('messages', row.patientId, m.id, row.drug, '', '', 0, row.id)"
            >{{ m.status }} ›</ElButton
          >
        </div>
        <small v-if="can(808) && (note || outcome)">请先保存处理记录，再查看或创建提醒。</small>
        <ServiceEvents :events="row.events" />
        <template v-if="row.status !== '已处理'"
          ><div class="xz-label">处理结果</div>
          <ElSelect v-model="outcome" clearable placeholder="请选择核实后的处理结果" class="mb-3"
            ><ElOption
              v-for="o in ['已补药', '待补药', '暂不补药', '患者拒绝', '联系不上']"
              :value="o"
              :key="o"
          /></ElSelect>
          <div class="xz-line mb-3" v-if="can(803) && outcome === '已补药' && linkedMed"
            ><ElCheckbox v-model="updateQty">同步更新计划余量</ElCheckbox
            ><ElInputNumber
              v-if="updateQty"
              v-model="quantity"
              :min="0"
              placeholder="补药后余量"
            />{{ linkedMed.stockUnit || linkedMed.unit }}</div
          >
          <ElInput
            v-model="note"
            type="textarea"
            :rows="3"
            maxlength="180"
            show-word-limit
            placeholder="请记录核实结果或后续安排"
          />
          <small v-if="outcome">{{
            keep ? '本条记录保留在处理中。' : '完成后关闭待办，关联的未发提醒将失效。'
          }}</small></template
        >
      </template>
      <ElForm v-else label-position="top">
        <ElFormItem label="患者" required
          ><PatientSelect v-model="form.patientId" :locked="!!ui.subject"
        /></ElFormItem>
        <ElFormItem label="药品" required
          ><ElSelect
            v-model="choice"
            filterable
            allow-create
            default-first-option
            placeholder="选择计划药品或输入名称"
          >
            <ElOption
              v-for="m in choices"
              :key="m.value"
              :label="m.label"
              :value="m.value" /></ElSelect
        ></ElFormItem>
        <div v-if="existing" class="xz-callout xz-split">
          <span class="xz-warn">已有未完成上报 · {{ existing.status }}</span>
          <ElButton
            link
            type="primary"
            @click="openService('shortages', existing.patientId, existing.id)"
            >查看原记录</ElButton
          >
        </div>
        <div class="xz-formgrid"
          ><ElFormItem label="剩余数量（含单位）" required
            ><ElInput v-model="form.remaining" maxlength="32" placeholder="例如 6 片"
          /></ElFormItem>
          <ElFormItem label="预计可用天数" required
            ><ElInputNumber
              v-model="form.days"
              placeholder="请填写天数"
              :min="0"
              :max="999"
              :precision="0"
              controls-position="right" /></ElFormItem
        ></div>
        <p v-if="estimate != null" class="mb-3">
          <small>按计划用量估算，剩余约 {{ estimate }} 个完整用药日。</small>
          <ElButton v-if="estimate !== form.days" link type="primary" @click="form.days = estimate"
            >填入估算值</ElButton
          >
        </p>
        <ElFormItem label="上报来源" required
          ><ElSelect v-model="form.source"
            ><ElOption v-for="s in stockSources" :key="s" :value="s" /></ElSelect
        ></ElFormItem>
      </ElForm>
    </div>
    <template #footer>
      <ElButton @click="close">关闭</ElButton>
      <ElButton v-if="row?.status === '待处理'" :loading="busy" @click="submit('take')"
        >接手处理</ElButton
      >
      <ElButton
        v-if="row?.status !== '已处理'"
        :disabled="row ? !outcome : !!existing"
        :loading="busy"
        type="primary"
        @click="submit(row ? 'resolve' : 'create')"
        >{{ row ? (keep ? '记录跟进' : '完成处理') : '提交上报' }}</ElButton
      >
    </template></ElDialog
  >
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { drugKey, useCare } from '../model'
  import { displayLabel, stockSources } from '../services'
  import PatientSelect from '../modules/PatientSelect.vue'
  import ServiceEvents from '../modules/ServiceEvents.vue'
  const { can, openService, ui, state, save, person, busy, schedules, profile } = useCare()
  const row = computed(() => state.value.shortages.find((r) => r.id === ui.itemId))
  const note = ref('')
  const outcome = ref(''),
    quantity = ref<number>(),
    updateQty = ref(false)
  const keep = computed(() => ['待补药', '联系不上'].includes(outcome.value))
  const form = reactive({
    patientId: ui.subject,
    drug: ui.drug,
    remaining: '',
    days: undefined as number | undefined,
    source: stockSources[0]
  })
  const related = computed(() =>
    schedules(form.patientId).filter((v) => v.id === row.value?.planId)
  )
  const linkedMed = computed(() =>
    related.value[0]?.meds.find((m) => drugKey(m) === row.value?.key)
  )
  const choices = computed(() => [
    ...schedules(form.patientId).flatMap((v) =>
      v.meds.map((m) => ({
        value: v.id + '|' + drugKey(m),
        label:
          m.name +
          ' ' +
          m.spec +
          ' · ' +
          (v.start > state.value.today ? v.start + ' 起' : '当前计划') +
          ' · 第' +
          v.version +
          '版',
        drug: m.name,
        key: drugKey(m),
        planId: v.id,
        spec: m.spec,
        remaining: m.remaining != null ? m.remaining + ' ' + (m.stockUnit || m.unit) : ''
      }))
    ),
    ...state.value.products.map((m) => ({
      value: 'product|' + drugKey(m),
      drug: m.name,
      label: m.name + ' ' + m.spec + ' · ' + displayLabel(m.maker),
      key: drugKey(m),
      spec: m.spec,
      planId: undefined,
      remaining: ''
    }))
  ])
  const choice = ref(ui.medKey ? ui.stockPlan + '|' + ui.medKey : ui.drug)
  const selected = computed(() => choices.value.find((v) => v.value === choice.value))
  const association = computed(() => {
    const m = selected.value
    const plan = schedules(form.patientId).find((v) =>
      m?.planId
        ? v.id === m.planId
        : v.meds.some((item) => item.name === form.drug && (!m?.key || m.key === drugKey(item)))
    )
    const med = plan?.meds.find(
      (item) => item.name === form.drug && (!m?.key || m.key === drugKey(item))
    )
    return { plan, med, key: med ? drugKey(med) : m?.key || form.drug.trim() }
  })
  const existing = computed(() =>
    !row.value && form.drug && form.patientId
      ? state.value.shortages.find(
          (r) =>
            r.patientId === form.patientId &&
            r.key === association.value.key &&
            r.planId === association.value.plan?.id &&
            r.status !== '已处理'
        )
      : undefined
  )
  const estimate = computed(() => {
    const { med } = association.value
    if (!med?.unit || med.stockUnit !== med.unit || existing.value) return undefined
    const parts = form.remaining.trim().match(/^(\d+(?:\.\d+)?)\s*(.+)$/)
    const daily = parseFloat(med.dose) * med.times.length
    if (!parts || parts[2] !== med.unit || !(daily > 0)) return undefined
    const days = Math.floor(Number(parts[1]) / daily)
    return days <= 999 ? days : undefined
  })
  watch(
    () => form.patientId,
    () => {
      choice.value = ''
      form.days = undefined
    }
  )
  watch(
    () => form.remaining,
    () => {
      form.days = undefined
    }
  )
  watch(
    choice,
    () => {
      form.drug = selected.value?.drug || choice.value
      form.days = undefined
      form.remaining = selected.value?.remaining || ''
    },
    { immediate: true }
  )
  function close() {
    ui.service = ''
  }
  async function submit(action: 'create' | 'take' | 'resolve') {
    if (!form.patientId) return ElMessage.warning('请选择患者')
    if (action === 'create' && (!form.drug.trim() || !form.remaining.trim() || form.days == null))
      return ElMessage.warning('请填写药品、剩余数量和预计可用天数')
    if (action === 'resolve' && (!outcome.value || !note.value.trim()))
      return ElMessage.warning('请选择处理结果并填写记录')
    if (
      action === 'resolve' &&
      updateQty.value &&
      outcome.value === '已补药' &&
      quantity.value == null
    )
      return ElMessage.warning('请填写更新后的余量')
    const result = await save(
      'shortages/manage',
      action === 'create'
        ? {
            action,
            ...form,
            days: form.days!,
            key: selected.value?.key,
            spec: selected.value?.spec,
            planId: selected.value?.planId
          }
        : {
            action,
            id: ui.itemId,
            patientId: form.patientId,
            note: note.value,
            outcome: outcome.value,
            quantity: outcome.value === '已补药' && updateQty.value ? quantity.value : undefined
          },
      action === 'take' ? '已接手处理' : action === 'resolve' ? '已记录处理结果' : '上报已登记'
    )
    if (result && action !== 'take') close()
  }
</script>
