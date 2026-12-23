<template>
  <CareFrame title="设备管理" hide-title>
    <CareGrid
      section="devices"
      :filters="filters"
      label="设备列表"
      hint="设备编号、别名或患者姓名"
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
      <template #actions
        ><ElButton
          :loading="busy"
          @click="save('devices/manage', { action: 'refresh' }, '设备状态已刷新')"
          >刷新状态</ElButton
        ></template
      >
      <ElTableColumn label="设备 / 编号" min-width="151" fixed="left">
        <template #default="{ row }"
          ><button class="xz-person" @click="showDevice(row.id)">
            <span class="xz-avatar v1"
              ><ElIcon><Headset /></ElIcon
            ></span>
            <span
              ><b>{{ row.alias }}</b
              ><small>{{ row.code }}</small></span
            >
          </button></template
        >
      </ElTableColumn>
      <ElTableColumn label="设备状态" min-width="89"
        ><template #default="{ row }">
          <span :class="['xz-dot', !row.patientId ? 'gray' : row.online ? 'green' : 'orange']">{{
            deviceCategory(row)
          }}</span>
        </template></ElTableColumn
      >
      <ElTableColumn label="绑定患者" min-width="91"
        ><template #default="{ row }">
          <ElButton
            v-if="row.patientId && can(802)"
            type="primary"
            link
            @click="showPatient(row.patientId)"
            >{{ person(row.patientId)?.name }}</ElButton
          >
          <span v-else>{{ person(row.patientId)?.name || '—' }}</span>
        </template></ElTableColumn
      >
      <ElTableColumn label="小程序" min-width="88"
        ><template #default="{ row }">
          <ElButton
            v-if="row.patientId && !row.mini && can(802)"
            link
            type="primary"
            @click="ui.miniDevice = row.id"
            >扫码绑定</ElButton
          >
          <span v-else>{{ row.mini ? '已绑定' : '未绑定' }}</span>
        </template></ElTableColumn
      >
      <ElTableColumn label="电量" min-width="75"
        ><template #default="{ row }">{{
          row.battery == null ? '—' : row.battery + '%'
        }}</template></ElTableColumn
      >
      <ElTableColumn label="WiFi 状态" prop="wifi" min-width="98" />
      <ElTableColumn label="固件版本" prop="version" min-width="92" />
      <ElTableColumn label="绑定日期" min-width="115"
        ><template #default="{ row }">{{ row.bound || '—' }}</template></ElTableColumn
      >
      <ElTableColumn label="操作" fixed="right" width="208"
        ><template #default="{ row }">
          <ElButton type="primary" link @click="showDevice(row.id)">测试</ElButton>
          <ElButton type="primary" link @click="ui.memoryDevice = row.id">记忆体</ElButton>
          <ElButton v-if="row.patientId" link type="primary" @click="binding(row.patientId)"
            >解绑设备</ElButton
          >
          <ElButton v-else-if="can(802)" type="primary" link @click="startIntake(row.id)"
            >患者建档</ElButton
          >
          <ElButton v-else type="primary" link @click="binding(0, row.id)">分配</ElButton>
        </template></ElTableColumn
      >
    </CareGrid>
  </CareFrame>
</template>
<script setup lang="ts">
  import { Headset } from '@element-plus/icons-vue'
  import { useCarePage, deviceCategory } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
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
    showPatient
  } = useCarePage()
  const route = useRoute()
  const filters = reactive({ category: String(route.query.category || ''), mini: '' })
  if (restored) Object.assign(filters, restored.filters)
  const summaries = computed(() => {
    const devices = state.value.devices.filter(
      (d) =>
        [d.code, d.alias, d.sn, d.mac, person(d.patientId)?.name].some((v) =>
          v?.toLowerCase().includes(grid.keyword.toLowerCase())
        ) &&
        (!filters.mini || filters.mini === (d.mini ? '已绑定' : '未绑定'))
    )
    return ['', '在线', '离线', '待分配'].map((name) => ({
      name,
      count: devices.filter((d) => !name || deviceCategory(d) === name).length
    }))
  })
</script>
