<template>
  <CareFrame title="对话记录" hide-title>
    <PatientPane link-name :order="order" @hidden="summary = false">
      <template #summary="{ patient }"
        ><span class="xz-muted">{{
          latest.get(patient.id)?.at.slice(5, 16) || '暂无互动'
        }}</span></template
      >
      <template #actions="{ patient }">
        <ElButton v-if="can(805)" @click="summary = true">设备摘要</ElButton>
        <ElButton
          v-if="can(814)"
          type="primary"
          plain
          :disabled="!visible.length || selected?.id !== patient.id"
          :loading="exporting"
          @click="download"
          >导出记录</ElButton
        >
      </template>
      <template #default="{ patient }">
        <div class="facts">
          <div
            ><small>近 7 天互动</small><b>{{ week.length }} 条</b></div
          >
          <div
            ><small>患者响应</small
            ><b
              >{{ week.filter((r) => r.type === '患者聊天' || r.status === '已响应').length }} 次</b
            ></div
          >
          <div
            ><small>待人工关注</small><b>{{ pending }} 项</b></div
          >
          <div
            ><small>最近互动</small><b>{{ all[0]?.at.slice(5, 16) || '—' }}</b></div
          >
        </div>
        <div class="xz-split filters">
          <ElRadioGroup v-model="type">
            <ElRadioButton
              v-for="name in ['全部', '小智提醒', '患者聊天', '未响应']"
              :key="name"
              :value="name"
              >{{ name }}
              {{
                name === '全部' ? all.length : all.filter((r) => r.type === name).length
              }}</ElRadioButton
            >
          </ElRadioGroup>
          <ElInput
            v-model.trim="text"
            :prefix-icon="Search"
            clearable
            placeholder="搜索对话内容"
            style="width: 185px"
          />
        </div>
        <small v-if="history.length > 100" class="mt-3"
          >当前展示最近 100 条，筛选和导出限于这些记录。</small
        >
        <div ref="timeline" class="timeline">
          <article v-for="r in visible" :key="r.id">
            <span
              :class="[
                'xz-avatar',
                r.type === '患者聊天' ? 'v2' : r.type === '未响应' ? 'v3' : 'v1'
              ]"
              >{{ r.type === '患者聊天' ? patient.name[0] : '智' }}</span
            >
            <div
              ><div class="xz-line"
                ><b>{{ r.type }}</b
                ><span class="xz-muted">{{ r.at.slice(0, 16) }}</span
                ><span v-if="r.status === '待跟进'" class="xz-tag orange">待关注</span></div
              >
              <p>{{ r.text }}</p
              ><small>{{ [r.source, r.deviceCode].filter(Boolean).join(' · ') }}</small>
            </div>
          </article>
          <ElEmpty
            v-if="!visible.length"
            :description="all.length ? '没有匹配的对话' : '该患者暂无对话记录'"
            :image-size="90"
          />
        </div>
        <ElDrawer v-model="summary" title="设备摘要" class="xz-drawer" size="min(460px,96vw)">
          <dl class="xz-body xz-facts">
            <dt>当前患者</dt><dd>{{ patient.name }}</dd
            ><dt>设备编号</dt><dd>{{ speaker?.code || '未绑定' }}</dd> <dt>在线状态</dt
            ><dd>{{ !speaker ? '—' : speaker.online ? '在线' : '离线' }}</dd> <dt>最近活跃</dt
            ><dd>{{ speaker?.heartbeat || '—' }}</dd
            ><dt>最后互动</dt><dd>{{ all[0]?.at || '—' }} {{ all[0]?.type }}</dd> <dt>待人工关注</dt
            ><dd>{{ pending }} 项</dd><dt>未响应次数</dt
            ><dd>{{ all.filter((r) => r.type === '未响应').length }} 次</dd> <dt>今日最后互动</dt
            ><dd>{{ all.find((r) => r.at.startsWith(state.today))?.at.slice(11, 16) || '—' }}</dd>
          </dl>
        </ElDrawer>
      </template>
    </PatientPane>
  </CareFrame>
</template>
<script setup lang="ts">
  import { Search } from '@element-plus/icons-vue'
  import { useCarePage, confirmAction, dayShift } from '../model'
  import { exportConversations } from '../api'
  import CareFrame from '../modules/CareFrame.vue'
  import PatientPane from '../modules/PatientPane.vue'
  defineOptions({ name: 'CareConversations' })
  const { state, can, primary, person, grid } = useCarePage()
  const route = useRoute()
  const type = ref(String(grid.filters.type || '全部')),
    text = ref(String(grid.filters.text || '')),
    summary = ref(false),
    timeline = ref<HTMLElement>()
  const records = computed(() =>
    [...(state.value?.conversations ?? [])].sort((a, b) => b.at.localeCompare(a.at))
  )
  const latest = computed(() => new Map([...records.value].reverse().map((r) => [r.patientId, r])))
  const order = computed(() => [...new Set(records.value.map((r) => r.patientId))])
  const id = computed(() =>
    route.query.patientId === undefined
      ? (order.value[0] ?? state.value?.patients[0]?.id ?? 0)
      : Number(route.query.patientId)
  )
  const selected = computed(() => person(id.value))
  const speaker = computed(() => primary(id.value))
  const history = computed(() => records.value.filter((r) => r.patientId === id.value))
  const all = computed(() => history.value.slice(0, 100))
  const pending = computed(() => all.value.filter((r) => r.status === '待跟进').length)
  const week = computed(() =>
    history.value.filter(
      (r) =>
        r.at.slice(0, 10) >= dayShift(state.value.today, -6) &&
        r.at.slice(0, 10) <= state.value.today
    )
  )
  const visible = computed(() =>
    all.value.filter(
      (r) => (type.value === '全部' || type.value === r.type) && r.text.includes(text.value)
    )
  )
  watch(id, () => {
    type.value = '全部'
    text.value = ''
    summary.value = false
  })
  watch([id, type, text], () => {
    grid.filters = { type: type.value, text: text.value }
    timeline.value?.scrollTo(0, 0)
  })
  const exporting = ref(false)
  async function download() {
    const p = selected.value
    const rowsToExport = visible.value
    if (!p || !rowsToExport.length) return
    if (
      !(await confirmAction(
        [p.name, p.rx].filter(Boolean).join(' · ') +
          ' · ' +
          rowsToExport.at(-1)?.at +
          ' 至 ' +
          rowsToExport[0].at +
          ' · ' +
          rowsToExport.length +
          ' 条',
        '确认导出范围',
        '导出'
      ))
    )
      return
    if (p.id !== id.value || rowsToExport !== visible.value) return
    exporting.value = true
    try {
      const rows = await exportConversations(
        p.id,
        rowsToExport.map((r) => r.id)
      )
      const cells = [
        ['患者姓名', '时间', '来源', '设备编号', '类型', '内容', '状态'],
        ...rows.map((r) => [p.name, r.at, r.source, r.deviceCode || '', r.type, r.text, r.status])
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
      a.download = (p.rx || p.name) + '-对话记录.csv'
      a.click()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
    } finally {
      exporting.value = false
    }
  }
</script>
<style scoped>
  .facts {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    background: var(--xz-pale);
    padding: 16px 20px;
    border-radius: 9px;
    margin: 20px 0;
    gap: 8px;
  }
  .facts b {
    display: block;
    margin-top: 4px;
    font-size: 18px;
  }
  .filters {
    flex-wrap: wrap;
  }
  .timeline {
    margin-top: 14px;
    overflow: auto;
    max-height: max(375px, calc(100vh - 433px));
  }
  article {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 17px 0;
    border-bottom: 1px solid var(--xz-line);
  }
  article p {
    margin: 7px 0;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
</style>
