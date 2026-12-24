<template>
  <div v-if="p" class="xz-body xz-box patient-profile">
    <section class="profile-top">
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
              <span v-if="state.platform">{{ hospitalName(p.hospitalId) }}</span>
              <span v-if="p.allergy" class="allergy">
                <ElIcon><WarningFilled /></ElIcon>过敏史 {{ p.allergy }}
              </span>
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
    </section>
    <div class="profile-content">
      <ElTabs v-model="tab">
        <ElTabPane label="基本档案" name="基本档案">
          <div :class="can(805) ? 'profile-cols' : ''">
            <div>
              <h2>基本信息</h2>
              <dl class="xz-facts patient-facts">
                <dt>手机号</dt><dd>{{ p.phone }}</dd> <dt>诊断</dt
                ><dd>{{ p.diagnosis || '未填写' }}</dd> <dt>管理药师</dt
                ><dd>{{ p.pharmacist || '—' }}</dd> <dt>首次接诊</dt
                ><dd>{{ p.firstPharmacist || '—' }}</dd> <dt>处方编号</dt
                ><dd>{{ p.rx || '未关联' }}</dd> <dt>建档来源</dt
                ><dd>{{ displayLabel(p.source) }}</dd> <dt>建档日期</dt><dd>{{ p.created }}</dd>
                <dt>更新时间</dt><dd>{{ p.updated || p.created }}</dd>
              </dl>
            </div>
            <div v-if="can(805)">
              <div class="xz-split">
                <h2>提醒设备</h2>
                <ElButton v-if="speaker" type="primary" link @click="showDevice(speaker.id)"
                  >设备详情</ElButton
                >
                <ElButton v-else type="primary" link @click="binding(id)">绑定音箱</ElButton>
              </div>
              <dl v-if="speaker" class="xz-facts device-facts">
                <dt>小智音箱</dt>
                <dd class="xz-line">
                  <b>{{ speaker.code }}</b>
                  <span :class="['xz-dot', speaker.online ? 'green' : 'orange']">{{
                    speaker.online ? '在线' : '离线'
                  }}</span>
                </dd>
                <dt>小程序绑定</dt>
                <dd class="xz-line">
                  {{ speaker.mini ? '已绑定' : '未绑定' }}
                  <ElButton
                    v-if="!speaker.mini"
                    link
                    type="primary"
                    @click="ui.miniDevice = speaker.id"
                    >出示绑定码</ElButton
                  >
                </dd>
                <dt>绑定日期</dt><dd>{{ speaker.bound || '—' }}</dd> <dt>最后活跃</dt
                ><dd>{{ speaker.heartbeat || '—' }}</dd>
              </dl>
              <p v-else class="xz-muted mt-4">暂未绑定音箱</p>
            </div>
          </div>
        </ElTabPane>
        <ElTabPane name="日常作息" label="日常作息" lazy>
          <PatientRoutine :patient="p" />
        </ElTabPane>
        <ElTabPane v-if="can(803)" name="用药概览" label="用药概览" lazy>
          <PatientOverview :p="p" />
        </ElTabPane>
        <ElTabPane v-if="can(803)" name="处方记录" label="处方记录" lazy>
          <PatientRecords :p="p" mode="rx" />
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
        <ElTabPane v-if="can(809)" name="对话记录" label="对话记录" lazy>
          <div class="xz-split">
            <h2>近期对话</h2>
            <ElButton link type="primary" @click="go('conversations', { patientId: id })"
              >查看全部 ›</ElButton
            >
          </div>
          <ConversationMessage v-for="r in recent" :key="r.id" :record="r" :patient-name="p.name" />
          <ElEmpty v-if="!recent.length" description="暂无对话记录" :image-size="76" />
        </ElTabPane>
      </ElTabs>
    </div>
  </div>
  <ElEmpty v-else description="未找到该患者档案" />
</template>
<script setup lang="ts">
  import { Star, StarFilled, WarningFilled } from '@element-plus/icons-vue'
  import { displayLabel } from '../services'
  import { useCare } from '../model'
  import ConversationMessage from './ConversationMessage.vue'
  import PatientOverview from './PatientOverview.vue'
  import PatientRoutine from './PatientRoutine.vue'
  import PatientRecords from './PatientRecords.vue'
  const props = defineProps<{ id: number }>()
  const {
    state,
    hospitalName,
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
        ['基本档案', '日常作息', '病史与过敏', '联系信息'].includes(section) ||
        (section === '对话记录' && can(809)) ||
        (section === '处方记录' && can(803))
      )
        return section
      if (can(803) && ['患者概览', '用药概览', '用药计划', '提醒方案'].includes(section))
        return '用药概览'
      return '基本档案'
    },
    set: (section: string) =>
      router.replace({ path: route.path, query: { ...route.query, section } })
  })
</script>
<style scoped>
  .profile-top {
    padding-bottom: 10px;
  }

  .profile-head,
  .identity,
  .patient-name,
  .profile-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }

  .identity {
    flex: 1 1 355px;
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
    padding: 3px;
    margin-left: -10px;
    font-size: 19px;
    color: var(--xz-soft);
  }

  .marked {
    font-size: 22px;
    color: #efa02d;
  }

  .allergy {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    min-width: 0;
    font-size: 13px;
    font-weight: 500;
    color: var(--xz-orange);
  }

  .profile-actions {
    gap: 10px;
  }

  .profile-actions :deep(.el-button + .el-button) {
    margin-left: 0;
  }

  .profile-cols h2 {
    display: flex;
    align-items: center;
    min-height: 36px;
  }

  .device-facts .el-button.is-link {
    height: auto;
    min-height: 0;
    padding-block: 0;
  }

  .device-facts.xz-facts {
    grid-template-columns: 88px minmax(0, 1fr);
  }

  .xz-facts dd.xz-line {
    flex-wrap: wrap;
  }

  @media (width <= 1160px) {
    .patient-facts.xz-facts {
      grid-template-columns: 76px minmax(0, 1fr);
    }
  }

  .medical-history.xz-facts {
    grid-template-columns: 104px minmax(0, 1fr);
  }

  .contact {
    display: grid;
    grid-template-columns: minmax(110px, 190px) 98px 132px auto;
    gap: 20px;
    place-items: center start;
    overflow-wrap: anywhere;
  }

  .patient-name,
  .profile-content dd {
    overflow-wrap: anywhere;
  }
</style>
