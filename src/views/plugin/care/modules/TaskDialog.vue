<template>
  <ElDialog
    :model-value="true"
    :title="verify ? '核实服药情况' : adjust ? '调整本次提醒' : '服药任务详情'"
    width="588px"
    class="xz-archive"
    align-center
    :close-on-click-modal="false"
    @close="ui.taskType = ''"
  >
    <div class="xz-body">
      <div class="xz-callout">
        <div class="xz-split"
          ><strong>{{ p?.name }} · {{ task.drug }}</strong
          ><span :class="['xz-badge', taskColors[task.status]]">{{ task.status }}</span></div
        >
        <p>{{ task.date }}&emsp;{{ task.time }}&emsp;{{ task.dose }}&emsp;{{ task.guide }}</p>
        <p
          >{{ deviceName(device(task.deviceId)) }} {{ device(task.deviceId)?.code }}&emsp;{{
            task.feedback || '尚未执行'
          }}</p
        >
      </div>
      <div class="xz-split">
        <span>每日 {{ task.freq }} 次 · {{ task.spec }} · {{ task.method }}</span>
        <span class="xz-tag blue">{{ task.delivery }}</span>
      </div>
      <div v-if="!adjust && !['待提醒', '已暂停'].includes(task.status)" class="xz-line mt-3">
        <ElButton
          v-if="can(808)"
          type="primary"
          link
          @click="go('messages', { patientId: task.patientId, taskId: task.id })"
          >推送记录 · {{ state.messages.filter((m) => m.taskId === task.id).length }}</ElButton
        >
        <ElButton
          v-if="can(809) && state.conversations.some((r) => r.taskId === task.id)"
          type="primary"
          link
          @click="
            go('conversations', {
              patientId: task.patientId,
              ...(state.conversations.some((r) => r.taskId === task.id) ? { taskId: task.id } : {})
            })
          "
          >对话记录</ElButton
        >
        <template v-if="can(809) && !state.conversations.some((r) => r.taskId === task.id)"
          ><small>本次暂无关联对话</small
          ><ElButton link type="primary" @click="go('conversations', { patientId: task.patientId })"
            >该患者全部对话</ElButton
          ></template
        >
        <ElButton
          v-if="can(808) && needsReview(task.status)"
          type="primary"
          link
          @click="openService('messages', task.patientId, 0, '', task.id)"
          >补发提醒</ElButton
        >
      </div>
      <div v-if="abnormal" class="xz-callout mt-3"
        ><b>提醒异常 · {{ task.delivery }}</b>
        <p>{{
          retryable
            ? '原任务可重试一次。重试不会自动判定已服用。'
            : '请核对主设备、连接和授权状态，已发生的提醒仍需人工核实。'
        }}</p>
        <div class="xz-line mt-2">
          <ElButton v-if="retryable" link type="primary" :loading="busy" @click="retry"
            >重新发送</ElButton
          >
          <ElButton
            v-if="device(task.deviceId)?.patientId === p?.id"
            link
            type="primary"
            @click="showDevice(task.deviceId)"
            >查看设备</ElButton
          >
          <ElButton v-if="can(805)" link type="primary" @click="binding(task.patientId)"
            >管理绑定</ElButton
          >
        </div>
      </div>
      <div v-if="task.due" class="xz-hint">下次跟进 {{ task.due }} · {{ task.owner }}</div>
      <template v-if="verify">
        <div class="xz-label">联系患者</div>
        <p>{{ p?.name }} {{ p?.phone }} {{ p?.diagnosis }}</p>
        <p v-if="main">{{ main.name }}（{{ main.relation }}） {{ main.phone }} 主要联系人</p>
        <p v-if="p?.allergy" class="xz-warn">过敏史 {{ p.allergy }}</p>
        <ElButton link type="primary" @click="showPatient(task.patientId)">查看档案与计划</ElButton>
        <template v-if="correct"
          ><div class="xz-label">更正原因 · 原结果 {{ task.status }}</div
          ><ElInput v-model="reason" maxlength="180" placeholder="填写更正依据，原结果将保留"
        /></template>
        <div class="xz-label">核实结果</div>
        <ElRadioGroup v-model="result"
          ><ElRadioButton label="已服用" value="已服用" /><ElRadioButton
            label="未服用"
            value="未服用" /><ElRadioButton v-if="!correct" label="暂未联系上" value="待跟进"
        /></ElRadioGroup>
        <div v-if="result === '未服用'" class="xz-line mt-3"
          ><ElCheckbox v-model="book">安排回访</ElCheckbox
          ><small>保存后可从详情发送家属通知</small></div
        >
        <div v-if="scheduleFollow" class="xz-line mt-3">
          <ElDatePicker
            v-model="due"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm"
            format="YYYY-MM-DD HH:mm"
            placeholder="下次跟进时间"
            :clearable="false"
          />
          <ElSelect v-model="owner" style="width: 155px" placeholder="负责药师"
            ><ElOption v-for="s in state.staff" :key="s" :value="s"
          /></ElSelect>
        </div>
        <p v-if="scheduleFollow" :class="invalidDue ? 'xz-warn' : 'xz-hint'"
          >下次跟进须晚于 {{ state.today }} {{ state.clock }}</p
        >
        <div class="xz-label">{{ result === '待跟进' ? '跟进说明' : '核实依据' }}</div>
        <ElInput
          type="textarea"
          :rows="3"
          v-model="note"
          maxlength="200"
          show-word-limit
          placeholder="请记录联系对象和实际情况"
        />
      </template>
      <template v-if="adjust">
        <div class="xz-label">提醒时间</div>
        <ElTimePicker
          v-model="time"
          format="HH:mm"
          value-format="HH:mm"
          :clearable="false"
          style="width: 100%"
        />
        <div class="xz-label">本次剂量</div><ElInput v-model="dose" maxlength="30" />
        <p v-if="changed" class="xz-hint"
          >本次由 {{ task.time }} · {{ task.dose }} 改为 {{ time }} ·
          {{ dose || '待填写' }}，长期计划保持不变。</p
        >
        <p v-else class="xz-hint">更改时间或剂量后，仅对本次提醒生效。</p>
        <p v-if="task.date === state.today && time <= state.clock" class="xz-warn"
          >提醒时间须晚于当前时间 {{ state.clock }}。</p
        >
      </template>
      <template v-if="task.events?.length">
        <div class="xz-label">设备记录</div>
        <p v-for="event in task.events" :key="event.time" class="xz-hint">
          {{ event.time }}&emsp;{{ event.text }}
        </p>
      </template>
      <div v-if="task.status === '未服用' && !verify" class="xz-line mt-3">
        <ElButton
          v-if="can(808)"
          link
          type="primary"
          @click="openService('messages', task.patientId, 0, task.drug)"
          >通知家属</ElButton
        >
        <ElButton v-if="task.followOpen" link type="primary" @click="finish"
          >完成回访</ElButton
        ></div
      >
      <p v-if="task.carry" class="xz-warn">{{ task.carry }}</p>
      <div v-for="(record, i) in task.records" :key="i" class="xz-record">
        <b>{{ record.status }} · {{ record.operator }}</b
        >&emsp;{{ record.at }}<p>{{ record.note }}</p>
      </div>
    </div>
    <template #footer>
      <ElButton @click="ui.taskType = ''">{{ verify || adjust ? '取消' : '关闭' }}</ElButton>
      <ElButton
        v-if="verify || adjust"
        :disabled="adjust && !changed"
        :loading="busy"
        type="primary"
        @click="submit"
        >{{ adjust ? '仅保存本次' : result === '待跟进' ? '保存并待跟进' : '确认核实' }}</ElButton
      >
      <ElButton
        v-else-if="can(815) && ['已服用', '未服用'].includes(task.status)"
        type="primary"
        @click="ui.taskType = 'correct'"
        >更正结果</ElButton
      >
      <ElButton v-else-if="needsReview(task.status)" type="primary" @click="ui.taskType = 'verify'"
        >核实情况</ElButton
      >
      <ElButton v-else-if="task.status === '待提醒'" type="primary" @click="ui.taskType = 'adjust'"
        >调整本次</ElButton
      >
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { dayShift, useCare, taskColors, deviceName, needsReview } from '../model'
  const {
    can,
    go,
    openService,
    state,
    ui,
    person,
    device,
    save,
    busy,
    showDevice,
    binding,
    showPatient
  } = useCare()
  const current = computed(() =>
    [...state.value.tasks, ...state.value.followUps, ...state.value.pendingReview].find(
      (t) => t.id === ui.taskId
    )
  )
  const task = reactive({ ...current.value! })
  watch(current, (t) => {
    if (t) Object.assign(task, t)
  })
  const abnormal = computed(
    () =>
      [
        '设备离线',
        '无设备',
        '待同步',
        '同步失败',
        '发送失败',
        '授权受限',
        '下发中',
        '等待回执'
      ].includes(task.delivery) && !['已服用', '未服用', '已暂停'].includes(task.status)
  )
  const retryable = computed(
    () =>
      needsReview(task.status) &&
      !state.value.messages.some(
        (m) =>
          m.taskId === task.id && m.scene === '服药任务' && (m.status === '已取消' || m.blocked)
      ) &&
      !!device(task.deviceId)?.online &&
      person(task.patientId)?.primary === task.deviceId
  )
  async function retry() {
    await save(
      'tasks/update',
      { id: task.id, date: task.date, action: 'retry' },
      '提醒已送达，仍待核实'
    )
  }
  const p = computed(() => person(task.patientId))
  const correct = computed(() => ui.taskType === 'correct'),
    book = ref(false),
    reason = ref('')
  const verify = computed(() => ui.taskType === 'verify' || correct.value)
  async function finish() {
    const r = await ElMessageBox.prompt('记录本次回访结果', '完成回访', {
      inputPattern: /\S/,
      inputErrorMessage: '请填写结果'
    }).catch(() => null)
    if (
      r &&
      (await save(
        'tasks/update',
        { action: 'finishFollow', date: task.date, id: task.id, note: r.value },
        '回访已完成'
      ))
    )
      ui.taskType = ''
  }
  const adjust = computed(() => ui.taskType === 'adjust')
  const main = computed(() => p.value?.family.find((f) => f.primary))
  const owner = ref(task.owner || p.value?.pharmacist || state.value.staff[0]),
    due = ref(
      task.due && task.due > state.value.today + ' ' + state.value.clock
        ? task.due
        : dayShift(state.value.today, state.value.clock < '16:00' ? 0 : 1) + ' 16:00'
    )
  const result = ref('')
  const note = ref('')
  const time = ref(task.time)
  const dose = ref(task.dose)
  const changed = computed(() => time.value !== task.time || dose.value.trim() !== task.dose.trim())
  const scheduleFollow = computed(
    () => result.value === '待跟进' || (result.value === '未服用' && book.value)
  )
  const invalidDue = computed(
    () => !due.value || due.value <= state.value.today + ' ' + state.value.clock || !owner.value
  )
  async function submit() {
    if (verify.value && scheduleFollow.value && invalidDue.value)
      return ElMessage.warning('请选择负责药师和未来的跟进时间')
    if (adjust.value && task.date === state.value.today && time.value <= state.value.clock)
      return ElMessage.warning('请选择未来的提醒时间')
    if (verify.value && (!result.value || !note.value.trim()))
      return ElMessage.warning('请选择核实结果并填写说明')
    if (adjust.value && (!time.value || !dose.value.trim()))
      return ElMessage.warning('请填写提醒时间和剂量')
    const res = await save(
      'tasks/update',
      {
        id: task.id,
        date: task.date,
        action: adjust.value ? 'adjust' : correct.value ? 'correct' : 'verify',
        book: book.value,
        reason: reason.value,
        time: time.value,
        dose: dose.value,
        status: result.value,
        owner: owner.value,
        due: due.value,
        note: note.value
      },
      adjust.value
        ? '已更新本次提醒'
        : result.value === '待跟进'
          ? '已移至待跟进'
          : '已保存核实结果'
    )
    if (res)
      ui.taskType = result.value === '未服用' && state.value.date === task.date ? 'detail' : ''
  }
</script>
