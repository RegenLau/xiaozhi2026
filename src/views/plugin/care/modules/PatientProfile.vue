<template>
  <div v-if="p" class="xz-body patient-profile">
    <section class="xz-box profile-top">
      <div class="xz-split profile-head">
        <div class="identity">
          <span class="xz-avatar v1">{{ p.name[0] }}</span>
          <div>
            <div class="patient-name">
              <b class="profile-name">{{ p.name }}</b>
              <button
                v-if="!p.archived"
                class="favorite"
                :class="{ marked: p.focus }"
                :aria-pressed="p.focus"
                :aria-label="p.focus ? '取消重点关注' : '重点关注'"
                :title="p.focus ? '取消重点关注' : '重点关注'"
                :disabled="busy"
                @click="focus(p)"
              >
                <ElIcon><StarFilled v-if="p.focus" /><Star v-else /></ElIcon>
              </button>
              <span v-else class="xz-tag gray">已归档</span>
              <span>{{ p.gender }} · {{ p.age }} 岁</span>
              <span>{{ maskPhone(p.phone) }}</span>
              <span>管理药师 {{ p.pharmacist }}</span>
            </div>
            <div class="medical-info">
              <span>诊断 {{ p.diagnosis || '未填写' }}</span>
              <span v-if="p.allergy" class="allergy"
                ><ElIcon><WarningFilled /></ElIcon>过敏史 {{ p.allergy }}</span
              >
              <span v-else class="xz-muted">过敏史未填写</span>
            </div>
          </div>
        </div>
        <div class="xz-line profile-actions">
          <template v-if="!p.archived">
            <ElButton @click="editPatient(id)">编辑档案</ElButton>
            <ElButton
              v-if="can(803) && (tab !== '用药计划' || schedules(id).length)"
              type="primary"
              @click="patientPlan(id).open()"
              >{{ patientPlan(id).label }}</ElButton
            >
          </template>
          <ElButton v-else type="primary" @click="manage('restore')">恢复管理</ElButton>
          <ElDropdown trigger="click">
            <ElButton
              >更多<ElIcon class="ml-1"><ArrowDown /></ElIcon
            ></ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem v-if="can(809)" @click="go('conversations', { patientId: id })"
                  >对话记录</ElDropdownItem
                >
                <ElDropdownItem v-if="can(808)" @click="go('messages', { patientId: id })"
                  >提醒消息</ElDropdownItem
                >
                <ElDropdownItem @click="historyOpen = true">服务记录</ElDropdownItem>
                <ElDropdownItem v-if="!p.archived" divided @click="manage('archive')"
                  >归档患者</ElDropdownItem
                >
                <ElDropdownItem v-else divided @click="manage('remove')">删除档案</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
      </div>
      <div v-if="can(804) || can(805)" class="profile-metrics">
        <template v-if="can(804)">
          <button type="button" @click="tab = '服药记录'">
            <small>今日服药</small>
            <b v-if="todayTasks.length">已服 {{ taken }} / {{ todayTasks.length }} 次</b>
            <b v-else>暂无任务</b>
          </button>
          <ElPopover
            ref="pendingList"
            trigger="click"
            placement="bottom-start"
            :width="346"
            :disabled="pending.length < 2"
          >
            <template #reference>
              <button
                type="button"
                :disabled="!pending.length"
                @click="pending.length === 1 && openPending(pending[0])"
              >
                <small>今日待处理</small>
                <b :class="{ attention: pending.length }">{{ pendingLabel }}</b>
                <ElIcon v-if="pending.length"><ArrowRight /></ElIcon>
              </button>
            </template>
            <div class="pending-items">
              <div v-for="t in pending" :key="t.id" class="pending-row">
                <div>
                  <b>{{ t.drug }}</b>
                  <small>{{ t.date.slice(5) }} {{ t.time }} · {{ t.dose }}</small>
                  <small v-if="t.due"
                    >{{ t.period === '已逾期' ? '回访已逾期' : '预约回访' }} ·
                    {{ t.due.slice(5) }}</small
                  >
                </div>
                <ElButton link type="primary" @click="openPending(t)">{{
                  t.status === '待核实' ? '核实' : '跟进'
                }}</ElButton>
              </div>
            </div>
          </ElPopover>
          <div :title="ratioTip">
            <small>近 7 天服药率</small>
            <b>{{ currentRatio(p) }}</b>
          </div>
        </template>
        <button v-if="can(805)" type="button" @click="tab = '绑定设备'">
          <small>提醒设备</small>
          <b>{{ deviceName(speaker) }}</b>
          <span v-if="speaker" :class="['xz-dot', speaker.online ? 'green' : 'orange']">{{
            speaker.online ? '在线' : '离线'
          }}</span>
        </button>
      </div>
    </section>
    <div class="xz-box profile-content mt-4">
      <ElTabs v-model="tab">
        <ElTabPane label="患者概览" name="患者概览">
          <PatientOverview :p="p" :tasks="todayTasks" @open="tab = $event" />
        </ElTabPane>
        <ElTabPane v-if="can(803)" label="用药计划" name="用药计划" lazy>
          <PlanShelf v-if="!p.archived" :key="id" :id="id" profile />
          <div class="prescriptions"><PatientRecords :key="id" :p="p" mode="rx" /></div>
        </ElTabPane>
        <ElTabPane v-if="can(804)" label="服药记录" name="服药记录">
          <div class="xz-split"
            ><b>今日 · {{ state.today }}</b
            ><ElButton type="primary" link @click="go('tasks', { patientId: id, view: 'day' })"
              >历史与后续任务</ElButton
            ></div
          >
          <DaySchedule :rows="tasksFor(id)" />
        </ElTabPane>

        <ElTabPane v-if="can(806) || can(807)" label="健康数据" name="健康数据" lazy>
          <PatientServices :id="id" />
        </ElTabPane>
        <ElTabPane v-if="can(805)" label="绑定设备" name="绑定设备" lazy>
          <div class="xz-split">
            <h2>小智音箱</h2>
            <ElButton v-if="!p.archived" type="primary" @click="binding(id)">{{
              speaker ? '管理绑定' : '绑定设备'
            }}</ElButton>
          </div>
          <div v-if="speaker" class="xz-record xz-split">
            <div
              ><div class="xz-line"
                ><b>{{ speaker.alias }} · {{ speaker.code }}</b
                ><span :class="['xz-dot', speaker.online ? 'green' : 'orange']">{{
                  speaker.online ? '在线' : '离线'
                }}</span></div
              >
              <small
                >{{ speaker.bound }} 绑定 · 小程序{{ speaker.mini ? '已绑定' : '未绑定' }}</small
              ></div
            >
            <ElButton link type="primary" @click="showDevice(speaker.id)">设备详情</ElButton>
          </div>
          <p v-else class="xz-hint">暂未绑定音箱</p>
          <h3 class="xz-label">绑定历史</h3
          ><p class="xz-hint" v-for="(h, i) in logs" :key="i"
            >{{ h.at }} {{ h.code }} {{ h.text }}</p
          >
          <ElEmpty v-if="!logs.length" description="暂无绑定记录" :image-size="64" />
        </ElTabPane>
        <ElTabPane label="基本档案" name="基本档案" lazy>
          <div class="profile-cols">
            <div>
              <h2>基本信息</h2>
              <dl class="xz-facts">
                <dt>患者编号</dt><dd>{{ p.code }}</dd
                ><dt>手机号</dt><dd>{{ p.phone }}</dd> <dt>出生日期</dt
                ><dd>{{ p.birthday || '未填写' }}</dd
                ><dt>证件号</dt
                ><dd>{{ p.document?.replace(/^(.{3}).+(.{3})$/, '$1****$2') || '未填写' }}</dd>
                <dt>首次接诊</dt><dd>{{ p.firstPharmacist || '—' }}</dd
                ><dt>处方编号</dt><dd>{{ p.rx || '未关联' }}</dd> <dt>建档来源</dt
                ><dd>{{ displayLabel(p.source) }}</dd
                ><dt>建档日期</dt><dd>{{ p.created }}</dd> <dt>更新时间</dt
                ><dd>{{ p.updated || p.created }}</dd>
              </dl>
              <h2 class="mt-6">病史与过敏</h2>
              <dl class="xz-facts medical-history">
                <dt>诊断</dt><dd>{{ p.diagnosis || '未填写' }}</dd> <dt>慢病史</dt
                ><dd>{{ p.history || '未填写' }}</dd> <dt>既往病史</dt
                ><dd>{{ p.past || '未填写' }}</dd> <dt>过敏史</dt
                ><dd>{{ p.allergy || '未填写' }}</dd>
              </dl>
            </div>
            <div>
              <div class="xz-split"
                ><b>联系信息</b
                ><ElButton
                  v-if="!p.archived"
                  type="primary"
                  plain
                  @click="editPatient(id, 0, '家属与联系人')"
                  >管理联系人</ElButton
                ></div
              >
              <div class="xz-record xz-split" v-for="(f, i) in p.family" :key="i"
                ><div class="xz-line"
                  ><b>{{ f.name }}</b
                  ><span>{{ f.relation }} {{ f.phone }}</span
                  ><span v-if="f.primary" class="xz-tag blue">主要联系人</span></div
                ><div class="xz-line"
                  ><span>{{ f.bound ? '已绑定' : f.invited ? '已邀请' : '未绑定' }}</span>
                  <template v-if="!p.archived"
                    ><ElButton v-if="!f.primary" link type="primary" @click="family(f, '主联系人')"
                      >设为主要联系人</ElButton
                    >
                    <ElButton
                      v-if="!f.bound && !f.invited"
                      link
                      type="primary"
                      @click="family(f, '邀请')"
                      >发送邀请</ElButton
                    >
                    <ElButton
                      v-else
                      link
                      type="primary"
                      @click="family(f, f.bound ? '解绑' : '绑定')"
                      >{{ f.bound ? '解绑' : '接受邀请' }}</ElButton
                    ></template
                  ></div
                ></div
              ><ElEmpty v-if="!p.family.length" description="暂无联系人" :image-size="64" />
              <div class="xz-split mt-6"
                ><h2>日常作息</h2
                ><ElButton v-if="!p.archived" type="primary" link @click="ui.routineId = p.id"
                  >调整作息</ElButton
                ></div
              >
              <div class="xz-routine mt-3"
                ><div v-for="(m, i) in mealLabels" :key="m"
                  ><small>{{ m }}</small
                  ><b>{{ p.routine[i] }}</b></div
                ></div
              >
            </div>
          </div>
        </ElTabPane>
      </ElTabs>
    </div>
    <ElDrawer
      v-model="historyOpen"
      :title="p.name + ' · 服务记录'"
      size="480px"
      destroy-on-close
      class="xz-drawer"
    >
      <PatientRecords :p="p" mode="history" />
    </ElDrawer>
  </div>
  <ElEmpty v-else description="未找到该患者档案" />
</template>
<script setup lang="ts">
  import { Star, StarFilled, ArrowDown, ArrowRight, WarningFilled } from '@element-plus/icons-vue'
  import { displayLabel } from '../services'
  import { ElMessageBox } from 'element-plus'
  import PatientRecords from './PatientRecords.vue'
  import PatientOverview from './PatientOverview.vue'
  import type { Family, Payload, Task } from '../api'
  import PatientServices from './PatientServices.vue'
  import { useCare, deviceName, maskPhone, mealLabels, confirmAction, currentRatio } from '../model'
  import PlanShelf from './PlanShelf.vue'
  import DaySchedule from './DaySchedule.vue'
  const props = defineProps<{ id: number }>()
  const {
    can,
    person,
    primary,
    ui,
    state,
    focus,
    binding,
    showDevice,
    editPatient,
    patientPlan,
    schedules,
    tasksFor,
    go,
    save,
    busy,
    showTask
  } = useCare()
  const route = useRoute()
  const router = useRouter()
  const historyOpen = ref(false)
  const tab = computed({
    get() {
      const section = String(route.query.section || '')
      if (section === '基本档案') return section
      if (section === '用药计划' && can(803)) return section
      if (section === '服药记录' && can(804)) return section
      if (section === '健康数据' && (can(806) || can(807))) return section
      if (section === '绑定设备' && can(805)) return section
      return '患者概览'
    },
    set(section: string) {
      void router.replace({ query: { ...route.query, section } })
    }
  })
  const p = computed(() => person(props.id))
  const speaker = computed(() => primary(props.id))
  const todayTasks = computed(() => tasksFor(props.id))
  const taken = computed(() => todayTasks.value.filter((t) => t.status === '已服用').length)
  const pendingList = ref<{ hide: () => void }>()
  const pending = computed(() => [
    ...state.value.pendingReview.filter((t) => t.patientId === props.id),
    ...state.value.followUps.filter((t) => t.patientId === props.id && t.period !== '后续回访')
  ])
  const pendingLabel = computed(() => {
    const count = pending.value.length
    if (!count) return '暂无待办'
    const check = pending.value.filter((t) => t.status === '待核实').length
    return check && check < count
      ? '待核实 ' + check + ' · 待跟进 ' + (count - check)
      : count + (check ? ' 次待核实' : ' 次待跟进')
  })
  function openPending(task: Task) {
    pendingList.value?.hide()
    showTask(task, task.followOpen ? 'detail' : 'verify')
  }
  const ratioTip = computed(() => {
    const week = p.value?.week || []
    const due = week.reduce((n, d) => n + d.due, 0)
    return due
      ? '近 7 天已到期 ' + due + ' 次，已服用 ' + week.reduce((n, d) => n + d.taken, 0) + ' 次'
      : '近 7 天暂无已到期任务'
  })
  async function family(f: Family, mode: Payload<'patients/manage'>['mode']) {
    let note = ''
    if (mode === '解绑') {
      const r = await ElMessageBox.prompt(
        '将停止向该家属发送通知，请填写原因。',
        mode + ' · ' + f.name,
        { inputPattern: /\S/, inputErrorMessage: '请填写原因' }
      ).catch(() => null)
      if (!r) return
      note = r.value
    }
    await save(
      'patients/manage',
      { id: props.id, action: 'family', phone: f.phone, mode, note },
      '已更新家属状态'
    )
  }
  const logs = computed(() =>
    [
      ...(p.value?.pastBindings || []),
      ...state.value.devices.flatMap((d) =>
        d.log.filter((h) => h.patientId === props.id).map((h) => ({ ...h, code: d.code }))
      )
    ].sort((a, b) => b.at.localeCompare(a.at))
  )
  async function manage(action: 'remove' | 'archive' | 'restore') {
    if (
      action !== 'restore' &&
      !(await confirmAction(
        action === 'remove'
          ? '仅支持删除无业务记录的已归档档案。'
          : '归档后暂停管理。需先处理未完成事项、草稿与设备。',
        action === 'remove' ? '删除档案' : '归档患者',
        '确认'
      ))
    )
      return
    if (
      (await save('patients/manage', { id: props.id, action }, '档案状态已更新')) &&
      action === 'remove'
    )
      router.replace('/patients')
  }
</script>
<style scoped>
  .profile-head,
  .identity,
  .patient-name,
  .medical-info,
  .profile-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }
  .identity {
    flex: 1;
    flex-wrap: nowrap;
    min-width: 0;
  }
  .patient-name {
    gap: 14px;
    color: var(--xz-soft);
  }
  .favorite {
    display: inline-flex;
    align-items: center;
    color: var(--xz-soft);
    margin-left: -10px;
    font-size: 19px;
    padding: 3px;
  }
  .marked {
    color: #efa02d;
    font-size: 22px;
  }
  .medical-info {
    font-size: 13px;
    gap: 18px;
    margin-top: 4px;
  }
  .allergy {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--xz-orange);
    font-weight: 500;
  }
  .profile-actions {
    gap: 10px;
  }
  .profile-actions :deep(.el-button + .el-button) {
    margin-left: 0;
  }
  .profile-metrics {
    grid-template-columns: repeat(auto-fit, minmax(154px, 1fr));
    gap: 12px;
  }
  .profile-metrics > * {
    text-align: left;
  }
  .profile-metrics small {
    margin: 0;
  }
  .profile-metrics b {
    font-size: 17px;
    line-height: 28px;
  }
  .profile-metrics .attention,
  .profile-metrics .el-icon {
    color: var(--xz-orange);
  }
  .pending-items {
    max-height: min(40vh, 340px);
    overflow: auto;
  }
  .pending-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 7px 6px;
  }
  .pending-row small {
    display: block;
    color: var(--xz-soft);
    margin-top: 3px;
  }
  .profile-metrics button:disabled {
    cursor: default;
  }
  .profile-metrics button:enabled:hover b {
    color: var(--xz-blue);
  }
  .prescriptions {
    padding-top: 6px;
  }
  .plan-shelf:has(.history, .drafts, .compact) + .prescriptions {
    border-top: 1px solid var(--xz-line);
    margin-top: 8px;
    padding-top: 12px;
  }
  .medical-history.xz-facts {
    grid-template-columns: 70px 1fr;
  }
  @media (max-width: 1120px) {
    .identity {
      flex-basis: 100%;
    }
  }
</style>
