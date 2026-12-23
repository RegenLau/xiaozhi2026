<template>
  <CareFrame :hide-title="!id" :title="id ? '患者详情' : '患者管理'">
    <PatientProfile v-if="id" :id="id" :key="id" />
    <div v-show="!id" class="patient-list">
      <CareGrid
        section="patients"
        :hidden="!!id"
        :filters="filters"
        hint="姓名、手机号、处方或设备编号"
        label="患者列表"
        unit="位"
        @reset="setFilter()"
      >
        <template #filter>
          <ElFormItem v-for="f in options" :key="f.key" :label="f.name">
            <ElSelect v-model="filters[f.key]" placeholder="全部" clearable>
              <ElOption v-for="o in f.choices" :key="o" :value="o" />
            </ElSelect>
          </ElFormItem>
        </template>
        <template #tabs>
          <button
            v-for="v in summaries"
            :key="v.title"
            type="button"
            :aria-pressed="v === activeTab"
            @click="v.action"
          >
            {{ v.title }} <span>{{ v.count }}</span>
          </button>
        </template>
        <template #actions>
          <ElButton v-permission="'care:manage'" type="primary" :icon="Plus" @click="startIntake()"
            >新增患者</ElButton
          >
        </template>
        <ElTableColumn label="患者信息" :min-width="columnWidth(172, 152, 146)" fixed="left">
          <template #default="{ row }">
            <div class="patient-identity">
              <PersonLabel :id="row.id" :detail="row.rx" :hide-detail="!row.rx" />
              <span v-if="row.archived" class="xz-muted">已归档</span>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="性别" prop="gender" :min-width="columnWidth(70, 59, 52)" />
        <ElTableColumn label="年龄" :min-width="columnWidth(84, 71, 64)">
          <template #default="{ row }">{{ row.age }}岁</template>
        </ElTableColumn>
        <ElTableColumn label="手机号" :min-width="columnWidth(136, 114, 106)">
          <template #default="{ row }">{{ maskPhone(row.phone) }}</template>
        </ElTableColumn>
        <ElTableColumn v-if="can(805)" label="绑定设备" :min-width="columnWidth(130, 112, 104)">
          <template #default="{ row }">
            <span
              v-if="row.boundDevices?.[0]"
              class="xz-tag blue"
              :title="row.boundDevices[0].code"
              >{{ deviceName(row.boundDevices[0]) }}</span
            >
            <span v-else class="xz-muted">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="can(805)" label="在线状态" :min-width="columnWidth(103, 84, 76)">
          <template #default="{ row }">
            <span
              v-if="row.boundDevices?.[0]"
              :class="['xz-dot', row.boundDevices[0].online ? 'green' : 'orange']"
              >{{ row.boundDevices[0].online ? '在线' : '离线' }}</span
            >
            <span v-else class="xz-muted">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn
          v-if="can(803)"
          label="近 7 天依从率"
          :min-width="columnWidth(124, 110, 100)"
        >
          <template #default="{ row }"
            ><b>{{ currentRatio(row) }}</b></template
          >
        </ElTableColumn>
        <ElTableColumn prop="pharmacist" label="管理药师" :min-width="columnWidth(94, 80, 74)" />
        <ElTableColumn label="操作" fixed="right" :width="columnWidth(206, 174, 174)">
          <template #default="{ row }">
            <div class="row-actions">
              <ElButton link type="primary" @click="profile(row.id)">详情</ElButton>
              <ElButton
                v-if="!row.archived && can(803)"
                link
                type="primary"
                @click="patientPlan(row.id).open()"
                >提醒方案</ElButton
              >
              <ElDropdown trigger="click" placement="bottom-end">
                <ElButton link type="primary">更多⌄</ElButton>
                <template #dropdown
                  ><ElDropdownMenu>
                    <template v-if="!row.archived">
                      <ElDropdownItem @click="editPatient(row.id)">编辑档案</ElDropdownItem>
                      <ElDropdownItem v-if="can(803)" @click="startIntake(0, row.id)"
                        >追加处方</ElDropdownItem
                      >
                      <ElDropdownItem v-if="can(805)" @click="binding(row.id)">{{
                        row.primary ? '管理绑定设备' : '绑定设备'
                      }}</ElDropdownItem>
                      <ElDropdownItem
                        v-if="can(805) && primary(row.id) && !primary(row.id)?.mini"
                        @click="ui.miniDevice = row.primary"
                        >扫码绑定小程序用户</ElDropdownItem
                      >
                      <ElDropdownItem divided @click="managePatient(row, 'archive')"
                        >归档患者</ElDropdownItem
                      >
                    </template>
                    <template v-else>
                      <ElDropdownItem @click="managePatient(row, 'restore')"
                        >恢复管理</ElDropdownItem
                      >
                    </template>
                    <ElDropdownItem divided @click="managePatient(row, 'remove')"
                      >删除档案</ElDropdownItem
                    >
                  </ElDropdownMenu></template
                >
              </ElDropdown>
            </div>
          </template>
        </ElTableColumn>
      </CareGrid>
    </div>
  </CareFrame>
</template>
<script setup lang="ts">
  import { matchesPatient } from '../services'
  import { Plus } from '@element-plus/icons-vue'
  import { useMediaQuery } from '@vueuse/core'
  import { useCarePage, maskPhone, currentRatio, deviceName } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  import PersonLabel from '../modules/PersonLabel.vue'
  import PatientProfile from '../modules/PatientProfile.vue'
  defineOptions({ name: 'CarePatients' })
  const compact = useMediaQuery('(max-width: 1439px)')
  const narrow = useMediaQuery('(max-width: 1279px)')
  const columnWidth = (regular: number, medium: number, small: number) =>
    narrow.value ? small : compact.value ? medium : regular
  const {
    state,
    grid,
    startIntake,
    patientPlan,
    restored,
    can,
    profile,
    primary,
    editPatient,
    managePatient,
    ui,
    binding
  } = useCarePage()
  const route = useRoute()
  const id = computed(() => Number(route.query.profile) || 0)
  const filters = reactive({
    status: '',
    online: '',
    focus: '',
    archive: String(route.query.archive || '管理中'),
    management: '',
    risk: String(route.query.risk || '')
  })
  if (restored) Object.assign(filters, restored.filters)
  watch(
    () => filters.management,
    (value) => {
      filters.archive = value === '已归档' ? '已归档' : '管理中'
      if (value) Object.assign(filters, { risk: '', focus: '' })
    }
  )
  const deviceFilters = [
    { key: 'status', name: '设备绑定', choices: ['已绑定', '未绑定'] },
    { key: 'online', name: '在线状态', choices: ['在线', '离线'] }
  ] as const
  const options = computed(
    () =>
      [
        ...(can(805) ? deviceFilters : []),
        { key: 'management', name: '患者状态', choices: ['正常', '关注', '已归档'] }
      ] as const
  )

  function setFilter(status = '', focus = '', risk = '', archive = '管理中') {
    Object.assign(filters, {
      status,
      focus,
      risk,
      archive,
      online: '',
      management: archive === '已归档' ? '已归档' : ''
    })
  }
  const summaries = computed(() => {
    const people = state.value.patients.filter((p) => matchesPatient(state.value, p, grid.keyword))
    const active = people.filter((p) => !p.archived)
    const deviceSummaries = [
      {
        title: '已绑定设备',
        count: people.filter((p) => p.primary).length,
        selected: filters.status === '已绑定',
        action: () => setFilter('已绑定')
      },
      {
        title: '未绑定设备',
        count: active.filter((p) => !p.primary).length,
        selected: filters.status === '未绑定',
        action: () => setFilter('未绑定')
      }
    ]
    return [
      {
        title: '管理患者',
        count: active.length,
        selected:
          filters.archive === '管理中' && !filters.status && !filters.focus && !filters.risk,
        action: () => setFilter()
      },
      {
        title: '重点关注',
        count: people.filter((p) => !p.archived && p.focus).length,
        selected: !!filters.focus,
        action: () => setFilter('', '1', '', '管理中')
      },
      ...(can(803)
        ? [
            {
              title: '存在异常',
              count: people.filter((p) => p.risk).length,
              selected: !!filters.risk,
              action: () => setFilter('', '', '1')
            }
          ]
        : []),
      ...(can(805) ? deviceSummaries : []),
      {
        title: '已归档',
        count: people.filter((p) => p.archived).length,
        selected: filters.archive === '已归档',
        action: () => setFilter('', '', '', '已归档')
      }
    ]
  })
  const activeTab = computed(() => summaries.value.find((v) => v.selected))
</script>
<style scoped>
  .row-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .row-actions :deep(.el-button + .el-button) {
    margin-left: 0 !important;
  }
  .patient-list :deep(.xz-person small) {
    display: block !important;
    max-width: 132px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .patient-identity {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  @media (max-width: 1439px) {
    .patient-list :deep(.xz-list-search input::placeholder) {
      font-size: 13px;
    }
    .patient-list :deep(.xz-grid .el-table .cell) {
      padding-inline: 6px;
    }
    .patient-list :deep(.xz-person) {
      gap: 6px;
    }
    .patient-list :deep(.xz-avatar) {
      width: 30px;
      height: 30px;
    }
    .patient-identity {
      gap: 5px;
    }
    .patient-identity :deep(.el-button) {
      padding-inline: 0;
    }
    .patient-list :deep(.xz-grid .el-table .el-button + .el-button) {
      margin-left: 5px;
    }
  }
  @media (max-width: 1279px) {
    .patient-list :deep(.xz-grid.xz-box) {
      padding-inline: 14px;
    }
    .patient-list :deep(.xz-grid .el-table .cell) {
      padding-inline: 5px;
    }
    .patient-list :deep(.xz-grid .el-table .el-button.is-link) {
      padding-inline: 1px;
    }
    .patient-list :deep(.xz-avatar) {
      width: 26px;
      height: 26px;
    }
    .patient-identity {
      gap: 3px;
    }
  }
</style>
