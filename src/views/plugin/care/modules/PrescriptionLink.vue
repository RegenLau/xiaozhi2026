<template>
  <ElButton type="primary" link @click="open = true"><slot>查看处方</slot></ElButton>
  <ElDialog
    v-model="open"
    :title="number ? '处方详情' : '处方识别记录'"
    width="min(590px,94vw)"
    append-to-body
    destroy-on-close
  >
    <div class="xz-body">
      <template v-if="record">
        <b class="xz-big">{{ number }}</b>
        <small>{{ displayLabel(record.source) }} · {{ record.actor }} · {{ record.at }}</small>
        <p v-if="record.memo">{{ record.memo }}</p>
      </template>
      <div v-if="evidence?.details" class="mt-3">
        <p>{{
          [
            evidence.details.facility,
            evidence.details.department,
            evidence.details.prescriber,
            evidence.details.issued
          ]
            .filter(Boolean)
            .join(' · ')
        }}</p>
        <p v-if="evidence.details.diagnosis">{{ displayLabel(evidence.details.diagnosis) }}</p>
      </div>
      <template v-if="evidence">
        <ElImage
          v-if="evidence.image"
          fit="contain"
          class="prescription-image"
          :src="evidence.image"
          :preview-src-list="[evidence.image]"
          preview-teleported
          alt="处方原图"
        />
        <h3 class="xz-label">原识别结果 · {{ displayLabel(evidence.source) }}</h3>
        <p v-for="(m, i) in evidence.original" :key="i">{{
          [m.name, m.spec, m.dose, m.times.join('、')].filter(Boolean).join(' · ')
        }}</p>
      </template>
    </div>
  </ElDialog>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { useCare } from '../model'
  import type { Plan } from '../api'
  const props = defineProps<{ id: number; number?: string; plan?: Plan }>()
  const { state } = useCare()
  const open = ref(false)
  const record = computed(() =>
    state.value.prescriptions.find((r) => r.patientId === props.id && r.number === props.number)
  )
  const evidence = computed(() => record.value?.evidence || props.plan?.evidence)
</script>
<style scoped>
  .prescription-image {
    display: block;
    width: 100%;
    height: 240px;
    margin-top: 16px;
  }
</style>
