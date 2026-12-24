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
      <ElDialog
        v-if="chooseFor"
        :model-value="true"
        title="选择所属医院"
        width="min(420px, 92vw)"
        @close="closeSelection"
      >
        <ElSelect v-model="selected" placeholder="请选择医院" filterable aria-label="选择所属医院">
          <ElOption
            v-for="h in state.hospitals"
            :key="h.id"
            :value="h.id"
            :disabled="h.status !== 1"
            :label="h.name"
          />
        </ElSelect>
        <template #footer
          ><ElButton @click="closeSelection">取消</ElButton
          ><ElButton type="primary" :disabled="!selected" :loading="loading" @click="proceed"
            >继续</ElButton
          ></template
        >
      </ElDialog>
      <RoutineDialog v-if="ui.routineId" />
      <PatientDrawer v-if="ui.drawer" />
      <PatientEdit v-if="ui.editing" />
      <PatientIntake v-if="ui.intake" />
      <BindingDialog v-if="ui.bind" />
      <DeviceDialogs v-if="ui.deviceDetail || ui.miniDevice || ui.memoryDevice || ui.testDevice" />
    </template>
  </div>
</template>
<script setup lang="ts">
  import { useCare, displayDay } from '../model'
  import DetailHeading from './DetailHeading.vue'
  import RoutineDialog from './RoutineDialog.vue'
  import PatientDrawer from './PatientDrawer.vue'
  import PatientEdit from './PatientEdit.vue'
  import PatientIntake from './PatientIntake.vue'
  import BindingDialog from './BindingDialog.vue'
  import DeviceDialogs from './DeviceDialogs.vue'
  defineProps<{ title: string; hideTitle?: boolean }>()
  const {
    backTitle,
    back,
    ui,
    state,
    error,
    loading,
    refresh,
    chooseFor,
    selectHospital,
    startIntake,
    editDevice
  } = useCare()
  const selected = ref<number>()
  function closeSelection() {
    chooseFor.value = ''
    selected.value = undefined
  }
  async function proceed() {
    const action = chooseFor.value
    await selectHospital(selected.value)
    closeSelection()
    if (error.value || !state.value.hospitalId) return
    if (action === '患者') startIntake()
    else editDevice()
  }
</script>
