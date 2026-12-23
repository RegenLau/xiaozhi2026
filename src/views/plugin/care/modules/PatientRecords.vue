<template>
  <div v-if="mode === 'rx'">
    <div class="xz-split">
      <h2
        >处方记录 <span class="xz-count">{{ rows.length }}</span></h2
      >
      <ElButton v-if="editable" type="primary" :icon="Plus" @click="start()">新增处方</ElButton>
    </div>
    <ElEmpty v-if="!rows.length" description="暂无处方记录" :image-size="76" />

    <div v-for="r in rows" :key="r.number" class="xz-split xz-record">
      <div>
        <b>{{ r.number }}</b>
        <span
          v-if="prescriptionStatus(r)"
          class="xz-tag ml-2"
          :class="r.storedOnly ? 'gray' : 'blue'"
          >{{ prescriptionStatus(r) }}</span
        >
        <small>{{ displayLabel(r.source) }} · {{ r.actor }} · {{ r.at }}</small>
      </div>
      <div class="xz-line">
        <PrescriptionLink :id="p.id" :number="r.number" />
        <ElButton v-if="editable && r.storedOnly" link type="primary" @click="start(r)"
          >用于调整方案</ElButton
        >
      </div>
    </div>
    <PrescriptionIntake
      v-if="intake"
      :patient="p"
      :record="intake.record"
      @close="intake = undefined"
    />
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
  import { Plus } from '@element-plus/icons-vue'
  import type { Person, Prescription } from '../api'
  import PrescriptionLink from './PrescriptionLink.vue'
  import PrescriptionIntake from './PrescriptionIntake.vue'
  const props = defineProps<{ p: Person; mode: 'rx' | 'history' }>()
  const { state, prescriptionsFor, prescriptionStatus, can } = useCare()
  const editable = computed(() => can(802) && can(803) && !props.p.archived)
  const intake = ref<{ record?: Prescription }>()
  function start(record?: Prescription) {
    intake.value = { record }
  }
  watch(
    () => props.p.id,
    () => {
      intake.value = undefined
    }
  )
  const rows = computed(() => prescriptionsFor(props.p.id))
  const events = computed(() =>
    state.value.timeline
      .filter((v) => v.patientId === props.p.id)
      .sort((a, b) => b.at.localeCompare(a.at))
  )
</script>
