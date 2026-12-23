<template>
  <div class="device-cards">
    <article v-for="d in devices" :key="d.id">
      <header class="xz-split">
        <button class="xz-person" @click="showDevice(d.id)">
          <span :class="['xz-avatar', d.kind === '音箱' ? 'v1' : 'v2']"
            ><ElIcon><Headset v-if="d.kind === '音箱'" /><FirstAidKit v-else /></ElIcon
          ></span>
          <span class="min-w-0"
            ><b class="xz-cut" :title="d.alias">{{ d.alias }}</b
            ><small>{{ d.code }}</small></span
          >
        </button>
        <span :class="['xz-dot', d.online ? 'green' : 'gray']">{{
          d.online ? '在线' : '离线'
        }}</span>
      </header>
      <div class="xz-split">
        <ElButton
          link
          type="primary"
          v-if="d.patientId && can(802)"
          @click="showPatient(d.patientId)"
          >{{ person(d.patientId)?.name }}</ElButton
        >
        <span v-else>{{ person(d.patientId)?.name || '待分配' }}</span>
        <span
          v-if="d.patientId"
          :class="['xz-tag', primary(d) ? (d.online ? 'blue' : 'orange') : '']"
          >{{ primary(d) ? (d.online ? '主提醒' : '主提醒 · 离线') : '辅助设备' }}</span
        >
        <span v-else class="xz-muted">{{ deviceName(d) }}</span>
      </div>
      <div class="xz-split"
        ><span>最后心跳</span><span>{{ d.heartbeat || '—' }}</span></div
      >
      <div class="xz-split"
        ><span>固件 {{ d.version }}</span
        ><span>{{ d.battery === null ? '电量未知' : '电量 ' + d.battery + '%' }}</span></div
      >
      <small class="xz-cut" :title="status(d)" :class="{ 'xz-warn': !d.online && primary(d) }">{{
        status(d)
      }}</small>
      <footer class="xz-split">
        <ElButton type="primary" link @click="showDevice(d.id)">详情</ElButton>
        <ElButton
          link
          type="primary"
          :disabled="busy || !d.online"
          @click="save('devices/manage', { action: 'test', id: d.id }, '连通测试已完成')"
          >连通测试</ElButton
        >
        <ElButton link type="primary" @click="binding(d.patientId, d.patientId ? 0 : d.id)">{{
          d.patientId ? '管理绑定' : '分配'
        }}</ElButton>
        <ElButton link type="primary" v-if="d.patientId" @click="emit('replace', d)">换机</ElButton>
        <ElButton link type="primary" v-else @click="editDevice(d.id)">编辑</ElButton>
      </footer>
    </article>
  </div>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { FirstAidKit, Headset } from '@element-plus/icons-vue'
  import { deviceName, useCare } from '../model'
  import type { Device } from '../api'
  const props = defineProps<{ ids: number[] }>()
  const emit = defineEmits<{ replace: [device: Device] }>()
  const { device, linked, person, can, showDevice, showPatient, binding, save, busy, editDevice } =
    useCare()
  const devices = computed(() => props.ids.map((id) => device(id)).filter((d): d is Device => !!d))
  const primary = (d: Device) => !!d.patientId && person(d.patientId)?.primary === d.id
  const status = (d: Device) => {
    if (!d.online && primary(d))
      return linked(d.patientId).some((x) => x.online)
        ? '提醒等待同步，可切换至在线设备'
        : '提醒等待同步，请检查连接或换机'
    return (
      displayLabel(d.lastAction) ||
      (d.kind === '音箱' && d.patientId && !d.mini
        ? '小程序待扫码绑定'
        : d.bound
          ? '绑定于 ' + d.bound
          : '暂无操作记录')
    )
  }
</script>
<style scoped>
  .device-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(282px, 100%), 1fr));
    gap: 14px;
    margin-top: 10px;
  }
  article {
    border: 1px solid var(--xz-line);
    border-radius: 12px;
    padding: 16px 16px 0;
    min-width: 0;
    display: grid;
    gap: 10px;
    grid-template-columns: minmax(0, 1fr);
  }
  article:hover {
    border-color: var(--el-color-primary-light-5);
  }
  header {
    margin-bottom: 4px;
  }
  header button {
    min-width: 0;
    text-align: left;
  }
  header .xz-dot {
    flex-shrink: 0;
  }
  .xz-cut {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  article > div {
    font-size: 13px;
  }
  footer {
    border-top: 1px solid var(--xz-line);
    padding: 11px 0;
    gap: 4px;
  }
  footer :deep(.el-button) {
    margin: 0;
  }
</style>
