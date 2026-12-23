<template>
  <div class="xz-routine">
    <label v-for="(value, i) in mealLabels" :key="value"
      >{{ value }}
      <ElTimePicker
        v-model="routine[i]"
        :clearable="false"
        :disabled="disabled"
        format="HH:mm"
        value-format="HH:mm"
        :placeholder="value + '时间'"
    /></label>
  </div>
</template>
<script setup lang="ts">
  import { mealLabels } from '../model'
  const routine = defineModel<string[]>({ required: true })
  defineProps<{ disabled?: boolean }>()
</script>
