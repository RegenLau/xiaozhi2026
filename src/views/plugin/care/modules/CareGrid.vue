<template>
  <div v-if="!hidden" class="xz-list">
    <ListSearch
      v-model="form.keyword"
      :hint="hint"
      :more-count="moreCount"
      @search="search"
      @reset="reset"
    >
      <slot name="filter" />
      <template v-if="$slots.more" #more><slot name="more" /></template>
      <template v-if="$slots.context" #context><slot name="context" /></template>
    </ListSearch>
    <ListTabs v-if="$slots.tabs" :label="label">
      <slot name="tabs" />
      <template #aside><slot name="aside" /></template>
    </ListTabs>
    <div class="xz-box xz-grid">
      <ArtTableHeader
        v-model:columns="columnChecks"
        :layout="
          $slots.cards || !paginated
            ? 'refresh'
            : columns
              ? 'refresh,size,columns,settings'
              : 'refresh,size,settings'
        "
        :loading="loading"
        @refresh="reload"
      >
        <template #left
          ><div class="xz-line"
            ><HospitalFilter v-if="section === 'patients' || section === 'devices'" /><slot
              name="actions"
            /><span class="xz-muted">共 {{ contentTotal ?? pagination.total }} {{ unit }}</span
            ><slot name="extra" />
            <ElButton
              v-if="
                paginated &&
                !loading &&
                !error &&
                !data.length &&
                (applied || Object.values(filters).some(Boolean))
              "
              type="primary"
              link
              @click="reset()"
              >清除筛选</ElButton
            ></div
          ></template
        >
      </ArtTableHeader>
      <slot name="notice" />
      <ElAlert v-if="error" title="列表加载失败，请刷新重试" type="error" :closable="false" />
      <slot v-else-if="!paginated" name="content" />
      <div v-else-if="$slots.cards" v-loading="loading" class="xz-card-results">
        <slot name="cards" :ids="data.map((row) => Number(row.id))" />
        <ElEmpty
          v-if="!loading && !data.length"
          description="没有符合条件的设备"
          :image-size="88"
        />
        <ElPagination
          v-if="pagination.total"
          class="mt-4 justify-center"
          background
          :current-page="pagination.current"
          :page-size="pagination.size"
          :total="pagination.total"
          layout="total, prev, pager, next, sizes"
          :page-sizes="[10, 20, 30, 50]"
          @current-change="handleCurrentChange"
          @size-change="handleSizeChange"
        />
      </div>
      <ArtTable
        v-else
        :loading="loading"
        :columns="columns"
        :data="data"
        :pagination="pagination"
        height="auto"
        empty-height="300px"
        :show-table-header="false"
        empty-text="没有符合条件的记录"
        @pagination:size-change="handleSizeChange"
        @pagination:current-change="handleCurrentChange"
      >
        <template v-for="column in columns" #[column.prop]="scope">
          <!-- Element Plus 用 $index = -1 探测嵌套列，此时没有业务行。 -->
          <slot v-if="scope.$index >= 0" :name="column.prop" v-bind="scope" />
        </template>
        <slot />
      </ArtTable>
    </div>
  </div>
</template>
<script setup lang="ts">
  import HospitalFilter from './HospitalFilter.vue'
  import ListSearch from './ListSearch.vue'
  import ListTabs from './ListTabs.vue'
  import { useTable } from '@/hooks/core/useTable'
  import type { ColumnOption } from '@/types/component'
  import { list, type Filters, type Section } from '../api'
  import { matchingDevices } from '../services'
  import { useCare, deviceCategory } from '../model'
  const props = defineProps<{
    section: Section
    hidden?: boolean
    moreCount?: number
    contentTotal?: number
    columnsFactory?: () => ColumnOption[]
    filters: Filters
    hint: string
    label: string
    unit: string
  }>()
  const emit = defineEmits<{ reset: []; keyword: [value: string] }>()
  const { state, refresh, grid, restored, pendingSync, selectHospital } = useCare()
  // 自定义内容使用页面已有的完整数据，无需再取分页列表。
  const paginated = computed(() => props.contentTotal === undefined)
  const form = reactive({ keyword: grid.keyword })
  const applied = ref(grid.keyword)
  watch(applied, (v) => (grid.keyword = v))
  watch(
    () => props.filters,
    (v) => (grid.filters = { ...v }),
    { immediate: true, deep: true }
  )
  const listDate = computed(() =>
    props.section === 'plans' ? state.value.today : state.value.date
  )
  const read = async (params: Filters) => {
    // 原站 device/list 一次返回全量设备，筛选和分页共用同一份响应。
    if (props.section === 'devices') {
      const { mini, category } = props.filters
      const rows = matchingDevices(state.value, applied.value, String(mini || '')).filter(
        (d) => !category || deviceCategory(d) === category
      )
      const current = Number(params.page || 1),
        size = Number(params.limit || 10)
      return {
        records: rows.slice((current - 1) * size, current * size),
        total: rows.length,
        size,
        current
      }
    }
    const r = await list(props.section, {
      ...params,
      ...props.filters,
      viewHospitalId: state.value.platform ? state.value.hospitalId || undefined : undefined,
      keyword: applied.value,
      date: listDate.value
    })
    return { records: r.data, total: r.total, size: r.per_page, current: r.current_page }
  }
  const {
    data,
    columns,
    columnChecks,
    loading,
    error,
    pagination,
    handleSizeChange,
    handleCurrentChange,
    getData,
    fetchData
  } = useTable({
    core: {
      apiFn: read,
      immediate: paginated.value,
      apiParams: { page: restored?.page || 1, limit: restored?.size || 10 },
      columnsFactory: props.columnsFactory
    }
  })
  watchEffect(() => {
    grid.page = pagination.current
    grid.size = pagination.size
    grid.loading = !props.hidden && loading.value
  })
  function search() {
    applied.value = form.keyword.trim()
    emit('keyword', applied.value)
    if (paginated.value) getData()
  }
  function reset(keepHospital = false) {
    if (!keepHospital && state.value.platform && state.value.hospitalId) void selectHospital()
    const old = JSON.stringify(props.filters)
    form.keyword = ''
    applied.value = ''
    emit('keyword', '')
    emit('reset')
    nextTick(() => {
      if (paginated.value && old === JSON.stringify(props.filters)) getData()
    })
  }
  async function reload() {
    await refresh()
    if (paginated.value) await fetchData()
  }
  defineExpose({ reset })
  watch(
    () => [...Object.values(props.filters), listDate.value, state.value.hospitalId],
    () => {
      if (paginated.value) getData()
    }
  )
  watch([() => state.value.revision, pendingSync], async () => {
    if (!paginated.value) return
    await fetchData()
    if (!data.value.length && pagination.current > 1) await getData()
  })
</script>
<style scoped lang="scss">
  .xz-list {
    container: list / inline-size;
  }

  .xz-list > .xz-grid {
    padding: 16px 18px;
  }

  .xz-list-search + .xz-grid {
    margin-top: 14px;
  }

  .xz-grid :deep(#art-table-header) {
    flex-wrap: wrap;
    row-gap: 10px;

    .xz-line {
      flex-wrap: wrap;

      .el-button + .el-button {
        margin-left: 0;
      }
    }
  }

  @container list (max-width: 540px) {
    .xz-grid :deep(.el-table-fixed-column--right),
    .xz-grid :deep(.el-table-fixed-column--left) {
      position: relative !important;

      &::before {
        display: none;
      }
    }
  }
</style>
