<template>
  <div class="xz-callout">
    <div class="xz-split"
      ><b>{{ label }} · {{ through ? '截至本次，共' : '近' }} {{ rows.length }} 次</b>
      <div v-if="label !== '空腹血糖'" class="xz-line"
        ><span class="xz-dot blue">收缩压</span><span class="xz-dot green">舒张压</span></div
      ><small>{{ unit(label) }}</small></div
    >
    <svg
      v-if="rows.length"
      viewBox="0 0 480 144"
      width="100%"
      role="img"
      :aria-label="label + '变化趋势'"
    >
      <line
        v-for="v in [24, 62, 100]"
        :key="v"
        x1="18"
        x2="462"
        :y1="v"
        :y2="v"
        stroke="var(--xz-line)"
        stroke-dasharray="5 3"
      />
      <g v-for="(line, i) in series" :key="i" :color="i ? 'var(--xz-green)' : 'var(--xz-blue)'">
        <polyline
          :points="line.map((v, j) => x(j) + ',' + y(v)).join(' ')"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
        />
        <g v-for="(v, j) in line" :key="j">
          <circle :cx="x(j)" :cy="y(v)" r="4" fill="currentColor" />
          <text
            :x="x(j)"
            :y="y(v) + (i ? 16 : -9)"
            font-size="12"
            fill="currentColor"
            text-anchor="middle"
          >
            {{ v }}
          </text>
        </g>
      </g>
      <text
        v-for="(r, i) in rows"
        :key="r.id"
        :x="x(i)"
        y="137"
        text-anchor="middle"
        fill="var(--xz-soft)"
        font-size="11"
      >
        {{ r.at.slice(5, 10) }}
      </text>
    </svg>
    <p v-else class="xz-hint">暂无该项测量记录</p>
  </div>
</template>
<script setup lang="ts">
  import { unit } from '../services'
  import { useCare } from '../model'
  const props = defineProps<{ patientId: number; label: string; through?: number }>()
  const { state } = useCare()
  const rows = computed(() => {
    const history = state.value.health.filter(
      (r) => r.patientId === props.patientId && r.label === props.label
    )
    const start = props.through == null ? 0 : history.findIndex((r) => r.id === props.through)
    return start < 0 ? [] : history.slice(start, start + 7).reverse()
  })
  const series = computed(() =>
    Array.from({ length: props.label === '空腹血糖' ? 1 : 2 }, (_, i) =>
      rows.value.map((r) => Number(r.value.split('/')[i]))
    )
  )
  const x = (i: number) =>
    rows.value.length === 1 ? 240 : 24 + (432 * i) / (rows.value.length - 1)
  function y(value: number) {
    const all = series.value.flat(),
      min = Math.min(...all),
      max = Math.max(...all)
    return max === min ? 64 : 100 - (76 * (value - min)) / (max - min)
  }
</script>
