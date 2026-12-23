<template>
  <ElDialog
    :model-value="true"
    :title="row ? '消息详情' : ui.relatedTask ? '补发任务提醒' : '创建消息'"
    width="min(650px,95vw)"
    class="xz-archive"
    align-center
    :close-on-click-modal="false"
    @close="close"
  >
    <div class="xz-body">
      <template v-if="row">
        <div class="xz-callout"
          ><div class="xz-split"
            ><b>{{ row.title }}</b
            ><span :class="['xz-tag', row.status === '推送失败' ? 'red' : 'blue']">{{
              row.status
            }}</span></div
          ><p class="message-body">{{ row.text }}</p></div
        >
        <dl class="xz-facts">
          <dt>患者</dt><dd>{{ p?.name }}</dd
          ><dt>接收人</dt><dd>{{ row.receiver }} · {{ row.recipient }}</dd> <dt>消息类型</dt
          ><dd>{{ row.type }}</dd
          ><dt>推送渠道</dt><dd>{{ row.channel }} {{ row.deviceCode }}</dd> <dt>触发场景</dt
          ><dd>{{ row.scene }}</dd
          ><dt>消息来源</dt><dd>{{ row.source }}</dd></dl
        >
        <div class="xz-line mt-3">
          <ElButton
            v-if="row.stockId && can(807)"
            type="primary"
            link
            @click="openService('shortages', row.patientId, row.stockId)"
            >查看缺药上报</ElButton
          >
          <ElButton
            v-if="row.taskId && can(804)"
            link
            type="primary"
            @click="relatedTask(row.taskId)"
            >查看关联任务</ElButton
          >
          <ElButton
            link
            type="primary"
            v-if="can(809)"
            @click="go('conversations', { patientId: row.patientId })"
            >查看对话</ElButton
          >
          <ElButton
            v-if="row.deviceId && device(row.deviceId)?.patientId === row.patientId"
            link
            type="primary"
            @click="openDevice(row.deviceId)"
            >查看设备</ElButton
          >
        </div>
        <p>创建人 {{ row.events.at(-1)?.actor }} · {{ row.at }}</p>
        <p>推送 {{ row.sent || '—' }} · 送达 {{ row.delivered || '暂无回执' }}</p>
        <p v-if="row.closed" class="xz-hint">已结束 · {{ row.closed }}</p>
        <ServiceEvents :events="row.events" />
        <p v-if="row.status === '推送失败'" class="xz-warn"
          >失败原因 · {{ row.reason }}。重试前将重新检查权限与绑定关系。</p
        >
        <p v-if="row.blocked" class="xz-warn">暂不可推送 · {{ row.blocked }}</p>
        <p class="xz-hint" v-if="row.taskId"
          >推送结果只表示消息送达情况，服药结果需在任务中核实。</p
        >
      </template>
      <ElForm v-else label-position="top">
        <div class="xz-formgrid"
          ><ElFormItem label="患者" required
            ><PatientSelect v-model="form.patientId" :locked="!!ui.subject"
          /></ElFormItem>
          <ElFormItem label="消息类型" required
            ><ElSelect v-model="form.type"
              ><ElOption
                v-for="type in messageTypes"
                :key="type"
                :value="type" /></ElSelect></ElFormItem
        ></div>
        <ElFormItem label="接收人及渠道" required>
          <div v-if="p" class="w-full">
            <ElCheckboxGroup v-model="form.targets" class="target-list">
              <ElCheckbox
                v-for="opt in targets"
                :key="opt.code"
                :value="opt.code"
                :disabled="!!opt.reason"
                border
              >
                {{ opt.label }}<small>{{ opt.reason || opt.detail }}</small>
              </ElCheckbox>
            </ElCheckboxGroup>
            <small v-if="!p.consent || !agreement?.enabled"
              >当前协议未确认或已停用，仅可选择医药师站内。</small
            > </div
          ><span v-else class="xz-muted">选定患者后显示可用渠道</span></ElFormItem
        >
        <div v-if="p && form.targets.length" class="xz-callout">
          <b>{{ book ? '预约接收人' : '已选接收人' }} · {{ form.targets.length }} 个渠道</b>
          <p>{{
            targets
              .filter((t) => form.targets.includes(t.code))
              .map((t) => t.label + '（' + t.detail + '）')
              .join('、')
          }}</p>
          <p v-if="offlineTarget" class="xz-warn">{{
            book
              ? '主设备当前离线，预约推送时将再次检查连接。'
              : '主设备离线，立即推送会失败。可取消该渠道或先保存待推送。'
          }}</p>
        </div>
        <ElFormItem required label="标题"
          ><ElInput v-model="form.title" maxlength="60" placeholder="输入消息标题"
        /></ElFormItem>
        <ElFormItem required label="消息内容"
          ><ElInput
            v-model="form.text"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="输入提醒内容"
        /></ElFormItem>
        <div class="xz-line"
          ><ElCheckbox v-model="book">预约推送</ElCheckbox
          ><ElDatePicker
            v-if="book"
            type="datetime"
            v-model="scheduled"
            value-format="YYYY-MM-DD HH:mm"
            format="YYYY-MM-DD HH:mm"
            :disabled-date="beforeToday"
            placeholder="选择预约推送时间"
        /></div>
        <small v-if="book"
          >当前时间 {{ state.today }} {{ state.clock }}，推进工作台时间后触发。</small
        >
        <small v-else>每个所选渠道生成一条推送记录。保存待推送后可手动推送或取消。</small>
      </ElForm>
    </div>
    <template #footer>
      <ElButton @click="close">{{ ui.stockId ? '返回缺药上报' : '关闭' }}</ElButton>
      <template v-if="!row">
        <ElButton v-if="!book" :loading="busy" @click="send(true)">保存待推送</ElButton>
        <ElButton type="primary" :loading="busy" @click="send(false)"
          >{{ book ? '确认预约' : '立即推送'
          }}{{ form.targets.length ? ' · ' + form.targets.length + ' 条' : '' }}</ElButton
        >
      </template>
      <template v-else-if="!row.closed && ['待推送', '推送失败', '预约中'].includes(row.status)">
        <ElButton v-if="row.status === '推送失败'" @click="closeFailure">已人工处理</ElButton>
        <ElButton :loading="busy" @click="process('cancel')">取消推送</ElButton>
        <ElButton
          type="primary"
          v-if="row.status !== '预约中'"
          :disabled="!!row.blocked"
          :loading="busy"
          @click="process('send')"
          >{{ row.status === '推送失败' ? '重试推送' : '立即推送' }}</ElButton
        >
      </template>
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useCare, deviceName, confirmAction } from '../model'
  import { messageTypes } from '../services'
  import PatientSelect from '../modules/PatientSelect.vue'
  import ServiceEvents from '../modules/ServiceEvents.vue'
  const {
    can,
    openService,
    state,
    ui,
    busy,
    save,
    primary,
    person,
    go,
    relatedTask,
    device,
    showDevice
  } = useCare()
  const row = computed(() => state.value.messages.find((r) => r.id === ui.itemId))
  const book = ref(false),
    scheduled = ref('')
  async function closeFailure() {
    const result = await ElMessageBox.prompt('填写处理依据，失败记录仍可查询', '结束处理', {
      inputPattern: /\S/,
      inputErrorMessage: '请填写处理依据'
    }).catch(() => null)
    if (
      result &&
      (await save(
        'messages/manage',
        { action: 'close', patientId: ui.subject, id: ui.itemId, note: result.value },
        '已移出待办'
      ))
    )
      close()
  }
  const stock = state.value.shortages.find(
    (s) =>
      s.id === ui.stockId &&
      s.patientId === ui.subject &&
      s.drug === ui.drug &&
      s.status !== '已处理'
  )
  const task = [...state.value.tasks, ...state.value.followUps, ...state.value.pendingReview].find(
    (t) => t.id === ui.relatedTask
  )
  const form = reactive({
    patientId: ui.subject,
    targets: [] as string[],
    title: stock ? '缺药上报跟进' : task ? task.time + ' 用药提醒' : '',
    text: stock
      ? stock.drug + ' 已登记缺药，请核对剩余数量。'
      : task
        ? '请确认 ' + task.time + ' ' + task.drug + ' 的服药情况。'
        : '',
    stockId: stock?.id,
    type: stock ? '缺药提醒' : task ? '用药提醒' : ui.drug ? '漏服提醒' : '系统提醒',
    taskId: ui.relatedTask
  })
  const p = computed(() => person(form.patientId))
  const agreement = computed(() =>
    state.value.agreements.find((a) => a.version === p.value?.policy)
  )
  const targets = computed(() => {
    const patient = p.value!
    const d = primary(patient.id)
    const permitted = (end: string) =>
      patient.consent &&
      agreement.value?.enabled &&
      state.value.agreements.some(
        (a) => a.version === (end === '患者端' ? patient.policy : patient.familyPolicy) && a.enabled
      )
        ? ''
        : '缺少有效授权'
    const family = (patient.family || []).map((f) => ({
      code: '家属端/' + f.phone,
      label: f.name + ' · ' + f.relation,
      detail: '家属端',
      reason: !f.bound ? '家属端未绑定' : !f.authorized ? '家属未授权' : permitted('家属端')
    }))
    return [
      {
        code: '患者端',
        label: patient.name + ' · 本人',
        detail: '患者端',
        reason: permitted('患者端')
      },
      {
        code: '设备/' + d?.id,
        label: deviceName(d) + ' · 主设备',
        detail: d ? d.code + ' · ' + (d.online ? '在线' : '离线，推送将失败') : '',
        reason: !d
          ? '未绑定设备'
          : !agreement.value?.devices.includes(deviceName(d))
            ? '不在协议设备范围'
            : permitted('患者端')
      },
      ...(family.length
        ? family
        : [{ code: 'none', label: '家属端', detail: '', reason: '暂无关联家属' }]),
      {
        code: '医药师站内',
        label: patient.pharmacist || '管理药师',
        detail: '医药师站内',
        reason: patient.pharmacist ? '' : '暂未分配'
      }
    ]
  })
  watch(
    () => form.patientId,
    () => {
      form.targets = []
    }
  )
  function close() {
    if (ui.service !== 'messages') return
    if (ui.stockId && can(807)) return openService('shortages', ui.subject, ui.stockId)
    ui.service = ''
  }
  function openDevice(id: number) {
    ui.service = ''
    showDevice(id)
  }
  const offlineTarget = computed(
    () => form.targets.some((k) => k.startsWith('设备/')) && !primary(form.patientId)?.online
  )
  const beforeToday = (d: Date) => d.getTime() < new Date(state.value.today + 'T00:00:00').getTime()
  async function send(pending: boolean) {
    if (!form.patientId || !form.targets.length || !form.title.trim() || !form.text.trim())
      return ElMessage.warning('请完善患者、接收渠道和消息内容')
    if (
      book.value &&
      (!scheduled.value || scheduled.value <= state.value.today + ' ' + state.value.clock)
    )
      return ElMessage.warning(
        '预约时间须晚于当前时间 ' + state.value.today + ' ' + state.value.clock
      )
    const result = await save(
      'messages/manage',
      { action: 'create', ...form, pending, scheduled: book.value ? scheduled.value : undefined },
      book.value ? '已预约推送' : pending ? '已保存待推送消息' : '已生成推送记录'
    )
    if (result) {
      const failed = result.messages.filter(
        (r) => r.id >= (result.savedId || Infinity) && r.status === '推送失败'
      )
      if (failed.length) ElMessage.warning(failed.length + ' 条推送失败，请检查设备连接')
      close()
    }
  }
  async function process(action: 'cancel' | 'send') {
    if (
      action === 'cancel' &&
      !(await confirmAction('保留消息记录，停止本条消息后续推送。', '取消推送', '确认取消'))
    )
      return
    if (
      await save(
        'messages/manage',
        { action, id: ui.itemId, patientId: ui.subject },
        action === 'send' ? '推送成功' : '已取消推送'
      )
    )
      close()
  }
</script>
<style scoped>
  .xz-callout p.xz-warn {
    color: var(--xz-orange);
  }
</style>
<style scoped>
  .target-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    width: 100%;
  }
  .target-list .el-checkbox {
    margin: 0;
    height: 57px;
  }
  .message-body {
    white-space: pre-wrap;
  }
</style>
