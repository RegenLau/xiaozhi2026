<template>
  <div class="medicine-list">
    <table aria-label="用药明细">
      <thead>
        <tr>
          <th>药品名称</th><th>单次用量</th><th>服用频次</th><th>提醒时间</th><th>服用要求</th
          ><th>操作</th>
        </tr>
      </thead>
      <tbody v-for="({ med, groups, report, low }, index) in rows" :key="index + drugKey(med)">
        <tr v-for="(group, line) in groups" :key="line">
          <td v-if="!line" :rowspan="groups.length">
            <b>{{ med.name }}</b>
            <small v-if="med.spec">{{ med.spec }}</small>
            <button v-if="report || low" type="button" class="stock" @click="shortage(med, report)">
              {{
                report
                  ? '缺药 · ' + report.status
                  : '余量偏低 · 剩 ' + med.remaining + ' ' + med.stockUnit
              }}
              <ElIcon><ArrowRight /></ElIcon>
            </button>
          </td>
          <td v-if="!line" :rowspan="groups.length"
            ><b>{{ med.dose }}</b></td
          >
          <td v-if="!line" :rowspan="groups.length">每日 {{ med.times.length }} 次</td>
          <td
            ><div class="times"
              ><span v-for="time in group.times" :key="time">{{ time }}</span></div
            ></td
          >
          <td>{{ group.guide }}</td>
          <td v-if="!line" :rowspan="groups.length">
            <div class="xz-line">
              <ElButton link type="primary" @click="planFor(plan.patientId, plan, 0, index)"
                >编辑</ElButton
              >
              <ElDropdown trigger="click" placement="bottom-end">
                <ElButton link type="primary" :aria-label="med.name + '更多操作'"
                  >更多<ElIcon><ArrowDown /></ElIcon
                ></ElButton>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem @click="detail = med">药品详情</ElDropdownItem>
                    <ElDropdownItem v-if="can(807)" @click="shortage(med, report)">{{
                      report ? '查看缺药上报' : '登记缺药'
                    }}</ElDropdownItem>
                    <ElDropdownItem divided @click="emit('stop', index)"
                      ><span class="text-danger">停用此药</span></ElDropdownItem
                    >
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <ElDialog
      :model-value="!!detail"
      title="药品详情"
      width="460px"
      append-to-body
      @close="detail = undefined"
    >
      <div v-if="detail" class="xz-body">
        <b class="xz-big">{{ detail.name }}</b>
        <dl class="drug-details">
          <dt>规格</dt><dd>{{ detail.spec || '未填写' }}</dd> <dt>厂家</dt
          ><dd>{{ displayLabel(detail.maker) || '未填写' }}</dd> <dt>包装</dt
          ><dd>{{ detail.pack || '未填写' }}</dd> <dt>登记余量</dt
          ><dd>{{
            detail.remaining == null
              ? '未填写'
              : detail.remaining + ' ' + (detail.stockUnit || detail.unit || '')
          }}</dd>
        </dl>
      </div>
    </ElDialog>
  </div>
</template>
<script setup lang="ts">
  import { ArrowDown, ArrowRight } from '@element-plus/icons-vue'
  import type { Medicine, Plan, Stock } from '../api'
  import { drugKey, lowStock, useCare } from '../model'
  import { displayLabel } from '../services'
  const props = defineProps<{ plan: Plan }>()
  const emit = defineEmits<{ stop: [index: number] }>()
  const { state, can, planFor, openService } = useCare()
  const detail = ref<Medicine>()
  const rows = computed(() =>
    props.plan.meds.map((med) => {
      const groups: { guide: string; times: string[] }[] = []
      for (const time of med.times) {
        const guide = med.slots?.find((s) => s.time === time)?.guide || med.guide || '—'
        const last = groups.at(-1)
        if (last?.guide === guide) last.times.push(time)
        else groups.push({ guide, times: [time] })
      }
      const report = can(807)
        ? state.value.shortages.find(
            (r) =>
              r.patientId === props.plan.patientId &&
              r.planId === props.plan.id &&
              r.key === drugKey(med) &&
              r.status !== '已处理'
          )
        : undefined
      return { med, groups, report, low: can(807) && lowStock(state.value, props.plan, med) }
    })
  )
  function shortage(med: Medicine, report?: Stock) {
    openService(
      'shortages',
      props.plan.patientId,
      report?.id || 0,
      med.name,
      '',
      drugKey(med),
      props.plan.id
    )
  }
</script>
<style scoped lang="scss">
  .medicine-list {
    overflow-x: auto;
    margin-top: 16px;
    border-radius: 7px 7px 0 0;
  }
  table {
    width: 100%;
    min-width: 640px;
    text-align: left;
    table-layout: fixed;
    border-collapse: collapse;
  }
  th,
  td {
    padding: 12px 14px;
    vertical-align: middle;
  }
  th {
    background: var(--xz-pale);
    color: var(--xz-soft);
    font-weight: 500;
    font-size: 13px;
    padding-block: 9px;
    white-space: nowrap;
  }
  th:first-child {
    width: 25%;
  }
  th:nth-child(2),
  th:nth-child(3) {
    width: 13%;
  }
  th:nth-child(5) {
    width: 14%;
  }
  th:last-child {
    width: 120px;
  }
  tbody {
    border-bottom: 1px solid var(--xz-line);
  }
  td:not([rowspan]) {
    padding-block: 6px;
  }
  tr:first-child td {
    padding-top: 13px;
  }
  tr:last-child td {
    padding-bottom: 13px;
  }
  .times {
    display: flex;
    flex-wrap: wrap;
    gap: 1px 14px;
    span {
      white-space: nowrap;
    }
  }
  .stock {
    color: var(--xz-orange);
    display: inline-flex;
    align-items: center;
    font-size: 13px;
    gap: 4px;
    &:hover {
      text-decoration: underline;
    }
  }
  .drug-details {
    display: grid;
    grid-template-columns: 84px 1fr;
    gap: 12px;
    margin-top: 16px;
  }
  dt {
    color: var(--xz-soft);
  }
  @container plan-area (max-width: 900px) {
    th,
    td {
      padding-inline: 9px;
    }
    th:first-child {
      width: 22%;
    }
    th:last-child {
      width: 111px;
    }
    .times {
      column-gap: 9px;
    }
  }
</style>
