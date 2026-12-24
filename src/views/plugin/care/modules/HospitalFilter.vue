<template>
  <ElSelect
    v-if="state.platform"
    :model-value="state.hospitalId || undefined"
    class="hospital-filter"
    aria-label="所属医院"
    filterable
    clearable
    placeholder="全部医院"
    :disabled="busy || loading"
    @change="selectHospital"
  >
    <ElOption v-for="h in state.hospitals" :key="h.id" :label="h.name" :value="h.id" />
  </ElSelect>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  const { state, busy, loading, selectHospital } = useCare()
</script>
<style scoped>
  .hospital-filter {
    width: 210px;
    max-width: 100%;
  }
</style>
