<template>
  <div class="xz-split">
    <h2>作息时间</h2>
    <ElButton v-if="can(803)" type="primary" plain @click="ui.routineId = patient.id">
      调整作息
    </ElButton>
  </div>
  <dl class="xz-routine hours">
    <div v-for="(label, i) in mealLabels" :key="label">
      <dt>{{ label }}</dt>
      <dd>{{ patient.routine[i] || '—' }}</dd>
    </div>
  </dl>
</template>
<script setup lang="ts">
  import type { Person } from '../api'
  import { mealLabels, useCare } from '../model'
  defineProps<{ patient: Person }>()
  const { can, ui } = useCare()
</script>
<style scoped>
  .hours {
    gap: 0;
    padding: 14px 0;
    background: var(--xz-pale);
    border-radius: 8px;
  }

  .hours div {
    padding-left: clamp(14px, 2vw, 30px);
  }

  .hours div + div {
    border-left: 1px solid var(--xz-line);
  }

  dt {
    font-size: 13px;
    color: var(--xz-soft);
  }

  dd {
    font-size: 20px;
    font-weight: 600;
    color: var(--xz-ink);
  }
</style>
