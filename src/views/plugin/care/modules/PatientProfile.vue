<template>
  <div v-if="p" class="xz-body">
    <section class="xz-box profile-top">
      <div class="xz-split">
        <div class="xz-line"
          ><span class="xz-avatar v2">{{ p.name[0] }}</span
          ><div
            ><div class="xz-line"
              ><b class="profile-name">{{ p.name }}</b
              ><span class="xz-tag blue">{{ p.code }}</span
              ><span v-if="p.archived" class="xz-tag gray">已归档</span
              ><span v-else-if="p.risk" class="xz-tag orange">存在异常</span></div
            >
            <small
              >{{ p.gender }} · {{ p.age }} 岁 {{ maskPhone(p.phone) }} 管理药师
              {{ p.pharmacist }}</small
            ></div
          ></div
        >
        <div v-if="!p.archived" class="xz-line">
          <ElButton @click="focus(p)">{{ p.focus ? '取消重点关注' : '重点关注' }}</ElButton>
          <ElButton plain type="primary" @click="editPatient(p.id, 0, editable)">编辑档案</ElButton>
          <ElButton v-if="can(803)" type="primary" @click="patientPlan(p.id).open()">{{
            patientPlan(p.id).label
          }}</ElButton>
          <ElButton link @click="manage('archive')">归档</ElButton>
        </div>
        <div v-else class="xz-line"
          ><ElButton type="primary" @click="manage('restore')">恢复管理</ElButton
          ><ElButton type="danger" plain @click="manage('remove')">删除档案</ElButton></div
        >
      </div>
      <div class="profile-metrics">
        <div
          ><small>主提醒设备</small><b>{{ deviceName(primary(p.id)) }} {{ primary(p.id)?.code }}</b
          ><span
            v-if="primary(p.id)"
            :class="['xz-dot', primary(p.id)?.online ? 'green' : 'red']"
            >{{ primary(p.id)?.online ? '在线' : '离线' }}</span
          ></div
        >
        <div
          ><small>辅助设备</small><b>{{ aux ? deviceName(aux) + ' ' + aux.code : '—' }}</b></div
        >
        <div
          ><small>今日已服 / 计划</small
          ><b
            >{{ tasksFor(p.id).filter((t) => t.status === '已服用').length }} /
            {{ tasksFor(p.id).length }}</b
          ></div
        >
        <div
          ><small>近 7 天到期服药率</small><b>{{ currentRatio(p) }}</b></div
        >
        <div
          ><small>知情同意</small><b>{{ p.consentStatus }}</b></div
        >
      </div>
    </section>
    <div v-if="conflicts" class="xz-callout xz-split mt-3"
      ><span>有 {{ conflicts }} 份来自其他系统的档案及计划需核对</span
      ><ElButton type="primary" link @click="tab = '来源核对'">核对档案与计划 ›</ElButton></div
    >
    <div class="xz-box profile-content mt-4">
      <ElTabs v-model="tab">
        <ElTabPane label="基本档案" name="基本档案">
          <div class="profile-cols">
            <div
              ><h2>基本信息</h2>
              <dl class="xz-facts">
                <dt>手机号</dt><dd>{{ p.phone }}</dd
                ><dt>出生日期</dt><dd>{{ p.birthday || '未填写' }}</dd> <dt>证件号</dt
                ><dd>{{ p.document?.replace(/^(.{3}).+(.{3})$/, '$1****$2') || '未填写' }}</dd
                ><dt>处方编号</dt><dd>{{ p.rx || '未关联' }}</dd> <dt>管理药师</dt
                ><dd>{{ p.pharmacist }}</dd
                ><dt>首次接诊</dt><dd>{{ p.firstPharmacist }}</dd> <dt>建档来源</dt
                ><dd>{{ displayLabel(p.source) }}</dd
                ><dt>更新时间</dt><dd>{{ p.updated || p.created }}</dd
                ><dt>最近互动</dt
                ><dd>{{ state.conversations.find((r) => r.patientId === id)?.at || '暂无' }}</dd
                ><dt>建档日期</dt><dd>{{ p.created }}</dd> <dt>签署状态</dt
                ><dd
                  ><ElButton type="primary" link @click="ui.agreementId = id"
                    >{{ p.consentStatus }} · 查看记录</ElButton
                  ></dd
                ><dt>确认日期</dt><dd>{{ p.signed || '—' }}</dd> <dt>诊断</dt
                ><dd>{{ p.diagnosis || '未填写' }}</dd
                ><dt>过敏史</dt><dd>{{ p.allergy || '未填写' }}</dd>
              </dl>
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
            <div
              ><DayTrend v-if="can(804)" :days="p.week" :patient-id="p.id" /><div
                class="xz-split mt-5"
                ><b>近期互动</b
                ><ElButton link type="primary" @click="tab = '互动记录'">查看全部</ElButton></div
              ><p class="xz-hint">{{
                state.conversations.find((r) => r.patientId === id)?.text || '暂无消息'
              }}</p></div
            >
          </div>
        </ElTabPane>
        <ElTabPane :label="'家属与联系人 · ' + p.family.length" name="家属与联系人">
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
              ><span>{{
                f.bound
                  ? f.authorized
                    ? '已绑定 · 已授权'
                    : '已绑定 · 未授权'
                  : f.invited
                    ? '已邀请'
                    : '未绑定'
              }}</span>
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
                >
                <ElButton
                  v-if="f.bound && can(816)"
                  link
                  type="primary"
                  @click="family(f, f.authorized ? '撤回' : '授权')"
                  >{{ f.authorized ? '撤回授权' : '确认授权' }}</ElButton
                ></template
              ></div
            ></div
          ><ElEmpty v-if="!p.family.length" description="暂无联系人" :image-size="64" />
        </ElTabPane>
        <ElTabPane label="病史与过敏" name="病史与过敏">
          <div v-for="(f, k) in fields" :key="k" class="xz-record"
            ><b>{{ f }}</b
            ><p>{{ p[k] || '未填写' }}</p></div
          >
        </ElTabPane>
        <ElTabPane label="处方记录" name="处方记录" lazy
          ><PatientRecords :p="p" mode="rx"
        /></ElTabPane>
        <ElTabPane v-if="can(803)" label="用药计划" name="用药计划"
          ><PlanShelf v-if="!p.archived" :id="id" /><p v-else>档案已归档</p></ElTabPane
        >
        <ElTabPane v-if="can(804)" label="服药记录" name="服药记录">
          <div class="xz-split"
            ><b>今日 · {{ state.today }}</b
            ><ElButton type="primary" link @click="go('tasks', { patientId: id, view: 'day' })"
              >历史与后续任务</ElButton
            ></div
          >
          <DaySchedule :rows="tasksFor(id)" />
        </ElTabPane>
        <ElTabPane v-if="can(805)" label="绑定设备" name="绑定设备">
          <div class="xz-split"
            ><b>每种设备可绑定一台，仅主设备接收提醒</b
            ><ElButton v-if="!p.archived" type="primary" @click="binding(id)"
              >管理绑定</ElButton
            ></div
          >
          <div class="xz-record xz-split" v-for="d in linked(id)" :key="d.id"
            ><div
              ><b>{{ d.alias }} · {{ d.code }}</b>
              {{ p.primary === d.id ? '主提醒设备' : '辅助设备'
              }}<p
                >{{ d.online ? '在线' : '离线' }} · {{ d.bound }} 绑定
                {{ d.kind === '音箱' ? (d.mini ? ' · 小程序已绑定' : ' · 小程序未绑定') : '' }}</p
              ></div
            ><ElButton link type="primary" @click="showDevice(d.id)">设备详情</ElButton></div
          >
          <h3 class="xz-label">绑定历史</h3
          ><p class="xz-hint" v-for="(h, i) in logs" :key="i"
            >{{ h.at }} {{ h.code }} {{ h.text }}</p
          >
          <ElEmpty v-if="!logs.length" description="暂无绑定记录" :image-size="64" />
        </ElTabPane>
        <ElTabPane label="健康数据" name="健康数据" lazy
          ><PatientServices :id="id" mode="health"
        /></ElTabPane>
        <ElTabPane label="互动记录" name="互动记录" lazy
          ><PatientServices :id="id" mode="interactions"
        /></ElTabPane>
        <ElTabPane label="患者记忆体" name="患者记忆体" lazy
          ><PatientServices :id="id" mode="memory"
        /></ElTabPane>
        <ElTabPane label="服务记录" name="服务记录" lazy
          ><PatientRecords :p="p" mode="history"
        /></ElTabPane>
        <ElTabPane
          v-if="state.incoming.some((v) => v.patientId === id)"
          label="来源核对"
          name="来源核对"
          lazy
          ><PatientRecords :p="p" mode="merge"
        /></ElTabPane>
      </ElTabs> </div
  ></div>
  <ElEmpty v-else description="未找到该患者档案" />
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { ElMessageBox } from 'element-plus'
  import PatientRecords from './PatientRecords.vue'
  import type { Family } from '../api'
  import PatientServices from './PatientServices.vue'
  import { useCare, deviceName, maskPhone, mealLabels, confirmAction, currentRatio } from '../model'
  import PlanShelf from './PlanShelf.vue'
  import DaySchedule from './DaySchedule.vue'
  import DayTrend from './DayTrend.vue'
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
    tasksFor,
    linked,
    go,
    save
  } = useCare()
  const route = useRoute()
  const tab = ref('基本档案')
  watch(
    () => route.query.section,
    (val) => {
      tab.value = val === '健康与互动' ? '健康数据' : String(val || '基本档案')
    },
    { immediate: true }
  )
  const editable = computed(() =>
    ['家属与联系人', '病史与过敏'].includes(tab.value) ? tab.value : '基本档案'
  )
  const p = computed(() => person(props.id))
  const conflicts = computed(
    () =>
      state.value.incoming.filter((r) => r.patientId === props.id && r.status === '待核对').length
  )
  async function family(f: Family, mode: string) {
    let note = ''
    if (['撤回', '解绑'].includes(mode)) {
      const r = await ElMessageBox.prompt(
        '将停止向该家属发送通知，请填写原因。',
        mode + ' · ' + f.name,
        { inputPattern: /\S/, inputErrorMessage: '请填写原因' }
      ).catch(() => null)
      if (!r) return
      note = r.value
    }
    if (
      mode === '授权' &&
      !(await confirmAction(
        f.name + ' · 家属端协议 V' + p.value?.familyPolicy + '，仅更新该家属的确认记录。',
        '家属授权',
        '确认'
      ))
    )
      return
    await save(
      'patients/manage',
      { id: props.id, action: 'family', phone: f.phone, mode, note },
      '已更新家属状态'
    )
  }
  const aux = computed(() => linked(props.id).find((d) => d.id !== p.value?.primary))
  const logs = computed(() =>
    [
      ...(p.value?.pastBindings || []),
      ...state.value.devices.flatMap((d) =>
        d.log.filter((h) => h.patientId === props.id).map((h) => ({ ...h, code: d.code }))
      )
    ].sort((a, b) => b.at.localeCompare(a.at))
  )
  const fields = {
    diagnosis: '诊断信息',
    history: '慢病史',
    past: '既往病史',
    allergy: '过敏史及反应'
  }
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
      go('patients')
  }
</script>
