<template>
  <CareFrame title="设备管理" hide-title>
    <CareGrid
      section="devices"
      :filters="filters"
      label="设备列表"
      hint="设备编号、别名或患者姓名"
      unit="台"
      @reset="setFilter()"
    >
      <template #tabs>
        <button
          v-for="v in summaries"
          :key="v.title"
          type="button"
          :aria-pressed="v.active"
          @click="setFilter(v.status, v.bound)"
        >
          {{ v.title }} <span>{{ v.count }}</span>
        </button>
      </template>
      <template #actions>
        <ElButton type="primary" :icon="Plus" @click="editDevice()">新增设备</ElButton>
        <ElButton @click="ui.importType = '设备'">导入设备</ElButton>
        <ElButton @click="save('devices/manage', { action: 'refresh' }, '设备状态已刷新')"
          >刷新状态</ElButton
        >
      </template>
      <template #extra>
        <ElRadioGroup v-model="layout" size="small">
          <ElRadioButton value="list">列表</ElRadioButton>
          <ElRadioButton value="cards">卡片</ElRadioButton>
        </ElRadioGroup>
      </template>
      <template v-if="layout === 'cards'" #cards="{ ids }">
        <DeviceCards :ids="ids" @replace="replaceDevice" />
      </template>
      <template #filter>
        <ElFormItem label="在线状态"
          ><ElSelect v-model="filters.status" clearable placeholder="全部"
            ><ElOption v-for="s in ['在线', '离线']" :key="s" :value="s" :label="s" /></ElSelect
        ></ElFormItem>
        <ElFormItem label="分配状态"
          ><ElSelect v-model="filters.bound" clearable placeholder="全部"
            ><ElOption v-for="s in ['已绑定', '待分配']" :key="s" :value="s" :label="s" /></ElSelect
        ></ElFormItem>
      </template>
      <ElTableColumn label="设备 / 编号" min-width="165"
        ><template #default="{ row }"
          ><button class="xz-person" @click="showDevice(row.id)"
            ><span class="xz-avatar v1"
              ><ElIcon><Headset /></ElIcon></span
            ><span
              ><b>{{ row.alias }}</b
              ><small
                >{{ row.code }}{{ row.patientId && !row.mini ? ' · 待扫码' : '' }}</small
              ></span
            ></button
          ></template
        ></ElTableColumn
      >
      <ElTableColumn label="连接状态" min-width="90"
        ><template #default="{ row }"
          ><span :class="['xz-dot', row.online ? 'green' : 'gray']">{{
            row.online ? '在线' : '离线'
          }}</span></template
        ></ElTableColumn
      >
      <ElTableColumn label="绑定患者" min-width="92"
        ><template #default="{ row }"
          ><span v-if="row.patientId && !can(802)">{{ person(row.patientId)?.name }}</span
          ><ElButton
            link
            type="primary"
            v-else-if="row.patientId"
            @click="showPatient(row.patientId)"
            >{{ person(row.patientId)?.name }}</ElButton
          ><span v-else class="xz-muted">待分配</span></template
        ></ElTableColumn
      >
      <ElTableColumn label="设备电量" min-width="88"
        ><template #default="{ row }">{{
          row.battery !== null ? row.battery + '%' : '—'
        }}</template></ElTableColumn
      >
      <ElTableColumn label="最后心跳" min-width="109" prop="heartbeat" />
      <ElTableColumn label="固件版本" min-width="89" prop="version" />
      <ElTableColumn label="操作" fixed="right" width="222"
        ><template #default="{ row }">
          <ElButton type="primary" link @click="showDevice(row.id)">详情</ElButton>
          <ElButton type="primary" link @click="editDevice(row.id)">编辑</ElButton>
          <ElButton
            type="primary"
            link
            @click="binding(row.patientId, row.patientId ? 0 : row.id)"
            >{{ row.patientId ? '管理绑定' : '分配' }}</ElButton
          >
          <ElButton v-if="row.patientId" type="primary" link @click="replaceDevice(row)"
            >换机</ElButton
          >
          <ElButton v-if="!row.patientId" type="danger" link @click="remove(row)">删除</ElButton>
        </template></ElTableColumn
      >
    </CareGrid>
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus, Headset } from '@element-plus/icons-vue'
  import { useCarePage, confirmAction } from '../model'
  import type { Device } from '../api'
  import { matchesText } from '../services'
  import DeviceCards from './DeviceCards.vue'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  defineOptions({ name: 'CareDevices' })
  const {
    restored,
    can,
    grid,
    state,
    ui,
    person,
    showPatient,
    showDevice,
    editDevice,
    binding,
    save
  } = useCarePage()
  const layout = toRef(grid, 'view')
  const route = useRoute()
  const filters = reactive({
    status: String(route.query.status || ''),
    bound: String(route.query.bound || '')
  })
  if (restored) Object.assign(filters, restored.filters)
  function replaceDevice(d: Device) {
    binding(d.patientId)
    ui.replaceId = d.id
  }
  function setFilter(status = '', bound = '') {
    Object.assign(filters, { status, bound })
  }
  const summaries = computed(() => {
    const all = state.value.devices.filter((d) =>
      matchesText(grid.keyword, d.code, d.sn, d.mac, d.alias, person(d.patientId)?.name)
    )
    const online = all.filter((d) => d.online).length
    return [
      { title: '全部设备', count: all.length, status: '', bound: '' },
      { title: '在线', count: online, status: '在线', bound: '' },
      { title: '离线', count: all.length - online, status: '离线', bound: '' },
      {
        title: '已绑定且离线',
        count: all.filter((d) => !d.online && d.patientId).length,
        status: '离线',
        bound: '已绑定'
      },
      {
        title: '待分配',
        count: all.filter((d) => !d.patientId).length,
        status: '',
        bound: '待分配'
      }
    ].map((s) => ({
      ...s,
      active: s.status === filters.status && s.bound === filters.bound
    }))
  })
  async function remove(d: Device) {
    if (
      await confirmAction(
        '确认删除设备 ' + d.code + '？删除后不能恢复。',
        '删除待分配设备',
        '删除设备'
      )
    )
      await save('devices/destroy', { ids: [d.id] }, '设备已删除')
  }
</script>
