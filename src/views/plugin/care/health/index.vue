<template>
  <CareFrame title="慢病指标" hide-title>
    <ServiceList
      section="health"
      :stats="stats"
      :daily="mode === '按日汇总'"
      :title="mode === '明细' ? '指标记录' : '每日指标'"
      hint="姓名、手机号或患者编号"
      :options="options"
    >
      <template #actions>
        <ElButton type="primary" :icon="Plus" @click="openService('health')">新增指标</ElButton>
      </template>
      <template #extra>
        <ElRadioGroup v-model="mode">
          <ElRadioButton label="明细" value="明细" /><ElRadioButton
            label="按日汇总"
            value="按日汇总"
          />
        </ElRadioGroup>
      </template>
      <template v-if="mode === '按日汇总'">
        <ElTableColumn label="测量日期" prop="date" min-width="126" />
        <ElTableColumn
          v-for="key in labels"
          :key="key"
          :label="key + ' · ' + unit(key)"
          min-width="175"
        >
          <template #default="{ row }">
            <template v-if="row.readings?.[key]">
              <div v-for="r in row.readings[key]" :key="r.id">
                <ElButton
                  link
                  :type="r.status === '待响应' ? 'warning' : 'primary'"
                  @click="openService('health', r.patientId, r.id)"
                >
                  {{ r.value }} · {{ r.status }}
                </ElButton>
                <small>{{ r.source }}</small>
              </div>
            </template>
            <span v-else class="xz-muted">—</span>
          </template>
        </ElTableColumn>
      </template>
      <template v-else>
        <ElTableColumn label="测量日期" min-width="125"
          ><template #default="{ row }">{{ row.at.slice(0, 10) }}</template></ElTableColumn
        >
        <ElTableColumn label="指标" prop="label" min-width="104" />
        <ElTableColumn label="测量值" min-width="144"
          ><template #default="{ row }"
            ><b>{{ row.value }}</b> {{ unit(row.label) }}
            <small v-if="previous.get(row.id)"
              >上次 {{ previous.get(row.id)?.value }} ·
              {{ previous.get(row.id)?.at.slice(5, 10) }}</small
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="数据来源" prop="source" min-width="105" />
        <ElTableColumn label="响应人" min-width="125"
          ><template #default="{ row }"
            >{{ row.handler || '—'
            }}<small v-if="row.handled">{{ row.handled.slice(0, 16) }}</small></template
          ></ElTableColumn
        >
      </template></ServiceList
    >
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { useCarePage } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import ServiceList from '../modules/ServiceList.vue'
  import { labels, unit, healthSources } from '../services'
  defineOptions({ name: 'CareHealth' })
  const { state, openService, restored } = useCarePage()
  const previous = computed(() => {
    const readings = state.value.health
    const byId = new Map<number, (typeof readings)[number]>()
    const last = new Map<string, (typeof readings)[number]>()
    for (const r of [...readings].reverse()) {
      const key = r.patientId + '-' + r.label
      const prev = last.get(key)
      if (prev) byId.set(r.id, prev)
      last.set(key, r)
    }
    return byId
  })
  const mode = ref(restored?.filters.group === 'day' ? '按日汇总' : '明细')
  const options = [
    { key: 'label', title: '指标类型', values: labels },
    { key: 'source', title: '来源', values: healthSources },
    { key: 'status', title: '响应状态', values: ['待响应', '已响应'] }
  ]
  const stats = [
    { text: '全部记录' },
    { text: '今日上报人数', key: 'today' },
    { text: '待响应', key: 'status', value: '待响应' },
    ...labels.map((value) => ({ text: value, key: 'label', value }))
  ]
</script>
