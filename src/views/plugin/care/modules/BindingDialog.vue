<template>
  <ElDialog
    :model-value="true"
    :title="ui.replaceId ? '更换设备' : ui.bindId ? '管理绑定设备' : '分配设备'"
    width="524px"
    :close-on-click-modal="false"
    align-center
    @close="ui.bind = false"
  >
    <div class="xz-body">
      <div v-if="ui.bindId" class="xz-line"
        ><b>{{ person(id)?.name }}</b
        ><span class="xz-muted">{{ person(id)?.code }}</span></div
      >
      <template v-else>
        <div class="xz-split"
          ><b>{{ device(ui.preselected)?.alias }} · {{ device(ui.preselected)?.code }}</b
          ><ElButton v-if="can(802)" type="primary" link @click="createPatient"
            >为新患者建档</ElButton
          ></div
        >
        <span class="xz-label">选择已有患者</span>
        <ElSelect
          :model-value="id || undefined"
          filterable
          placeholder="输入姓名或患者编号"
          @change="selectPatient"
        >
          <ElOption
            v-for="p in state.patients.filter((x) => !x.archived)"
            :key="p.id"
            :label="p.name + ' · ' + p.code"
            :value="p.id"
            :disabled="linked(p.id).some((d) => d.kind === device(ui.preselected)?.kind)"
          />
        </ElSelect>
        <p class="xz-hint">已绑定音箱的患者可从档案更换设备。</p>
      </template>
      <div v-if="ui.replaceId"
        ><div class="xz-label">将替换 {{ device(ui.replaceId)?.code }}</div>
        <ElSelect v-model="replacement" filterable placeholder="选择空闲音箱" @change="swap">
          <ElOption
            v-for="d in state.devices.filter(
              (d) => !d.patientId && d.kind === device(ui.replaceId)?.kind
            )"
            :key="d.id"
            :value="d.id"
            :label="d.code + (d.online ? ' · 在线' : ' · 离线')"
        /></ElSelect>
        <p class="xz-hint"
          >换机后原音箱解绑，清除设备记忆和小程序关联。新设备需重新确认小程序绑定。</p
        >
      </div>
      <EquipmentSelect
        v-else-if="id"
        v-model="form"
        :patient-id="id"
        :locked-ids="ui.preselected ? [ui.preselected] : []"
      />
      <div v-if="id && form.primary !== person(id)?.primary" class="xz-callout mt-3">
        <b
          >变更影响 · {{ device(person(id)?.primary || 0)?.code || '未绑定' }} →
          {{ device(form.primary)?.code || '未绑定' }}</b
        >
        <p v-if="can(803)"
          >{{ schedules(id).length }} 份当前及后续计划 · 今日
          {{ state.tasks.filter((t) => t.patientId === id && t.status === '待提醒').length }}
          条待提醒</p
        >
        <p v-if="unsettled">原音箱有 {{ unsettled }} 条未发消息，发送前会重新检查绑定关系。</p>
      </div>
      <p v-if="ui.plan" class="xz-hint">保存绑定后立即生效，不依赖计划草稿的保存。</p>
    </div>
    <template #footer
      ><ElButton @click="ui.bind = false">取消</ElButton
      ><ElButton
        :loading="busy"
        type="primary"
        :disabled="!id || (!!ui.replaceId && !replacement)"
        @click="submit"
        >保存绑定</ElButton
      ></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import EquipmentSelect from './EquipmentSelect.vue'
  import { useCare, confirmAction } from '../model'
  import { ElMessage } from 'element-plus'
  const { schedules, can, ui, state, person, linked, device, save, busy, startIntake } = useCare()
  function createPatient() {
    ui.bind = false
    startIntake(ui.preselected)
  }
  function selectPatient(n: number) {
    id.value = n
    load()
  }
  const id = ref(ui.bindId)
  const unsettled = computed(() => {
    const current = person(id.value)?.primary
    if (!current || !can(808)) return 0
    return state.value.messages.filter(
      (m) =>
        m.patientId === id.value &&
        m.deviceId === current &&
        ['待推送', '预约中'].includes(m.status)
    ).length
  })
  const form = ref({ devices: [] as number[], primary: 0 })
  function load() {
    const list = linked(id.value).map((d) => d.id)
    if (ui.preselected) list.push(ui.preselected)
    form.value = { devices: list, primary: person(id.value)?.primary || list[0] || 0 }
  }
  const replacement = ref<number>()
  function swap(n: number) {
    load()
    form.value.devices = form.value.devices.map((d) => (d === ui.replaceId ? n : d))
    if (form.value.primary === ui.replaceId) form.value.primary = n
  }
  if (id.value) load()
  async function submit() {
    const { devices, primary } = form.value
    if (ui.preselected && !devices.includes(ui.preselected))
      return ElMessage.warning('请保留本次要分配的设备')
    if (devices.length && !devices.includes(primary)) return ElMessage.warning('请选择提醒音箱')
    const removed = linked(id.value).filter((d) => !devices.includes(d.id))
    if (
      removed.length &&
      !(await confirmAction(
        removed.map((d) => d.code).join('、') +
          ' 将解除绑定，清除该设备的小程序关系和设备记忆。' +
          (devices.length
            ? '后续提醒改由 ' + device(primary)?.code + ' 接收。'
            : '该患者将没有设备接收后续提醒。') +
          '历史任务保持不变。',
        '确认变更绑定',
        '确认变更'
      ))
    )
      return
    if (await save('devices/bind', { ...form.value, patientId: id.value }, '设备绑定已更新'))
      ui.bind = false
  }
</script>
