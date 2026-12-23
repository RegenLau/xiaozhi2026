<template>
  <CareFrame title="缺药上报" hide-title>
    <ServiceList
      section="shortages"
      title="缺药记录"
      hint="患者姓名、手机号或药品"
      :stats="statusStats(statuses)"
      :options="options"
    >
      <template #actions>
        <ElButton type="primary" :icon="Plus" @click="openService('shortages')">登记缺药</ElButton>
      </template>
      <template #notice>
        <section v-if="low.length && can(803)" class="stock-notice mb-3"
          ><div class="xz-line"
            ><b>药品余量偏低</b
            ><span class="xz-hint">按登记余量估算 3 天内用完，仅供参考</span></div
          >
          <div v-for="item in low" :key="item.v.id + drugKey(item.m)" class="xz-split xz-record"
            ><span
              >{{ person(item.v.patientId)?.name }} · {{ item.m.name }} {{ item.m.spec }} · 剩余
              {{ item.m.remaining }} {{ item.m.stockUnit }}</span
            >
            <ElButton
              link
              type="primary"
              @click="
                openService(
                  'shortages',
                  item.v.patientId,
                  0,
                  item.m.name,
                  '',
                  drugKey(item.m),
                  item.v.id
                )
              "
              >登记缺药</ElButton
            ></div
          >
        </section>
      </template>
      <ElTableColumn label="上报药品" min-width="155"
        ><template #default="{ row }"
          >{{ row.drug }}<small>{{ row.spec }} {{ row.outcome }}</small></template
        ></ElTableColumn
      >
      <ElTableColumn label="上报余量" min-width="126"
        ><template #default="{ row }"
          ><b>{{ row.remaining }}</b
          ><small :class="{ red: !row.days && row.status !== '已处理' }">{{
            row.days ? '预计可用 ' + row.days + ' 天' : '不足 1 天'
          }}</small></template
        ></ElTableColumn
      >
      <ElTableColumn label="上报来源 / 时间" min-width="158"
        ><template #default="{ row }"
          >{{ row.source }}<small>{{ row.at.slice(0, 16) }}</small></template
        ></ElTableColumn
      >
      <ElTableColumn label="处理人 / 结果" min-width="150"
        ><template #default="{ row }"
          >{{ row.handler || '—'
          }}<small class="xz-cut" :title="row.note || row.events[0]?.text">{{
            row.note || row.events[0]?.text
          }}</small></template
        ></ElTableColumn
      >
    </ServiceList>
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { drugKey, useCarePage } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import ServiceList from '../modules/ServiceList.vue'
  import { stockSources, statusStats } from '../services'
  defineOptions({ name: 'CareShortages' })
  const { can, state, person, openService } = useCarePage()
  const low = computed(() =>
    state.value.plans
      .filter((v) => v.start <= state.value.today && v.end >= state.value.today)
      .flatMap((v) =>
        v.meds
          .filter(
            (m) =>
              m.remaining != null &&
              m.unit === m.stockUnit &&
              m.remaining <= parseFloat(m.dose) * m.times.length * 3 &&
              !state.value.shortages.some((r) => r.planId === v.id && r.key === drugKey(m))
          )
          .map((m) => ({ v, m }))
      )
  )
  const statuses = ['未完成', '待处理', '处理中', '已处理']
  const options = [
    { key: 'status', title: '处理状态', values: statuses },
    { key: 'source', title: '上报来源', values: stockSources }
  ]
</script>
<style scoped>
  .stock-notice {
    padding: 12px 16px;
    background: var(--xz-pale);
    border-radius: 8px;
  }
  .stock-notice .xz-line,
  .stock-notice .xz-split {
    flex-wrap: wrap;
  }
</style>
