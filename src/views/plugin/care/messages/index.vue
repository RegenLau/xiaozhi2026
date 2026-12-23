<template>
  <CareFrame title="提醒消息" hide-title>
    <ServiceList
      section="messages"
      title="消息记录"
      hint="患者、接收人、标题或正文"
      :stats="statusStats(statuses)"
      :options="options"
    >
      <template #actions>
        <ElButton type="primary" :icon="Plus" @click="openService('messages')">创建消息</ElButton>
      </template>

      <ElTableColumn label="消息 / 场景" min-width="145">
        <template #default="{ row }">
          <button class="message-title" @click="openService('messages', row.patientId, row.id)"
            ><b class="xz-cut" :title="row.title">{{ row.title }}</b></button
          >
          <small>{{ row.type }} · {{ row.scene }}</small>
        </template>
      </ElTableColumn>
      <ElTableColumn label="接收人 / 渠道" min-width="122">
        <template #default="{ row }"
          >{{ row.receiver }}<small>{{ row.channel }} {{ row.deviceCode }}</small></template
        >
      </ElTableColumn>
      <ElTableColumn label="来源 / 创建时间" min-width="108">
        <template #default="{ row }"
          >{{ row.source }}<small :title="row.at">{{ stamp(row.at) }}</small></template
        >
      </ElTableColumn>
      <ElTableColumn label="推送 / 回执" min-width="118">
        <template #default="{ row }">
          {{
            row.sent
              ? stamp(row.sent)
              : row.scheduled && row.status === '预约中'
                ? '预约 ' + stamp(row.scheduled)
                : '—'
          }}
          <small v-if="row.delivered" class="green" :title="row.delivered"
            >已送达
            {{
              row.delivered.slice(0, 10) === row.sent?.slice(0, 10)
                ? row.delivered.slice(11, 16)
                : stamp(row.delivered)
            }}</small
          >
          <small v-else-if="row.sent">暂无回执</small>
        </template>
      </ElTableColumn>
      <ElTableColumn label="处理情况" min-width="110">
        <template #default="{ row }">
          <span v-if="row.closed" class="xz-muted" :title="row.closed">已人工处理</span>
          <span v-else-if="row.blocked" class="xz-warn">{{ row.blocked }}</span>
          <span v-else-if="row.status === '推送失败'" class="xz-warn">{{
            row.reason || '可重试'
          }}</span>
          <span v-else class="xz-muted">{{
            row.status === '待推送'
              ? '等待手动推送'
              : row.status === '预约中'
                ? '按预约时间推送'
                : row.status === '已推送'
                  ? '—'
                  : row.events[0]?.text
          }}</span>
        </template>
      </ElTableColumn>
    </ServiceList>
  </CareFrame>
</template>
<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { useCarePage } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import ServiceList from '../modules/ServiceList.vue'
  import { channels, statusStats, messageTypes } from '../services'
  defineOptions({ name: 'CareMessages' })
  const { state, openService } = useCarePage()
  function stamp(at: string) {
    return at.startsWith(state.value.today) ? '今天 ' + at.slice(11, 16) : at.slice(5, 16)
  }
  const statuses = ['待推送', '预约中', '推送失败', '已推送', '已取消', '已失效']
  const options = [
    { key: 'status', title: '推送状态', values: statuses },
    { key: 'type', title: '消息类型', values: messageTypes },
    { key: 'channel', title: '推送渠道', values: channels },
    { key: 'recipient', title: '接收方', values: ['患者本人', '家属', '医药师'] },
    { key: 'source', title: '消息来源', values: ['系统推送', '后台创建'] },
    { key: 'scene', title: '触发场景', values: ['人工提醒', '服药任务', '任务补发', '缺药上报'] }
  ]
</script>
<style scoped>
  .message-title {
    max-width: 100%;
    display: block;
    text-align: left;
  }
  .message-title:hover b {
    color: var(--xz-blue);
  }
  .message-title b {
    display: block;
  }
</style>
