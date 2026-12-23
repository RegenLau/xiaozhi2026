<template>
  <div v-if="p" class="profile-cols">
    <section v-if="can(806)">
      <div class="xz-split"
        ><h2>慢病指标</h2
        ><div>
          <ElButton type="primary" link @click="go('health', { patientId: id })">全部记录</ElButton>
          <ElButton type="primary" v-if="!p.archived" @click="openService('health', id)"
            >新增指标</ElButton
          ></div
        ></div
      >
      <ElRadioGroup v-model="label" class="my-4"
        ><ElRadioButton v-for="name in labels" :key="name" :value="name">{{
          name
        }}</ElRadioButton></ElRadioGroup
      >
      <HealthTrend :patient-id="id" :label="label" />
      <div
        class="xz-record xz-split"
        v-for="r in readings.filter((h) => h.label === label).slice(0, 5)"
        :key="r.id"
      >
        <div
          ><b>{{ r.value }} {{ unit(r.label) }}</b
          ><small>{{ r.at.slice(0, 10) }} · {{ r.source }}</small></div
        >
        <ElButton link type="primary" @click="openService('health', id, r.id)"
          >{{ r.status }} ›</ElButton
        >
      </div>
    </section>
    <section v-if="can(807)">
      <div class="xz-split"
        ><h2>缺药上报</h2
        ><div>
          <ElButton type="primary" link @click="go('shortages', { patientId: id })"
            >全部上报</ElButton
          >
          <ElButton type="primary" plain v-if="!p.archived" @click="openService('shortages', id)"
            >登记缺药</ElButton
          ></div
        ></div
      >
      <div class="xz-record" v-for="r in reports" :key="r.id">
        <div class="xz-split"
          ><b>{{ r.drug }}</b>
          <ElButton type="primary" link @click="openService('shortages', id, r.id)"
            >{{ r.status }} ›</ElButton
          ></div
        >
        <p>剩余 {{ r.remaining }} · 预计可用 {{ r.days }} 天</p
        ><small>{{ r.at }} · {{ r.source }}</small>
        <p v-if="r.note">{{ r.handler }} · {{ r.note }}</p>
      </div>
      <ElEmpty v-if="!reports.length" description="暂无缺药上报" :image-size="75" />
    </section>
  </div>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  import { unit, labels } from '../services'
  import HealthTrend from '../health/HealthTrend.vue'
  const props = defineProps<{ id: number }>()
  const { state, person, go, openService, can } = useCare()
  const p = computed(() => person(props.id))
  const readings = computed(() => state.value.health.filter((r) => r.patientId === props.id))
  const label = ref(readings.value[0]?.label || labels[0])
  const reports = computed(() => state.value.shortages.filter((r) => r.patientId === props.id))
</script>
