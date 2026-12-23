<template>
  <div class="xz-strip">
    <button
      v-for="opt in stats"
      :key="opt.text"
      :class="[
        { selected: chosen === opt.text },
        opt.value === '推送失败' ? 'red' : opt.value?.startsWith('待') ? 'orange' : ''
      ]"
      :aria-pressed="chosen === opt.text"
      @click="apply(opt)"
      ><span>{{ opt.text }}</span
      ><b>{{ countFor(opt) }}</b></button
    >
  </div>
  <CareGrid
    :key="daily ? section + '-day' : section"
    :section="section"
    :label="title"
    :filters="query"
    :hint="hint"
    :unit="daily ? '组' : '条'"
    @reset="reset"
  >
    <template #filter>
      <PatientSelect
        :locked="!!(filters.taskId || filters.deviceId)"
        v-model="filters.patientId"
        class="service-patient"
      />
      <ElSelect
        v-for="f in quick"
        :key="f.key"
        v-model="filters[f.key]"
        class="service-pick"
        clearable
        :placeholder="f.title"
        :aria-label="f.title"
      >
        <ElOption v-for="v in f.values" :key="v" :value="v" />
      </ElSelect>
    </template>
    <template #more>
      <ElButton
        type="primary"
        link
        :icon="expanded ? ArrowUp : ArrowDown"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
        >{{ expanded ? '收起筛选' : '更多筛选'
        }}{{ moreCount ? ' (' + moreCount + ')' : '' }}</ElButton
      >
    </template>
    <template #expanded>
      <div
        v-if="filters.active || filters.taskId || filters.deviceId"
        class="xz-line service-context"
      >
        <ElTag v-if="filters.active" closable @close="filters.active = ''">仅需处理</ElTag>
        <ElTag v-if="filters.taskId" closable @close="filters.taskId = ''"
          >关联任务 · {{ String(filters.taskId).slice(0, 10) }}
          {{ String(filters.taskId).slice(-5) }}</ElTag
        >
        <ElTag v-if="filters.deviceId" closable @close="filters.deviceId = 0">{{
          device(Number(filters.deviceId))?.code
        }}</ElTag>
      </div>
      <div v-if="expanded" class="extra-filters">
        <ElSelect
          v-for="f in extra"
          :key="f.key"
          v-model="filters[f.key]"
          clearable
          :placeholder="f.title"
          :aria-label="f.title"
        >
          <ElOption v-for="v in f.values" :key="v" :value="v" />
        </ElSelect>
        <template v-if="section === 'messages'">
          <ElInput v-model="filters.receiver" clearable placeholder="患者或接收人" />
          <ElInput v-model="filters.content" clearable placeholder="标题或内容关键词" />
        </template>
        <ElDatePicker
          v-model="range"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 258px; flex-grow: 0"
        />
        <ElButton text type="primary" @click="range = [state.today, state.today]">今天</ElButton>
        <ElButton text type="primary" @click="range = [dayShift(state.today, -6), state.today]"
          >近 7 天</ElButton
        >
      </div>
    </template>
    <ElTableColumn label="患者" min-width="118">
      <template #default="{ row }"><PersonLabel :id="row.patientId" /></template>
    </ElTableColumn>
    <slot />
    <ElTableColumn v-if="!daily" label="状态" :width="section === 'messages' ? 84 : 96">
      <template #default="{ row }"
        ><span
          :class="[
            'xz-badge',
            row.closed || ['已失效', '已取消'].includes(row.status)
              ? 'gray'
              : row.status === '推送失败'
                ? 'red'
                : row.status.startsWith('待')
                  ? 'orange'
                  : row.status === '处理中'
                    ? 'blue'
                    : 'green'
          ]"
          >{{ row.status }}</span
        ></template
      >
    </ElTableColumn>
    <ElTableColumn
      v-if="!daily"
      label="操作"
      fixed="right"
      :width="section === 'messages' ? 138 : 142"
      ><template #default="{ row }">
        <ElButton link type="primary" @click="openService(section, row.patientId, row.id)">{{
          section === 'health'
            ? row.status === '待响应'
              ? '响应'
              : '详情'
            : section === 'shortages' && row.status !== '已处理'
              ? '处理'
              : '详情'
        }}</ElButton>
        <ElButton
          v-if="section === 'health' && can(802)"
          link
          type="primary"
          @click="profile(row.patientId, '健康数据')"
          >健康档案</ElButton
        >
        <ElButton
          v-if="section === 'shortages' && can(802)"
          link
          type="primary"
          @click="profile(row.patientId, '用药计划')"
          >用药计划</ElButton
        >
        <template v-if="section === 'messages'">
          <ElButton
            v-if="!row.closed && !row.blocked && ['推送失败', '待推送'].includes(row.status)"
            link
            type="primary"
            @click="openService(section, row.patientId, row.id)"
            >{{ row.status === '推送失败' ? '重试' : '推送' }}</ElButton
          >
          <ElButton
            v-if="row.taskId && can(804)"
            link
            type="primary"
            @click="relatedTask(row.taskId)"
            >任务</ElButton
          >
          <ElButton
            v-else-if="can(802)"
            link
            type="primary"
            @click="profile(row.patientId, '互动记录')"
            >档案</ElButton
          >
        </template>
      </template></ElTableColumn
    >
  </CareGrid>
</template>
<script setup lang="ts">
  import { useCare, dayShift } from '../model'
  import { ArrowDown, ArrowUp } from '@element-plus/icons-vue'
  import CareGrid from './CareGrid.vue'
  import PersonLabel from './PersonLabel.vue'
  import PatientSelect from './PatientSelect.vue'
  import { matchesText } from '../services'
  type Stat = { text: string; key?: string; value?: string }
  const props = defineProps<{
    daily?: boolean
    title: string
    section: 'health' | 'messages' | 'shortages'
    hint: string
    options: { key: string; title: string; values: string[] }[]
    stats: Stat[]
  }>()
  const { grid, person, restored, can, openService, device, profile, relatedTask, state } =
    useCare()
  const route = useRoute()

  const range = ref<string[] | null>(null)
  const filters = reactive<{ patientId: number; [key: string]: string | number }>({ patientId: 0 })
  const expanded = ref(false)
  const quick = computed(() =>
    props.options.filter((f) =>
      props.section === 'messages' ? ['type', 'status', 'channel'].includes(f.key) : true
    )
  )
  const extra = computed(() => props.options.filter((f) => !quick.value.includes(f)))
  const moreCount = computed(
    () =>
      extra.value.filter((o) => filters[o.key]).length +
      Number(!!range.value) +
      Number(!!filters.receiver) +
      Number(!!filters.content)
  )
  function reset() {
    expanded.value = false
    for (const key of Object.keys(filters)) delete filters[key]
    Object.assign(filters, { deviceId: 0, patientId: 0, taskId: '', status: '' })
    range.value = null
  }
  watch(
    () => route.fullPath,
    () => {
      reset()
      filters.patientId = Number(route.query.patientId) || 0
      filters.deviceId = Number(route.query.deviceId) || 0
      filters.taskId = String(route.query.taskId || '')
      filters.active = String(route.query.active || '')
      for (const f of props.options) filters[f.key] = String(route.query[f.key] || '')
    },
    { immediate: true }
  )
  if (restored) {
    const { from, to, ...prev } = restored.filters
    Object.assign(filters, prev)
    if (from && to) range.value = [String(from), String(to)]
  }
  if (moreCount.value) expanded.value = true
  const query = computed(() => ({
    ...filters,
    group: props.daily ? 'day' : undefined,
    patientId: filters.patientId || undefined,
    deviceId: filters.deviceId || undefined,
    from: range.value?.[0],
    to: range.value?.[1]
  }))
  const selectedToday = computed(
    () => range.value?.[0] === state.value.today && range.value[1] === state.value.today
  )
  const chosen = computed(() =>
    filters.active
      ? ''
      : props.stats.find((o) => o.key && o.key !== 'today' && filters[o.key] === o.value)?.text ||
        (selectedToday.value && props.section === 'health'
          ? '今日上报人数'
          : !filters.status
            ? props.stats[0].text
            : '')
  )
  const matched = computed(() =>
    state.value[props.section].filter((row) => {
      const r: Record<string, unknown> = row
      const p = person(row.patientId)
      return (
        (!filters.patientId || row.patientId === filters.patientId) &&
        (!filters.taskId || r.taskId === filters.taskId) &&
        (!filters.deviceId || r.deviceId === filters.deviceId) &&
        props.options.every(
          (f) =>
            ['status', 'label'].includes(f.key) || !filters[f.key] || r[f.key] === filters[f.key]
        ) &&
        matchesText(String(filters.receiver || ''), p?.name, p?.phone, r.receiver) &&
        matchesText(String(filters.content || ''), r.title, r.text) &&
        matchesText(
          grid.keyword,
          p?.name,
          p?.code,
          p?.phone,
          p?.rx,
          r.title,
          r.text,
          r.receiver,
          r.drug,
          r.deviceCode
        )
      )
    })
  )
  function countFor(s: Stat) {
    if (!s.key && props.section === 'health' && selectedToday.value) return matched.value.length
    if (s.key === 'today')
      return new Set(
        matched.value.filter((r) => r.at.startsWith(state.value.today)).map((r) => r.patientId)
      ).size
    return matched.value.filter(
      (r) =>
        (!range.value ||
          (r.at.slice(0, 10) >= range.value[0] && r.at.slice(0, 10) <= range.value[1])) &&
        (!s.key || (s.key === 'label' ? 'label' in r && r.label === s.value : r.status === s.value))
    ).length
  }
  function apply(stat: Stat) {
    filters.active = ''
    filters.status = ''
    filters.label = ''
    if (!stat.key && props.section === 'health' && selectedToday.value) range.value = null
    if (stat.key === 'today') {
      range.value = [state.value.today, state.value.today]
      expanded.value = true
    } else if (stat.key) filters[stat.key] = stat.value || ''
  }
</script>
<style scoped>
  .service-context,
  .extra-filters {
    width: 100%;
  }
  .extra-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    background: var(--xz-pale);
    border-radius: 8px;
    padding: 12px;
  }
  .extra-filters :is(.el-input, .el-select) {
    width: 154px;
  }
  .service-pick {
    width: clamp(110px, 8.6vw, 146px);
  }
  .service-patient {
    width: clamp(146px, 11.3vw, 186px);
  }
  @media (max-width: 1399px) {
    .service-pick {
      width: 111px;
    }
    .service-patient {
      width: 146px;
    }
  }
</style>
