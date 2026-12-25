<template>
  <DeviceTest v-if="testing" :key="testing.id" :device="testing" />
  <ElDrawer
    v-if="ui.deviceDetail && detail"
    v-model="ui.deviceDetail"
    title="设备详情"
    class="xz-drawer"
    size="min(510px,95vw)"
    destroy-on-close
  >
    <div class="xz-body device-detail">
      <div class="xz-split device-head">
        <b class="device-name">{{ detail.alias }}</b>
        <span :class="['xz-dot', detail.online ? 'green' : 'orange']">{{
          detail.online ? '在线' : '离线'
        }}</span>
      </div>

      <section class="device-group">
        <h3>基本信息</h3>
        <dl class="device-grid">
          <div>
            <dt>设备编号</dt>
            <dd>{{ detail.code }}</dd>
          </div>
          <div>
            <dt>MAC 地址</dt>
            <dd>{{ detail.mac || '—' }}</dd>
          </div>
          <div v-if="state.platform" class="full">
            <dt>所属医院</dt>
            <dd>{{ hospitalName(detail.hospitalId) }}</dd>
          </div>
        </dl>
      </section>

      <section class="device-group">
        <h3>绑定信息</h3>
        <dl class="device-grid triple">
          <div>
            <dt>绑定患者</dt>
            <dd>{{ person(detail.patientId)?.name || (detail.hospitalId ? '待分配' : '—') }}</dd>
          </div>
          <div>
            <dt>小程序绑定</dt>
            <dd>
              <MiniBinding v-if="detail.patientId" :bound="detail.mini" />
              <template v-else>{{ detail.mini ? '已绑定' : '未绑定' }}</template>
            </dd>
          </div>
          <div>
            <dt>分配日期</dt>
            <dd>{{ detail.bound || '—' }}</dd>
          </div>
        </dl>
      </section>

      <section class="device-group">
        <h3>运行状态</h3>
        <dl class="device-grid">
          <div>
            <dt>电量</dt>
            <dd>{{ detail.battery == null ? '—' : detail.battery + '%' }}</dd>
          </div>
          <div>
            <dt>WiFi 状态</dt>
            <dd>{{ detail.wifi || '—' }}</dd>
          </div>
          <div>
            <dt>固件版本</dt>
            <dd>{{ detail.version || '—' }}</dd>
          </div>
          <div>
            <dt>最后活跃</dt>
            <dd>{{ detail.heartbeat || '—' }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="detail.hospitalId" class="device-group">
        <h3>设备操作</h3>
        <div class="xz-line device-tools">
          <ElButton type="primary" plain @click="ui.testDevice = detail.id">测试</ElButton>
          <ElButton @click="ui.memoryDevice = detail.id">设备记忆体</ElButton>
        </div>
        <p v-if="detail.lastAction" class="xz-hint device-action-hint">{{ detail.lastAction }}</p>
      </section>
    </div>
    <template #footer>
      <ElButton
        v-if="can(809) && detail.patientId"
        @click="go('conversations', { patientId: detail.patientId })"
        >对话记录</ElButton
      >
      <ElButton v-if="detail.patientId" type="danger" plain @click="binding(detail.patientId)"
        >解绑设备</ElButton
      >
      <template v-else-if="detail.hospitalId">
        <ElButton @click="binding(0, detail.id)">绑定已有患者</ElButton>
        <ElButton
          v-if="can(802) && availableForIntake(detail)"
          type="primary"
          @click="createPatient(detail.id)"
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
      <div class="xz-split">
        <div
          ><b>{{ person(mem.patientId)?.name || '未绑定患者' }}</b>
          <small>{{ mem.mac || mem.code }}</small></div
        >
        <ElButton :loading="reading" :disabled="busy" @click="refreshMemory()">刷新</ElButton>
      </div>
      <div v-loading="reading" style="min-height: 120px">
        <div v-for="item in memory?.items" :key="item.id" class="xz-split xz-record">
          <div class="memory-text"
            >{{ item.content }}<small>ID {{ item.id }} · 更新于 {{ item.updatedAt }}</small></div
          >
          <ElButton link type="danger" :disabled="busy" @click="forget(item)">清除</ElButton>
        </div>
        <ElAlert
          v-if="memoryError"
          type="warning"
          title="读取失败，请刷新后重试"
          :closable="false"
        />
        <ElEmpty
          v-else-if="!reading && !memory?.items.length"
          :image-size="70"
          description="当前设备暂无记忆内容"
        />
        <ElPagination
          v-if="memory && memory.total > pageSize"
          :current-page="page"
          :page-size="pageSize"
          :total="memory.total"
          layout="prev, pager, next"
          @current-change="refreshMemory"
        />
      </div>
    </div>
  </ElDrawer>
</template>
<script setup lang="ts">
  import MiniBinding from './MiniBinding.vue'
  import DeviceTest from './DeviceTest.vue'
  import { readMemory, type DeviceMemory } from '../api/xiaozhi'
  import { useCare, confirmAction, availableForIntake } from '../model'
  const { ui, device, person, state, hospitalName, can, busy, save, startIntake, binding, go } =
    useCare()
  const testing = computed(() => device(ui.testDevice))
  const detail = computed(() => device(ui.deviceId))
  const mem = computed(() => device(ui.memoryDevice))
  function createPatient(id: number) {
    ui.deviceDetail = false
    startIntake(id)
  }
  const memory = ref<Awaited<ReturnType<typeof readMemory>>>()
  const reading = ref(false),
    memoryError = ref(false)
  let version = 0
  const page = ref(1),
    pageSize = 10
  async function refreshMemory(next = page.value) {
    const target = mem.value
    const current = ++version
    memory.value = undefined
    if (!target) return
    reading.value = true
    memoryError.value = false
    try {
      const data = await readMemory(target.mac || '', next, pageSize)
      if (current !== version) return
      if (data.patientId !== target.patientId) memoryError.value = true
      else {
        page.value = next
        memory.value = data
      }
    } catch {
      if (current === version) memoryError.value = true
    } finally {
      if (current === version) reading.value = false
    }
  }
  watch(
    () => ui.memoryDevice,
    () => refreshMemory(1),
    { immediate: true }
  )
  async function forget(item: DeviceMemory) {
    const target = mem.value
    if (
      !target?.mac ||
      !(await confirmAction('清除「' + item.content + '」后无法恢复。', '清除单条记忆', '确认清除'))
    )
      return
    if (target.id !== mem.value?.id || !memory.value?.items.includes(item)) return
    const next = memory.value.items.length === 1 && page.value > 1 ? page.value - 1 : page.value
    if (
      await save(
        'memory/delete',
        { macAddress: target.mac, memoryNodeId: item.id },
        '该条记忆已清除'
      )
    )
      await refreshMemory(next)
  }
</script>

<style scoped>
  .device-detail {
    display: flex;
    flex-direction: column;
  }

  .device-head {
    padding-bottom: 16px;
    border-bottom: 1px solid var(--xz-line);
  }

  .device-name {
    font-size: 18px;
    line-height: 26px;
  }

  .device-group {
    padding-top: 20px;
  }

  .device-group + .device-group {
    margin-top: 20px;
    border-top: 1px solid var(--xz-line);
  }

  .device-group h3 {
    margin-bottom: 12px;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
    color: var(--xz-ink);
  }

  .device-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 20px;
  }

  .device-grid.triple {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px 16px;
  }

  .device-grid > div {
    min-width: 0;
  }

  .device-grid .full {
    grid-column: 1 / -1;
  }

  .device-grid dt {
    font-size: 12px;
    line-height: 18px;
    color: var(--xz-soft);
  }

  .device-grid dd {
    margin-top: 4px;
    font-size: 14px;
    font-weight: 500;
    line-height: 22px;
    color: var(--xz-ink);
    overflow-wrap: anywhere;
  }

  .device-tools {
    flex-wrap: wrap;
    gap: 10px;
  }

  .device-action-hint {
    margin-top: 10px;
  }

  .memory-text {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  @media (width <= 440px) {
    .device-grid.triple {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
