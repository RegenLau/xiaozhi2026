<template>
  <ElDialog
    title="调整患者作息"
    :model-value="true"
    width="620px"
    align-center
    append-to-body
    @close="ui.routineId = 0"
  >
    <div class="xz-body"
      ><b>{{ person(id)?.name }}</b
      ><RoutineFields v-model="routine" class="mt-4" />
      <p class="xz-hint">同步更新关联作息的提醒，固定时间和已执行记录保持不变。</p>
      <div v-for="p in schedules(id)" :key="p.id" class="xz-record"
        ><b>提醒时间变化</b>
        <p v-for="m in p.meds" :key="m.name + m.times.join()"
          >{{ m.name }} {{ m.times.join('、') }} →
          {{ m.slots?.map((s) => slotTime(routine, s) || '跨日').join('、') }}</p
        ></div
      >
    </div>
    <template #footer
      ><ElButton @click="ui.routineId = 0">取消</ElButton
      ><ElButton type="primary" :loading="busy" @click="submit">保存作息</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { useCare, slotTime } from '../model'
  import RoutineFields from './RoutineFields.vue'
  const { state, ui, save, person, busy, schedules } = useCare()
  const id = ui.routineId,
    routine = ref([...person(id)!.routine])
  const body = computed(() => ({
    id,
    action: 'routine' as const,
    routine: routine.value,
    start: state.value.today
  }))
  async function submit() {
    if (await save('patients/manage', body.value, '患者作息已更新')) ui.routineId = 0
  }
</script>
