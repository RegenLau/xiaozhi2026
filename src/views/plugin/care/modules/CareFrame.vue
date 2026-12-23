<template>
  <div
    class="xz"
    :class="{ 'care-page': title !== '工作台' && title !== '患者档案' && title !== '患者详情' }"
    v-loading="loading"
  >
    <div v-if="error" class="xz-box"
      ><ElResult icon="warning" title="未能读取用药数据"
        ><template #extra
          ><ElButton type="primary" @click="refresh()">重新加载</ElButton></template
        ></ElResult
      ></div
    >
    <template v-else-if="state">
      <div class="xz-top">
        <div class="xz-line">
          <ElButton v-if="returnPoint" text @click="back">← 返回{{ returnPoint.title }}</ElButton>
          <h1>{{ title }}</h1>
          <span class="xz-muted" v-if="title === '工作台'"
            >{{ displayDay(state.today) }} · {{ state.clock }}</span
          >
        </div>
        <div class="xz-line xz-actions"><slot name="actions" /></div>
      </div>
      <slot />
      <RoutineDialog v-if="ui.routineId" />
      <ImportDialog v-if="ui.importType" />
      <PatientDrawer v-if="ui.drawer" />
      <PatientEdit v-if="ui.editing" />
      <PatientIntake v-if="ui.intake" />
      <BindingDialog v-if="ui.bind" />
      <DeviceDialogs v-if="ui.deviceForm || ui.deviceDetail" />
      <PlanEdit v-if="ui.plan" />
      <TaskDialog v-if="ui.taskType" />
      <ServiceDialog v-if="ui.service" :key="ui.service + ui.itemId" />
      <ConsentHistory v-if="ui.agreementId" />
    </template>
  </div>
</template>
<script setup lang="ts">
  import { useCare, displayDay } from '../model'
  import RoutineDialog from './RoutineDialog.vue'
  import ImportDialog from './ImportDialog.vue'
  import PatientDrawer from './PatientDrawer.vue'
  import PatientEdit from './PatientEdit.vue'
  import PatientIntake from './PatientIntake.vue'
  import BindingDialog from './BindingDialog.vue'
  import DeviceDialogs from './DeviceDialogs.vue'
  import PlanEdit from './PlanEdit.vue'
  import TaskDialog from './TaskDialog.vue'
  import ServiceDialog from './ServiceDialog.vue'
  import ConsentHistory from './ConsentHistory.vue'
  defineProps<{ title: string }>()
  const { returnPoint, back, ui, state, error, loading, refresh } = useCare()
</script>
