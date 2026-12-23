<template>
  <div v-if="p && mode === 'health'" class="profile-cols">
    <section v-if="can(806)">
      <div class="xz-split"
        ><h2>慢病指标</h2
        ><div>
          <ElButton type="primary" link @click="go('health', { patientId: id })">全部记录</ElButton>
          <ElButton type="primary" v-if="!p.archived" @click="openService('health', id)"
            >新增指标</ElButton
          ></div
        ></div
      >
      <ElRadioGroup v-model="label" class="my-4"
        ><ElRadioButton v-for="name in labels" :key="name" :value="name">{{
          name
        }}</ElRadioButton></ElRadioGroup
      >
      <HealthTrend :patient-id="id" :label="label" />
      <div
        class="xz-record xz-split"
        v-for="r in readings.filter((h) => h.label === label).slice(0, 5)"
        :key="r.id"
      >
        <div
          ><b>{{ r.value }} {{ unit(r.label) }}</b
          ><small>{{ r.at.slice(0, 10) }} · {{ r.source }}</small></div
        >
        <ElButton link type="primary" @click="openService('health', id, r.id)"
          >{{ r.status }} ›</ElButton
        >
      </div>
    </section>
    <section v-if="can(807)">
      <div class="xz-split"
        ><h2>缺药上报</h2
        ><div>
          <ElButton type="primary" link @click="go('shortages', { patientId: id })"
            >全部上报</ElButton
          >
          <ElButton type="primary" plain v-if="!p.archived" @click="openService('shortages', id)"
            >登记缺药</ElButton
          ></div
        ></div
      >
      <div class="xz-record" v-for="r in reports" :key="r.id">
        <div class="xz-split"
          ><b>{{ r.drug }}</b>
          <ElButton type="primary" link @click="openService('shortages', id, r.id)"
            >{{ r.status }} ›</ElButton
          ></div
        >
        <p>剩余 {{ r.remaining }} · 预计可用 {{ r.days }} 天</p
        ><small>{{ r.at }} · {{ r.source }}</small>
        <p v-if="r.note">{{ r.handler }} · {{ r.note }}</p>
      </div>
      <ElEmpty v-if="!reports.length" description="暂无缺药上报" :image-size="75" />
    </section>
  </div>
  <div v-else-if="p" :class="{ 'profile-cols': mode === 'interactions' }">
    <div v-if="mode === 'interactions'">
      <template v-if="can(809)">
        <div class="xz-split"
          ><h2>近期对话</h2
          ><ElButton type="primary" link @click="go('conversations', { patientId: id })"
            >查看时间线 ›</ElButton
          ></div
        >
        <div class="xz-record" v-for="r in conversations" :key="r.id">
          <div class="xz-split"
            ><span>{{ r.text }}</span
            ><span class="xz-tag blue">{{ r.status }}</span></div
          >
          <small>{{ r.at }} · {{ r.source }} {{ r.deviceCode }}</small></div
        >
        <p class="xz-hint" v-if="!conversations.length">暂无对话记录</p>
      </template>
      <template v-if="can(808)">
        <div class="xz-split mt-5"
          ><h2>提醒消息</h2
          ><div
            ><ElButton type="primary" link @click="go('messages', { patientId: id })"
              >全部消息</ElButton
            >
            <ElButton v-if="!p.archived" type="primary" @click="openService('messages', id)"
              >创建消息</ElButton
            ></div
          ></div
        >
        <div class="xz-record xz-split" v-for="m in messages" :key="m.id"
          ><div
            ><b>{{ m.title }}</b
            ><small>{{ m.at }} · {{ m.receiver }} · {{ m.channel }}</small></div
          >
          <ElButton type="primary" link @click="openService('messages', id, m.id)"
            >{{ m.status }} ›</ElButton
          ></div
        >
        <p v-if="!messages.length" class="xz-hint">暂无提醒消息</p>
      </template>
    </div>
    <section>
      <div class="xz-split"
        ><h2>患者记忆体</h2
        ><div v-if="!p.archived">
          <ElButton link type="primary" :disabled="!nodes.length" :loading="busy" @click="sync"
            >刷新同步</ElButton
          >
          <ElButton type="primary" plain @click="edit()">新增记忆</ElButton></div
        ></div
      >
      <small class="mt-2">随患者档案保留，设备解绑或清除设备记忆时不受影响。</small>
      <div class="xz-record" v-for="(r, i) in nodes" :key="r.id">
        <div class="xz-split"
          ><b>{{ r.text }}</b
          ><div v-if="!p.archived" class="shrink-0">
            <ElButton type="primary" link @click="edit(i)">编辑</ElButton
            ><ElButton type="danger" link @click="remove(i)">删除</ElButton></div
          ></div
        >
        <small>{{ r.source }} · 创建于 {{ r.created }} · 更新于 {{ r.updated }}</small
        ><small>{{ r.synced ? '已同步 · ' + r.synced : '待同步' }}</small> </div
      ><ElEmpty v-if="!nodes.length" description="暂无患者记忆" :image-size="68" />
    </section>
  </div>
</template>
<script setup lang="ts">
  import { ElMessageBox } from 'element-plus'
  import { useCare, confirmAction } from '../model'
  import { unit, labels } from '../services'
  import HealthTrend from '../health/HealthTrend.vue'
  const props = defineProps<{ id: number; mode: 'health' | 'interactions' | 'memory' }>()
  const { state, person, go, openService, save, busy, can } = useCare()
  const p = computed(() => person(props.id))
  const readings = computed(() => state.value.health.filter((r) => r.patientId === props.id))
  const label = ref(readings.value[0]?.label || labels[0])
  const reports = computed(() => state.value.shortages.filter((r) => r.patientId === props.id))
  const messages = computed(() =>
    state.value.messages.filter((r) => r.patientId === props.id).slice(0, 4)
  )
  const conversations = computed(() =>
    state.value.conversations.filter((r) => r.patientId === props.id).slice(0, 3)
  )
  const nodes = computed(() => state.value.memoryNodes.filter((r) => r.patientId === props.id))
  async function edit(i = -1) {
    const res = await ElMessageBox.prompt(
      '仅更新当前患者记忆。',
      i < 0 ? '新增患者记忆' : '编辑患者记忆',
      {
        inputValue: nodes.value[i]?.text || '',
        inputType: 'textarea',
        inputPattern: /\S/,
        inputErrorMessage: '请填写记忆内容',
        confirmButtonText: '保存',
        cancelButtonText: '取消'
      }
    ).catch(() => null)
    if (!res) return
    const list = nodes.value.map((n) => n.text)
    list[i < 0 ? list.length : i] = res.value.trim()
    await save(
      'patients/manage',
      { action: 'memory', id: props.id, memories: list },
      '已保存患者记忆'
    )
  }
  async function remove(i: number) {
    if (await confirmAction('该记录将从当前档案移除。', '删除患者记忆', '删除'))
      await save(
        'patients/manage',
        {
          action: 'memory',
          id: props.id,
          memories: nodes.value.filter((_, j) => j !== i).map((r) => r.text)
        },
        '记忆已删除'
      )
  }
  async function sync() {
    await save('patients/manage', { action: 'syncMemory', id: props.id }, '患者记忆已同步')
  }
</script>
