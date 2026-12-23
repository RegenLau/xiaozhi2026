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
          <ElButton @click="editPatient(id)">编辑档案</ElButton>
          <ElButton v-if="can(803)" type="primary" @click="patientPlan(id).open()">{{
            schedules(id).length ? '编辑提醒方案' : '设置提醒方案'
          }}</ElButton>
        </div>
      </div>
      <div v-if="can(803) || can(805)" class="profile-metrics">
        <button v-if="can(803)" @click="go('plans', { patientId: id })"
          ><small>今日提醒</small
          ><b v-if="today.length"
            >已完成 {{ today.filter((t) => t.status === '已服用').length }} /
            {{ today.length }} 次</b
          ><b v-else>暂无安排</b></button
        >
        <div v-if="can(803)"
          ><small>近 7 天依从率</small><b>{{ currentRatio(p) }}</b></div
        >
        <button v-if="can(805)" @click="speaker ? showDevice(speaker.id) : binding(id)">
          <small>绑定设备</small><b>{{ speaker?.code || '绑定音箱' }}</b>
          <span v-if="speaker" :class="['xz-dot', speaker.online ? 'green' : 'orange']">{{
            speaker.online ? '在线' : '离线'
          }}</span>
        </button>
        <div v-if="can(805)">
          <small>小程序绑定</small>
          <b v-if="!speaker">—</b>
          <b v-else-if="speaker.mini">已绑定</b>
          <template v-else>
            <b>未绑定</b>
            <ElButton link type="primary" @click="ui.miniDevice = speaker.id">出示绑定码</ElButton>
          </template>
        </div>
      </div>
    </section>
    <div class="xz-box profile-content mt-4">
      <ElTabs v-model="tab">
        <ElTabPane v-if="can(803)" name="患者概览" label="患者概览">
          <PatientOverview :p="p" />
        </ElTabPane>
        <ElTabPane v-if="can(803)" name="处方记录" label="处方记录" lazy>
          <PatientRecords :p="p" mode="rx" />
        </ElTabPane>
        <ElTabPane v-if="can(809)" name="对话记录" label="对话记录" lazy>
          <div class="xz-split">
            <h2>近期对话</h2>
            <ElButton link type="primary" @click="go('conversations', { patientId: id })"
              >查看全部 ›</ElButton
            >
          </div>
          <div v-for="r in recent" :key="r.id" class="xz-record interaction">
            <span class="xz-muted">{{ r.at.slice(0, 16) }}</span>
            <b>{{ r.type }}</b>
            <span>{{ r.text }}</span>
          </div>
          <ElEmpty v-if="!recent.length" description="暂无对话记录" :image-size="76" />
        </ElTabPane>
        <ElTabPane label="基本档案" name="基本档案" lazy>
          <div class="profile-cols">
            <div>
              <h2>基本信息</h2>
              <dl class="xz-facts">
                <dt>管理药师</dt><dd>{{ p.pharmacist }}</dd> <dt>首次接诊</dt
                ><dd>{{ p.firstPharmacist || '—' }}</dd> <dt>手机号</dt><dd>{{ p.phone }}</dd
                ><dt>年龄</dt><dd>{{ p.age }} 岁</dd> <dt>处方编号</dt
                ><dd>{{ p.rx || '未关联' }}</dd> <dt>建档来源</dt
                ><dd>{{ displayLabel(p.source) }}</dd> <dt>建档日期</dt><dd>{{ p.created }}</dd>
                <dt>更新时间</dt><dd>{{ p.updated || p.created }}</dd>
                <template v-if="can(805) && speaker"
                  ><dt>绑定日期</dt><dd>{{ speaker.bound || '—' }}</dd
                  ><dt>最后活跃</dt><dd>{{ speaker.heartbeat || '—' }}</dd></template
                >
              </dl>
            </div>
            <div>
              <div class="xz-split">
                <h2>日常作息</h2>
                <ElButton v-if="can(803)" type="primary" link @click="ui.routineId = p.id"
                  >调整作息</ElButton
                >
              </div>
              <div class="xz-routine mt-3">
                <div v-for="(m, i) in mealLabels" :key="m"
                  ><small>{{ m }}</small
                  ><b>{{ p.routine[i] }}</b></div
                >
              </div>
            </div>
          </div>
        </ElTabPane>
        <ElTabPane label="病史与过敏" name="病史与过敏" lazy>
          <div class="xz-split">
            <h2>病史与过敏</h2>
            <ElButton type="primary" plain @click="editPatient(id, '病史与过敏')"
              >编辑病史与过敏</ElButton
            >
          </div>
          <dl class="xz-facts medical-history">
            <dt>过敏史及反应</dt
            ><dd :class="{ allergy: p.allergy }">{{ p.allergy || '未填写' }}</dd> <dt>诊断</dt
            ><dd>{{ p.diagnosis || '未填写' }}</dd> <dt>慢病史</dt
            ><dd>{{ p.history || '未填写' }}</dd> <dt>既往史</dt><dd>{{ p.past || '未填写' }}</dd>
          </dl>
        </ElTabPane>
        <ElTabPane label="联系信息" name="联系信息" lazy>
          <div class="xz-split">
            <h2>患者本人 · {{ p.phone }}</h2>
            <ElButton type="primary" plain @click="editPatient(id, '联系信息')"
              >管理联系人</ElButton
            >
          </div>
          <div class="xz-record contact" v-for="f in p.family" :key="f.phone">
            <b>{{ f.name }}</b
            ><span>{{ f.relation }}</span
            ><span>{{ f.phone }}</span>
            <span v-if="f.primary" class="xz-tag blue">主要联系人</span>
          </div>
          <ElEmpty v-if="!p.family.length" description="暂无联系人" :image-size="76" />
        </ElTabPane>
      </ElTabs>
    </div>
  </div>
  <ElEmpty v-else description="未找到该患者档案" />
</template>
<script setup lang="ts">
  import { Star, StarFilled, WarningFilled } from '@element-plus/icons-vue'
  import { displayLabel } from '../services'
  import { useCare, maskPhone, currentRatio, mealLabels } from '../model'
  import PatientOverview from './PatientOverview.vue'
  import PatientRecords from './PatientRecords.vue'
  const props = defineProps<{ id: number }>()
  const {
    state,
    person,
    primary,
    busy,
    focus,
    can,
    editPatient,
    binding,
    showDevice,
    patientPlan,
    ui,
    go,
    schedules
  } = useCare()
  const p = computed(() => person(props.id))
  const speaker = computed(() => primary(props.id))
  const today = computed(() =>
    (state.value.todayTasks || state.value.tasks).filter((t) => t.patientId === props.id)
  )
  const recent = computed(() =>
    state.value.conversations
      .filter((r) => r.patientId === props.id)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 10)
  )
  const route = useRoute(),
    router = useRouter()
  const tab = computed({
    get: () => {
      const section = String(route.query.section || '')
      if (
        ['基本档案', '病史与过敏', '联系信息'].includes(section) ||
        (section === '对话记录' && can(809)) ||
        (section === '处方记录' && can(803))
      )
        return section
      return can(803) ? '患者概览' : '基本档案'
    },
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
    grid-template-columns: 104px minmax(0, 1fr);
  }
  .contact,
  .interaction {
    display: grid;
    align-items: center;
    gap: 20px;
    overflow-wrap: anywhere;
    grid-template-columns: 150px 100px 1fr;
  }
  .contact {
    grid-template-columns: minmax(110px, 190px) 98px 132px auto;
    justify-items: start;
  }
  .patient-name,
  .medical-info,
  .profile-content dd {
    overflow-wrap: anywhere;
  }
  @media (max-width: 1120px) {
    .identity {
      flex-basis: 100%;
    }
  }
</style>
