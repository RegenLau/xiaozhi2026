<template>
  <ElDrawer v-model="ui.drawer" title="患者详情" size="590px" class="xz-drawer" destroy-on-close>
    <div class="xz-body" v-if="p">
      <div class="xz-split">
        <div class="xz-line"
          ><span class="xz-avatar v2">{{ p.name[0] }}</span
          ><div
            ><b class="xz-big">{{ p.name }}</b
            ><p class="xz-hint">{{ p.gender }} · {{ p.age }} 岁&emsp;{{ p.code }}</p></div
          ></div
        >
        <div v-if="!p.archived"
          ><ElButton @click="focus(p)">{{ p.focus ? '取消重点关注' : '重点关注' }}</ElButton
          ><ElButton type="primary" plain @click="editPatient(p.id)">编辑档案</ElButton></div
        >
      </div>
      <div v-if="can(805)" class="xz-callout mt-5 xz-split">
        <div
          >提醒设备&emsp;<b>{{ deviceName(primary(p.id)) }}</b
          ><small>{{ primary(p.id)?.code || '暂未绑定' }}</small></div
        >
        <ElButton v-if="!p.archived" link type="primary" @click="binding(p.id)">管理绑定</ElButton>
      </div>
      <div class="xz-line mb-2"
        ><ElButton
          v-if="can(806) || can(807)"
          type="primary"
          link
          @click="profile(p.id, '健康数据')"
          >健康数据</ElButton
        ><ElButton
          v-if="can(809)"
          type="primary"
          link
          @click="go('conversations', { patientId: p.id })"
          >对话记录</ElButton
        ><ElButton
          v-if="!p.archived && can(808)"
          type="primary"
          link
          @click="openService('messages', p.id)"
          >创建消息</ElButton
        ></div
      ><ElTabs v-model="ui.drawerTab">
        <ElTabPane label="基本档案" name="档案">
          <dl class="xz-facts">
            <dt>手机号</dt><dd>{{ p.phone }}</dd
            ><dt>管理药师</dt><dd>{{ p.pharmacist }}</dd> <dt>处方编号</dt
            ><dd>{{ p.rx || '未关联' }}</dd> <dt>联系人</dt
            ><dd>{{ p.family.find((f) => f.primary)?.name || p.contact || '未填写' }}</dd
            ><dt>建档日期</dt><dd>{{ p.created }}</dd> <dt>病史</dt
            ><dd>{{ p.history || '未填写' }}</dd
            ><dt>过敏史</dt><dd>{{ p.allergy || '未填写' }}</dd>
          </dl>
          <template v-if="can(803)">
            <div class="xz-split mt-6"
              ><b>用药计划</b
              ><ElButton v-if="!p.archived" type="primary" link @click="patientPlan(p.id).open()">{{
                patientPlan(p.id).label
              }}</ElButton></div
            >
            <div v-for="v in schedules(p.id)" :key="v.id" class="xz-record">
              <b>{{ v.title }}</b
              >&emsp;{{ v.start }} 至 {{ v.end }}
              <p v-for="m in v.meds" :key="m.name + m.times.join()"
                >{{ m.name }} · {{ m.dose }}&emsp;{{ m.times.join('、') }}</p
              >
            </div>
            <ElEmpty
              v-if="!schedules(p.id).length"
              :description="
                state.drafts.some((d) => d.patientId === ui.patientId)
                  ? '有草稿，尚未启用'
                  : '暂无用药计划'
              "
              :image-size="70"
            />
          </template>
        </ElTabPane>
        <ElTabPane v-if="can(804)" label="服药记录" name="任务">
          <div class="xz-split"
            ><b>{{ state.date }}</b
            ><ElButton
              link
              type="primary"
              v-if="$route.path !== '/tasks'"
              @click="go('tasks', { patientId: p.id, date: state.date })"
              >查看服药任务</ElButton
            ></div
          >
          <div v-for="t in tasksFor(p.id)" :key="t.id" class="xz-record xz-split">
            <div
              ><b>{{ t.time }}&emsp;{{ t.drug }}</b
              ><p>{{ t.dose }} · {{ deviceName(device(t.deviceId)) }} · {{ t.status }}</p
              ><p v-if="t.note">{{ t.note }}</p></div
            >
            <ElButton link type="primary" @click="showTask(t)">详情</ElButton>
          </div>
          <ElEmpty v-if="!tasksFor(p.id).length" description="当天没有服药任务" />
        </ElTabPane>
        <ElTabPane v-if="can(805)" label="绑定设备" name="设备">
          <div v-for="d in linked(p.id)" :key="d.id" class="xz-record xz-split">
            <div
              ><b>{{ d.alias }}</b
              ><p>{{ d.code }} · {{ d.online ? '在线' : '离线' }} · {{ d.bound }} 绑定</p></div
            >
            <ElButton link type="primary" @click="showDevice(d.id)">设备详情</ElButton>
          </div>
          <ElEmpty v-if="!linked(p.id).length" description="暂未绑定设备" />
        </ElTabPane>
      </ElTabs>
    </div>
    <template #footer
      ><ElButton type="primary" @click="profile(ui.patientId)">打开完整档案</ElButton></template
    >
  </ElDrawer>
</template>
<script setup lang="ts">
  import { useCare, deviceName } from '../model'
  const {
    openService,
    can,
    ui,
    person,
    profile,
    primary,
    state,
    editPatient,
    focus,
    binding,
    linked,
    tasksFor,
    showTask,
    device,
    go,
    showDevice,
    patientPlan,
    schedules
  } = useCare()
  const p = computed(() => person(ui.patientId))
</script>
