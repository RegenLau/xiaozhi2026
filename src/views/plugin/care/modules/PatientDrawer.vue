<template>
  <ElDrawer
    v-model="ui.drawer"
    title="患者详情"
    size="min(540px,96vw)"
    class="xz-drawer"
    destroy-on-close
  >
    <div v-if="p" class="xz-body">
      <div class="xz-line"
        ><span class="xz-avatar v1">{{ p.name[0] }}</span
        ><b class="xz-big">{{ p.name }}</b
        ><span>{{ p.gender }} · {{ p.age }} 岁</span
        ><span class="xz-tag orange" v-if="p.focus">重点关注</span></div
      >
      <dl class="xz-facts">
        <template v-if="state.platform"
          ><dt>所属医院</dt><dd>{{ hospitalName(p.hospitalId) }}</dd></template
        ><dt>手机号</dt><dd>{{ maskPhone(p.phone) }}</dd
        ><dt>管理药师</dt><dd>{{ p.pharmacist }}</dd> <dt>过敏史</dt
        ><dd>{{ p.allergy || '未填写' }}</dd>
        <template v-if="can(805)"
          ><dt>提醒设备</dt
          ><dd>{{
            speaker ? speaker.code + ' · ' + (speaker.online ? '在线' : '离线') : '暂未分配设备'
          }}</dd>
          <template v-if="speaker">
            <dt>小程序绑定</dt><dd><MiniBinding :bound="speaker.mini" /></dd> <dt>分配日期</dt
            ><dd>{{ speaker.bound || '—' }}</dd>
          </template>
        </template>
      </dl>
      <template v-if="can(803)">
        <h3 class="xz-label">{{ state.date === state.today ? '今日' : state.date }}提醒</h3>
        <div v-for="t in tasksFor(p.id)" :key="t.id" class="xz-record xz-split">
          <div
            ><b>{{ t.time }} · {{ t.drug }}</b
            ><small>{{ t.dose }} · {{ t.guide }}</small></div
          >
          <span :class="['xz-dot', reminderTone(t)]">{{ reminderStatus(t) }}</span>
        </div>
        <ElEmpty v-if="!tasksFor(p.id).length" :image-size="70" description="当天暂无提醒" />
      </template>
    </div>
    <template #footer
      ><ElButton
        v-if="p && can(809) && route.path !== '/conversations'"
        @click="go('conversations', { patientId: p.id })"
        >对话记录</ElButton
      >
      <ElButton type="primary" v-if="p" @click="profile(p.id)">打开完整档案</ElButton></template
    >
  </ElDrawer>
</template>
<script setup lang="ts">
  import { useCare, reminderStatus, reminderTone, maskPhone } from '../model'
  import MiniBinding from './MiniBinding.vue'
  const { can, ui, person, profile, primary, state, hospitalName, tasksFor, go } = useCare()
  const route = useRoute()
  const p = computed(() => person(ui.patientId))
  const speaker = computed(() => primary(ui.patientId))
</script>
