<template>
  <div class="xz-body">
    <div class="xz-split"
      ><b>当前及后续安排</b
      ><div class="xz-line">
        <ElButton link type="primary" @click="ui.routineId = id">调整作息</ElButton>
        <ElButton type="primary" plain @click="planFor(id)">{{
          schedules(id).length ? '安排后续计划' : '创建计划'
        }}</ElButton></div
      ></div
    >
    <div v-if="!embedded" class="xz-split xz-record"
      ><span>主提醒设备 · {{ primary(id)?.code || '暂未绑定' }}</span
      ><ElButton type="primary" link @click="binding(id)">管理绑定</ElButton></div
    >
    <div v-for="v in schedules(id)" :key="v.id" class="xz-medicine">
      <div class="xz-split"
        ><b>{{ v.title }} · 第 {{ v.version }} 版</b
        ><span :class="['xz-badge', v.sync === '已同步' ? 'green' : 'orange']"
          >{{ v.start > state.today ? '未开始' : '生效中' }} · {{ v.sync }}</span
        ></div
      >
      <p class="xz-hint"
        >{{ v.start }} 至 {{ v.end }} {{ v.meds.length }} 种药 · 计划任务
        {{ plannedCount(v) }} 条</p
      >
      <div class="xz-line"
        ><small>处方 {{ v.rx || '未关联' }}</small>
        <ElButton v-if="v.evidence" type="primary" link @click="inspect = v">识别核对</ElButton>
        <ElButton v-if="versions.length" type="primary" link @click="showComparison(v)"
          >版本对比</ElButton
        >
      </div>
      <p class="xz-hint"
        >最近调整 {{ v.updated }} {{ v.lastSync ? ' · 最近同步 ' + v.lastSync : '' }}</p
      >
      <div v-for="(m, i) in v.meds" :key="i" class="xz-record xz-split">
        <div
          ><b>{{ m.name }} · {{ m.spec }}</b
          ><small
            >{{ displayLabel(m.maker) }} {{ m.pack }} 剩余 {{ m.remaining ?? '—' }}
            {{ m.stockUnit || m.unit }}</small
          >
          <p
            >每次 {{ m.dose }} · {{ m.slots?.map((s) => s.time + ' ' + s.guide).join('  ·  ') }}</p
          ></div
        >
        <div class="xz-line"
          ><ElButton
            v-if="can(807)"
            type="primary"
            link
            @click="
              openService('shortages', id, report(v, m)?.id || 0, m.name, '', drugKey(m), v.id)
            "
            >{{ report(v, m) ? '缺药 · ' + report(v, m)?.status : '登记缺药' }}</ElButton
          ><ElButton link type="primary" @click="editOne(v, i)">编辑药品</ElButton
          ><ElButton link type="danger" @click="chooseDrug(v, i)">停用此药</ElButton></div
        ></div
      >
      <div class="xz-line mt-3">
        <ElButton type="primary" @click="planFor(id, v)">调整方案</ElButton>
        <ElButton @click="editOne(v, -1)">新增药品</ElButton>
        <ElButton v-if="v.sync === '授权受限' && can(802)" @click="ui.agreementId = id"
          >核对授权</ElButton
        >
        <ElButton v-else-if="v.sync !== '已同步'" @click="sync(v)">{{
          v.sync === '下发中'
            ? '确认下发完成'
            : v.sync === '等待回执'
              ? '回执成功'
              : primary(id)?.online
                ? '重新同步'
                : '管理绑定'
        }}</ElButton>
        <ElButton v-if="v.sync === '等待回执'" @click="sync(v, true)">回执失败</ElButton>
        <ElButton type="danger" link @click="stop(v)">停用计划</ElButton>
      </div>
    </div>
    <ElEmpty v-if="!schedules(id).length" :image-size="56" description="暂无生效或待生效计划" />
    <div
      v-for="draft in state.drafts.filter((d) => d.patientId === id)"
      :key="draft.id"
      class="xz-record xz-split"
    >
      <div
        ><b>草稿 · {{ draft.title }}</b
        ><small>{{ draft.updated }} · {{ draft.meds.length }} 种药，未下发</small></div
      >
      <div class="xz-line"
        ><ElButton link type="primary" @click="planFor(id, undefined, draft.id)">继续编辑</ElButton
        ><ElButton link type="danger" @click="discard(draft)">删除草稿</ElButton></div
      >
    </div>
    <ElDialog
      title="停用药品"
      :model-value="!!retire"
      width="540px"
      append-to-body
      @close="retire = undefined"
    >
      <template v-if="retire"
        ><b>{{ retire.v.meds[retire.i].name }} {{ retire.v.meds[retire.i].spec }}</b>
        <p class="xz-label">停用生效日</p
        ><ElDatePicker v-model="endDate" value-format="YYYY-MM-DD" :clearable="false" />
        <p class="xz-warn"
          >从 {{ endDate }} 起取消该药未执行提醒。已发生记录保留。{{
            retire.v.meds.length === 1
              ? '这是最后一种药，届时该计划同步结束。'
              : '其他药品继续执行。'
          }}</p
        >
        <p v-for="m in retire.v.meds.filter((_, i) => i !== retire?.i)" :key="m.name"
          >保留 {{ m.name }} · {{ m.times.join('、') }}</p
        ></template
      >
      <template #footer
        ><ElButton @click="retire = undefined">取消</ElButton
        ><ElButton :loading="busy" type="danger" @click="stopDrug">确认停用</ElButton></template
      >
    </ElDialog>
    <ElDialog
      title="处方识别核对"
      :model-value="!!inspect"
      width="610px"
      append-to-body
      @close="inspect = undefined"
    >
      <img
        v-if="inspect?.evidence?.image"
        style="max-height: 300px; max-width: 100%"
        :src="inspect.evidence.image"
        alt="处方原图"
      />
      <h3>原识别 · {{ inspect?.evidence?.source }}</h3
      ><p v-for="m in inspect?.evidence?.original" :key="m.name">{{ describe(m) }}</p>
      <h3 class="xz-label">核对后 · {{ inspect?.updated }}</h3
      ><p v-for="m in inspect?.meds" :key="m.name">{{ describe(m) }}</p>
    </ElDialog>
    <ElDialog
      title="计划版本对比"
      :model-value="!!compare"
      width="720px"
      append-to-body
      @close="compare = undefined"
    >
      <ElSelect v-model="other"
        ><ElOption
          v-for="v in versions"
          :key="v.id"
          :value="v.id"
          :label="'第 ' + v.version + ' 版 · ' + v.title"
      /></ElSelect>
      <div class="xz-formgrid mt-4"
        ><div
          class="xz-callout"
          v-for="p in [versions.find((v) => v.id === other), compare]"
          :key="p?.id"
          ><template v-if="p">
            <b>第 {{ p.version }} 版 · {{ p.title }}</b
            ><p>{{ p.start }} 至 {{ p.originalEnd || p.end }}</p>
            <p
              v-for="m in p.meds"
              :key="drugKey(m)"
              class="xz-record"
              :class="{ 'xz-warn': !otherMeds(p).some((x) => describe(x) === describe(m)) }"
              >{{ describe(m) }}</p
            >
          </template></div
        ></div
      >
    </ElDialog>
    <h3 class="xz-label">版本记录</h3>
    <details v-for="v in versions" :key="v.id" class="xz-record">
      <summary>第 {{ v.version }} 版 · {{ v.title }} {{ v.reason }} {{ v.closed }}</summary>
      <p
        >原周期 {{ v.start }} 至 {{ v.originalEnd || v.end }} ·
        {{
          v.effectiveEnd && v.effectiveEnd >= v.start ? '有效至 ' + v.effectiveEnd : '生效前撤销'
        }}</p
      >
      <p v-for="m in v.meds" :key="m.name + m.times.join()"
        >{{ m.name }} · {{ m.dose }} · {{ m.times.join('、') }}</p
      >
    </details>
    <p v-if="!versions.length" class="xz-hint">暂无历史版本</p>
  </div>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import { drugKey, useCare, plannedCount, confirmAction } from '../model'
  import type { Plan, Medicine } from '../api'
  const props = defineProps<{ id: number; embedded?: boolean }>()
  const { busy, openService, can, state, schedules, ui, primary, binding, planFor, save } =
    useCare()
  const compare = ref<Plan>(),
    other = ref(0),
    inspect = ref<Plan>(),
    retire = ref<{ v: Plan; i: number }>(),
    endDate = ref('')
  const describe = (m: Medicine) =>
    [m.name, m.spec, m.dose, m.guide, m.times.join('、')].filter(Boolean).join(' · ')
  const otherMeds = (p: Plan) =>
    (p.id === compare.value?.id ? versions.value.find((v) => v.id === other.value) : compare.value)
      ?.meds || []
  const report = (v: Plan, m: Medicine) =>
    state.value.shortages.find(
      (r) =>
        r.patientId === props.id &&
        r.planId === v.id &&
        r.key === drugKey(m) &&
        r.status !== '已处理'
    )
  function showComparison(v: Plan) {
    compare.value = v
    other.value = versions.value[0].id
  }
  function chooseDrug(v: Plan, i: number) {
    retire.value = { v, i }
    endDate.value = v.start > state.value.today ? v.start : state.value.today
  }
  async function stopDrug() {
    if (!retire.value) return
    const { v, i } = retire.value
    const meds = v.meds.filter((_, index) => index !== i)
    const r = meds.length
      ? await save(
          'plans/update',
          { ...v, meds, start: endDate.value, reason: '停用 ' + v.meds[i].name, dispatch: true },
          '药品已停用'
        )
      : await save(
          'plans/manage',
          { action: 'stop', patientId: v.patientId, id: v.id, start: endDate.value },
          '已设置计划结束日期'
        )
    if (r) retire.value = undefined
  }
  const versions = computed(() => state.value.versions.filter((v) => v.patientId === props.id))
  function editOne(v: Plan, i: number) {
    planFor(props.id, v)
    ui.single = i
  }
  async function stop(v: Plan) {
    if (
      await confirmAction(
        '停止此版本尚未执行的任务，保留历史记录及其他版本。',
        '停用「' + v.title + '」',
        '确认停用'
      )
    )
      await save('plans/manage', { action: 'stop', id: v.id, patientId: props.id }, '已停用计划')
  }
  async function discard(v: Plan) {
    if (await confirmAction('此草稿未下发，删除不会影响生效计划。', '删除草稿', '确认删除'))
      await save('plans/manage', { action: 'discard', id: v.id, patientId: props.id }, '已删除草稿')
  }
  function sync(v: Plan, fail = false) {
    if (!primary(props.id)?.online) return binding(props.id)
    return save(
      'plans/manage',
      { patientId: props.id, id: v.id, action: 'sync', step: true, fail },
      '同步状态已更新'
    )
  }
</script>
