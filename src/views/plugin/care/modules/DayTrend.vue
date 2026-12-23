<template>
  <div class="xz-trend">
    <div class="xz-split"
      ><b>近 7 天服药情况</b
      ><div class="xz-line"
        ><span class="xz-dot green">已服用</span><span class="xz-dot red">未服用</span
        ><span class="xz-dot orange">待确认</span></div
      ></div
    >
    <div class="day-chart">
      <button
        v-for="d in days"
        :key="d.day"
        @click="go('tasks', { date: d.day, ...(patientId ? { patientId } : {}) })"
        :title="'已服用 ' + d.taken + ' · 未服用 ' + d.missed + ' · 待确认 ' + d.unknown"
      >
        <b>{{ percent(d.taken, d.due) }}</b>
        <span class="day-bar"
          ><i :style="{ height: height(d.taken), background: 'var(--xz-green)' }"></i
          ><i :style="{ height: height(d.missed), background: 'var(--xz-red)' }"></i
          ><i :style="{ height: height(d.unknown), background: '#eca035' }"></i
        ></span>
        <small>{{ d.day.slice(5).replace('-', '/') }}</small>
      </button>
    </div>
    <small>到期服药率按已服用次数 ÷ 已到期次数计算，排除暂停任务。点日期查看明细。</small>
  </div>
</template>
<script setup lang="ts">
  import type { Day } from '../api'
  import { useCare, percent } from '../model'
  const props = defineProps<{ days: Day[]; patientId?: number }>()
  const { go } = useCare()
  const height = (n: number) => (n / Math.max(1, ...props.days.map((d) => d.due))) * 100 + '%'
</script>
