<template>
  <ElDialog
    title="调整患者作息"
    :model-value="true"
    width="min(620px,94vw)"
    align-center
    append-to-body
    @close="ui.routineId = 0"
  >
    <div class="xz-body"
      ><b>{{ person(id)?.name }}</b
      ><RoutineFields v-model="routine" class="mt-4" />
      <p v-if="invalid" class="xz-warn" role="alert">{{ invalid }}</p>
      <p v-else-if="!linked.length" class="xz-hint">当前没有关联作息的提醒，保存只更新作息时间。</p>
      <template v-else>
        <p class="xz-hint">仅更新关联作息的提醒，固定时间和已执行记录保持不变。</p>
        <div v-if="changed.length" class="xz-record">
          <b>提醒时间变化</b>
          <p v-for="(item, i) in changed" :key="i">
            {{ item.med }} · {{ item.label }} · {{ item.time }} → <b>{{ item.next }}</b>
          </p>
        </div>
      </template>
    </div>
    <template #footer
      ><ElButton @click="ui.routineId = 0">取消</ElButton
      ><ElButton type="primary" :loading="busy" :disabled="!!invalid || !dirty" @click="submit"
        >保存作息</ElButton
      ></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { useCare, slotTime, mealLabels } from '../model'
  import RoutineFields from './RoutineFields.vue'
  const { state, ui, save, person, busy, schedules } = useCare()
  const id = ui.routineId,
    routine = ref([...person(id)!.routine])
  const dirty = computed(() => routine.value.some((v, i) => v !== person(id)?.routine[i]))
  const linked = computed(() =>
    schedules(id).flatMap((plan) =>
      plan.meds.flatMap((med) =>
        (med.slots || [])
          .filter((s) => s.anchor >= 0)
          .map((s) => ({
            med: med.name,
            label: mealLabels[s.anchor],
            time: s.time,
            next: slotTime(routine.value, s)
          }))
      )
    )
  )
  const invalid = computed(() => {
    if (routine.value.some((time, i) => !time || (i > 0 && time <= routine.value[i - 1])))
      return '请按早餐、午餐、晚餐、睡眠的先后顺序设置时间。'
    return linked.value.some((s) => !s.next) ? '关联提醒不能跨日，请调整作息时间。' : ''
  })
  const changed = computed(() => linked.value.filter((s) => s.time !== s.next))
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
