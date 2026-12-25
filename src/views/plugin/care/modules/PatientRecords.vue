<template>
  <div v-if="mode === 'rx'">
    <h2>
      处方记录 <span class="xz-count">{{ rows.length }}</span>
    </h2>
    <ElEmpty v-if="!rows.length" description="暂无处方记录" :image-size="76" />
    <div v-if="rows.length" class="rx-list">
      <div v-for="r in rows" :key="r.number" class="xz-split xz-record">
        <div>
          <b>{{ r.number }}</b>
          <span v-if="prescriptionStatus(r)" class="xz-tag ml-2 gray">{{
            prescriptionStatus(r)
          }}</span>
          <small>{{ displayLabel(r.source) }} · {{ r.actor }} · {{ r.at }}</small>
        </div>
        <PrescriptionLink :id="p.id" :number="r.number" />
      </div>
    </div>
  </div>
  <div v-else>
    <ElTimeline class="mt-4"
      ><ElTimelineItem v-for="(r, i) in events" :key="i" :timestamp="r.at" placement="top"
        ><b>{{ r.actor }}</b> · {{ r.text }}</ElTimelineItem
      ></ElTimeline
    >
    <ElEmpty v-if="!events.length" description="当前权限内暂无服务记录" />
  </div>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { useCare } from '../model'
  import type { Person } from '../api'
  import PrescriptionLink from './PrescriptionLink.vue'
  const props = defineProps<{ p: Person; mode: 'rx' | 'history' }>()
  const { state, prescriptionsFor, prescriptionStatus } = useCare()
  const rows = computed(() => prescriptionsFor(props.p.id))
  const events = computed(() =>
    state.value.timeline
      .filter((v) => v.patientId === props.p.id)
      .sort((a, b) => b.at.localeCompare(a.at))
  )
</script>
<style scoped>
  .rx-list {
    margin-top: 8px;
  }
</style>
