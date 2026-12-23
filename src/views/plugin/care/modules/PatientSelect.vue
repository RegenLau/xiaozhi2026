<template>
  <ElSelect
    :model-value="id || undefined"
    @update:model-value="id = $event || 0"
    :disabled="locked"
    filterable
    clearable
    placeholder="选择患者"
  >
    <ElOption
      v-for="p in state.patients.filter((p) => !p.archived || p.id === id)"
      :key="p.id"
      :value="p.id"
      :label="p.name + ' · ' + p.code"
    />
  </ElSelect>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  defineProps<{ locked?: boolean }>()
  const id = defineModel<number>()
  const { state } = useCare()
</script>
