<template>
  <CareFrame title="设备管理" hide-title>
    <CareGrid
      section="devices"
      :filters="filters"
      label="设备列表"
      hint="设备编号、MAC、别名或患者姓名"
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
      <ElTableColumn label="设备 / 编号" min-width="178" fixed="left">
        <template #default="{ row }"
          ><button class="xz-person" @click="showDevice(row.id)">
            <span class="xz-avatar v1"
              ><ElIcon><Headset /></ElIcon
            ></span>
            <span
              ><b>{{ row.alias }}</b
              ><small>{{ row.code }}</small
              ><small>{{ row.mac }}</small></span
            >
          </button></template
        >
      </ElTableColumn>
      <ElTableColumn label="设备状态" min-width="80"
        ><template #default="{ row }">
          <span :class="['xz-dot', !row.patientId ? 'gray' : row.online ? 'green' : 'orange']">{{
            deviceCategory(row)
          }}</span>
        </template></ElTableColumn
      >
      <ElTableColumn label="绑定患者" min-width="82"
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
      <ElTableColumn label="WiFi 状态" prop="wifi" min-width="85" />
      <ElTableColumn label="固件版本" prop="version" min-width="78" />
      <ElTableColumn label="绑定日期" min-width="103"
        ><template #default="{ row }">{{ row.bound || '—' }}</template></ElTableColumn
      >
      <ElTableColumn label="操作" fixed="right" width="180"
        ><template #default="{ row }">
          <ElButton type="primary" link @click="ui.testDevice = row.id">测试</ElButton>
          <ElButton type="primary" link @click="ui.memoryDevice = row.id">记忆体</ElButton>
          <ElButton v-if="row.patientId" link type="danger" @click="binding(row.patientId)"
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
  import { matchingDevices } from '../services'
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
    const devices = matchingDevices(state.value, grid.keyword, filters.mini)
    return ['', '在线', '离线', '待分配'].map((name) => ({
      name,
      count: devices.filter((d) => !name || deviceCategory(d) === name).length
    }))
  })
</script>
