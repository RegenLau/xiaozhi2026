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
            </div>
            <div v-if="p.allergy" class="allergy">
              <ElIcon><WarningFilled /></ElIcon>过敏史 {{ p.allergy }}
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
          <h2>基本信息</h2>
          <dl class="xz-facts patient-facts">
            <dt>手机号</dt><dd>{{ p.phone }}</dd> <dt>管理药师</dt
            ><dd>{{ p.pharmacist || '—' }}</dd> <dt>首次接诊</dt
            ><dd>{{ p.firstPharmacist || '—' }}</dd> <dt>建档来源</dt
            ><dd>{{ displayLabel(p.source) }}</dd> <dt>建档日期</dt><dd>{{ p.created }}</dd>
            <dt>更新时间</dt><dd>{{ p.updated || p.created }}</dd>
          </dl>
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
            ><dd :class="{ allergy: p.allergy }">{{ p.allergy || '未填写' }}</dd> <dt>慢病史</dt
            ><dd>{{ p.history || '未填写' }}</dd> <dt>既往史</dt><dd>{{ p.past || '未填写' }}</dd>
          </dl>
        </ElTabPane>
        <ElTabPane v-if="can(805)" label="设备信息" name="设备信息" lazy>
          <div class="xz-split">
            <h2>设备信息</h2>
            <ElButton v-if="speaker" type="primary" plain @click="showDevice(speaker.id)"
              >设备详情</ElButton
            >
            <ElButton v-else type="primary" plain @click="binding(id)">分配设备</ElButton>
          </div>
          <dl v-if="speaker" class="xz-facts device-facts">
            <dt>小智音箱</dt>
            <dd class="xz-line">
              <b>{{ speaker.code }}</b>
              <span :class="['xz-dot', speaker.online ? 'green' : 'orange']">{{
                speaker.online ? '在线' : '离线'
              }}</span>
            </dd>
            <dt>小程序绑定</dt><dd><MiniBinding :bound="speaker.mini" /></dd> <dt>分配日期</dt
            ><dd>{{ speaker.bound || '—' }}</dd> <dt>最后活跃</dt
            ><dd>{{ speaker.heartbeat || '—' }}</dd>
          </dl>
          <ElEmpty v-else description="暂未分配设备" :image-size="76" />
        </ElTabPane>
        <ElTabPane label="联系信息" name="联系信息" lazy>
          <div class="xz-split">
            <h2>联系信息</h2>
            <ElButton type="primary" plain @click="editPatient(id, '联系信息')"
              >管理联系人</ElButton
            >
          </div>
          <dl class="xz-facts contact-facts">
            <dt>患者本人</dt><dd>{{ p.name }}</dd> <dt>本人手机号</dt><dd>{{ p.phone }}</dd>
          </dl>
          <section class="family-section">
            <h3 class="family-title"
              >家属联系人 <span class="xz-count">{{ p.family.length }}</span></h3
            >
            <div v-if="p.family.length" class="contact-list">
              <div class="contact-row contact-head" aria-hidden="true">
                <span>姓名</span>
                <span>关系</span>
                <span>手机号</span>
              </div>
              <div
                v-for="(f, i) in p.family"
                :key="`${f.phone}-${i}`"
                class="xz-record contact-row"
              >
                <div class="contact-name">
                  <b>{{ f.name }}</b>
                  <span v-if="f.primary" class="xz-tag blue">主要联系人</span>
                </div>
                <span class="contact-relation">{{ f.relation }}</span>
                <span class="contact-phone">{{ f.phone }}</span>
              </div>
            </div>
            <ElEmpty v-else description="暂无联系人" :image-size="76" />
          </section>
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
  import MiniBinding from './MiniBinding.vue'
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
    schedules
  } = useCare()
  const p = computed(() => person(props.id))
  const speaker = computed(() => primary(props.id))
  const route = useRoute(),
    router = useRouter()
  const tab = computed({
    get: () => {
      const section = String(route.query.section || '')
      if (
        ['基本档案', '日常作息', '病史与过敏', '联系信息'].includes(section) ||
        (section === '处方记录' && can(803))
      )
        return section
      if (can(805) && ['设备信息', '提醒设备'].includes(section)) return '设备信息'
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
    overflow-wrap: anywhere;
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

  .identity .allergy {
    display: flex;
    margin-top: 2px;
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

  .device-facts.xz-facts,
  .contact-facts.xz-facts {
    grid-template-columns: 88px minmax(0, 1fr) 88px minmax(0, 1fr);
  }

  .xz-facts dd.xz-line {
    flex-wrap: wrap;
  }

  @media (width <= 760px) {
    .patient-facts.xz-facts {
      grid-template-columns: 76px minmax(0, 1fr);
    }

    .device-facts.xz-facts,
    .contact-facts.xz-facts {
      grid-template-columns: 88px minmax(0, 1fr);
    }
  }

  .medical-history.xz-facts {
    grid-template-columns: 104px minmax(0, 1fr);
  }

  .family-section {
    padding-top: 20px;
    margin-top: 20px;
    border-top: 1px solid var(--xz-line);
  }

  .family-title {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 15px;
    font-weight: 600;
    line-height: 24px;
    color: var(--xz-ink);
  }

  .contact-list {
    margin-top: 12px;
  }

  .contact-row {
    display: grid;
    grid-template-columns: minmax(160px, 1.3fr) minmax(90px, 0.7fr) minmax(140px, 1fr);
    gap: 16px;
    align-items: center;
    padding: 13px 14px;
    overflow-wrap: anywhere;
  }

  .contact-head {
    padding-block: 8px;
    font-size: 12px;
    line-height: 18px;
    color: var(--xz-soft);
    background: var(--xz-pale);
    border: 0;
    border-radius: 6px;
  }

  .contact-name {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }

  .contact-relation {
    color: var(--xz-text);
  }

  .contact-phone {
    font-weight: 500;
    color: var(--xz-ink);
  }

  @media (width <= 640px) {
    .contact-head {
      display: none;
    }

    .contact-row {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 6px 12px;
      padding: 12px 4px;
    }

    .contact-phone {
      grid-column: 1 / -1;
    }
  }

  .profile-content dd {
    overflow-wrap: anywhere;
  }
</style>
