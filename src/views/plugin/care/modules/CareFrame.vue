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
      <DetailHeading
        v-if="backTitle"
        class="mb-3"
        :title="title"
        :back-label="'返回' + backTitle"
        @back="back"
      />
      <h1 v-else-if="hideTitle" class="sr-only">{{ title }}</h1>
      <div v-else class="xz-top">
        <div class="xz-line">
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
    </template>
  </div>
</template>
<script setup lang="ts">
  import { useCare, displayDay } from '../model'
  import DetailHeading from './DetailHeading.vue'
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
  defineProps<{ title: string; hideTitle?: boolean }>()
  const { backTitle, back, ui, state, error, loading, refresh } = useCare()
</script>
