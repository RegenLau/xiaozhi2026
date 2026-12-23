<template>
  <CareFrame title="设备管理">
    <template #actions
      ><ElButton @click="save('devices/manage', { action: 'refresh' }, '设备状态已刷新')"
        >刷新状态</ElButton
      ><ElButton @click="ui.importType = '设备'">导入设备</ElButton
      ><ElButton type="primary" :icon="Plus" @click="editDevice()">新增设备</ElButton></template
    >
    <div class="xz-strip">
      <button
        v-for="v in summaries"
        :key="v.title"
        :class="{ selected: v.active }"
        @click="setFilter(v.status, v.bound, v.role)"
        ><span>{{ v.title }}</span
        ><b>{{ v.count }}</b></button
      >
    </div>
    <CareGrid
      section="devices"
      :filters="filters"
      label="设备列表"
      hint="设备编号、别名或患者姓名"
      unit="台"
      @reset="reset"
    >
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
        <ElSelect v-model="filters.kind" clearable style="width: 137px" placeholder="设备类型"
          ><ElOption label="小智音箱" value="音箱" /><ElOption label="智慧药盒" value="药盒"
        /></ElSelect>
        <ElSelect v-model="filters.status" clearable style="width: 123px" placeholder="在线状态"
          ><ElOption v-for="s in ['在线', '离线']" :key="s" :value="s" :label="s"
        /></ElSelect>
        <ElSelect
          v-model="filters.bound"
          clearable
          @change="onBound"
          style="width: 123px"
          placeholder="分配状态"
          ><ElOption v-for="s in ['已绑定', '待分配']" :key="s" :value="s" :label="s"
        /></ElSelect>
        <ElSelect
          v-model="filters.role"
          clearable
          @change="onRole"
          placeholder="提醒角色"
          style="width: 120px"
          ><ElOption v-for="v in ['主提醒', '辅助设备', '待分配']" :key="v" :value="v"
        /></ElSelect>
      </template>
      <ElTableColumn label="设备 / 编号" min-width="165"
        ><template #default="{ row }"
          ><button class="xz-person" @click="showDevice(row.id)"
            ><span :class="['xz-avatar', row.kind === '音箱' ? 'v1' : 'v2']"
              ><ElIcon><Headset v-if="row.kind === '音箱'" /><FirstAidKit v-else /></ElIcon></span
            ><span
              ><b>{{ row.alias }}</b
              ><small
                >{{ row.code
                }}{{ row.kind === '音箱' && row.patientId && !row.mini ? ' · 待扫码' : '' }}</small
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
      <ElTableColumn label="提醒角色" min-width="101"
        ><template #default="{ row }"
          ><span
            :class="['xz-tag', person(row.patientId)?.primary === row.id ? 'blue' : '']"
            v-if="row.patientId"
            >{{ person(row.patientId)?.primary === row.id ? '主提醒' : '辅助设备' }}</span
          ><span class="xz-muted" v-else>—</span></template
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
  import { Plus, Headset, FirstAidKit } from '@element-plus/icons-vue'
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
  const layout = ref('list')
  const route = useRoute()
  const filters = reactive({
    role: String(route.query.role || ''),
    kind: String(route.query.kind || ''),
    status: String(route.query.status || ''),
    bound: String(route.query.bound || '')
  })
  if (restored) Object.assign(filters, restored.filters)
  function replaceDevice(d: Device) {
    binding(d.patientId)
    ui.replaceId = d.id
  }
  function onBound() {
    if (
      filters.bound &&
      filters.role &&
      (filters.bound === '待分配') !== (filters.role === '待分配')
    )
      filters.role = ''
  }
  function onRole() {
    if (
      filters.role &&
      filters.bound &&
      (filters.bound === '待分配') !== (filters.role === '待分配')
    )
      filters.bound = ''
  }
  function setFilter(status = '', bound = '', role = '') {
    Object.assign(filters, { status, bound, role })
  }
  function reset() {
    filters.kind = ''
    setFilter()
  }
  const summaries = computed(() => {
    const all = state.value.devices.filter(
      (d) =>
        (!filters.kind || d.kind === filters.kind) &&
        matchesText(grid.keyword, d.code, d.sn, d.mac, d.alias, person(d.patientId)?.name)
    )
    const online = all.filter((d) => d.online).length
    return [
      { title: '全部设备', count: all.length, status: '', bound: '' },
      { title: '在线', count: online, status: '在线', bound: '' },
      { title: '离线', count: all.length - online, status: '离线', bound: '' },
      {
        title: '离线主设备',
        count: all.filter((d) => !d.online && d.patientId && person(d.patientId)?.primary === d.id)
          .length,
        status: '离线',
        bound: '',
        role: '主提醒'
      },
      {
        title: '待分配',
        count: all.filter((d) => !d.patientId).length,
        status: '',
        bound: '待分配'
      }
    ].map((s) => ({
      ...s,
      active:
        s.status === filters.status &&
        s.bound === filters.bound &&
        (s.role || '') === (filters.role || '')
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
