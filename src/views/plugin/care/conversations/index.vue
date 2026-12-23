<template>
  <CareFrame title="对话记录" hide-title>
    <div class="conversation-list">
      <ListSearch
        v-model.trim="text"
        hint="搜索对话内容"
        :more-count="range ? 1 : 0"
        @reset="clear"
        @search="refresh()"
      >
        <ElFormItem v-for="f in options" :key="f.key" :label="f.title">
          <ElSelect v-model="filters[f.key]" clearable placeholder="全部">
            <ElOption v-for="v in f.values" :key="v" :value="v" />
          </ElSelect>
        </ElFormItem>
        <template #more>
          <ElFormItem label="对话日期" class="range">
            <ElDatePicker
              v-model="range"
              type="daterange"
              value-format="YYYY-MM-DD"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
            />
          </ElFormItem>
        </template>
        <template v-if="deviceId || taskId" #context>
          <ElTag v-if="deviceId" closable @close="deviceId = 0"
            >设备 {{ device(deviceId)?.code }}</ElTag
          >
          <ElTag v-if="taskId" closable @close="taskId = ''"
            >{{ taskId.slice(0, 10) }} · {{ taskId.slice(-5) }} 任务</ElTag
          >
        </template>
      </ListSearch>
      <ListTabs label="对话范围">
        <button type="button" :aria-pressed="scope === 'all'" @click="scope = 'all'"
          >全部患者 <span>{{ matching.length }} 条</span></button
        >
        <button
          type="button"
          :aria-pressed="scope === 'current'"
          :disabled="!patientId"
          @click="scope = 'current'"
          >当前患者 <span>{{ visible.length }} 条</span></button
        >
      </ListTabs>
      <section class="xz-box thread-list">
        <ArtTableHeader layout="refresh" :loading="loading" @refresh="refresh()">
          <template #left>
            <div class="xz-line">
              <ElButton
                type="primary"
                :icon="Plus"
                v-if="can(808)"
                :disabled="!selected || selected.archived"
                @click="openService('messages', selected?.id)"
                >创建消息</ElButton
              >
              <ElButton
                v-if="can(814)"
                :disabled="!visible.length"
                :loading="exporting"
                @click="download"
                >导出本患者记录</ElButton
              >
              <span class="xz-muted"
                >共 {{ scope === 'all' ? matching.length : visible.length }} 条</span
              >
            </div>
          </template>
        </ArtTableHeader>
        <div class="thread-content">
          <div class="threads">
            <aside>
              <div class="thread-head"
                ><div class="xz-split mb-3"
                  ><b>患者 · {{ people.length }}</b
                  ><ElCheckbox v-model="bound" label="仅已绑定"
                /></div>
                <ElInput
                  :prefix-icon="Search"
                  v-model.trim="keyword"
                  placeholder="姓名、手机号、处方或设备号"
                  clearable
                />
                <small v-if="filtering && scope === 'all'" class="mt-2"
                  >共匹配 {{ people.length }} 人 · {{ matching.length }} 条记录</small
                ></div
              >
              <div class="thread-scroll">
                <button
                  v-for="item in people"
                  :key="item.p.id"
                  class="thread-patient"
                  :class="{ chosen: selected?.id === item.p.id }"
                  @click="pick(item.p.id)"
                >
                  <span :class="['xz-avatar', 'v' + (item.p.id % 5)]">{{ item.p.name[0] }}</span>
                  <div class="min-w-0"
                    ><div class="xz-split"
                      ><b>{{ item.p.name }}</b
                      ><small>{{ item.latest?.at.slice(5, 16) }}</small></div
                    >
                    <div class="thread-preview"
                      ><small class="xz-cut">{{ item.latest?.text || '暂无对话' }}</small
                      ><span v-if="item.pending" :title="item.pending + ' 条待跟进'">{{
                        item.pending
                      }}</span></div
                    ></div
                  >
                </button>
                <ElEmpty v-if="!people.length" description="没有匹配患者" :image-size="54" />
              </div>
            </aside>
            <main v-if="selected" class="xz-body">
              <div class="xz-split"
                ><div class="xz-line"
                  ><h2>{{ selected.name }}</h2
                  ><span class="xz-muted"
                    >{{ selected.code }} · {{ maskPhone(selected.phone || '') }}</span
                  ></div
                >
                <ElButton v-if="can(802)" link type="primary" @click="showPatient(selected.id)"
                  >患者档案 ›</ElButton
                ></div
              >
              <div class="xz-line device-summary"
                ><button v-for="d in linked(selected.id)" :key="d.id" @click="showDevice(d.id)"
                  ><span :class="['xz-dot', d.online ? 'green' : 'gray']"
                    >{{ deviceName(d) }} {{ d.code }}</span
                  > </button
                ><small v-if="!selected.primary">当前未绑定设备</small></div
              >
              <div class="thread-stats">
                <div
                  ><small>近 7 天互动</small><b>{{ week.length }}</b></div
                >
                <div
                  ><small>近 7 天患者响应</small
                  ><b>{{
                    week.filter((r) => r.type === '患者聊天' || r.status === '已响应').length
                  }}</b></div
                >
                <div
                  ><small>待跟进</small
                  ><b>{{ all.filter((r) => r.status === '待跟进').length }}</b></div
                >
                <div
                  ><small>最近互动</small><b>{{ all[0]?.at.slice(5, 16) || '—' }}</b></div
                >
              </div>
              <div class="thread-types" aria-label="互动类型">
                <button
                  v-for="item in types"
                  :key="item.type"
                  :aria-pressed="filters.type === item.type"
                  @click="filters.type = item.type"
                  >{{ item.type || '全部' }} {{ item.count }}</button
                >
              </div>
              <ElAlert v-if="sourceError" :closable="false" type="warning" :title="sourceError" />
              <div class="timeline" ref="timeline">
                <article v-for="r in visible" :key="r.id">
                  <div class="xz-split">
                    <div class="xz-line"
                      ><span
                        :class="[
                          'xz-tag',
                          r.type === '患者聊天' ? 'blue' : r.type === '未响应' ? 'orange' : 'gray'
                        ]"
                        >{{ r.type }}</span
                      ><ElTooltip
                        v-if="r.deviceId"
                        :content="'绑定期间 ' + bindingPeriod(r)"
                        placement="top"
                        ><span class="thread-device"
                          >{{ r.source }} {{ r.deviceCode }}</span
                        ></ElTooltip
                      ><span v-else>{{ r.source }}</span></div
                    >
                    <small>{{ r.at.slice(0, 16) }}</small></div
                  >
                  <small v-if="r.deviceId && device(r.deviceId)?.patientId !== r.patientId"
                    >历史归属 {{ bindingPeriod(r) }}</small
                  >
                  <p>{{ r.text }}</p>
                  <div class="xz-split"
                    ><span :class="['xz-dot', r.status === '待跟进' ? 'orange' : 'green']">{{
                      r.status
                    }}</span>
                    <div>
                      <ElButton
                        link
                        type="primary"
                        v-if="r.taskId && can(804)"
                        @click="relatedTask(r.taskId)"
                        >关联任务</ElButton
                      >
                      <ElButton
                        v-if="r.stockId && can(807)"
                        link
                        type="primary"
                        @click="openService('shortages', r.patientId, r.stockId)"
                        >关联缺药</ElButton
                      >
                      <ElButton
                        v-if="can(804) && awaiting(r)"
                        link
                        type="primary"
                        @click="startReview(r)"
                        >跟进并核实</ElButton
                      >
                      <ElButton type="primary" link v-if="r.status === '待跟进'" @click="follow(r)"
                        >记录跟进</ElButton
                      >
                    </div></div
                  >
                  <small v-if="r.note">{{ r.handler }} · {{ r.handled }} · {{ r.note }}</small>
                </article>
                <ElEmpty
                  v-if="!visible.length"
                  :description="filtering ? '该患者没有匹配的互动' : '暂无对话记录'"
                  :image-size="60"
                  ><ElButton v-if="filtering" link type="primary" @click="clear"
                    >清除筛选</ElButton
                  ></ElEmpty
                >
              </div></main
            >
            <ElEmpty v-else description="没有匹配的对话"
              ><ElButton link type="primary" @click="clear">清除筛选</ElButton></ElEmpty
            >
          </div>
        </div>
      </section>
    </div>
    <ElDialog
      title="跟进并核实服药"
      :model-value="!!joint"
      width="510px"
      @close="joint = undefined"
    >
      <b>{{ selected?.name }} · {{ joint?.at }}</b
      ><p>{{ joint?.text }}</p>
      <ElRadioGroup v-model="outcome" class="my-3"
        ><ElRadioButton label="已服用" value="已服用" /><ElRadioButton
          label="未服用"
          value="未服用"
      /></ElRadioGroup>
      <ElInput
        type="textarea"
        v-model="memo"
        placeholder="记录联系过程和核实依据"
        maxlength="200"
      />
      <template #footer
        ><ElButton @click="joint = undefined">取消</ElButton
        ><ElButton type="primary" :disabled="!memo.trim() || !outcome" @click="completeBoth"
          >保存对话与任务结果</ElButton
        ></template
      >
    </ElDialog>
  </CareFrame>
</template>
<script setup lang="ts">
  import { matchesPatient } from '../services'
  import { Plus, Search } from '@element-plus/icons-vue'
  import { ElMessageBox } from 'element-plus'
  import { confirmAction, useCarePage, deviceName, dayShift, maskPhone } from '../model'
  import { exportConversations, type Conversation } from '../api'
  import ListSearch from '../modules/ListSearch.vue'
  import ListTabs from '../modules/ListTabs.vue'
  import CareFrame from '../modules/CareFrame.vue'
  defineOptions({ name: 'CareConversations' })
  const {
    can,
    grid,
    restored,
    state,
    save,
    showPatient,
    linked,
    device,
    showDevice,
    relatedTask,
    openService,
    loading,
    refresh
  } = useCarePage()
  const route = useRoute()
  const scope = ref('all'),
    joint = ref<Conversation>(),
    outcome = ref(''),
    memo = ref('')
  const awaiting = (r: Conversation) =>
    r.taskId &&
    r.status === '待跟进' &&
    [...state.value.pendingReview, ...state.value.followUps].some(
      (t) => t.id === r.taskId && !t.followOpen
    )
  function bindingPeriod(r: Conversation) {
    const period = device(r.deviceId || 0)?.periods?.find(
      (v) => v.patientId === r.patientId && r.at >= v.start && (!v.end || r.at <= v.end)
    )
    return period ? period.start + ' 至 ' + (period.end || '现在') : '暂无归属记录'
  }
  function startReview(r: Conversation) {
    joint.value = r
    outcome.value = ''
    memo.value = ''
  }
  async function completeBoth() {
    const r = joint.value
    if (
      r &&
      (await save(
        'conversations/manage',
        { id: r.id, patientId: r.patientId, note: memo.value, result: outcome.value },
        '已保存跟进和核实结果'
      ))
    )
      joint.value = undefined
  }
  const keyword = ref(''),
    bound = ref(false),
    patientId = ref(0),
    deviceId = ref(0),
    taskId = ref(''),
    text = ref('')
  const range = ref<string[] | null>(null)
  const filters = reactive<Record<string, string>>({ type: '', source: '', status: '' })
  const options = [
    { key: 'source', title: '对话来源', values: ['小智音箱', '患者端'] },
    { key: 'status', title: '跟进状态', values: ['待跟进', '已跟进', '已响应'] }
  ]
  const timeline = ref<HTMLElement>()
  function clear() {
    keyword.value = ''
    bound.value = false
    deviceId.value = 0
    taskId.value = ''
    text.value = ''
    range.value = null
    Object.assign(filters, { type: '', source: '', status: '' })
  }
  watch(
    () => route.fullPath,
    () => {
      if (route.path !== '/conversations') return
      clear()
      patientId.value = Number(route.query.patientId) || 0
      scope.value = patientId.value ? 'current' : 'all'
      deviceId.value = Number(route.query.deviceId) || 0
      taskId.value = String(route.query.taskId || '')
      filters.status = String(route.query.status || '')
    },
    { immediate: true }
  )
  if (restored) {
    const prev = restored.filters
    patientId.value = Number(prev.patientId) || patientId.value
    keyword.value = restored.keyword
    bound.value = Boolean(prev.bound)
    scope.value = String(prev.scope || scope.value)
    text.value = String(prev.text || '')
    deviceId.value = Number(prev.deviceId) || 0
    taskId.value = String(prev.taskId || '')
    range.value = Array.isArray(prev.range) ? prev.range : null
    for (const k of Object.keys(filters)) filters[k] = String(prev[k] || '')
  }
  watchEffect(() => {
    grid.filters = {
      ...filters,
      patientId: patientId.value,
      deviceId: deviceId.value,
      taskId: taskId.value,
      range: range.value,
      scope: scope.value,
      text: text.value,
      bound: bound.value
    }
    grid.keyword = keyword.value
  })
  const filtering = computed(() =>
    Boolean(
      range.value ||
        deviceId.value ||
        taskId.value ||
        text.value ||
        Object.values(filters).some(Boolean)
    )
  )
  const candidates = computed(() =>
    (state.value?.patients || []).filter(
      (p) => (!bound.value || p.primary) && matchesPatient(state.value, p, keyword.value)
    )
  )
  const records = computed(() => {
    const ids = new Set(candidates.value.map((p) => p.id))
    return (state.value?.conversations || []).filter(
      (r) =>
        ids.has(r.patientId) &&
        (!filters.status || filters.status === r.status) &&
        (!filters.source || filters.source === r.source) &&
        (!range.value ||
          (r.at.slice(0, 10) >= range.value[0] && r.at.slice(0, 10) <= range.value[1])) &&
        (!text.value || r.text.includes(text.value)) &&
        (!deviceId.value || r.deviceId === deviceId.value) &&
        (!taskId.value || r.taskId === taskId.value)
    )
  })
  const matching = computed(() =>
    records.value.filter((r) => !filters.type || filters.type === r.type)
  )
  const people = computed(() => {
    const narrow = scope.value === 'all' && filtering.value
    const source = narrow ? matching.value : state.value?.conversations || []
    const byPatient = new Map<number, Conversation[]>()
    for (const r of source) {
      const rows = byPatient.get(r.patientId) || []
      rows.push(r)
      byPatient.set(r.patientId, rows)
    }
    return candidates.value
      .map((p) => {
        const rows = byPatient.get(p.id) || []
        return { p, latest: rows[0], pending: rows.filter((r) => r.status === '待跟进').length }
      })
      .filter((v) => !narrow || v.latest)
      .sort((a, b) => (b.latest?.at || '').localeCompare(a.latest?.at || ''))
  })
  const selected = computed(() => people.value.find((v) => v.p.id === patientId.value)?.p)
  const sourceError = computed(() => {
    if (!selected.value || !can(805)) return ''
    const ds = linked(selected.value.id).filter(
      (d) =>
        (!deviceId.value || d.id === deviceId.value) &&
        (!filters.source || deviceName(d) === filters.source)
    )
    const errors = ds
      .filter((d) => !d.mac || !d.online)
      .map((d) => d.code + (!d.mac ? ' 尚未匹配 MAC' : ' 离线'))
    return errors.length ? errors.join('、') + '，这些设备仅可查看历史记录。' : ''
  })
  const types = computed(() => {
    const rows = records.value.filter((r) => r.patientId === selected.value?.id)
    return ['', '小智提醒', '患者聊天', '未响应'].map((type) => ({
      type,
      count: type ? rows.filter((r) => r.type === type).length : rows.length
    }))
  })
  const visible = computed(() => matching.value.filter((r) => r.patientId === selected.value?.id))
  const all = computed(() =>
    state.value.conversations.filter((r) => r.patientId === selected.value?.id)
  )
  const week = computed(() =>
    all.value.filter((r) => r.at.slice(0, 10) >= dayShift(state.value.today, -6))
  )
  function pick(id: number) {
    if (id !== patientId.value) {
      deviceId.value = 0
      taskId.value = ''
    }
    patientId.value = id
  }
  watch(
    people,
    (list) => {
      if (list.length && !list.some((i) => i.p.id === patientId.value))
        patientId.value = list[0].p.id
    },
    { immediate: true }
  )
  watch([selected, filters, range, text, deviceId, taskId], () => timeline.value?.scrollTo(0, 0))
  async function follow(row: Conversation) {
    const result = await ElMessageBox.prompt(
      '记录互动处理情况。关联任务仍需单独核实。',
      '记录跟进',
      {
        inputType: 'textarea',
        inputPattern: /\S/,
        inputErrorMessage: '请填写跟进结果',
        confirmButtonText: '完成跟进',
        cancelButtonText: '取消'
      }
    ).catch(() => null)
    if (result)
      await save(
        'conversations/manage',
        { patientId: row.patientId, id: row.id, note: result.value },
        '跟进已记录'
      )
  }
  const exporting = ref(false)
  async function download() {
    const p = selected.value
    if (!p || !visible.value.length) return
    if (
      !(await confirmAction(
        p.name +
          ' · ' +
          p.code +
          ' · ' +
          visible.value.at(-1)?.at +
          ' 至 ' +
          visible.value[0].at +
          ' · ' +
          visible.value.length +
          ' 条',
        '确认导出范围',
        '导出'
      ))
    )
      return
    exporting.value = true
    try {
      const rows = await exportConversations(
        p.id,
        visible.value.map((r) => r.id)
      )
      const cells = [
        ['患者编号', '时间', '来源', '设备编号', '类型', '内容', '状态', '跟进记录'],
        ...rows.map((r) => [
          p.code,
          r.at,
          r.source,
          r.deviceCode || '',
          r.type,
          r.text,
          r.status,
          r.note || ''
        ])
      ]
      const csv = cells
        .map((row) =>
          row
            .map((v) => '"' + v.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"')
            .join(',')
        )
        .join('\r\n')
      const href = URL.createObjectURL(
        new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
      )
      const a = document.createElement('a')
      a.href = href
      a.download = p.code + '-对话记录.csv'
      a.click()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
    } finally {
      exporting.value = false
    }
  }
</script>
<style scoped>
  .device-summary {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
  }
  .conversation-list {
    container: list / inline-size;
  }
  .thread-list {
    padding: 0;
    overflow: hidden;
  }
  .thread-list :deep(#art-table-header) {
    margin: 0;
    padding: 16px 18px 12px;
    border-bottom: 1px solid var(--xz-line);
  }
  .thread-list .xz-line {
    flex-wrap: wrap;
  }
  .thread-content {
    overflow-x: auto;
  }
  .threads {
    padding: 0;
    display: grid;
    grid-template-columns: 285px minmax(0, 1fr);
    min-width: 720px;
    height: max(480px, calc(100vh - 350px));
    overflow: hidden;
  }
  .threads aside,
  .threads main {
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
  }
  .threads aside {
    border-right: 1px solid var(--xz-line);
  }
  .thread-head {
    padding: 10px 18px 14px;
    border-bottom: 1px solid var(--xz-line);
  }
  .thread-types,
  .thread-preview {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .thread-preview {
    justify-content: space-between;
  }
  .thread-preview span {
    font-size: 11px;
    padding: 0 6px;
    border-radius: 8px;
    background: var(--el-color-warning-light-9);
    color: var(--xz-orange);
  }
  .thread-types {
    border-bottom: 1px solid var(--xz-line);
    gap: 16px;
    overflow-x: auto;
    flex-shrink: 0;
  }
  .thread-types button {
    padding: 12px 1px 10px;
    font-size: 13px;
    white-space: nowrap;
    border-bottom: 2px solid transparent;
  }
  .thread-types button[aria-pressed='true'] {
    color: var(--xz-blue);
    border-color: currentColor;
    font-weight: 600;
  }
  .thread-device {
    border-bottom: 1px dotted var(--xz-soft);
    cursor: help;
  }
  .threads main :deep(.el-alert) {
    margin-top: 6px;
    flex-shrink: 0;
    padding-block: 4px;
  }
  .timeline p {
    overflow-wrap: anywhere;
  }
  .thread-scroll,
  .timeline {
    overflow-y: auto;
    min-height: 0;
    flex: 1;
  }
  .thread-patient {
    width: 100%;
    padding: 14px 16px;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    text-align: left;
    border-left: 3px solid transparent;
  }
  .thread-patient:hover,
  .thread-stats,
  .device-summary button {
    background: var(--xz-pale);
  }
  .thread-patient.chosen {
    border-left-color: var(--xz-blue);
    background: color-mix(in srgb, var(--xz-blue) 8%, var(--xz-bg));
  }
  .threads main {
    padding: 16px 20px 0;
  }
  .device-summary {
    margin: 10px 0 12px;
  }
  .device-summary button {
    padding: 4px 9px;
    border-radius: 5px;
    font-size: 13px;
  }
  .thread-stats {
    display: grid;
    grid-template-columns: 1fr 1.2fr 1fr 1.2fr;
    border-radius: 10px;
    padding: 11px 20px;
  }
  .thread-stats b {
    font-size: 17px;
  }
  .timeline {
    padding-right: 8px;
  }
  .timeline article {
    margin-left: 6px;
    border-left: 1px solid var(--xz-line);
    position: relative;
    padding: 16px 0 8px 20px;
  }
  .timeline article:before {
    content: '';
    background: var(--xz-blue);
    border-radius: 50%;
    height: 8px;
    width: 8px;
    position: absolute;
    top: 25px;
    left: -4px;
  }
  .timeline p {
    margin: 8px 0;
    font-size: 15px;
    color: var(--xz-ink);
  }
  @media (max-width: 1000px) {
    .threads {
      grid-template-columns: 230px minmax(0, 1fr);
    }
    .threads main {
      padding: 16px 12px;
    }
    .thread-stats {
      padding: 8px;
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
