<template>
  <CareFrame title="用药计划" hide-title>
    <CareGrid
      section="plans"
      :columns-factory="planColumns"
      :filters="filters"
      label="计划状态"
      hint="姓名、电话、处方或设备号"
      unit="位"
      @reset="resetFilters"
    >
      <template #filter>
        <ElFormItem label="设备同步">
          <ElSelect v-model="filters.sync" clearable placeholder="全部状态">
            <ElOption v-for="s in planSyncStatuses" :key="s" :value="s" />
          </ElSelect>
        </ElFormItem>
      </template>
      <template #tabs>
        <button
          v-for="tab in statusTabs"
          :key="tab.key"
          type="button"
          :aria-pressed="filters.status === tab.key"
          @click="filters.status = tab.key"
        >
          {{ tab.name }} <span>{{ stats.counts[tab.key] }}</span>
        </button>
      </template>
      <template #aside>
        <button
          type="button"
          class="sync-failures"
          :class="{ alert: stats.failed > 0 }"
          :aria-pressed="filters.sync === '同步失败'"
          @click="filters.sync = filters.sync === '同步失败' ? '' : '同步失败'"
        >
          <ElIcon><Warning /></ElIcon>同步失败 <span>{{ stats.failed }}</span>
        </button>
      </template>
      <template #actions>
        <ElButton type="primary" :icon="Plus" @click="planFor()">创建计划</ElButton>
      </template>
      <template #patient="{ row }"><PersonLabel :id="row.id" /></template>
      <template #plan="{ row }">
        <template v-if="showDraft(row.status) && row.drafts.length">
          <button class="plan-title" @click="view(row.id, 'draft')"
            ><b>{{ row.drafts[0].title }}</b></button
          >
          <small>{{ row.drafts[0].updated }} 暂存</small>
        </template>
        <template v-else-if="row.plan">
          <button class="plan-title" @click="view(row.id)"
            ><b>{{ row.plan.title }}</b></button
          >
          <button
            v-if="row.future && row.status === '生效中'"
            class="xz-tag blue"
            @click="view(row.id, 'future')"
            >后续 {{ row.future }}</button
          ><button v-if="row.drafts.length" class="xz-tag orange" @click="view(row.id, 'draft')"
            >有草稿</button
          ><small :title="row.plan.start + ' 至 ' + row.plan.end"
            >{{ row.plan.start.slice(2) }} 至 {{ row.plan.end.slice(2) }}</small
          >
        </template>
        <span v-else>—</span>
      </template>
      <template #daily="{ row }">
        <template v-if="showDraft(row.status) && row.drafts.length">
          {{ row.drafts[0].meds.length ? row.drafts[0].meds.length + ' 种药' : '待添加药品' }}
          <small>未下发</small>
        </template>
        <template v-else-if="row.plan"
          ><b>{{ row.plan.meds.length }} 种药 · {{ timeList(row.plan).length }} 次</b>
          <small class="xz-cut" :title="row.plan.meds.map((m: Medicine) => m.name).join('、')"
            >{{ row.plan.meds[0]?.name }}{{ row.plan.meds.length > 1 ? ' 等' : '' }}</small
          > </template
        ><span v-else>—</span>
      </template>
      <template #today="{ row }">
        <span
          v-if="
            row.status === '未开始' ||
            showDraft(row.status) ||
            (!row.plan && !tasksFor(row.id).length)
          "
          >—</span
        >
        <button v-else-if="can(804)" class="plan-title" @click="view(row.id, 'day')">
          <b :class="attention(row.id) ? 'attention' : ''">{{
            attention(row.id)
              ? attention(row.id) + ' 条待核实 / 跟进'
              : tasksFor(row.id).length
                ? tasksFor(row.id).filter((t) => t.status === '已服用').length +
                  ' / ' +
                  tasksFor(row.id).length +
                  ' 已服用'
                : '暂无任务'
          }}</b>
          <small>{{ summary(row.id) }}</small>
        </button>
      </template>
      <template #sync="{ row }">
        <template v-if="can(805)">{{ deviceName(primary(row.id)) }}</template>
        <small v-if="!row.sync || showDraft(row.status)">—</small>
        <button
          v-else
          class="sync-link"
          :class="[
            'xz-dot',
            row.sync === '已同步' ? 'green' : row.sync === '同步失败' ? 'red' : 'orange'
          ]"
          @click="view(row.id)"
          >{{ row.sync }}</button
        >
      </template>
      <template #status="{ row }">
        <span v-if="showDraft(row.status)" class="xz-badge orange">草稿</span>
        <span v-else :class="['xz-badge', row.status === '生效中' ? 'green' : 'gray']">{{
          row.status
        }}</span>
      </template>
      <template #operation="{ row }">
        <template v-if="showDraft(row.status) && row.drafts.length">
          <ElButton link type="primary" @click="view(row.id, 'draft')">查看草稿</ElButton>
          <ElButton link type="primary" @click="planFor(row.id, undefined, row.drafts[0].id)"
            >继续草稿</ElButton
          >
        </template>
        <template v-else>
          <ElButton v-if="row.status !== '无计划'" link type="primary" @click="view(row.id)"
            >查看计划</ElButton
          >
          <ElButton
            link
            type="primary"
            @click="row.plan ? planFor(row.id, row.plan) : patientPlan(row.id).open()"
            >{{ row.plan ? '调整计划' : patientPlan(row.id).label }}</ElButton
          ></template
        >
      </template>
    </CareGrid>
    <PlanWorkspace v-if="viewId" :initial="viewId" :target="target" @close="viewId = 0" />
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus, Warning } from '@element-plus/icons-vue'
  import type { ColumnOption } from '@/types/component'
  import { useCarePage, deviceName, timeList, needsTaskAction, planSyncStatuses } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  import PersonLabel from '../modules/PersonLabel.vue'
  import PlanWorkspace from './PlanWorkspace.vue'
  import { matchesPatient } from '../services'
  import type { Medicine, Plan } from '../api'
  defineOptions({ name: 'CarePlans' })
  const { restored, state, grid, primary, planFor, patientPlan, can, tasksFor, schedules } =
    useCarePage()
  const route = useRoute()
  function planColumns(): ColumnOption[] {
    return [
      { prop: 'patient', label: '患者', minWidth: 120, useSlot: true, disabled: true },
      { prop: 'plan', label: '计划与周期', minWidth: 170, useSlot: true },
      { prop: 'daily', label: '每日用药', minWidth: 127, useSlot: true },
      ...(can(804) ? [{ prop: 'today', label: '今日执行', minWidth: 125, useSlot: true }] : []),
      { prop: 'sync', label: '音箱 / 同步', minWidth: 112, useSlot: true },
      { prop: 'status', label: '计划状态', width: 87, useSlot: true },
      {
        prop: 'operation',
        label: '操作',
        width: 162,
        fixed: 'right',
        useSlot: true,
        disabled: true
      }
    ]
  }
  const attention = (id: number) => tasksFor(id).filter(needsTaskAction).length
  function summary(id: number) {
    const rows = tasksFor(id)
    const next = rows.find((r) => r.status === '待提醒')
    const later = schedules(id).find((v) => v.end > state.value.today)
    return (
      '下次 ' +
      (next?.time ||
        (later
          ? (later.start > state.value.today ? later.start : '明日') + ' ' + timeList(later)[0].time
          : '暂无'))
    )
  }
  const filters = reactive({
    status: String(route.query.status || ''),
    sync: planSyncStatuses.find((s) => s === route.query.sync) || ''
  })
  if (restored) Object.assign(filters, restored.filters)
  const showDraft = (status: string) => status === '草稿' || filters.status === '草稿'
  const viewId = ref(0)
  const target = ref<'day' | 'plan' | 'draft' | 'future'>('plan')
  function view(id: number, section?: 'day' | 'draft' | 'future') {
    target.value = section || (filters.status === '未开始' ? 'future' : 'plan')
    viewId.value = id
  }
  function resetFilters() {
    filters.status = ''
    filters.sync = ''
  }
  const statusTabs = [
    { key: '', name: '全部患者' },
    { key: '生效中', name: '生效中' },
    { key: '未开始', name: '未开始' },
    { key: '无计划', name: '无计划' },
    { key: '草稿', name: '有草稿' },
    { key: '已停用', name: '已停用' }
  ] as const
  const stats = computed(() => {
    const counts = Object.fromEntries(statusTabs.map(({ key }) => [key, 0]))
    let failed = 0
    function count(key: (typeof statusTabs)[number]['key'], plan?: Plan) {
      if (!filters.sync || plan?.sync === filters.sync) counts[key]++
      if (key === filters.status && plan?.sync === '同步失败') failed++
    }
    const { patients, drafts, versions, today } = state.value
    for (const patient of patients) {
      if (patient.archived || !matchesPatient(state.value, patient, grid.keyword)) continue
      const plans = schedules(patient.id)
      const first = plans[0]
      const future = plans.find((plan) => plan.start > today)
      const hasDraft = drafts.some((draft) => draft.patientId === patient.id)
      // 同一患者可同时有生效计划、后续计划和草稿。未开始按后续计划的同步结果筛选。
      count('', first)
      if (first && first.start <= today) count('生效中', first)
      if (future) count('未开始', future)
      if (hasDraft) count('草稿', first)
      if (!first && !hasDraft) {
        const stopped = versions.some((v) => v.patientId === patient.id && v.reason === '停用计划')
        count(stopped ? '已停用' : '无计划')
      }
    }
    return { counts, failed }
  })
</script>
<style scoped lang="scss">
  .sync-failures {
    padding: 5px 10px;
    border: 1px solid transparent;
    border-radius: 6px;
    color: var(--xz-soft);
    &.alert,
    &[aria-pressed='true'] {
      color: var(--xz-red);
      span {
        background: color-mix(in srgb, var(--xz-red) 12%, transparent);
        color: inherit;
      }
    }
    &:hover,
    &[aria-pressed='true'] {
      background: color-mix(in srgb, currentColor 7%, transparent);
    }
    &[aria-pressed='true'] {
      border-color: currentColor;
    }
  }
  @container list (max-width: 540px) {
    .sync-failures {
      padding-inline: 4px;
    }
  }
  .plan-title {
    text-align: left;
    max-width: 100%;
  }
  .xz-tag {
    margin-left: 6px;
  }
  .plan-title:hover b,
  .sync-link:hover {
    color: var(--xz-blue);
  }
  .plan-title .attention {
    color: var(--xz-orange);
  }
  .sync-link {
    display: flex;
    margin-top: 4px;
    font-size: 12px;
  }
</style>
