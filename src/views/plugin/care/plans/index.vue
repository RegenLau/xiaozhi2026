<template>
  <CareFrame title="用药计划">
    <template #actions
      ><ElButton type="primary" :icon="Plus" @click="planFor()">创建计划</ElButton></template
    >
    <div class="xz-strip">
      <button
        v-for="s in stats"
        :key="s.name"
        :class="[
          {
            selected: s.sync ? filters.sync === s.sync : filters.status === s.key && !filters.sync
          },
          s.tone
        ]"
        :aria-pressed="s.sync ? filters.sync === s.sync : filters.status === s.key && !filters.sync"
        @click="filter(s.key, s.sync)"
        ><span>{{ s.name }}</span
        ><b>{{ s.n }}</b></button
      >
    </div>
    <CareGrid
      section="plans"
      :filters="filters"
      label="患者用药安排"
      hint="姓名、电话、处方或设备号"
      unit="位"
      @reset="filter('')"
    >
      <template #filter>
        <ElSelect v-model="filters.status" clearable placeholder="计划状态" style="width: 146px"
          ><ElOption
            v-for="s in ['生效中', '未开始', '草稿', '已停用', '无计划']"
            :key="s"
            :value="s"
        /></ElSelect>
        <ElSelect v-model="filters.sync" clearable placeholder="设备同步" style="width: 155px"
          ><ElOption
            v-for="s in [
              '已同步',
              '待同步',
              '同步失败',
              '无设备',
              '授权受限',
              '下发中',
              '等待回执'
            ]"
            :key="s"
            :value="s"
        /></ElSelect>
      </template>
      <ElTableColumn label="患者" min-width="120"
        ><template #default="{ row }"><PersonLabel :id="row.id" /></template
      ></ElTableColumn>
      <ElTableColumn label="计划与周期" min-width="170"
        ><template #default="{ row }"
          ><template v-if="row.plan">
            <button class="plan-title" @click="view(row.id, true)"
              ><b>{{ row.plan.title }}</b></button
            >
            <span v-if="row.future && row.status === '生效中'" class="xz-tag blue"
              >后续 {{ row.future }}</span
            ><span v-if="row.drafts.length" class="xz-tag orange">有草稿</span
            ><small :title="row.plan.start + ' 至 ' + row.plan.end"
              >{{ row.plan.start.slice(2) }} 至 {{ row.plan.end.slice(2) }}</small
            > </template
          ><template v-else
            >{{ row.drafts[0]?.title || row.status
            }}<small v-if="row.drafts.length">暂存中 · 未下发</small></template
          ></template
        ></ElTableColumn
      >
      <ElTableColumn label="每日用药" min-width="127">
        <template #default="{ row }">
          <template v-if="row.plan"
            ><b>{{ row.plan.meds.length }} 种药 · {{ timeList(row.plan).length }} 次</b>
            <small class="xz-cut" :title="row.plan.meds.map((m: Medicine) => m.name).join('、')"
              >{{ row.plan.meds[0]?.name }}{{ row.plan.meds.length > 1 ? ' 等' : '' }}</small
            > </template
          ><span v-else>—</span>
        </template>
      </ElTableColumn>
      <ElTableColumn v-if="can(804)" label="今日执行" min-width="125">
        <template #default="{ row }">
          <button class="plan-title" @click="view(row.id, false)">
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
      </ElTableColumn>
      <ElTableColumn label="主设备 / 同步" min-width="112">
        <template #default="{ row }">
          {{ deviceName(primary(row.id)) }}
          <small v-if="!row.sync">—</small>
          <button
            v-else
            class="sync-link"
            :class="[
              'xz-dot',
              row.sync === '已同步' ? 'green' : row.sync === '同步失败' ? 'red' : 'orange'
            ]"
            @click="view(row.id, true)"
            >{{ row.sync }}</button
          >
        </template>
      </ElTableColumn>
      <ElTableColumn label="计划状态" width="87"
        ><template #default="{ row }"
          ><span :class="['xz-badge', row.status === '生效中' ? 'green' : 'gray']">{{
            row.status
          }}</span></template
        ></ElTableColumn
      >
      <ElTableColumn label="操作" width="215" fixed="right"
        ><template #default="{ row }">
          <ElButton
            link
            type="primary"
            @click="view(row.id, !!row.drafts.length || row.status !== '生效中' || !!filters.sync)"
            >{{ row.drafts.length ? '查看草稿' : '查看计划' }}</ElButton
          >
          <ElButton
            link
            type="primary"
            @click="row.plan ? planFor(row.id, row.plan) : patientPlan(row.id).open()"
            >{{ row.plan ? '调整方案' : patientPlan(row.id).label }}</ElButton
          >
          <ElButton link type="primary" @click="ui.routineId = row.id">调整作息</ElButton>
        </template></ElTableColumn
      >
    </CareGrid>
    <PlanWorkspace v-if="viewId" :initial="viewId" :long-term="longTerm" @close="viewId = 0" />
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { useCarePage, deviceName, timeList, needsTaskAction } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  import PersonLabel from '../modules/PersonLabel.vue'
  import PlanWorkspace from './PlanWorkspace.vue'
  import { matchesPatient } from '../services'
  import type { Medicine } from '../api'
  defineOptions({ name: 'CarePlans' })
  const { restored, state, grid, primary, planFor, patientPlan, can, tasksFor, schedules, ui } =
    useCarePage()
  const route = useRoute()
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
    sync: String(route.query.sync || '')
  })
  if (restored) Object.assign(filters, restored.filters)
  const viewId = ref(0),
    longTerm = ref(false)
  function view(id: number, shelf: boolean) {
    longTerm.value = shelf || !schedules(id).length
    viewId.value = id
  }
  function filter(key: string, sync = '') {
    filters.status = key
    filters.sync = sync
  }
  const stats = computed<{ name: string; key: string; n: number; sync?: string; tone?: string }[]>(
    () => {
      const people = state.value.patients.filter(
        (p) => !p.archived && matchesPatient(state.value, p, grid.keyword)
      )
      const live = people.map((p) => schedules(p.id)[0]).filter(Boolean)
      const active = live.filter((v) => v.start <= state.value.today).length
      return [
        { name: '全部患者', key: '', n: people.length },
        { name: '生效中', key: '生效中', n: active },
        {
          name: '未开始',
          key: '未开始',
          n: people.filter((p) => schedules(p.id).some((v) => v.start > state.value.today)).length
        },
        {
          name: '同步失败',
          key: '',
          sync: '同步失败',
          tone: 'red',
          n: live.filter((v) => v.sync === '同步失败').length
        },
        {
          name: '无计划',
          key: '无计划',
          n: people.filter(
            (p) =>
              !schedules(p.id).length &&
              !state.value.drafts.some((d) => d.patientId === p.id) &&
              !state.value.versions.some((v) => v.patientId === p.id && v.reason === '停用计划')
          ).length
        },
        {
          name: '有草稿',
          key: '草稿',
          n: people.filter((p) => state.value.drafts.some((d) => d.patientId === p.id)).length
        },
        {
          name: '已停用',
          key: '已停用',
          n: people.filter(
            (p) =>
              !schedules(p.id).length &&
              !state.value.drafts.some((d) => d.patientId === p.id) &&
              state.value.versions.some((v) => v.patientId === p.id && v.reason === '停用计划')
          ).length
        }
      ]
    }
  )
</script>
<style scoped>
  .plan-title {
    text-align: left;
    max-width: 100%;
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
