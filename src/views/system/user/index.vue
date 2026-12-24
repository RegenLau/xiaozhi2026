<template>
  <div class="art-full-height">
    <div class="box-border flex gap-4 h-full max-md:block max-md:gap-0 max-md:h-auto">
      <div
        v-if="userStore.info.platform"
        class="flex-shrink-0 w-64 h-full max-md:w-full max-md:h-auto max-md:mb-5"
      >
        <ElCard class="tree-card art-card-xs flex flex-col h-full mt-0" shadow="never">
          <template #header>
            <b>医院列表</b>
          </template>
          <ElScrollbar>
            <ElTree
              ref="departmentTree"
              :data="treeData"
              :props="{ children: 'children', label: 'label' }"
              node-key="id"
              default-expand-all
              highlight-current
              @node-click="handleNodeClick"
            />
          </ElScrollbar>
        </ElCard>
      </div>

      <div class="flex flex-col flex-grow min-w-0">
        <!-- 搜索栏 -->
        <SettingsSearch
          v-if="careSettings"
          section="user"
          v-model="searchForm"
          :rows="data"
          :params="searchParams"
          :total="pagination.total"
          :list="api.list"
          @search="handleSearch"
          @reset="handleReset"
        />
        <TableSearch v-else v-model="searchForm" @search="handleSearch" @reset="handleReset" />

        <ElCard class="flex flex-col flex-1 min-h-0 art-table-card" shadow="never">
          <!-- 表格头部 -->
          <ArtTableHeader v-model:columns="columnChecks" :loading="loading" @refresh="refreshData">
            <template #left>
              <ElSpace wrap>
                <ElButton
                  :type="careSettings ? 'primary' : 'default'"
                  v-permission="'core:user:save'"
                  @click="showDialog('add')"
                  v-ripple
                >
                  <template #icon>
                    <ArtSvgIcon icon="ri:add-fill" />
                  </template>
                  {{ careSettings ? '新增账号' : '新增' }}
                </ElButton>
                <span v-if="careSettings" class="text-sm text-g-600"
                  >共 {{ pagination.total }} 位</span
                >
              </ElSpace>
            </template>
          </ArtTableHeader>

          <!-- 表格 -->
          <ArtTable
            :loading="loading"
            :data="data"
            :columns="columns"
            :pagination="pagination"
            @sort-change="handleSortChange"
            @selection-change="handleSelectionChange"
            @pagination:size-change="handleSizeChange"
            @pagination:current-change="handleCurrentChange"
          >
            <!-- 操作列 -->
            <template #operation="{ row }">
              <div class="flex gap-2" v-if="row.id !== 1 && userStore.info.id !== row.id">
                <SaButton
                  v-permission="'core:user:update'"
                  type="secondary"
                  @click="showDialog('edit', row)"
                />
                <SaButton
                  v-permission="'core:user:destroy'"
                  type="error"
                  @click="deleteRow(row, api.delete, refreshData)"
                />
                <ElDropdown>
                  <ArtIconButton
                    icon="ri:more-2-fill"
                    class="!size-8 bg-g-200 dark:bg-g-300/45 text-sm"
                  />
                  <template #dropdown>
                    <ElDropdownMenu>
                      <ElDropdownItem>
                        <div
                          class="flex-c gap-2"
                          v-permission="'core:user:home'"
                          @click="showWorkDialog('edit', row)"
                        >
                          <ArtSvgIcon icon="ri:home-office-line" />
                          <span>设置首页</span>
                        </div>
                      </ElDropdownItem>
                      <ElDropdownItem>
                        <div
                          class="flex-c gap-2"
                          v-permission="'core:user:password'"
                          @click="handlePassword(row)"
                        >
                          <ArtSvgIcon icon="ri:key-line" />
                          <span>修改密码</span>
                        </div>
                      </ElDropdownItem>
                      <ElDropdownItem>
                        <div
                          class="flex-c gap-2"
                          v-permission="'core:user:cache'"
                          @click="handleCache(row)"
                        >
                          <ArtSvgIcon icon="ri:eraser-line" />
                          <span>清理缓存</span>
                        </div>
                      </ElDropdownItem>
                    </ElDropdownMenu>
                  </template>
                </ElDropdown>
              </div>
            </template>
          </ArtTable>
        </ElCard>
      </div>
    </div>
    <!-- 表单弹窗 -->
    <EditDialog
      v-model="dialogVisible"
      :dialog-type="dialogType"
      :data="dialogData"
      :hospital-id="searchForm.dept_id"
      @success="refreshData"
    />
    <!-- 工作台弹窗 -->
    <WorkDialog
      v-model="workDialogVisible"
      :dialog-type="workDialogType"
      :data="workDialogData"
      @success="refreshData"
    />
  </div>
</template>

<script setup lang="ts">
  import { useTable } from '@/hooks/core/useTable'
  import { useSaiAdmin } from '@/composables/useSaiAdmin'
  import { useUserStore } from '@/store/modules/user'
  import { ElMessageBox } from 'element-plus'
  import SettingsSearch, { useCareSettings } from '@/views/plugin/care/modules/SettingsSearch.vue'
  import TableSearch from './modules/table-search.vue'
  import EditDialog from './modules/edit-dialog.vue'
  import WorkDialog from './modules/work-dialog.vue'
  import api from '@/api/system/user'
  import deptApi from '@/api/system/dept'

  const userStore = useUserStore()

  const route = useRoute()
  const departmentTree = useTemplateRef('departmentTree')
  const treeData = ref([])

  // 编辑框
  const { dialogType, dialogVisible, dialogData, showDialog, handleSelectionChange, deleteRow } =
    useSaiAdmin()

  const {
    dialogType: workDialogType,
    dialogVisible: workDialogVisible,
    dialogData: workDialogData,
    showDialog: showWorkDialog
  } = useSaiAdmin()

  // 搜索表单
  const careSettings = useCareSettings()
  const searchForm = ref({
    keyword: undefined,
    phone: undefined,
    email: undefined,
    dept_id: undefined,
    status: ''
  })

  const {
    columns,
    columnChecks,
    data,
    loading,
    pagination,
    getData,
    searchParams,
    resetSearchParams,
    handleSortChange,
    handleSizeChange,
    handleCurrentChange,
    refreshData
  } = useTable({
    core: {
      apiFn: api.list,
      apiParams: {
        ...searchForm.value
      },
      columnsFactory: () => [
        { type: 'index', width: 60, label: '序号' },
        {
          prop: 'avatar',
          label: '用户名',
          minWidth: 200,
          saiType: 'imageAndText',
          saiFirst: 'username',
          saiSecond: 'email'
        },
        { prop: 'realname', label: '姓名', minWidth: 105 },
        { prop: 'roleNames', label: '角色', minWidth: 115 },
        { prop: 'phone', label: '手机号', width: 120 },
        { prop: 'depts.name', label: '所属医院', minWidth: 150 },
        { prop: 'status', label: '状态', width: 80, saiType: 'dict', saiDict: 'data_status' },
        { prop: 'dashboard', label: '首页', width: 100, saiType: 'dict', saiDict: 'dashboard' },
        { prop: 'create_time', label: '创建时间', width: 170, sortable: true },
        { prop: 'update_time', label: '更新时间', width: 170, sortable: true },
        { prop: 'login_time', label: '上次登录', width: 170, sortable: true },
        {
          prop: 'operation',
          label: '操作',
          width: 140,
          fixed: 'right',
          useSlot: true
        }
      ]
    }
  })

  /**
   * 搜索
   * @param params
   */
  const handleSearch = (params: Record<string, any>) => {
    Object.assign(searchParams, params)
    getData()
  }

  /**
   * 重置
   */
  const handleReset = () => {
    if (careSettings.value) departmentTree.value?.setCurrentKey()
    searchForm.value.dept_id = undefined
    resetSearchParams()
  }

  /**
   * 切换医院
   * @param data
   */
  const handleNodeClick = (data: any) => {
    if (careSettings.value) searchForm.value.dept_id = data.id
    searchParams.dept_id = data.id
    getData()
  }

  /**
   * 获取医院数据
   */
  const getDeptList = () => {
    deptApi.accessDept().then((data: any) => {
      treeData.value = data
      const chosen = data.find((h: { id: number }) => h.id === Number(route.query.hospitalId))
      if (chosen) {
        handleNodeClick(chosen)
        nextTick(() => departmentTree.value?.setCurrentKey(chosen.id))
      }
    })
  }

  /**
   * 修改密码
   * @param row
   */
  const handlePassword = (row: any) => {
    ElMessageBox.prompt('请输入新密码', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputPattern: /^.{6,16}$/,
      inputErrorMessage: '密码长度在6到16之间',
      type: 'warning'
    }).then(({ value }) => {
      api.changePassword({ id: row.id, password: value }).then(() => {
        ElMessage.success('修改密码成功')
      })
    })
  }

  /**
   * 清理缓存
   * @param row
   */
  const handleCache = (row: any) => {
    ElMessageBox.confirm('确定要清理缓存吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    }).then(() => {
      api.clearCache({ id: row.id }).then(() => {
        ElMessage.success('清理缓存成功')
      })
    })
  }

  onMounted(() => {
    getDeptList()
  })
</script>
