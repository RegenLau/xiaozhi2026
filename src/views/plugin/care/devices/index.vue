<template>
  <CareFrame title="设备管理" hide-title>
    <CareGrid
      ref="list"
      section="devices"
      :filters="filters"
      label="设备列表"
      hint="设备名称、MAC、编号或患者姓名"
      unit="台"
      @reset="Object.assign(filters, { category: '', mini: '' })"
    >
      <template #tabs>
        <button
          v-for="g in summaries"
          :key="g.name"
          :aria-pressed="filters.category === g.name"
          @click="filters.category = g.name"
        >
          {{ g.name || '全部设备' }} <span>{{ g.count }}</span>
        </button>
      </template>
      <template #filter>
        <ElFormItem label="小程序绑定"
          ><ElSelect v-model="filters.mini" clearable placeholder="全部"
            ><ElOption v-for="s in ['已绑定', '未绑定']" :key="s" :value="s" /></ElSelect
        ></ElFormItem>
      </template>
      <template #actions>
        <ElButton v-if="can(805)" type="primary" :icon="Plus" :disabled="busy" @click="editDevice()"
          >添加设备</ElButton
        >
        <ElButton
          :loading="busy"
          @click="save('devices/manage', { action: 'refresh' }, '设备状态已刷新')"
          >刷新状态</ElButton
        >
      </template>
      <ElTableColumn label="设备名称 / MAC" min-width="198" fixed="left">
        <template #default="{ row }">
          <div class="device-info">
            <button class="xz-person" @click="showDevice(row.id)">
              <span class="xz-avatar v1"
                ><ElIcon><Headset /></ElIcon
              ></span>
              <span
                ><b>{{ row.alias }}</b
                ><small>{{ row.mac || '—' }}</small></span
              >
            </button>
            <ElButton
              v-if="can(805) && row.hospitalId"
              link
              :icon="EditPen"
              title="修改设备名称"
              :aria-label="'修改设备名称，' + row.alias"
              @click="editDevice(row.id)"
            />
          </div>
        </template>
      </ElTableColumn>
      <ElTableColumn v-if="state.platform" label="所属医院" min-width="178" show-overflow-tooltip>
        <template #default="{ row }">{{ hospitalName(row.hospitalId) }}</template></ElTableColumn
      >
      <ElTableColumn label="设备状态" min-width="80"
        ><template #default="{ row }">
          <span :class="['xz-dot', !row.patientId ? 'gray' : row.online ? 'green' : 'orange']">{{
            deviceCategory(row)
          }}</span>
        </template></ElTableColumn
      >
      <ElTableColumn
        :label="state.platform ? '患者 / 绑定日期' : '绑定患者'"
        :min-width="state.platform ? 120 : 82"
        ><template #default="{ row }">
          <ElButton
            v-if="row.patientId && can(802)"
            type="primary"
            link
            @click="showPatient(row.patientId)"
            >{{ person(row.patientId)?.name }}</ElButton
          >
          <span v-else>{{ person(row.patientId)?.name || '—' }}</span>
          <small class="block xz-muted" v-if="state.platform && row.bound">{{ row.bound }}</small>
        </template></ElTableColumn
      >
      <ElTableColumn label="小程序绑定" min-width="96">
        <template #default="{ row }">
          <span :class="row.mini ? '' : 'xz-muted'">{{ row.mini ? '已绑定' : '未绑定' }}</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="电量" min-width="60">
        <template #default="{ row }">
          <span :class="{ 'xz-warn': row.battery != null && row.battery <= 20 }">
            {{ row.battery == null ? '—' : row.battery + '%' }}
          </span>
        </template>
      </ElTableColumn>
      <ElTableColumn
        :label="state.platform ? 'WiFi / 固件' : 'WiFi 状态'"
        :min-width="state.platform ? 100 : 85"
      >
        <template #default="{ row }"
          >{{ row.wifi
          }}<small v-if="state.platform" class="block xz-muted">{{ row.version }}</small></template
        >
      </ElTableColumn>
      <ElTableColumn v-if="!state.platform" label="固件版本" prop="version" min-width="78" />
      <ElTableColumn v-if="!state.platform" label="绑定日期" min-width="103"
        ><template #default="{ row }">{{ row.bound || '—' }}</template></ElTableColumn
      >
      <ElTableColumn label="操作" fixed="right" :width="state.platform ? 262 : 180"
        ><template #default="{ row }">
          <span v-if="!row.hospitalId" class="xz-muted">等待医院添加</span>
          <template v-else>
            <ElButton type="primary" link @click="ui.testDevice = row.id">测试</ElButton>
            <ElButton type="primary" link @click="ui.memoryDevice = row.id">记忆体</ElButton>
            <ElButton v-if="row.patientId" link type="danger" @click="binding(row.patientId)"
              >解绑设备</ElButton
            >
            <ElButton
              v-else-if="can(802) && availableForIntake(row)"
              type="primary"
              link
              @click="startIntake(row.id)"
              >患者建档</ElButton
            >
            <ElButton v-else-if="!can(802)" type="primary" link @click="binding(0, row.id)"
              >分配</ElButton
            >
            <ElButton
              v-if="state.platform && !row.patientId"
              type="danger"
              link
              :disabled="busy"
              @click="release(row)"
              >解除医院归属</ElButton
            >
          </template>
        </template></ElTableColumn
      >
    </CareGrid>
    <DeviceForm v-if="ui.deviceForm && can(805)" @added="revealAdded" />
  </CareFrame>
</template>
<script setup lang="ts">
  import { matchingDevices } from '../services'
  import { EditPen, Headset, Plus } from '@element-plus/icons-vue'
  import type { Device } from '../api'
  import { useCarePage, deviceCategory, confirmAction, availableForIntake } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  import DeviceForm from './DeviceForm.vue'
  defineOptions({ name: 'CareDevices' })
  const {
    state,
    can,
    ui,
    grid,
    save,
    busy,
    restored,
    person,
    binding,
    startIntake,
    showDevice,
    hospitalName,
    editDevice,
    showPatient
  } = useCarePage()
  const route = useRoute()
  const list = ref<InstanceType<typeof CareGrid>>()
  const filters = reactive({ category: String(route.query.category || ''), mini: '' })
  if (restored) Object.assign(filters, restored.filters)
  async function release(row: Device) {
    const msg =
      '将「' +
      row.alias +
      '」（' +
      row.mac +
      '）从「' +
      hospitalName(row.hospitalId) +
      '」移出。原医院将无法操作这台设备，其他医院可重新添加。原患者档案和历史对话保留在原医院。'
    if (await confirmAction(msg, '解除医院归属', '确认解除'))
      await save('devices/manage', { action: 'release', id: row.id }, '已解除医院归属')
  }
  function revealAdded() {
    if (
      grid.page > 1 ||
      grid.keyword ||
      filters.mini === '已绑定' ||
      (filters.category && filters.category !== '待分配')
    )
      list.value?.reset(true)
  }
  watch(
    () => state.value?.hospitalId,
    (id) => {
      if (id && filters.category === '未归属') filters.category = ''
    }
  )
  const summaries = computed(() => {
    const devices = matchingDevices(state.value, grid.keyword, filters.mini)
    return [
      '',
      '在线',
      '离线',
      '待分配',
      ...(state.value.platform && !state.value.hospitalId ? ['未归属'] : [])
    ].map((name) => ({
      name,
      count: devices.filter((d) => !name || deviceCategory(d) === name).length
    }))
  })
</script>
<style scoped>
  .device-info {
    display: flex;
    gap: 6px;
    align-items: flex-start;
  }

  .device-info .el-button {
    flex: none;
    width: 24px;
    color: var(--xz-soft);

    --el-component-custom-height: 24px;
  }

  .device-info .el-button:hover {
    color: var(--xz-blue);
  }
</style>
