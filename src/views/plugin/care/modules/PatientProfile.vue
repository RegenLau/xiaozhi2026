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
              <span v-if="p.rx">处方编号 {{ p.rx }}</span
              ><span>诊断 {{ p.diagnosis || '未填写' }}</span>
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
            <ElButton v-if="can(803)" type="primary" @click="patientPlan(id).open()">{{
              schedules(id).length ? '编辑提醒方案' : '设置提醒方案'
            }}</ElButton>
          </template>
          <ElButton v-else type="primary" @click="managePatient(p, 'restore')">恢复管理</ElButton>
          <ElDropdown trigger="click">
            <ElButton
              >更多<ElIcon class="ml-1"><ArrowDown /></ElIcon
            ></ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem v-if="can(803) && !p.archived" @click="startIntake(0, id)"
                  >追加处方</ElDropdownItem
                >
                <ElDropdownItem v-if="can(809)" @click="go('conversations', { patientId: id })"
                  >对话记录</ElDropdownItem
                >
                <ElDropdownItem v-if="!p.archived && can(805)" @click="binding(id)">{{
                  speaker ? '管理绑定设备' : '绑定设备'
                }}</ElDropdownItem>
                <ElDropdownItem
                  v-if="speaker && !speaker.mini && !p.archived"
                  @click="ui.miniDevice = speaker.id"
                  >扫码绑定小程序用户</ElDropdownItem
                >
                <ElDropdownItem v-if="!p.archived" divided @click="managePatient(p, 'archive')"
                  >归档患者</ElDropdownItem
                >
                <ElDropdownItem divided @click="managePatient(p, 'remove')"
                  >删除档案</ElDropdownItem
                >
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
      </div>
      <div v-if="can(803) || can(805)" class="profile-metrics">
        <button v-if="can(803)" :disabled="p.archived" @click="go('plans', { patientId: id })"
          ><small>今日提醒</small
          ><b v-if="today.length"
            >已完成 {{ today.filter((t) => t.status === '已服用').length }} /
            {{ today.length }} 次</b
          ><b v-else>暂无安排</b></button
        >
        <div v-if="can(803)"
          ><small>近 7 天依从率</small><b>{{ currentRatio(p) }}</b></div
        >
        <button
          v-if="can(805)"
          :disabled="p.archived"
          @click="speaker ? showDevice(speaker.id) : binding(id)"
        >
          <small>绑定设备</small><b>{{ speaker?.code || '绑定音箱' }}</b>
          <span v-if="speaker" :class="['xz-dot', speaker.online ? 'green' : 'orange']">{{
            speaker.online ? '在线' : '离线'
          }}</span>
        </button>
        <div v-if="can(805)"
          ><small>音箱最后活跃</small><b>{{ speaker?.heartbeat || '—' }}</b></div
        >
      </div>
    </section>
    <div class="xz-box profile-content mt-4">
      <ElTabs v-model="tab">
        <ElTabPane name="患者概览" label="患者概览"><PatientOverview :p="p" /></ElTabPane>
        <ElTabPane v-if="can(803)" name="提醒方案" label="提醒方案">
          <PatientOverview :p="p" plan-only />
          <div class="mt-6">
            <div class="xz-split"
              ><h2>处方记录</h2>
              <ElButton v-if="!p.archived" type="primary" link @click="startIntake(0, id)"
                >追加处方</ElButton
              ></div
            >
            <small v-if="!prescriptions.length">暂无处方记录</small>
            <div v-for="r in prescriptions" :key="r.number" class="xz-record xz-split">
              <span>{{ r.number }} · {{ displayLabel(r.source) }} · {{ r.at }}</span
              ><PrescriptionLink :id="id" :number="r.number" />
            </div>
          </div>
        </ElTabPane>
        <ElTabPane label="基本档案" name="基本档案" lazy>
          <div class="profile-cols">
            <div>
              <h2>基本信息</h2>
              <dl class="xz-facts">
                <dt>管理药师</dt><dd>{{ p.pharmacist }}</dd
                ><dt>手机号</dt><dd>{{ p.phone }}</dd> <dt>年龄</dt><dd>{{ p.age }} 岁</dd>
                <dt>首次接诊</dt><dd>{{ p.firstPharmacist || '—' }}</dd
                ><dt>处方编号</dt><dd>{{ p.rx || '未关联' }}</dd> <dt>建档来源</dt
                ><dd>{{ displayLabel(p.source) }}</dd
                ><dt>建档日期</dt><dd>{{ p.created }}</dd> <dt>更新时间</dt
                ><dd>{{ p.updated || p.created }}</dd>
              </dl>
              <div class="xz-split mt-6"
                ><h2>病史与过敏</h2
                ><ElButton
                  v-if="!p.archived"
                  type="primary"
                  link
                  @click="editPatient(id, 0, '病史与过敏')"
                  >编辑</ElButton
                ></div
              >
              <dl class="xz-facts medical-history">
                <dt>诊断</dt><dd>{{ p.diagnosis || '未填写' }}</dd> <dt>慢病史</dt
                ><dd>{{ [p.history, p.past].filter(Boolean).join('、') || '未填写' }}</dd>
                <dt>过敏史</dt><dd>{{ p.allergy || '未填写' }}</dd>
              </dl>
            </div>
            <div>
              <div class="xz-split"
                ><b>联系信息</b
                ><ElButton
                  v-if="!p.archived"
                  type="primary"
                  plain
                  @click="editPatient(id, 0, '联系人')"
                  >管理联系人</ElButton
                ></div
              >
              <div class="xz-record xz-split" v-for="(f, i) in p.family" :key="i"
                ><div class="xz-line"
                  ><b>{{ f.name }}</b
                  ><span>{{ f.relation }} {{ f.phone }}</span></div
                ></div
              ><ElEmpty v-if="!p.family.length" description="暂无联系人" :image-size="64" />
              <div class="xz-split mt-6"
                ><h2>日常作息</h2
                ><ElButton
                  v-if="!p.archived && can(803)"
                  type="primary"
                  link
                  @click="ui.routineId = p.id"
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
  </div>
  <ElEmpty v-else description="未找到该患者档案" />
</template>
<script setup lang="ts">
  import { ArrowDown, Star, StarFilled, WarningFilled } from '@element-plus/icons-vue'
  import { displayLabel } from '../services'
  import { useCare, maskPhone, currentRatio, mealLabels } from '../model'
  import PatientOverview from './PatientOverview.vue'
  import PrescriptionLink from './PrescriptionLink.vue'
  const props = defineProps<{ id: number }>()
  const {
    state,
    person,
    primary,
    busy,
    focus,
    can,
    editPatient,
    managePatient,
    binding,
    showDevice,
    patientPlan,
    ui,
    go,
    schedules,
    startIntake
  } = useCare()
  const p = computed(() => person(props.id))
  const speaker = computed(() => primary(props.id))
  const today = computed(() =>
    (state.value.todayTasks || state.value.tasks).filter((t) => t.patientId === props.id)
  )
  const prescriptions = computed(() =>
    state.value.prescriptions.filter((x) => x.patientId === props.id)
  )
  const route = useRoute(),
    router = useRouter()
  const tab = computed({
    get: () =>
      ['提醒方案', '基本档案'].includes(String(route.query.section))
        ? String(route.query.section)
        : '患者概览',
    set: (section: string) =>
      router.replace({ path: route.path, query: { ...route.query, section } })
  })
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
  .profile-metrics button:disabled {
    cursor: default;
  }
  .profile-metrics button:enabled:hover b {
    color: var(--xz-blue);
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
