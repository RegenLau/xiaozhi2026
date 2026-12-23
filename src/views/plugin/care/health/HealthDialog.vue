<template>
  <ElDialog
    :model-value="true"
    :title="row ? '指标详情' : '新增指标'"
    class="xz-archive"
    width="560px"
    align-center
    :close-on-click-modal="false"
    @close="close"
  >
    <div class="xz-body">
      <template v-if="row">
        <div class="xz-split"
          ><b
            >{{ person(row.patientId)?.name }} · {{ person(row.patientId)?.code }} ·
            {{ row.at.slice(0, 10) }} · {{ row.source }}</b
          ><span class="xz-tag blue">{{ row.status }}</span></div
        >
        <p class="xz-label">{{ row.label }} · {{ row.value }} {{ unit(row.label) }}</p>
        <HealthTrend :patient-id="row.patientId" :label="row.label" :through="row.id" />
        <div v-if="row.note" class="xz-record"
          >{{ row.note }}<small>{{ row.handler }} · {{ row.handled }}</small></div
        >
        <template v-else
          ><label class="xz-label">响应说明</label
          ><ElInput
            v-model="note"
            type="textarea"
            :rows="3"
            maxlength="200"
            show-word-limit
            placeholder="记录复测或联系情况"
        /></template>
      </template>
      <ElForm v-else label-position="top">
        <ElFormItem label="患者" required
          ><PatientSelect v-model="form.patientId" :locked="!!ui.subject"
        /></ElFormItem>
        <div class="xz-formgrid">
          <ElFormItem label="测量日期" required
            ><ElDatePicker
              v-model="form.date"
              type="date"
              value-format="YYYY-MM-DD"
              :clearable="false"
              :disabled-date="future"
          /></ElFormItem>
          <ElFormItem label="数据来源" required
            ><ElSelect v-model="form.source"
              ><ElOption v-for="v in healthSources" :key="v" :value="v" /></ElSelect></ElFormItem
        ></div>
        <ElFormItem
          v-for="r in rows"
          :key="r.label"
          :error="errorFor(r)"
          :label="r.label + '（' + unit(r.label) + '）'"
        >
          <div class="reading-inputs"
            ><ElInput
              v-model.trim="r.first"
              :placeholder="r.label === '空腹血糖' ? '血糖值' : '收缩压'"
              :maxlength="r.label === '空腹血糖' ? 5 : 3" />
            <template v-if="r.label !== '空腹血糖'">
              / <ElInput v-model.trim="r.second" placeholder="舒张压" maxlength="3" /></template
          ></div>
        </ElFormItem>
        <small>可同时填写多项，空白项不提交。每项保留独立响应记录。</small>
      </ElForm>
    </div>
    <template #footer
      ><ElButton @click="close">关闭</ElButton
      ><ElButton v-if="!row || !row.note" type="primary" :loading="busy" @click="submit">{{
        row ? '记录响应' : '保存指标'
      }}</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useCare } from '../model'
  import { labels, healthSources, unit } from '../services'
  import PatientSelect from '../modules/PatientSelect.vue'
  import HealthTrend from './HealthTrend.vue'
  const { ui, state, save, person, busy } = useCare()
  const row = computed(() => state.value.health.find((r) => r.id === ui.itemId))
  const form = reactive({
    patientId: ui.subject,
    date: state.value.today,
    label: labels[0],
    source: healthSources[0]
  })
  const note = ref('')
  const rows = reactive(labels.map((label) => ({ label, first: '', second: '' })))
  type Entry = (typeof rows)[number]
  watch(
    () => form.patientId,
    (_, prior) => {
      if (prior && rows.some((r) => r.first || r.second)) {
        rows.forEach((r) => {
          r.first = ''
          r.second = ''
        })
        ElMessage.info('更换患者后已清空原测量值')
      }
    }
  )
  const reading = (r: Entry) => (r.label === '空腹血糖' ? r.first : r.first + '/' + r.second)
  function errorFor(r: Entry) {
    if (!r.first && !r.second) return ''
    const value = reading(r)
    if (r.label === '空腹血糖') {
      if (!/^[1-9]?\d(\.\d{1,2})?$/.test(value) || Number(value) <= 0)
        return '请填写正数，最多两位整数和两位小数'
    } else if (!/^[1-9]\d{0,2}\/[1-9]\d{0,2}$/.test(value))
      return '请分别填写收缩压和舒张压，均为正整数'
    if (
      state.value.health.some(
        (h) =>
          h.patientId === form.patientId &&
          h.label === r.label &&
          h.value === value &&
          h.source === form.source &&
          h.at.startsWith(form.date)
      )
    )
      return '同日、同来源已有该测量值，请检查'
    return ''
  }
  const future = (day: Date) => day > new Date(state.value.today + 'T23:59:59')
  function close() {
    ui.service = ''
  }
  async function submit() {
    if (!form.patientId) return ElMessage.warning('请选择患者')
    if (row.value && !note.value.trim()) return ElMessage.warning('请填写响应说明')
    if (!row.value && rows.some((r) => errorFor(r))) return ElMessage.warning('请检查标记的测量值')
    const items = rows
      .filter((r) => r.first || r.second)
      .map((r) => ({
        label: r.label,
        value: reading(r)
      }))
    if (!row.value && !items.length) return ElMessage.warning('请填写至少一项测量值')
    const result = await save(
      'health/manage',
      row.value
        ? { id: row.value.id, patientId: form.patientId, action: 'respond', note: note.value }
        : { action: 'batch', ...form, items },
      row.value ? '已记录响应' : '指标已保存，等待响应'
    )
    if (result) close()
  }
</script>
<style scoped>
  .reading-inputs {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .reading-inputs :deep(.el-input) {
    flex: 1;
  }
</style>
