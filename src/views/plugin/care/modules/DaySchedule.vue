<template>
  <div class="xz-body schedule-list">
    <div
      v-for="t in rows"
      :key="t.id"
      class="xz-record xz-split"
      :class="{ pending: needsTaskAction(t) }"
    >
      <div class="xz-line"
        ><b class="xz-time">{{ t.time }}</b
        ><div
          ><b>{{ t.drug }} {{ t.spec }} · {{ t.dose }}</b
          ><small
            >{{ t.guide }} · 每日 {{ t.freq }} 次 · {{ deviceName(device(t.deviceId)) }}
            {{ device(t.deviceId)?.code }} · {{ t.delivery }}
            {{ t.changed ? ' · 已调整' : '' }}</small
          ><p v-if="t.note">{{ t.note }}</p
          ><small v-if="t.due">下次跟进 {{ t.due }} · {{ t.owner }}</small
          ><small v-if="t.status === '已暂停'">{{ t.reason }}</small></div
        ></div
      >
      <div class="xz-line"
        ><span :class="['xz-badge', taskColors[t.status]]">{{ t.status }}</span>
        <ElButton link type="primary" @click="showTask(t)">{{
          t.followOpen ? '回访处理' : '详情'
        }}</ElButton>
        <ElButton v-if="needsReview(t.status)" link type="primary" @click="showTask(t, 'verify')"
          >核实</ElButton
        >
        <template v-if="editableTask(t, state)"
          ><ElButton link type="primary" @click="showTask(t, 'adjust')">调整本次</ElButton
          ><ElButton link type="primary" @click="pause(t)">{{
            t.status === '待提醒' ? '暂停' : '恢复'
          }}</ElButton></template
        ></div
      > </div
    ><ElEmpty v-if="!rows.length" description="此日期暂无匹配任务" :image-size="72" />
  </div>
</template>
<script setup lang="ts">
  import {
    editableTask,
    useCare,
    deviceName,
    needsReview,
    needsTaskAction,
    taskColors
  } from '../model'
  import type { Task } from '../api'
  defineProps<{ rows: Task[] }>()
  const { state, device, showTask, pause } = useCare()
</script>
<style scoped>
  .schedule-list {
    margin-top: 12px;
  }
  .schedule-list .xz-record {
    position: relative;
    padding: 14px 0 14px 24px;
    border: 0;
    margin: 0;
    gap: 10px;
  }
  .schedule-list .xz-record::before,
  .schedule-list .xz-record::after {
    content: '';
    position: absolute;
    left: 5px;
  }
  .schedule-list .xz-record::before {
    width: 1px;
    top: 0;
    bottom: 0;
    background: var(--xz-line);
  }
  .schedule-list .xz-record:first-child::before {
    top: 50%;
  }
  .schedule-list .xz-record:last-child::before {
    bottom: 50%;
  }
  .schedule-list .xz-record::after {
    width: 10px;
    height: 10px;
    top: 50%;
    transform: translate(-50%, -50%);
    border: 2px solid var(--xz-blue);
    border-radius: 50%;
    background: var(--xz-bg);
  }
  .schedule-list .pending::after {
    border-color: var(--xz-orange);
  }
  .schedule-list .xz-record > .xz-line:first-child {
    flex: 1;
    flex-wrap: nowrap;
  }
  .schedule-list .xz-record > .xz-line:last-child {
    flex-shrink: 0;
  }
</style>
