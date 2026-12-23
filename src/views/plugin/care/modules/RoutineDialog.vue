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
      <p class="xz-hint"
        >将更新档案和当前及后续计划中关联作息的提醒，固定时间和已执行记录不变。变更的计划需要在「长期方案与草稿」中查看下发回执。</p
      >
      <div v-for="p in schedules(id)" :key="p.id" class="xz-record"
        ><b>{{ p.title }} · 第 {{ p.version }} 版</b>
        <p v-for="m in p.meds" :key="m.name + m.times.join()"
          >{{ m.name }} {{ m.times.join('、') }} →
          {{ m.slots?.map((s) => slotTime(routine, s) || '跨日').join('、') }}</p
        ></div
      >
      <div class="xz-line mt-3"
        ><b>计划生效日</b
        ><ElRadioGroup v-model="start"
          ><ElRadioButton :value="state.today">今天</ElRadioButton
          ><ElRadioButton :value="dayShift(state.today, 1)">明天</ElRadioButton></ElRadioGroup
        ></div
      >
      <ChangeImpact
        v-if="schedules(id).length"
        v-model="skip"
        :body="body"
        :exceptions="
          schedules(id)
            .flatMap((v) => state.planImpact[v.id].exceptions)
            .filter((s) => s.date >= start)
        "
        @valid="valid = $event"
      />
    </div>
    <template #footer
      ><ElButton @click="ui.routineId = 0">取消</ElButton
      ><ElButton type="primary" :disabled="!valid" :loading="busy" @click="submit"
        >保存作息</ElButton
      ></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import ChangeImpact from './ChangeImpact.vue'
  import { useCare, slotTime, dayShift } from '../model'
  import RoutineFields from './RoutineFields.vue'
  const { state, ui, save, person, busy, schedules } = useCare()
  const id = ui.routineId,
    routine = ref([...person(id)!.routine])
  const start = ref(state.value.today),
    skip = ref<string[]>([]),
    valid = ref(!schedules(id).length)
  const body = computed(() => ({
    id,
    action: 'routine' as const,
    routine: routine.value,
    start: start.value,
    skip: skip.value
  }))
  async function submit() {
    if (await save('patients/manage', body.value, '患者作息已更新')) ui.routineId = 0
  }
</script>
