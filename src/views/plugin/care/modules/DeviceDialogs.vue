<template>
  <ElDrawer
    v-if="ui.deviceDetail && detail"
    v-model="ui.deviceDetail"
    title="设备详情"
    class="xz-drawer"
    size="min(510px,95vw)"
    destroy-on-close
  >
    <div class="xz-body">
      <div class="xz-line"
        ><b class="xz-big">{{ detail.alias }}</b
        ><span :class="['xz-dot', detail.online ? 'green' : 'orange']">{{
          detail.online ? '在线' : '离线'
        }}</span></div
      >
      <dl class="xz-facts">
        <dt>设备编号</dt><dd>{{ detail.code }}</dd
        ><dt>绑定患者</dt><dd>{{ person(detail.patientId)?.name || '待分配' }}</dd> <dt>小程序</dt
        ><dd>{{ detail.mini ? '已绑定' : '未绑定' }}</dd
        ><dt>绑定日期</dt><dd>{{ detail.bound || '—' }}</dd> <dt>电量</dt
        ><dd>{{ detail.battery == null ? '—' : detail.battery + '%' }}</dd
        ><dt>WiFi 状态</dt><dd>{{ detail.wifi }}</dd> <dt>固件版本</dt><dd>{{ detail.version }}</dd
        ><dt>最后活跃</dt><dd>{{ detail.heartbeat }}</dd>
      </dl>
      <div class="xz-line">
        <ElButton
          type="primary"
          plain
          :disabled="!detail.online"
          :loading="busy"
          @click="save('devices/manage', { id: detail.id, action: 'test' }, '连通测试通过')"
          >连通测试</ElButton
        >
        <ElButton @click="ui.memoryDevice = detail.id">设备记忆体</ElButton>
        <ElButton v-if="detail.patientId && can(802)" @click="ui.miniDevice = detail.id">{{
          detail.mini ? '解除小程序绑定' : '扫码绑定小程序'
        }}</ElButton>
      </div>
      <p v-if="!detail.online" class="xz-hint">音箱离线，恢复连接后可测试。</p>
      <p v-else-if="detail.lastAction" class="xz-hint">{{ detail.lastAction }}</p>
    </div>
    <template #footer>
      <ElButton
        v-if="can(809) && detail.patientId"
        @click="go('conversations', { patientId: detail.patientId })"
        >对话记录</ElButton
      >
      <ElButton v-if="detail.patientId" @click="binding(detail.patientId)">解绑设备</ElButton>
      <template v-else>
        <ElButton @click="binding(0, detail.id)">绑定已有患者</ElButton>
        <ElButton v-if="can(802)" type="primary" @click="createPatient(detail.id)"
          >患者建档</ElButton
        >
      </template>
    </template>
  </ElDrawer>
  <ElDrawer
    v-if="mem"
    :model-value="true"
    title="设备记忆体"
    class="xz-drawer"
    size="min(490px,95vw)"
    append-to-body
    @close="ui.memoryDevice = 0"
  >
    <div class="xz-body">
      <div class="xz-split"
        ><b>{{ mem.code }} · {{ person(mem.patientId)?.name || '待分配' }}</b>
        <ElButton
          :loading="busy"
          @click="save('devices/manage', { id: mem.id, action: 'refreshMemory' }, '记忆已刷新')"
          >刷新</ElButton
        >
      </div>
      <small v-if="mem.memoryRead">读取于 {{ mem.memoryRead }}</small>
      <div v-for="(text, index) in mem.memories" :key="text + index" class="xz-split xz-record">
        <span>{{ text }}</span
        ><ElButton link type="danger" :disabled="busy" @click="forget(index, text)">清除</ElButton>
      </div>
      <ElEmpty v-if="!mem.memories.length" :image-size="70" description="暂无设备记忆" />
    </div>
  </ElDrawer>
  <ElDialog
    v-if="mini"
    :model-value="true"
    :title="mini.mini ? '解除小程序绑定' : '扫码绑定小程序用户'"
    width="416px"
    align-center
    append-to-body
    @close="ui.miniDevice = 0"
  >
    <div class="xz-body text-center">
      <b>{{ person(mini.patientId)?.name }} · {{ mini.code }}</b>
      <p v-if="mini.mini" class="xz-hint">仅解除小程序关联，患者仍绑定当前音箱。</p>
      <template v-else>
        <div class="qr"
          ><QrcodeVue :size="160" :value="'xiaozhi-local:bind/' + mini.id + '/' + state.revision"
        /></div>
        <p>请患者扫码后确认绑定</p>
      </template>
    </div>
    <template #footer>
      <ElButton @click="ui.miniDevice = 0">取消</ElButton>
      <ElButton :type="mini.mini ? 'danger' : 'primary'" :loading="busy" @click="toggleMini">{{
        mini.mini ? '确认解除' : '已扫码，确认绑定'
      }}</ElButton>
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import QrcodeVue from 'qrcode.vue'
  import { useCare, confirmAction } from '../model'
  const { ui, state, device, person, can, busy, save, startIntake, binding, go } = useCare()
  const detail = computed(() => device(ui.deviceId))
  const mem = computed(() => device(ui.memoryDevice))
  const mini = computed(() => device(ui.miniDevice))
  function createPatient(id: number) {
    ui.deviceDetail = false
    startIntake(id)
  }
  async function forget(index: number, text: string) {
    const id = mem.value?.id
    if (id && (await confirmAction('清除「' + text + '」后无法恢复。', '清除单条记忆', '确认清除')))
      await save('devices/manage', { id, action: 'forget', index, text }, '该条记忆已清除')
  }
  async function toggleMini() {
    const d = mini.value
    if (
      d &&
      (await save(
        'devices/manage',
        { id: d.id, action: 'mini' },
        d.mini ? '已解除小程序绑定' : '已绑定小程序用户'
      ))
    )
      ui.miniDevice = 0
  }
</script>
<style scoped>
  .qr {
    display: flex;
    justify-content: center;
    background: white;
    width: 184px;
    padding: 12px;
    margin: 16px auto;
  }
</style>
