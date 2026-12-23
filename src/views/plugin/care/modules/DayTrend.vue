<template>
  <div class="xz-trend">
    <div class="xz-split"
      ><b>近 7 天依从率 {{ ratio }}</b
      ><div class="xz-line"
        ><span class="xz-dot green">已服用</span><span class="xz-dot red">未服用</span
        ><span class="xz-dot orange">未打卡</span></div
      ></div
    >
    <div class="day-chart">
      <button
        v-for="d in days"
        :key="d.day"
        @click="go('plans', { date: d.day, ...(patientId ? { patientId } : {}) })"
        :title="'已服用 ' + d.taken + ' · 未服用 ' + d.missed + ' · 未打卡 ' + d.unknown"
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
    <small>依从率按已服用次数 ÷ 已到期次数计算，暂停的提醒不计入。点击日期查看明细。</small>
  </div>
</template>
<script setup lang="ts">
  import type { Day } from '../api'
  import { useCare, percent } from '../model'
  const props = defineProps<{ days: Day[]; patientId?: number; ratio?: string }>()
  const { go } = useCare()
  const height = (n: number) => (n / Math.max(1, ...props.days.map((d) => d.due))) * 100 + '%'
</script>
