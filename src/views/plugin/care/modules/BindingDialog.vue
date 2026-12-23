<template>
  <ElDialog
    :model-value="true"
    :title="original ? '解绑设备' : '绑定设备'"
    width="490px"
    :close-on-click-modal="false"
    align-center
    append-to-body
    @close="ui.bind = false"
  >
    <div class="xz-body">
      <template v-if="original">
        <b>{{ person(id)?.name }} · {{ original.alias }} · {{ original.code }}</b>
        <p class="xz-hint mt-4"
          >解绑后此音箱不再接收该患者的提醒。患者档案和历史记录保留，原小程序关联和记忆不会转给下一位患者。</p
        >
      </template>
      <template v-else>
        <b v-if="ui.bindId">{{ [person(id)?.name, person(id)?.rx].filter(Boolean).join(' · ') }}</b>
        <template v-else>
          <b>{{ device(ui.preselected)?.code }}</b>
          <ElSelect
            :model-value="id || undefined"
            filterable
            default-first-option
            aria-label="选择患者"
            placeholder="选择未绑定设备的患者"
            no-data-text="暂无未绑定设备的患者"
            class="mt-3"
            @change="id = $event"
          >
            <ElOption
              v-for="p in state.patients.filter((p) => !p.archived && !p.primary)"
              :key="p.id"
              :value="p.id"
              :label="[p.name, p.rx].filter(Boolean).join(' · ')"
            />
          </ElSelect>
        </template>
        <EquipmentSelect v-if="id" v-model="form" :patient-id="id" :locked-ids="[ui.preselected]" />
      </template>
    </div>
    <template #footer>
      <ElButton @click="ui.bind = false">取消</ElButton>
      <ElButton
        :type="original ? 'danger' : 'primary'"
        :disabled="!id || (!original && !form.primary)"
        :loading="busy"
        @click="submit"
        >{{ original ? '确认解绑' : '保存绑定' }}</ElButton
      >
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  import EquipmentSelect from './EquipmentSelect.vue'
  const { ui, state, person, device, busy, save, primary } = useCare()
  const id = ref(ui.bindId)
  const original = primary(ui.bindId)
  const form = ref({ primary: ui.preselected, devices: ui.preselected ? [ui.preselected] : [] })
  async function submit() {
    if (
      await save(
        'devices/bind',
        { patientId: id.value, ...form.value },
        original ? '已解绑设备' : '已绑定设备'
      )
    ) {
      ui.bind = false
      ui.deviceDetail = false
    }
  }
</script>
