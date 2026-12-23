<template>
  <CareFrame :title="id ? '患者详情' : '患者档案'">
    <template #actions>
      <template v-if="id"
        ><ElButton v-if="!returnPoint" @click="go('patients')">返回患者列表</ElButton></template
      >
      <template v-else
        ><ElButton @click="ui.importType = '模拟 HIS'">HIS 同步</ElButton
        ><ElButton @click="ui.importType = '患者'">批量导入</ElButton
        ><ElButton v-permission="'care:manage'" type="primary" :icon="Plus" @click="startIntake()"
          >新增患者</ElButton
        ></template
      >
    </template>
    <PatientProfile v-if="id" :id="id" :key="id" />
    <div v-show="!id" class="patient-list">
      <div class="xz-strip">
        <button
          v-for="v in summaries"
          :key="v.title"
          :class="{ selected: v.selected }"
          @click="v.action"
          ><span>{{ v.title }}</span
          ><b>{{ v.count }}</b></button
        >
      </div>
      <CareGrid
        section="patients"
        :hidden="!!id"
        :filters="filters"
        hint="姓名、手机号、患者 / 处方 / 设备编号"
        label="患者列表"
        unit="位"
        @reset="setFilter()"
      >
        <template #filter>
          <ElSelect
            v-for="f in options"
            :key="f.key"
            v-model="filters[f.key]"
            :placeholder="f.name"
            clearable
            style="width: 126px"
            ><ElOption v-for="o in f.choices" :key="o" :value="o"
          /></ElSelect>
        </template>
        <ElTableColumn label="患者信息" :min-width="compact ? 156 : 175" fixed="left">
          <template #default="{ row }">
            <div class="patient-identity">
              <PersonLabel :id="row.id" :detail="row.code" />
              <span v-if="row.archived" class="xz-muted">已归档</span>
              <ElButton
                v-else-if="
                  state.incoming.some((r) => r.patientId === row.id && r.status === '待核对')
                "
                link
                type="warning"
                @click="profile(row.id, '来源核对')"
                >待核对</ElButton
              >
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="性别" prop="gender" :width="compact ? 50 : 60" align="center" />
        <ElTableColumn label="年龄" :width="compact ? 58 : 72" align="center">
          <template #default="{ row }">{{ row.age }}岁</template>
        </ElTableColumn>
        <ElTableColumn label="手机号" :width="compact ? 112 : 140">
          <template #default="{ row }">{{ maskPhone(row.phone) }}</template>
        </ElTableColumn>
        <ElTableColumn label="绑定设备" :min-width="compact ? 124 : 139"
          ><template #default="{ row }">
            <div class="xz-line xz-devices" v-if="linked(row.id).length"
              ><span
                v-for="d in linked(row.id)"
                :key="d.id"
                :title="d.code"
                :class="['xz-tag', row.primary === d.id ? 'blue' : '']"
                >{{ d.kind }}{{ row.primary === d.id ? ' · 主' : '' }}</span
              ></div
            >
            <span class="xz-muted" v-else>未绑定</span
            ><small v-if="row.primary">{{
              primary(row.id)?.online ? '主设备在线' : '主设备离线'
            }}</small>
          </template></ElTableColumn
        >
        <ElTableColumn label="服药情况" :min-width="compact ? 100 : 116"
          ><template #default="{ row }">
            <span v-if="tasksFor(row.id).length"
              >{{ tasksFor(row.id).filter((t) => t.status === '已服用').length }} /
              {{ tasksFor(row.id).length }} 已服用</span
            ><span v-else>暂无任务</span>
            <small v-if="person(row.id)">近 7 天 {{ currentRatio(person(row.id)!) }}</small>
          </template></ElTableColumn
        >
        <ElTableColumn label="知情同意" :width="compact ? 82 : 105">
          <template #default="{ row }">
            <button
              type="button"
              :class="
                row.consent
                  ? 'xz-muted'
                  : ['xz-dot', row.consentStatus === '已撤回' ? 'red' : 'orange']
              "
              @click="ui.agreementId = row.id"
            >
              {{ row.consentStatus }}
            </button>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="pharmacist" label="管理药师" :width="compact ? 80 : 108" />
        <ElTableColumn label="操作" fixed="right" :width="compact ? 178 : 201"
          ><template #default="{ row }">
            <ElButton link type="primary" @click="profile(row.id)">详情</ElButton>
            <template v-if="!row.archived">
              <ElButton v-if="can(805)" link type="primary" @click="binding(row.id)">{{
                row.primary ? '管理设备' : '绑定设备'
              }}</ElButton>
              <ElButton v-if="can(803)" link type="primary" @click="patientPlan(row.id).open()">{{
                patientPlan(row.id).label
              }}</ElButton>
            </template>
          </template></ElTableColumn
        >
      </CareGrid>
    </div>
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { useMediaQuery } from '@vueuse/core'
  import { useCarePage, maskPhone, currentRatio } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import CareGrid from '../modules/CareGrid.vue'
  import PersonLabel from '../modules/PersonLabel.vue'
  import PatientProfile from '../modules/PatientProfile.vue'
  defineOptions({ name: 'CarePatients' })
  const compact = useMediaQuery('(max-width: 1439px)')
  const {
    state,
    startIntake,
    linked,
    patientPlan,
    restored,
    can,
    returnPoint,
    profile,
    person,
    ui,
    tasksFor,
    binding,
    go,
    primary
  } = useCarePage()
  const route = useRoute()
  const id = computed(() => Number(route.query.profile) || 0)
  const filters = reactive({
    status: '',
    focus: '',
    archive: String(route.query.archive || ''),
    family: '',
    consent: String(route.query.consent || ''),
    risk: String(route.query.risk || '')
  })
  if (restored) Object.assign(filters, restored.filters)
  const options = [
    { key: 'status', name: '设备绑定', choices: ['未绑定', '单设备', '双设备'] },
    { key: 'archive', name: '管理状态', choices: ['管理中', '已归档'] },
    { key: 'family', name: '家属绑定', choices: ['已绑定', '未绑定'] },
    { key: 'consent', name: '知情同意', choices: ['已确认', '待确认', '已撤回'] }
  ] as const
  function setFilter(status = '', focus = '', risk = '', archive = '') {
    Object.assign(filters, { status, focus, risk, archive, consent: '', family: '' })
  }
  const summaries = computed(() => {
    const people = state.value.patients
    return [
      {
        title: '全部患者',
        count: people.length,
        selected: !Object.values(filters).some(Boolean),
        action: () => setFilter()
      },
      {
        title: '重点关注',
        count: people.filter((p) => p.focus).length,
        selected: !!filters.focus,
        action: () => setFilter('', '1')
      },
      {
        title: '存在异常',
        count: people.filter((p) => p.risk).length,
        selected: !!filters.risk,
        action: () => setFilter('', '', '1')
      },
      {
        title: '双设备绑定',
        count: people.filter((p) => linked(p.id).length === 2).length,
        selected: filters.status === '双设备',
        action: () => setFilter('双设备')
      },
      {
        title: '未绑定设备',
        count: people.filter((p) => !p.primary).length,
        selected: filters.status === '未绑定',
        action: () => setFilter('未绑定')
      },
      {
        title: '已归档',
        count: people.filter((p) => p.archived).length,
        selected: filters.archive === '已归档',
        action: () => setFilter('', '', '', '已归档')
      }
    ]
  })
</script>
<style scoped>
  .patient-identity {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  @media (max-width: 1439px) {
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
    .patient-list :deep(.xz-grid .el-table .el-button + .el-button) {
      margin-left: 5px;
    }
  }
</style>
