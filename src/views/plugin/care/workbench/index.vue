<template>
  <CareFrame title="工作台">
    <template #actions>
      <ElButton v-if="can(6)" @click="showClock">推进时间</ElButton>
      <ElButton v-if="can(802)" :icon="UserFilled" @click="editPatient()">新增患者</ElButton>
      <ElButton v-if="can(803) && can(802)" type="primary" :icon="Plus" @click="planFor()"
        >创建计划</ElButton
      >
    </template>
    <ElDialog title="推进时间" v-model="clockOpen" width="460px" align-center
      ><p class="xz-hint"
        >仅影响本机数据。将处理到期任务和预约消息，最远可推进至明天。已推进的时间不能回退。</p
      ><ElDatePicker
        class="mt-3"
        v-model="until"
        type="datetime"
        format="YYYY-MM-DD HH:mm"
        value-format="YYYY-MM-DD HH:mm"
        :clearable="false"
      />
      <template #footer
        ><ElButton @click="clockOpen = false">取消</ElButton
        ><ElButton type="primary" :loading="busy" @click="advance">确认推进</ElButton></template
      ></ElDialog
    >
    <div class="xz-metrics" v-if="can(804)">
      <button class="xz-metric" v-for="m in metrics" :key="m.text" @click="m.open">
        <div class="xz-split"
          ><span>{{ m.text }}</span
          ><span :class="['xz-symbol', m.tone]"
            ><ElIcon><component :is="m.icon" /></ElIcon></span
        ></div>
        <div class="xz-number"
          >{{ m.value }}<span>{{ m.unit }}</span></div
        >
        <div class="xz-split xz-foot"
          ><span>{{ m.footer }}</span
          ><ElIcon><ArrowRight /></ElIcon
        ></div>
      </button>
    </div>
    <ElEmpty
      v-if="!can(804) && !can(803) && !can(805) && !alerts.length"
      description="当前角色暂无可查看的业务模块"
    />
    <section v-if="alerts.length" class="xz-box xz-alerts">
      <button v-for="a in alerts" :key="a.title" @click="a.open"
        ><span :class="['xz-dot', a.tone]">{{ a.title }}</span> <b>{{ a.n }}</b
        ><ElIcon><ArrowRight /></ElIcon
      ></button>
    </section>
    <div class="xz-box xz-line mb-3" v-if="can(804)">
      <b>今日执行</b
      ><span
        >已送达 {{ state.tasks.filter((t) => t.delivery === '已送达').length }} /
        {{ state.week[6].due }}</span
      >
      <ElTooltip content="已核实服用或未服用次数 ÷ 已到期次数，暂停不计入"
        ><span
          >处理完成率
          {{ percent(state.week[6].taken + state.week[6].missed, state.week[6].due) }}</span
        ></ElTooltip
      >
      <ElButton link type="primary" @click="go('tasks', { period: '全部待核实' })"
        >未打卡待核实 {{ state.pendingReview.length }}</ElButton
      >
      <ElButton link type="primary" @click="go('tasks', { delivery: '无设备' })"
        >待分配提醒 {{ state.tasks.filter((t) => t.delivery === '无设备').length }}</ElButton
      >
      <span v-if="can(803)"
        >计划同步率 {{ percent(live.filter((v) => v.sync === '已同步').length, live.length) }}</span
      >
    </div>
    <div class="xz-workspace">
      <section v-if="can(804)" class="xz-box xz-priority">
        <div class="xz-split">
          <h2
            >服药待办<span class="xz-count">{{ queue.length }}</span></h2
          >
          <ElButton link type="primary" @click="openPriority"
            >查看任务<ElIcon><ArrowRight /></ElIcon
          ></ElButton>
        </div>
        <div class="xz-tabs" style="flex-wrap: wrap">
          <button
            v-for="s in [
              '',
              '待核实',
              '今日回访',
              '已逾期',
              '后续回访',
              ...(state.staff.includes(state.actor) ? ['我负责的'] : [])
            ]"
            :key="s"
            :class="{ chosen: filter === s }"
            @click="filter = s"
            >{{ s || '全部' }} <span>{{ s ? matching(s).length : queue.length }}</span></button
          >
        </div>
        <div class="xz-queue xz-queue-title"
          ><span>患者 / 优先级</span><span>提醒时间 / 药品</span><span>核实状态</span
          ><span>操作</span></div
        >
        <div v-for="t in displayed" :key="t.id" class="xz-queue">
          <PersonLabel
            :id="t.patientId"
            :detail="
              (t.period === '已逾期' || !t.due
                ? '高 · '
                : t.period === '后续回访'
                  ? '低 · '
                  : '中 · ') + deviceName(device(t.deviceId))
            "
          />
          <div class="xz-cut"
            ><b class="xz-time"
              >{{ t.date === state.today ? '' : t.date.slice(5) + ' ' }}{{ t.time }}</b
            ><small :title="t.drug + ' · ' + t.dose">{{ t.drug }} · {{ t.dose }}</small></div
          >
          <div
            ><span :class="['xz-badge', taskColors[t.status]]">{{ t.status }}</span
            ><small :class="{ 'delivery-alert': t.delivery !== '已送达' }">{{
              t.due ? t.due.slice(5) + ' ' + t.owner : t.delivery
            }}</small></div
          >
          <ElButton
            plain
            type="primary"
            size="small"
            @click="showTask(t, t.followOpen ? 'detail' : 'verify')"
            >{{ t.status === '待核实' ? '核实情况' : '继续跟进' }}</ElButton
          >
        </div>
        <ElEmpty
          v-if="!displayed.length"
          :image-size="104"
          :description="queue.length ? '当前分类已处理完毕' : '今日暂无待处理任务'"
        />
        <ElButton v-if="filtered.length > 6" link type="primary" @click="openPriority"
          >查看其余 {{ filtered.length - 6 }} 条</ElButton
        >
      </section>
      <div class="xz-side">
        <section class="xz-box" v-if="can(804)">
          <div class="xz-split"
            ><h2>未来两小时</h2
            ><ElButton link type="primary" @click="go('tasks', { status: '待提醒' })"
              >今日待提醒 {{ upcoming.length }} 条<ElIcon><ArrowRight /></ElIcon></ElButton
          ></div>
          <div class="xz-timeline">
            <button v-for="(batch, i) in batches" :key="batch.time" @click="openBatch(batch.time)">
              <b>{{ batch.time }}</b
              ><span class="xz-stop" :class="{ first: !i }"></span>
              <span class="xz-cut"
                ><strong>{{ batch.rows.length }} 条提醒</strong
                ><small>{{
                  batch.rows.map((t) => person(t.patientId)?.name).join('、')
                }}</small></span
              >
              <ElIcon><ArrowRight /></ElIcon>
            </button>
            <ElEmpty v-if="!batches.length" description="未来两小时暂无提醒" :image-size="65" />
          </div>
        </section>
        <section class="xz-box" v-if="can(805)">
          <div class="xz-split"
            ><h2>设备概况</h2
            ><ElButton link type="primary" @click="go('devices')"
              >管理设备<ElIcon><ArrowRight /></ElIcon></ElButton
          ></div>
          <small
            >绑定率 {{ percent(state.devices.length - unassigned, state.devices.length) }} 在线率
            {{ percent(state.devices.length - offline, state.devices.length) }}</small
          >
          <button
            class="xz-device-bar"
            v-for="group in devices"
            :key="group.kind"
            @click="go('devices', { kind: group.kind })"
          >
            <div class="xz-split"
              ><strong>{{ group.kind === '音箱' ? '小智音箱' : '智慧药盒' }}</strong
              ><span
                >在线 <b>{{ group.online }}</b> / {{ group.total }}</span
              ></div
            >
            <ElProgress
              :percentage="group.total ? Math.round((group.online * 100) / group.total) : 0"
              :color="group.kind === '音箱' ? '#4778ef' : '#18ac97'"
              :show-text="false"
              :stroke-width="6"
            />
          </button>
          <div class="xz-split xz-device-links"
            ><button @click="go('devices', { status: '离线' })"><i></i>离线 {{ offline }} 台</button
            ><button @click="go('devices', { bound: '待分配' })"
              >待分配 {{ unassigned }} 台 <ElIcon><ArrowRight /></ElIcon></button
          ></div>
        </section>
      </div>
    </div>
    <div class="xz-workspace mt-4">
      <section v-if="can(804)" class="xz-box"><DayTrend :days="state.week" /></section>
      <section class="xz-box" v-if="can(803) || can(809)">
        <h2 v-if="can(803)">计划同步</h2>
        <div class="sync-stats" v-if="can(803)">
          <button
            v-for="s in [
              '已同步',
              '待同步',
              '同步失败',
              '无设备',
              '授权受限',
              '下发中',
              '等待回执'
            ]"
            :key="s"
            @click="go('plans', { sync: s, status: '生效中' })"
            ><b>{{ live.filter((v) => v.sync === s).length }}</b
            ><small>{{ s }}</small></button
          >
        </div>
        <h2 v-if="can(809)" class="mt-4">近期互动</h2>
        <button
          v-for="m in messages"
          :key="m.id"
          class="xz-record xz-split xz-msg"
          @click="go('conversations', { patientId: m.patientId })"
          ><span
            ><b>{{ person(m.patientId)?.name }}</b
            ><small>{{ m.text }}</small></span
          ><small>{{ m.at.slice(11, 16) }}</small></button
        >
      </section>
    </div>
    <ElDialog v-model="batchVisible" :title="batchTime + ' 提醒明细'" width="520px" align-center>
      <div class="xz-body">
        <div
          class="xz-record xz-split"
          v-for="t in upcoming.filter((x) => x.time === batchTime)"
          :key="t.id"
        >
          <div
            ><b>{{ person(t.patientId)?.name }} · {{ t.drug }}</b
            ><p
              >{{ t.dose }} · {{ deviceName(device(t.deviceId)) }} {{ device(t.deviceId)?.code }} ·
              {{ t.delivery }} {{ device(t.deviceId)?.online === false ? '（离线）' : '' }}</p
            ></div
          >
          <ElButton type="primary" link @click="showTask(t, 'adjust')">本次调整</ElButton>
        </div>
        <ElEmpty v-if="!upcoming.some((x) => x.time === batchTime)" description="该时段暂无任务" />
      </div>
    </ElDialog>
  </CareFrame>
</template>
<script setup lang="ts">
  import {
    ArrowRight,
    Plus,
    UserFilled,
    Calendar,
    Clock,
    ChatDotRound,
    User
  } from '@element-plus/icons-vue'
  import DayTrend from '../modules/DayTrend.vue'
  import { percent, useCarePage, taskColors, deviceName } from '../model'
  import CareFrame from '../modules/CareFrame.vue'
  import PersonLabel from '../modules/PersonLabel.vue'
  defineOptions({ name: 'CareWorkbench' })
  const { save, busy, can, state, person, device, go, showTask, editPatient, planFor } =
    useCarePage()
  const clockOpen = ref(false),
    until = ref('')
  function showClock() {
    until.value = state.value.today + ' ' + state.value.clock
    clockOpen.value = true
  }
  async function advance() {
    if (await save('workbench/advance', { until: until.value }, '时间与待办已更新'))
      clockOpen.value = false
  }
  const filter = ref('')
  const openPriority = () =>
    go(
      'tasks',
      filter.value === '我负责的'
        ? { owner: state.value.actor, period: '全部待办' }
        : filter.value
          ? { period: filter.value === '待核实' ? '全部待核实' : filter.value }
          : { period: '全部待办' }
    )
  const batchTime = ref('')
  const batchVisible = ref(false)
  function openBatch(time: string) {
    batchTime.value = time
    batchVisible.value = true
  }
  const queue = computed(() => [
    ...state.value.followUps.filter((t) => t.period === '已逾期'),
    ...state.value.pendingReview,
    ...state.value.followUps.filter((t) => t.period !== '已逾期')
  ])
  const matching = (s: string) =>
    queue.value.filter(
      (t) =>
        !s ||
        (s === '我负责的'
          ? (t.owner || person(t.patientId)?.pharmacist) === state.value.actor
          : (t.period || t.status) === s)
    )
  const filtered = computed(() => matching(filter.value))
  const displayed = computed(() => filtered.value.slice(0, 6))
  const upcoming = computed(() => state.value.tasks.filter((t) => t.status === '待提醒'))
  const minutes = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3)
  const batches = computed(() =>
    [
      ...new Set(
        upcoming.value
          .filter((t) => minutes(t.time) - minutes(state.value.clock) <= 120)
          .map((t) => t.time)
      )
    ].map((time) => ({
      time,
      rows: upcoming.value.filter((t) => t.time === time),
      risk: upcoming.value.filter((t) => t.time === time && t.delivery !== '待发送').length
    }))
  )
  const metrics = computed(() => {
    const { tasks, patients } = state.value
    const amount = (status: string) => tasks.filter((t) => t.status === status).length
    return [
      {
        text: '今日服药任务',
        icon: Calendar,
        value: tasks.length,
        unit: '次',
        tone: 'blue',
        footer: '已服用 ' + amount('已服用') + ' 次 · 待提醒 ' + upcoming.value.length + ' 次',
        open: () => go('tasks')
      },
      {
        text: '服药待核实',
        icon: Clock,
        value: amount('待核实'),
        unit: '条',
        tone: 'red',
        footer:
          '涉及 ' +
          new Set(tasks.filter((t) => t.status === '待核实').map((t) => t.patientId)).size +
          ' 位患者',
        open: () => go('tasks', { status: '待核实' })
      },
      {
        text: '今日到期服药率',
        icon: ChatDotRound,
        value: percent(state.value.week[6].taken, state.value.week[6].due),
        unit: '',
        tone: 'orange',
        footer: '已到期 ' + state.value.week[6].due + ' 次 · 待跟进 ' + amount('待跟进') + ' 次',
        open: () => go('tasks')
      },
      {
        text: '管理患者',
        icon: User,
        value: patients.filter((p) => !p.archived).length,
        unit: '位',
        tone: 'green',
        footer: '重点关注 ' + patients.filter((p) => p.focus && !p.archived).length + ' 位',
        open: () => go('patients', { archive: '管理中' })
      }
    ].filter((m) => m.text !== '管理患者' || can(802))
  })
  const devices = computed(() =>
    ['音箱', '药盒'].map((kind) => {
      const list = state.value.devices.filter((d) => d.kind === kind)
      return { kind, total: list.length, online: list.filter((d) => d.online).length }
    })
  )
  const offline = computed(() => state.value.devices.filter((d) => !d.online).length)
  const unassigned = computed(() => state.value.devices.filter((d) => !d.patientId).length)
  const messages = computed(() =>
    state.value.conversations.filter((r) => r.type === '患者聊天').slice(0, 2)
  )
  const live = computed(() =>
    state.value.plans.filter((v) => v.start <= state.value.today && v.end >= state.value.today)
  )
  const alerts = computed(() =>
    [
      {
        title: '缺药待处理',
        permission: 807,
        tone: 'red',
        n: state.value.shortages.filter((r) => r.status !== '已处理').length,
        open: () => go('shortages', { status: '未完成' })
      },
      {
        title: '推送失败',
        permission: 808,
        tone: 'red',
        n: state.value.messages.filter((m) => m.status === '推送失败' && !m.closed).length,
        open: () => go('messages', { status: '推送失败', active: 1 })
      },
      {
        title: '指标待响应',
        permission: 806,
        tone: 'orange',
        n: state.value.health.filter((h) => h.status === '待响应').length,
        open: () => go('health', { status: '待响应' })
      },
      {
        title: '对话待跟进',
        permission: 809,
        tone: 'orange',
        n: state.value.conversations.filter((r) => r.status === '待跟进').length,
        open: () => go('conversations', { status: '待跟进' })
      },
      {
        title: '主设备离线',
        permission: 805,
        tone: 'red',
        n: state.value.devices.filter((d) => !d.online && person(d.patientId)?.primary === d.id)
          .length,
        open: () => go('devices', { status: '离线', role: '主提醒' })
      },
      {
        title: '计划同步失败',
        permission: 803,
        tone: 'orange',
        n: live.value.filter((v) => v.sync === '同步失败').length,
        open: () => go('plans', { sync: '同步失败', status: '生效中' })
      },
      {
        title: '异常患者',
        permission: 802,
        tone: 'orange',
        n: state.value.patients.filter((p) => p.risk).length,
        open: () => go('patients', { risk: 1 })
      },
      {
        title: '知情待确认',
        permission: 802,
        tone: 'blue',
        n: state.value.patients.filter((p) => !p.archived && p.consentStatus === '待确认').length,
        open: () => go('patients', { consent: '待确认', archive: '管理中' })
      }
    ].filter((a) => can(a.permission) && (a.title !== '异常患者' || can(804)))
  )
</script>
