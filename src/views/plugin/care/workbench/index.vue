<template>
  <CareFrame title="工作台">
    <template #actions>
      <HospitalFilter />
      <ElButton v-if="can(803)" plain type="primary" :icon="Calendar" @click="go('plans')"
        >提醒方案</ElButton
      >
      <ElButton v-if="can(802)" type="primary" :icon="Plus" @click="startIntake()"
        >新增患者</ElButton
      >
    </template>
    <div class="summary">
      <button
        v-for="k in metrics"
        :key="k.title"
        :class="['xz-box', k.tone]"
        :disabled="!k.open"
        @click="k.open?.()"
      >
        <span
          >{{ k.title
          }}<strong
            >{{ k.value }}<em>{{ k.unit }}</em></strong
          ></span
        >
        <ElIcon class="symbol"><component :is="k.icon" /></ElIcon>
      </button>
    </div>
    <div class="home-grid">
      <section v-if="can(803)" class="xz-box reminders">
        <div class="xz-split reminder-header">
          <h2
            >今日提醒执行 <span class="xz-count">{{ today.length }}</span></h2
          >
          <dl v-if="today.length" class="progress">
            <div v-for="g in progress" :key="g.label" :class="g.tone">
              <dt>{{ g.label }}</dt>
              <dd>{{ g.n }}</dd>
            </div>
          </dl>
          <ElButton link type="primary" @click="go('plans')">按患者查看 ›</ElButton>
        </div>
        <div class="schedule">
          <div v-for="t in today" :key="t.id" class="xz-record event">
            <b>{{ t.time }}</b>
            <ElButton link :disabled="!can(802)" @click="showPatient(t.patientId)">{{
              person(t.patientId)?.name
            }}</ElButton>
            <span class="xz-cut">{{ t.drug }} · {{ t.dose }}</span>
            <button
              :class="['xz-dot', reminderTone(t)]"
              @click="go('plans', { patientId: t.patientId, date: t.date })"
              >{{ reminderStatus(t) }} ›</button
            >
          </div>
          <ElEmpty v-if="!today.length" description="今日暂无提醒" :image-size="70" />
        </div>
      </section>
      <section class="xz-box" v-if="can(805)">
        <div class="xz-split"
          ><h2>设备概况</h2
          ><ElButton link type="primary" @click="go('devices')">管理设备 ›</ElButton></div
        >
        <div class="device-ratio xz-split"
          ><span>设备接入率</span><strong>{{ percent(online, total) }}</strong></div
        >
        <ElProgress
          :percentage="total ? (online * 100) / total : 0"
          :show-text="false"
          :stroke-width="8"
          color="var(--xz-green)"
        />
        <button
          v-for="g in devices"
          :key="g.label"
          class="xz-split xz-record wide"
          @click="go('devices', { category: g.label })"
        >
          <span :class="['xz-dot', g.tone]">{{ g.label }}</span
          ><b>{{ g.n }} 台 ›</b>
        </button>
        <ElButton
          v-if="devices[2].n"
          class="wide mt-4"
          plain
          type="primary"
          @click="go('devices', { category: '待分配' })"
          >查看待分配设备</ElButton
        >
      </section>
      <section v-if="can(809)" class="xz-box">
        <div class="xz-split"
          ><h2>近期互动</h2
          ><ElButton link type="primary" @click="go('conversations')">对话记录 ›</ElButton></div
        >
        <button
          v-for="r in latest"
          :key="r.id"
          class="xz-record chat"
          @click="go('conversations', { patientId: r.patientId })"
        >
          <b>{{ person(r.patientId)?.name }}</b
          ><span class="xz-cut">{{ r.text }}</span
          ><small>{{
            r.at.startsWith(state.today) ? r.at.slice(11, 16) : r.at.slice(5, 16)
          }}</small>
        </button>
        <ElEmpty v-if="!latest.length" description="暂无互动" :image-size="60" />
      </section>
      <section class="xz-box" v-if="can(802) && can(803)">
        <div class="xz-split"
          ><h2>待关注患者</h2
          ><ElButton type="primary" link @click="go('patients', { risk: 1 })"
            >查看全部 ›</ElButton
          ></div
        >
        <button
          v-for="p in risk.slice(0, 5)"
          :key="p.id"
          class="xz-record xz-split wide"
          @click="profile(p.id)"
        >
          <b>{{ p.name }}</b
          ><span class="xz-dot orange">{{ reason(p.id) }} ›</span>
        </button>
        <ElEmpty v-if="!risk.length" description="暂无待关注患者" :image-size="60" />
      </section>
    </div>
    <ElEmpty v-if="!metrics.length && !can(809)" description="当前账号暂无业务模块权限" />
  </CareFrame>
</template>
<script setup lang="ts">
  import { Calendar, Plus, User, Monitor, TrendCharts, Bell } from '@element-plus/icons-vue'
  import CareFrame from '../modules/CareFrame.vue'
  import HospitalFilter from '../modules/HospitalFilter.vue'
  import { useCarePage, deviceCategory, reminderTone, reminderStatus, percent } from '../model'
  const { state, can, go, person, profile, startIntake, showPatient, tasksFor, primary } =
    useCarePage()
  const active = computed(() => state.value.patients.filter((p) => !p.archived))
  const risk = computed(() => active.value.filter((p) => p.risk))
  const devices = computed(() =>
    [
      '在线',
      '离线',
      '待分配',
      ...(state.value.platform && !state.value.hospitalId ? ['未归属'] : [])
    ].map((label, i) => ({
      label,
      n: state.value.devices.filter((d) => deviceCategory(d) === label).length,
      tone: ['green', 'orange', 'gray', 'gray'][i]
    }))
  )
  const online = computed(() => state.value.deviceStats?.online ?? devices.value[0].n)
  const total = computed(() => state.value.deviceStats?.total ?? state.value.devices.length)

  const metrics = computed(() => {
    const week = active.value.flatMap((p) => p.week)
    return [
      {
        title: '管理患者',
        unit: '位',
        value: active.value.length,
        tone: 'blue',
        icon: User,
        view: can(802),
        open: () => go('patients', { archive: '管理中' })
      },
      {
        title: '在线设备',
        unit: '/ ' + total.value + ' 台',
        value: online.value,
        tone: 'green',
        icon: Monitor,
        view: can(805),
        open: () => go('devices', { category: '在线' })
      },
      {
        title: '近 7 天依从率',
        unit: '',
        value: percent(
          week.reduce((a, x) => a + x.taken, 0),
          week.reduce((a, x) => a + x.due, 0)
        ),
        tone: 'v0',
        icon: TrendCharts,
        view: can(803),
        open: undefined
      },
      {
        title: '待关注',
        unit: '位',
        value: risk.value.length,
        tone: 'orange',
        icon: Bell,
        view: can(802) && can(803),
        open: () => go('patients', { risk: 1 })
      }
    ].filter((m) => m.view)
  })
  const today = computed(() => state.value.tasks.filter((t) => !person(t.patientId)?.archived))
  const progress = computed(() => {
    const done = today.value.filter((t) => t.status === '已服用').length
    const upcoming = today.value.filter((t) => t.status === '待提醒').length
    return [
      { label: '待执行', n: upcoming, tone: 'blue' },
      { label: '已完成', n: done, tone: 'green' },
      { label: '异常 / 未打卡', n: today.value.length - done - upcoming, tone: 'orange' }
    ]
  })
  function reason(id: number) {
    const row = tasksFor(id).find((t) => !['已服用', '待提醒', '已暂停'].includes(t.status))
    if (row) return row.time + ' ' + reminderStatus(row)
    if (can(805) && !primary(id)?.online) return primary(id) ? '音箱离线' : '未绑定音箱'
    return '提醒未送达'
  }
  const latest = computed(() =>
    [...state.value.conversations].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)
  )
</script>
<style scoped>
  .summary,
  .home-grid {
    display: grid;
    gap: 16px;
  }

  .summary {
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    margin-bottom: 16px;
  }

  .summary button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--xz-text);
    text-align: left;
    cursor: default;
  }

  .summary button:enabled {
    cursor: pointer;
  }

  .summary button:enabled:hover {
    border-color: var(--tone);
  }

  .summary strong {
    display: block;
    margin-top: 5px;
    font-size: 29px;
    line-height: 38px;
  }

  .summary em {
    margin-left: 7px;
    font-size: 13px;
    font-style: normal;
    font-weight: 400;
    color: var(--xz-soft);
  }

  .symbol {
    width: 45px;
    height: 45px;
    font-size: 23px;
    color: var(--tone);
    background: color-mix(in srgb, var(--tone) 10%, var(--xz-bg));
    border-radius: 12px;
  }

  .home-grid {
    grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr);
  }

  .reminders {
    container: reminders / inline-size;
  }

  .reminder-header {
    flex-wrap: wrap;
    gap: 8px 20px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--xz-line);
  }

  .reminder-header .xz-count {
    padding-inline: 4px;
  }

  .progress {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 8px 24px;
    padding-left: 20px;
    border-left: 1px solid var(--xz-line);
  }

  .progress > div {
    display: flex;
    gap: 6px;
    align-items: baseline;
    font-size: 13px;
    white-space: nowrap;
  }

  .progress dd {
    font-size: 17px;
    font-weight: 600;
    line-height: 20px;
    color: color-mix(in srgb, var(--tone) 90%, var(--xz-ink));
  }

  .schedule {
    max-height: 324px;
    padding-right: 6px;
    overflow: auto;
  }

  @container reminders (max-width: 660px) {
    .reminder-header,
    .progress {
      column-gap: 12px;
    }

    .progress {
      padding-left: 12px;
    }
  }

  @container reminders (max-width: 600px) {
    .progress {
      flex-basis: 100%;
      justify-content: space-between;
      order: 1;
      padding-left: 0;
      border-left: 0;
    }

    .schedule {
      max-height: 282px;
    }
  }

  @container reminders (max-width: 360px) {
    .progress > div {
      flex-direction: column;
      gap: 4px;
      align-items: center;
    }
  }

  .event,
  .chat {
    display: grid;
    grid-template-columns: 58px 80px 1fr 84px;
    gap: 12px;
    align-items: center;
    width: 100%;
    text-align: left;
  }

  .event button {
    justify-self: start;
  }

  .event button:last-child {
    justify-self: end;
    margin-right: 16px;
  }

  .chat {
    grid-template-columns: 80px minmax(0, 1fr) auto;
  }

  .wide {
    width: 100%;
  }

  button.xz-record:hover,
  .event:hover {
    background: var(--xz-pale);
  }

  .device-ratio {
    margin: 22px 0 12px;
  }

  .device-ratio strong {
    font-size: 24px;
  }

  .el-progress {
    margin-bottom: 12px;
  }

  @media (width <= 1050px) {
    .home-grid {
      grid-template-columns: 1fr;
    }

    .summary {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
