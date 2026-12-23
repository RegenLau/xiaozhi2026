<template>
  <div class="xz settings-search">
    <ListSearch
      v-model="form[first.key]"
      :label="first.label"
      :hint="first.hint"
      :more-count="form.create_time?.length ? 1 : 0"
      @search="emit('search', form)"
      @reset="reset"
    >
      <ElFormItem v-for="field in rest" :key="field.key" :label="field.label">
        <ElInput v-model="form[field.key]" :placeholder="field.hint" clearable />
      </ElFormItem>
      <template v-if="section === 'log'" #more>
        <ElFormItem label="操作时间" class="log-time">
          <ElDatePicker
            v-model="form.create_time"
            type="datetimerange"
            range-separator="至"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            value-format="YYYY-MM-DD HH:mm:ss"
            clearable
          />
        </ElFormItem>
      </template>
    </ListSearch>
    <ListTabs v-if="section !== 'log'" label="状态">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        :aria-pressed="String(form.status || '') === tab.value"
        @click="select(tab.value)"
      >
        {{ tab.label }} <span>{{ counts[tab.value] ?? '—' }}</span>
      </button>
    </ListTabs>
  </div>
</template>

<script lang="ts">
  import { carePreviewAccounts } from '@/api/auth'
  import { useUserStore } from '@/store/modules/user'

  export function useCareSettings() {
    const user = useUserStore()
    return computed(() =>
      carePreviewAccounts.some((account) => user.getUserInfo.roles?.includes(account.role))
    )
  }
</script>

<script setup lang="ts">
  import { useDictStore } from '@/store/modules/dict'
  import ListSearch from './ListSearch.vue'
  import ListTabs from './ListTabs.vue'
  import '../care.scss'

  const fields = {
    user: [
      { key: 'keyword', label: '账号', hint: '用户名或姓名' },
      { key: 'phone', label: '手机号', hint: '请输入手机号' },
      { key: 'email', label: '邮箱', hint: '请输入邮箱' }
    ],
    role: [
      { key: 'name', label: '角色名称', hint: '请输入角色名称' },
      { key: 'code', label: '角色编码', hint: '请输入角色编码' }
    ],
    log: [
      { key: 'username', label: '操作用户', hint: '请输入操作用户' },
      { key: 'router', label: '操作路由', hint: '请输入操作路由' },
      { key: 'ip', label: '操作IP', hint: '请输入操作IP' }
    ]
  }
  const props = defineProps<{
    section: keyof typeof fields
    rows?: { status: string | number }[]
    params?: Record<string, unknown>
    total?: number
    list?: (params: Record<string, unknown>) => Promise<Api.Common.ApiPage>
  }>()
  const form = defineModel<Record<string, any>>({ required: true })
  const initial = { ...form.value }
  const [first, ...rest] = fields[props.section]
  const emit = defineEmits<{ search: [params: Record<string, unknown>]; reset: [] }>()
  const dict = useDictStore()
  const tabs = computed(() => [
    { value: '', label: props.section === 'user' ? '全部管理员' : '全部角色' },
    ...dict
      .getByCode('data_status')
      .map((item) => ({ value: String(item.value), label: item.label }))
  ])
  const counts = ref<Record<string, number>>({})
  function reset() {
    form.value = { ...initial }
    emit('reset')
  }
  function select(value: string) {
    form.value.status = value
    emit('search', form.value)
  }
  // 只在当前页包含全部结果时按行统计，否则取对应筛选的接口总数。
  watch(
    [() => props.rows, tabs],
    ([rows, options], _, onCleanup) => {
      const { list, total, params } = props
      if (!list || !rows || total === undefined) return
      let current = true
      onCleanup(() => {
        current = false
      })
      const active = String(params?.status || '')
      counts.value = { [active]: total }
      for (const { value } of options) {
        if (value === active) continue
        if (!active && rows.length === total) {
          counts.value[value] = rows.filter((row) => String(row.status) === value).length
        } else {
          list({ ...params, page: 1, limit: 1, status: value })
            .then((result) => {
              if (current) counts.value[value] = result.total
            })
            .catch(() => {
              // 请求失败时保留未知标记，仍可切换状态重新查询。
              if (current) delete counts.value[value]
            })
        }
      }
    },
    { immediate: true }
  )
</script>

<style scoped>
  .settings-search {
    container: list / inline-size;
    flex: none;
    min-height: 0;
    padding-bottom: 0;
  }
  .settings-search .xz-list-tabs {
    margin-bottom: 0;
  }
  .settings-search :deep(.search-more .log-time) {
    flex-basis: 490px;
  }
  .log-time :deep(.el-date-editor) {
    width: 100%;
  }
  @media (max-width: 640px) {
    .settings-search + :deep(.art-table-card .el-table-fixed-column--right) {
      position: relative !important;
    }
    .settings-search + :deep(.art-table-card .el-table-fixed-column--right::before) {
      display: none;
    }
  }
</style>
