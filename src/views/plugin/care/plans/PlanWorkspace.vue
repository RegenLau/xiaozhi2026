<template>
  <ElDrawer
    :model-value="true"
    class="xz-drawer plan-workspace"
    :with-header="false"
    title="用药安排"
    size="min(1180px,97vw)"
    @close="close"
  >
    <div class="xz-body desk">
      <header class="xz-split">
        <DetailHeading title="患者用药安排" level="h2" back-label="返回用药计划" @back="close" />
        <ElButton text :icon="Close" aria-label="关闭用药安排" @click="close" />
      </header>
      <aside>
        <div class="patients-head"
          ><div class="xz-split"
            ><b>选择患者</b><small>{{ people.length }} 位</small></div
          ><ElInput
            v-model.trim="keyword"
            :prefix-icon="Search"
            placeholder="姓名、处方或设备编号"
            clearable
        /></div>
        <div class="people">
          <button v-for="p in people" :key="p.id" :aria-pressed="p.id === id" @click="pick(p.id)">
            <div class="xz-split"
              ><b>{{ p.name }}</b
              ><span
                v-if="can(805)"
                :class="[
                  'xz-dot',
                  p.primary ? (primary(p.id)?.online ? 'green' : 'orange') : 'gray'
                ]"
                >{{ p.primary ? (primary(p.id)?.online ? '在线' : '离线') : '未绑定' }}</span
              ></div
            >
            <small
              >{{ p.code
              }}<template v-if="can(802)"> · {{ p.gender }} {{ p.age }} 岁</template></small
            >
            <div class="xz-split" v-if="can(804)"
              ><span
                >{{ state.date === state.today ? '今日' : state.date.slice(5) }}
                {{ tasksFor(p.id).length }} 条任务</span
              ><span v-if="attention(p.id)" class="attention">{{ attention(p.id) }} 条待处理</span
              ><span v-else>{{ schedules(p.id)[0]?.title || '无有效计划' }}</span></div
            >
          </button>
          <ElEmpty v-if="!people.length" :image-size="60" description="没有匹配的患者" />
        </div>
      </aside>
      <main v-if="current" :key="id">
        <div class="patient-banner">
          <div class="xz-split">
            <div class="xz-line"
              ><span class="xz-avatar v1">{{ current.name[0] }}</span>
              <div
                ><h2
                  >{{ current.name }}
                  <span class="xz-muted"
                    ><template v-if="can(802)"
                      >{{ current.gender }} {{ current.age }} 岁 · </template
                    >{{ current.code }}</span
                  ></h2
                ><small v-if="can(802)"
                  >{{ current.diagnosis || '诊断未填写' }} ·
                  {{ current.pharmacist || '未分配药师' }}
                  <span v-if="current.allergy" class="xz-warn"
                    >&emsp;过敏史 {{ current.allergy }}</span
                  ></small
                ></div
              >
            </div>
            <div class="xz-line">
              <ElButton v-if="can(802)" @click="showPatient(id)">患者档案</ElButton>
              <ElButton v-if="can(805)" @click="binding(id)">{{
                current.primary ? '管理绑定' : '绑定设备'
              }}</ElButton>
            </div>
          </div>
          <div v-if="can(805)" class="xz-split device">
            <span
              >提醒设备 · {{ deviceName(main) }} {{ main?.code }}
              <span v-if="main" :class="['xz-dot', main.online ? 'green' : 'orange']">{{
                main.online ? '在线' : '离线'
              }}</span></span
            >
            <ElButton
              v-if="active && section === 'day'"
              link
              :type="active.sync === '已同步' ? 'success' : 'warning'"
              @click="section = 'plan'"
              >{{ active.title }} · {{ active.sync }} <ElIcon><ArrowRight /></ElIcon
            ></ElButton>
            <span v-else-if="section === 'day'" class="xz-muted">{{
              schedules(id).length ? '计划尚未开始' : '暂无生效计划'
            }}</span>
          </div>
        </div>
        <nav v-if="can(804)" class="xz-split">
          <ElRadioGroup v-model="section">
            <ElRadioButton value="plan">用药计划</ElRadioButton>
            <ElRadioButton value="day">按日安排</ElRadioButton>
          </ElRadioGroup>
          <ScheduleDate v-if="section === 'day'" />
        </nav>
        <section v-if="section === 'day'" v-loading="loading">
          <div class="daily-summary">
            <button
              v-for="k in counters"
              :key="k.title"
              :aria-pressed="status === k.key"
              @click="status = k.key"
            >
              <small>{{ k.title }}</small
              ><b :class="k.color">{{ k.value }}</b>
            </button>
            <div
              ><small>{{ state.date === state.today ? '下次提醒' : '首个待提醒时点' }}</small
              ><b>{{ rows.find((t) => t.status === '待提醒')?.time || '—' }}</b></div
            >
          </div>
          <div class="xz-split schedule-head"
            ><b>{{ state.date === state.today ? '今日' : displayDay(state.date) }}用药时间表</b>
            <ElSelect
              v-model="drug"
              clearable
              filterable
              placeholder="全部药品"
              style="width: 208px"
              ><ElOption v-for="name in names" :key="name" :value="name"
            /></ElSelect>
          </div>
          <DaySchedule v-if="rows.length" :rows="shown" />
          <ElEmpty v-else :image-size="74" description="当天没有服药任务">
            <ElButton
              v-if="schedules(id).length || drafts"
              type="primary"
              plain
              @click="section = 'plan'"
              >查看用药计划</ElButton
            >
            <ElButton v-else type="primary" @click="planFor(id)">创建用药计划</ElButton>
          </ElEmpty>
          <small v-if="rows.length" class="footnote"
            >调整或暂停仅对本次生效。修改以后的用药安排，请进入用药计划。</small
          >
        </section>
        <section v-else><PlanShelf :id="id" :focus="focus" /></section>
      </main>
    </div>
  </ElDrawer>
</template>
<script setup lang="ts">
  import { Search, Close, ArrowRight } from '@element-plus/icons-vue'
  import DetailHeading from '../modules/DetailHeading.vue'
  import { useCare, deviceName, displayDay, needsTaskAction } from '../model'
  import DaySchedule from '../modules/DaySchedule.vue'
  import PlanShelf from '../modules/PlanShelf.vue'
  import { matchesPatient } from '../services'
  import ScheduleDate from '../modules/ScheduleDate.vue'
  const props = defineProps<{ initial: number; target: 'day' | 'plan' | 'draft' | 'future' }>()
  const emit = defineEmits<{ close: [] }>()
  const {
    state,
    can,
    loading,
    refresh,
    primary,
    schedules,
    tasksFor,
    person,
    binding,
    planFor,
    showPatient
  } = useCare()
  const id = ref(props.initial),
    keyword = ref(''),
    status = ref(''),
    drug = ref('')
  const section = ref(props.target === 'day' && can(804) ? 'day' : 'plan')
  const focus = ref(props.target === 'day' ? 'plan' : props.target)
  const current = computed(() => person(id.value))
  const main = computed(() => primary(id.value))
  const active = computed(() => schedules(id.value).find((p) => p.start <= state.value.today))
  const drafts = computed(() => state.value.drafts.some((d) => d.patientId === id.value))
  const people = computed(() =>
    state.value.patients
      .filter((p) => !p.archived && matchesPatient(state.value, p, keyword.value))
      .sort((a, b) => Number(b.id === props.initial) - Number(a.id === props.initial))
  )
  const attention = (pid: number) => tasksFor(pid).filter(needsTaskAction).length
  const rows = computed(() => tasksFor(id.value))
  const names = computed(() => [...new Set(rows.value.map((t) => t.drug))])
  const subset = (key: string) =>
    rows.value.filter(
      (t) =>
        (!drug.value || drug.value === t.drug) &&
        (!key || (key === '待处理' ? needsTaskAction(t) : key === t.status))
    )
  const shown = computed(() => subset(status.value))
  const counters = computed(() =>
    [
      { title: '全部任务', key: '', color: '' },
      { title: '待提醒', key: '待提醒', color: 'blue' },
      { title: '已服用', key: '已服用', color: 'green' },
      { title: '待核实 / 跟进', key: '待处理', color: 'orange' }
    ].map((v) => ({ ...v, value: subset(v.key).length }))
  )
  const pick = (value: number) => {
    if (id.value !== value) focus.value = 'plan'
    id.value = value
  }
  watch([id, () => state.value.date], () => {
    status.value = ''
    drug.value = ''
  })
  watch(section, () => {
    if (section.value === 'day') focus.value = 'plan'
    if (section.value === 'plan' && state.value.date !== state.value.today)
      refresh(state.value.today)
  })
  function close() {
    if (state.value.date !== state.value.today || loading.value) refresh(state.value.today)
    emit('close')
  }
</script>
<style scoped>
  :global(.plan-workspace .el-drawer__body) {
    padding: 0;
    overflow: hidden;
  }
  .desk {
    height: 100%;
    display: grid;
    grid-template-columns: clamp(220px, 23vw, 292px) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    background: var(--xz-bg);
  }
  header {
    grid-column: 1/-1;
    padding: 12px 16px;
    border-bottom: 1px solid var(--xz-line);
  }
  h2 {
    font-weight: 650;
    color: var(--xz-ink);
    font-size: 18px;
    line-height: 1.6;
  }
  h2 .xz-muted {
    margin-left: 8px;
    font-weight: 400;
  }
  aside {
    border-right: 1px solid var(--xz-line);
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .patients-head {
    padding: 18px;
    display: grid;
    gap: 12px;
  }
  .people,
  main {
    overflow-y: auto;
    min-height: 0;
    scrollbar-gutter: stable;
  }
  .people button {
    width: 100%;
    display: block;
    text-align: left;
    padding: 14px 18px;
    border-left: 3px solid transparent;
    border-bottom: 1px solid var(--xz-line);
  }
  .people button:hover {
    background: var(--xz-pale);
  }
  .people button[aria-pressed='true'] {
    background: color-mix(in srgb, var(--xz-blue) 8%, var(--xz-bg));
    border-left-color: var(--xz-blue);
  }
  .people button .xz-split:last-child {
    margin-top: 7px;
    font-size: 12px;
    color: var(--xz-soft);
  }
  .people button .attention {
    color: var(--xz-orange);
  }
  main {
    padding: 22px 26px;
  }
  .patient-banner {
    border-radius: 12px;
    padding: 17px 20px 13px;
    margin-bottom: 20px;
    background: linear-gradient(
      105deg,
      color-mix(in srgb, var(--xz-blue) 8%, var(--xz-bg)),
      var(--xz-pale)
    );
  }
  .patient-banner .xz-split {
    flex-wrap: wrap;
  }
  .patient-banner .xz-line:first-child {
    flex: 1 1 280px;
  }
  .patient-banner .xz-avatar {
    flex-shrink: 0;
  }
  .device {
    border-top: 1px solid color-mix(in srgb, var(--xz-blue) 11%, transparent);
    padding-top: 12px;
    margin-top: 14px;
    font-size: 13px;
  }
  .device .xz-dot {
    margin-left: 7px;
  }
  nav {
    margin: 20px 0;
    flex-wrap: wrap;
  }
  .daily-summary {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    padding: 5px;
    border: 1px solid var(--xz-line);
    border-radius: 10px;
  }
  .daily-summary > * {
    padding: 10px 4px;
    text-align: center;
    border-radius: 7px;
  }
  .daily-summary b {
    font-size: 21px;
    line-height: 1.55;
    color: var(--tone, var(--xz-ink));
  }
  .daily-summary button[aria-pressed='true'],
  .daily-summary button:hover {
    background: var(--xz-pale);
  }
  .daily-summary button[aria-pressed='true'] small {
    color: var(--xz-blue);
  }
  .schedule-head {
    margin: 20px 0 4px;
  }
  .footnote {
    border-top: 1px solid var(--xz-line);
    padding-top: 15px;
    margin-top: 12px;
  }
  @media (max-width: 980px) {
    main {
      padding: 15px;
    }
    .people button {
      padding-inline: 12px;
    }
    .daily-summary {
      grid-template-columns: repeat(auto-fit, minmax(98px, 1fr));
    }
  }
</style>
