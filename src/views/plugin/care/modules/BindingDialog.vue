<template>
  <ElDialog
    :model-value="true"
    :title="original ? '确认解绑设备' : '绑定设备'"
    width="490px"
    :close-on-click-modal="false"
    :show-close="!busy"
    :close-on-press-escape="!busy"
    align-center
    append-to-body
    @close="ui.bind = false"
  >
    <div class="xz-body">
      <template v-if="original">
        <p>解绑后设备仍归属原医院，可重新分配给本院患者。</p>
        <dl class="xz-facts">
          <dt>设备编号</dt><dd>{{ original.mac || original.code }}</dd> <dt>绑定患者</dt
          ><dd>{{ person(id)?.name }}</dd>
        </dl>
        <small>此音箱将停止接收该患者的提醒，小程序关联与记忆不会转给下一位患者。</small>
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
              v-for="p in state.patients.filter(
                (p) =>
                  !p.archived && !p.primary && p.hospitalId === device(ui.preselected)?.hospitalId
              )"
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
      <ElButton :disabled="busy" @click="ui.bind = false">取消</ElButton>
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
    const saved = original
      ? await save('patient/unbind', { id: id.value }, '已解绑设备，音箱已回到待分配列表')
      : await save('devices/bind', { patientId: id.value, ...form.value }, '已绑定设备')
    if (saved) {
      ui.bind = false
      ui.deviceDetail = false
    }
  }
</script>
