<template>
  <div class="changes">
    <div class="comparison heading">
      <span>药品</span><span>原方案</span><span>调整后</span><span>处理方式</span>
    </div>
    <div v-for="(row, i) in rows" :key="i" class="change">
      <div class="comparison">
        <div>
          <b>{{ row.next.name }}</b>
          <div class="identity">
            <span class="xz-tag" :class="tones[changeKind(row)]">{{ changeKind(row) }}</span>
            {{ row.next.spec }}
          </div>
        </div>
        <div>
          <template v-if="row.before">
            <small v-if="!row.choice || row.kind === '规格不同' || row.kind === '同名药品'">
              {{ [row.before.spec, row.before.maker, row.before.pack].filter(Boolean).join(' · ') }}
            </small>
            <div>{{ usage(row.before) }}</div>
            <small>{{ timing(row.before) }}</small>
          </template>
          <span v-else class="xz-muted">—</span>
        </div>
        <div>
          <span v-if="row.choice === 'keep'">保留原方案</span>
          <span v-else-if="row.choice === 'omit'" :class="{ stop: row.before }">{{
            row.before ? '停止提醒' : '不加入方案'
          }}</span>
          <template v-else>
            <small v-if="row.kind === '规格不同' || row.kind === '同名药品'">
              {{ [row.next.spec, row.next.maker, row.next.pack].filter(Boolean).join(' · ') }}
            </small>
            <div>{{ usage(normalize(row.next)) }}</div>
            <small>{{ timing(normalize(row.next)) }}</small>
            <ElButton v-if="row.choice" link type="primary" @click="row.expanded = !row.expanded">
              {{ row.expanded ? '收起' : '修改' }}
            </ElButton>
          </template>
        </div>
        <ElSelect
          v-model="row.choice"
          :aria-label="row.next.name + '处理方式'"
          placeholder="请选择"
          @change="row.expanded = row.choice === 'apply' && !row.next.amount"
        >
          <ElOption v-if="row.kind !== '原有'" value="apply" :label="applyLabel(row)" />
          <ElOption v-if="row.before" value="keep" label="保留原药" />
          <ElOption
            v-if="!row.before || row.kind === '原有'"
            value="omit"
            :label="row.before ? '停用' : '不加入'"
          />
        </ElSelect>
      </div>
      <MedicineCard
        v-if="row.expanded && row.choice === 'apply'"
        compact
        v-model="row.next"
        :index="i"
        :routine="routine"
      />
    </div>
  </div>
</template>
<script setup lang="ts">
  import type { Medicine } from '../api'
  import { normalize } from '../planning'
  import { changeKind, type PrescriptionRow } from '../prescriptionPlan'
  import MedicineCard from './MedicineCard.vue'
  defineProps<{ routine: string[] }>()
  const rows = defineModel<PrescriptionRow[]>({ required: true })
  const tones = {
    调整: 'orange',
    沿用: 'blue',
    新增: 'green',
    原有: 'gray',
    规格不同: 'orange',
    同名药品: 'orange'
  }
  function applyLabel(row: PrescriptionRow) {
    if (!row.before) return '加入方案'
    return ['规格不同', '同名药品'].includes(row.kind) ? '替换原药' : '更新原药'
  }
  function usage(m: Medicine) {
    return [
      parseFloat(m.dose) ? '每次 ' + m.dose : '待填写剂量',
      '每日 ' + m.times.length + ' 次',
      m.quantity ? m.quantity + (m.quantityUnit || '盒') : ''
    ]
      .filter(Boolean)
      .join(' · ')
  }
  function timing(m: Medicine) {
    const guides = new Set(m.slots?.map((s) => s.guide) ?? [m.guide])
    return guides.size > 1
      ? m.slots?.map((s) => s.time + ' ' + s.guide).join('、')
      : m.times.join('、') + ' · ' + m.guide
  }
</script>
<style scoped>
  .changes {
    container-type: inline-size;
  }
  .comparison {
    display: grid;
    grid-template-columns: 1fr 1.2fr 1.2fr 128px;
    align-items: center;
    gap: 14px;
    padding: 16px 12px;
  }
  .heading {
    padding-block: 10px;
    background: var(--xz-pale);
    color: var(--xz-soft);
    font-size: 13px;
  }
  .change {
    border-bottom: 1px solid var(--xz-line);
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 5px;
    color: var(--xz-soft);
    font-size: 13px;
  }
  .change .medicine-card {
    margin-top: 0;
  }
  .stop {
    color: var(--xz-red);
  }
  @container (max-width: 660px) {
    .comparison {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 8px;
    }
    .heading {
      display: none;
    }
    .comparison > :nth-child(2)::before {
      content: '原方案';
    }
    .comparison > :nth-child(3)::before {
      content: '调整后';
    }
    .comparison > :nth-child(2),
    .comparison > :nth-child(3) {
      grid-row: 2;
    }
    .comparison > div::before {
      font-size: 12px;
      color: var(--xz-soft);
    }
  }
</style>
