<template>
  <ElDialog
    v-if="ui.deviceDetail && d"
    :model-value="true"
    title="设备详情"
    width="600px"
    class="xz-archive"
    align-center
    @close="ui.deviceDetail = false"
  >
    <div class="xz-body">
      <div class="xz-callout xz-split">
        <div
          ><strong>{{ d.alias }}</strong
          ><p>{{ deviceName(d) }} · {{ d.code }}</p></div
        >
        <span :class="['xz-badge', d.online ? 'green' : 'gray']">{{
          d.online ? '在线' : '离线'
        }}</span>
      </div>
      <p v-if="owner?.primary === d.id && !d.online" class="xz-warn mt-3"
        >主设备离线，后续提醒等待同步。{{
          linked(owner.id).some((x) => x.online) ? '可切换至在线设备。' : '请检查设备连接或换机。'
        }}</p
      >
      <ElTabs class="mt-3">
        <ElTabPane label="设备信息">
          <dl class="xz-facts">
            <dt>设备 SN</dt><dd>{{ d.sn }}</dd
            ><dt>MAC</dt><dd>{{ d.mac || '尚未映射' }}</dd
            ><dt>设备来源</dt><dd>{{ deviceName(d) }}</dd> <dt>绑定患者</dt
            ><dd>{{ owner?.name || '待分配' }}</dd> <dt>提醒角色</dt
            ><dd>{{ !owner ? '未分配' : owner.primary === d.id ? '主提醒设备' : '辅助设备' }}</dd>
            <dt>绑定日期</dt><dd>{{ d.bound || '—' }}</dd
            ><dt>最后心跳</dt><dd>{{ d.heartbeat }}</dd> <dt>固件版本</dt><dd>{{ d.version }}</dd>
            <dt>电量</dt><dd>{{ d.battery == null ? '待同步' : d.battery + '%' }}</dd>
            <template v-if="d.kind === '音箱'"
              ><dt>小程序</dt><dd>{{ d.mini ? '已绑定' : '未绑定' }}</dd
              ><dt>Wi-Fi</dt><dd>{{ d.wifi }}</dd></template
            >
          </dl>
          <div class="xz-line mt-5">
            <ElButton @click="operate('test')" :disabled="!d.online">连通测试</ElButton>
            <ElButton
              @click="operate('upgrade')"
              :disabled="!d.online || d.version === (d.kind === '音箱' ? '2.4.0' : '1.9.0')"
              >更新固件</ElButton
            >
            <ElButton
              v-if="d.kind === '音箱' && owner"
              type="primary"
              plain
              @click="operate('mini')"
              >{{ d.mini ? '解除小程序绑定' : '扫码绑定小程序' }}</ElButton
            >
          </div>
          <p v-if="!d.online || d.lastAction" class="xz-hint"
            >{{ !d.online ? '设备离线，测试与固件升级暂不可用。' : ''
            }}{{ displayLabel(d.lastAction) }}</p
          >
          <p v-if="d.lastCheck" class="xz-hint">状态刷新于 {{ d.lastCheck }}</p>
          <div v-if="owner && (can(809) || can(808))" class="xz-record">
            <div class="xz-split"
              ><b>最近互动</b
              ><div>
                <ElButton
                  v-if="can(808)"
                  link
                  type="primary"
                  @click="go('messages', { patientId: owner.id, deviceId: d.id })"
                  >推送记录</ElButton
                >
                <ElButton
                  v-if="can(809)"
                  link
                  type="primary"
                  @click="go('conversations', { patientId: owner.id, deviceId: d.id })"
                  >对话记录</ElButton
                ></div
              ></div
            >
            <small>{{
              recent ? recent.at + ' · ' + recent.text : '当前患者暂无该设备的互动记录'
            }}</small></div
          >
        </ElTabPane>
        <ElTabPane v-if="d.kind === '音箱'" label="设备记忆">
          <div class="mt-3"
            ><div class="xz-split"
              ><b>设备记忆体</b
              ><ElButton type="primary" link :disabled="!d.online" @click="operate('refreshMemory')"
                >刷新记忆</ElButton
              ><ElButton type="danger" link :disabled="!d.memories.length" @click="operate('clear')"
                >清除记忆</ElButton
              ></div
            >
            <p class="xz-hint">{{ d.memories.join('、') || '暂无设备记忆' }}</p
            ><small v-if="d.memoryRead">读取于 {{ d.memoryRead }}</small></div
          >
        </ElTabPane>
        <ElTabPane label="绑定与变更记录">
          <div class="xz-label">绑定期间</div>
          <small v-if="!d.periods?.length">暂无绑定期间</small>
          <p v-for="v in d.periods" :key="v.start + v.patientId"
            >{{ v.start }} 至 {{ v.end || '现在' }} ·
            {{ person(v.patientId)?.name || '历史档案' }}</p
          >
          <div class="xz-label">绑定与变更历史</div>
          <p class="xz-hint" v-for="(h, i) in d.log" :key="i"
            >{{ h.at }} {{ owner?.id === h.patientId ? owner.name : '历史绑定' }} {{ h.text }}</p
          >
          <small v-if="!d.log.length">暂无绑定记录</small>
        </ElTabPane></ElTabs
      >
    </div>
    <template #footer>
      <ElButton
        v-if="owner?.primary === d.id && !d.online && linked(owner.id).some((x) => x.online)"
        type="warning"
        plain
        @click="fromDetail('bind')"
        >手动切换主设备</ElButton
      >
      <ElButton @click="fromDetail('edit')">编辑设备</ElButton>
      <ElButton v-if="!owner && can(802)" @click="fromDetail('create')">为新患者建档</ElButton>
      <ElButton type="primary" @click="fromDetail('bind')">{{
        owner ? '管理绑定' : '分配设备'
      }}</ElButton>
    </template>
  </ElDialog>
  <ElDialog
    v-if="ui.deviceForm"
    :model-value="true"
    :title="d ? '编辑设备' : '新增设备'"
    width="454px"
    align-center
    :close-on-click-modal="false"
    @close="ui.deviceForm = false"
  >
    <div class="xz-body">
      <ElForm label-position="top">
        <ElFormItem label="设备类型"
          ><ElRadioGroup v-model="form.kind" :disabled="!!d"
            ><ElRadio value="音箱">小智音箱</ElRadio
            ><ElRadio value="药盒">智慧药盒</ElRadio></ElRadioGroup
          ></ElFormItem
        >
        <ElFormItem label="设备编号" required
          ><ElInput v-model="form.code" :disabled="!!d" maxlength="24" placeholder="例如 XZ-2001"
        /></ElFormItem>
        <ElFormItem label="设备别名" required
          ><ElInput v-model="form.alias" maxlength="30" placeholder="请输入便于识别的名称"
        /></ElFormItem>
        <ElFormItem label="设备 SN"
          ><ElInput v-model.trim="form.sn" placeholder="默认使用设备编号" maxlength="64"
        /></ElFormItem>
        <ElFormItem label="MAC 地址"
          ><ElInput v-model.trim="form.mac" placeholder="例如 02:00:00:00:00:01"
        /></ElFormItem>
        <ElFormItem v-if="!d" label="分配患者（选填）"
          ><ElSelect v-model="form.patientId" filterable clearable placeholder="暂不分配"
            ><ElOption
              v-for="p in state.patients.filter((p) => !p.archived)"
              :key="p.id"
              :value="p.id"
              :label="p.name + ' · ' + p.code"
              :disabled="linked(p.id).some((v) => v.kind === form.kind)" /></ElSelect></ElFormItem
        ><ElFormItem label="连接状态"
          ><ElSwitch v-model="form.online" active-text="在线" inactive-text="离线"
        /></ElFormItem>
      </ElForm>
      <p class="xz-hint" v-if="!d">首次分配将作为主设备，已有主设备时默认作为辅助设备。</p>
    </div>
    <template #footer
      ><ElButton @click="ui.deviceForm = false">取消</ElButton
      ><ElButton :loading="busy" type="primary" @click="submit">保存设备</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { useCare, deviceName, confirmAction } from '../model'
  import { ElMessage } from 'element-plus'
  const {
    can,
    go,
    ui,
    state,
    linked,
    device,
    person,
    busy,
    save,
    startIntake,
    binding,
    editDevice
  } = useCare()
  const d = computed(() => device(ui.deviceId))
  const owner = computed(() => person(d.value?.patientId || 0))
  const recent = computed(() =>
    state.value.conversations.find(
      (r) => r.patientId === owner.value?.id && r.deviceId === d.value?.id
    )
  )
  const form = reactive({
    kind: d.value?.kind || '音箱',
    sn: d.value?.sn || '',
    mac: d.value?.mac || '',
    alias: d.value?.alias || '',
    code: d.value?.code || '',
    online: d.value?.online || false,
    patientId: undefined as number | undefined
  })
  watch(
    () => form.kind,
    () => {
      form.patientId = undefined
    }
  )
  async function operate(action: 'refreshMemory' | 'test' | 'mini' | 'upgrade' | 'clear') {
    const v = d.value!
    if (
      action === 'clear' &&
      !(await confirmAction('仅清除当前音箱记忆，患者记忆不变。', '清除设备记忆', '确认清除'))
    )
      return
    if (
      action === 'mini' &&
      !(await confirmAction(
        v.mini
          ? '解除小程序关联，设备仍属于该患者。'
          : '请确认患者已扫码，仅关联 ' + owner.value?.name + ' 与 ' + v.code + '。',
        v.mini ? '解除小程序绑定' : '小程序扫码绑定',
        '确认'
      ))
    )
      return
    await save('devices/manage', { id: v.id, action }, '设备操作已完成')
  }
  function fromDetail(target: 'edit' | 'create' | 'bind') {
    const current = d.value
    if (!current) return
    ui.deviceDetail = false
    if (target === 'edit') editDevice(current.id)
    else if (target === 'create') startIntake(current.id)
    else binding(current.patientId, current.patientId ? 0 : current.id)
  }
  async function submit() {
    if (!form.alias.trim() || !form.code.trim()) return ElMessage.warning('请填写设备编号和别名')
    const ok = d.value
      ? await save('devices/update', { ...form, id: d.value.id }, '设备状态已更新')
      : await save(
          'devices/save',
          { ...form, code: form.code.trim().toUpperCase() },
          form.patientId ? '设备已分配' : '设备已加入待分配列表'
        )
    if (ok) ui.deviceForm = false
  }
</script>
