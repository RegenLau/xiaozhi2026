<template>
  <div v-if="!hidden" class="xz-box xz-grid" :class="'xz-grid-' + section">
    <div class="xz-filters">
      <ElInput
        v-model="keyword"
        :prefix-icon="Search"
        :placeholder="hint"
        clearable
        style="width: 265px"
        @keyup.enter="search"
        @clear="search"
      />
      <slot name="filter" />
      <div class="xz-query-actions">
        <ElButton type="primary" @click="search">查询</ElButton>
        <ElButton @click="reset">重置</ElButton>
        <slot name="more" />
      </div>
      <slot name="expanded" />
    </div>
    <ArtTableHeader
      :layout="$slots.cards ? 'refresh' : 'refresh,size,settings'"
      :loading="loading"
      @refresh="reload"
    >
      <template #left
        ><div class="xz-line"
          ><strong>{{ label }}</strong
          ><span class="xz-muted">共 {{ pagination.total }} {{ unit }}</span
          ><slot name="extra" />
          <ElButton
            v-if="
              !loading &&
              !error &&
              !data.length &&
              (applied || Object.values(filters).some(Boolean))
            "
            type="primary"
            link
            @click="reset"
            >清除筛选</ElButton
          ></div
        ></template
      >
    </ArtTableHeader>
    <ElAlert v-if="error" title="列表加载失败，请刷新重试" type="error" :closable="false" />
    <div v-else-if="$slots.cards" v-loading="loading" class="xz-card-results">
      <slot name="cards" :ids="data.map((row) => Number(row.id))" />
      <ElEmpty v-if="!loading && !data.length" description="没有符合条件的设备" :image-size="88" />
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
      :data="data"
      :pagination="pagination"
      height="auto"
      empty-height="300px"
      :show-table-header="false"
      empty-text="没有符合条件的记录"
      @pagination:size-change="handleSizeChange"
      @pagination:current-change="handleCurrentChange"
    >
      <slot />
    </ArtTable>
  </div>
</template>
<script setup lang="ts">
  import { Search } from '@element-plus/icons-vue'
  import { useTable } from '@/hooks/core/useTable'
  import { list, type Filters, type Section } from '../api'
  import { useCare } from '../model'
  const props = defineProps<{
    section: Section
    hidden?: boolean
    filters: Filters
    hint: string
    label: string
    unit: string
  }>()
  const emit = defineEmits<{ reset: []; keyword: [value: string] }>()
  const { state, refresh, grid, restored } = useCare()
  const keyword = ref(grid.keyword)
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
    const r = await list(props.section, {
      ...params,
      ...props.filters,
      keyword: applied.value,
      date: listDate.value
    })
    return { records: r.data, total: r.total, size: r.per_page, current: r.current_page }
  }
  const {
    data,
    loading,
    error,
    pagination,
    handleSizeChange,
    handleCurrentChange,
    getData,
    fetchData
  } = useTable({ core: { apiFn: read, apiParams: { page: restored?.page || 1 } } })
  watch(
    () => pagination.current,
    (p) => (grid.page = p)
  )
  onMounted(() => {
    if (restored?.scroll) nextTick(() => window.scrollTo(0, restored.scroll))
  })
  function search() {
    applied.value = keyword.value.trim()
    emit('keyword', applied.value)
    getData()
  }
  function reset() {
    const old = JSON.stringify(props.filters)
    keyword.value = ''
    applied.value = ''
    emit('keyword', '')
    emit('reset')
    nextTick(() => {
      if (old === JSON.stringify(props.filters)) getData()
    })
  }
  async function reload() {
    await refresh()
    await fetchData()
  }
  watch(
    () => [...Object.values(props.filters), listDate.value],
    () => getData()
  )
  watch(
    () => state.value.revision,
    async () => {
      await fetchData()
      if (!data.value.length && pagination.current > 1) await getData()
    }
  )
</script>
