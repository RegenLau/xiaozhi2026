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
        ><dt>MAC 地址</dt><dd>{{ detail.mac }}</dd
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
        <ElButton
          v-if="detail.patientId && !detail.mini && can(802)"
          @click="ui.miniDevice = detail.id"
          >扫码绑定小程序</ElButton
        >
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
        <ElButton :loading="reading" @click="refreshMemory">刷新</ElButton>
      </div>
      <small v-if="memory?.readAt">读取于 {{ memory?.readAt }}</small>
      <div v-for="(text, index) in memory?.items" :key="text + index" class="xz-split xz-record">
        <span>{{ text }}</span
        ><ElButton link type="danger" :disabled="busy" @click="forget(index, text)">清除</ElButton>
      </div>
      <ElAlert v-if="memoryError" type="warning" title="读取失败，请刷新后重试" :closable="false" />
      <ElEmpty
        v-else-if="!reading && !memory?.items.length"
        :image-size="70"
        description="暂无设备记忆"
      />
    </div>
  </ElDrawer>
  <ElDialog
    v-if="mini"
    :model-value="true"
    title="扫码绑定小程序用户"
    width="440px"
    align-center
    append-to-body
    :close-on-click-modal="false"
    :show-close="!busy"
    :close-on-press-escape="!busy"
    @close="ui.miniDevice = 0"
  >
    <div class="xz-body text-center">
      <b>{{ person(mini.patientId)?.name }} · {{ mini.code }}</b>
      <MiniBinding
        v-if="!mini.mini && !busy && !miniError"
        :device-id="mini.id"
        :patient-id="mini.patientId"
        @scanned="bindMini"
      />
      <p v-else class="xz-hint">{{
        miniError ? '未完成绑定，请刷新后重新出示绑定码' : '已收到扫码回执，正在绑定…'
      }}</p>
    </div>
    <template #footer
      ><ElButton :disabled="busy" @click="ui.miniDevice = 0">关闭</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import MiniBinding from './MiniBinding.vue'
  import { readMemory } from '../api/xiaozhi'
  import { useCare, confirmAction } from '../model'
  const { ui, device, person, can, busy, save, startIntake, binding, go } = useCare()
  const detail = computed(() => device(ui.deviceId))
  const mem = computed(() => device(ui.memoryDevice))
  const mini = computed(() => device(ui.miniDevice))
  function createPatient(id: number) {
    ui.deviceDetail = false
    startIntake(id)
  }
  const memory = ref<Awaited<ReturnType<typeof readMemory>>>()
  const reading = ref(false),
    memoryError = ref(false),
    miniError = ref(false)
  let version = 0
  async function refreshMemory() {
    const target = mem.value
    const current = ++version
    memory.value = undefined
    if (!target) return
    reading.value = true
    memoryError.value = false
    try {
      const data = await readMemory(target.id)
      if (current !== version) return
      if (data.patientId !== target.patientId) memoryError.value = true
      else memory.value = data
    } catch {
      if (current === version) memoryError.value = true
    } finally {
      if (current === version) reading.value = false
    }
  }
  watch(() => ui.memoryDevice, refreshMemory, { immediate: true })
  watch(
    () => ui.miniDevice,
    () => {
      miniError.value = false
    }
  )
  async function forget(index: number, text: string) {
    const id = mem.value?.id
    if (
      id &&
      (await confirmAction('清除「' + text + '」后无法恢复。', '清除单条记忆', '确认清除')) &&
      (await save('devices/manage', { id, action: 'forget', index, text }, '该条记忆已清除'))
    )
      await refreshMemory()
  }
  async function bindMini(ticket: string) {
    const d = mini.value
    if (!d || d.mini) return
    if (
      await save(
        'devices/manage',
        { id: d.id, patientId: d.patientId, ticket, action: 'mini' },
        '已绑定小程序用户'
      )
    )
      ui.miniDevice = 0
    else miniError.value = true
  }
</script>
