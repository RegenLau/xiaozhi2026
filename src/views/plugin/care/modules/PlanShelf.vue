<template>
  <div class="xz-body plan-shelf">
    <div v-if="!plans.length && !drafts.length" class="empty-plan">
      <b>暂无用药计划</b>
      <PrescriptionLink v-if="can(802) && currentRx" :id="id" :number="currentRx">
        查看已登记处方 · {{ currentRx }}
      </PrescriptionLink>
      <div class="xz-line">
        <ElButton type="primary" @click="planFor(id)">创建计划</ElButton>
        <ElButton v-if="can(802)" plain type="primary" @click="startIntake(0, id)"
          >识别处方</ElButton
        >
      </div>
    </div>
    <section
      v-for="(v, i) in plans"
      :key="v.id"
      class="schedule"
      :class="{ compact: folded(v, i) }"
    >
      <div class="xz-split">
        <div class="xz-line">
          <h3>{{ v.start > state.today ? '后续用药计划' : '当前用药计划' }}</h3>
          <span :class="['xz-badge', v.start > state.today ? 'blue' : 'green']">{{
            v.start > state.today ? '未开始' : '生效中'
          }}</span>
          <span
            :class="[
              'xz-dot',
              v.sync === '已同步' ? 'green' : v.sync === '同步失败' ? 'red' : 'orange'
            ]"
          >
            {{ syncLabel(v) }}
          </span>
          <ElButton
            v-if="v.sync === '同步失败'"
            link
            type="primary"
            :disabled="busy"
            @click="sync(v)"
            >重新同步</ElButton
          >
          <ElButton
            v-else-if="
              profile && i === 0 && can(805) && (v.sync === '无设备' || v.sync === '待同步')
            "
            link
            type="primary"
            @click="binding(id)"
            >{{ v.sync === '无设备' ? '绑定设备' : '管理绑定' }}</ElButton
          >
        </div>
        <div class="xz-line actions">
          <ElButton v-if="!profile || i > 0" :link="i > 0" type="primary" @click="planFor(id, v)">{{
            i === 0 ? '调整计划' : v.start > state.today ? '调整后续计划' : '调整当前计划'
          }}</ElButton>
          <ElButton v-if="i === 0" plain type="primary" @click="planFor(id)">安排后续计划</ElButton>
          <ElDropdown trigger="click" placement="bottom-end">
            <ElButton
              link
              type="primary"
              :aria-label="v.start > state.today ? '后续计划更多操作' : '当前计划更多操作'"
              >更多<ElIcon><ArrowDown /></ElIcon
            ></ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem @click="details = v">计划详情</ElDropdownItem>
                <ElDropdownItem
                  v-if="versions.some((p) => p.id !== v.id)"
                  @click="showComparison(v)"
                  >版本对比</ElDropdownItem
                >
                <ElDropdownItem v-if="can(802)" @click="ui.routineId = id">调整作息</ElDropdownItem>
                <ElDropdownItem divided @click="stop(v)"
                  ><span class="text-danger">停用计划</span></ElDropdownItem
                >
              </ElDropdownMenu>
            </template>
          </ElDropdown>
          <ElButton
            v-if="canFold(v, i)"
            link
            type="primary"
            :aria-expanded="!folded(v, i)"
            @click="toggle(v.id)"
          >
            {{ folded(v, i) ? '展开' : '收起'
            }}<ElIcon><ArrowDown v-if="folded(v, i)" /><ArrowUp v-else /></ElIcon>
          </ElButton>
        </div>
      </div>
      <div class="xz-line meta">
        <span v-if="v.title !== '日常用药计划'">{{ v.title }}</span>
        <span>{{ v.start }} 至 {{ v.end }}</span>
        <span>共 {{ v.meds.length }} 种药</span>
        <PrescriptionLink v-if="can(802) && (v.rx || v.evidence)" :id="id" :number="v.rx" :plan="v">
          {{ v.rx ? '查看关联处方' : '查看识别记录' }}
        </PrescriptionLink>
      </div>
      <PlanMedicines v-if="!folded(v, i)" :plan="v" @stop="chooseDrug(v, $event)" />
    </section>
    <section v-if="drafts.length" class="drafts" :class="{ first: focus === 'draft' }">
      <div v-for="draft in drafts" :key="draft.id" class="xz-split draft">
        <div>
          <span class="xz-tag orange">草稿</span> <b>{{ draft.title }}</b>
          <small>{{ draft.updated }} · {{ draft.meds.length }} 种药 · 未下发</small>
        </div>
        <div class="xz-line">
          <ElButton
            :link="!!plans.length || draft.id !== drafts[0].id"
            type="primary"
            @click="planFor(id, undefined, draft.id)"
            >继续编辑</ElButton
          >
          <ElButton link type="danger" @click="discard(draft)">删除草稿</ElButton>
        </div>
      </div>
    </section>
    <section v-if="versions.length" class="history">
      <button
        class="xz-line"
        type="button"
        :aria-expanded="historyOpen"
        @click="historyOpen = !historyOpen"
      >
        <ElIcon><ArrowDown v-if="historyOpen" /><ArrowRight v-else /></ElIcon>
        历史计划 <span class="xz-muted">{{ versions.length }}</span>
      </button>
      <template v-if="historyOpen">
        <details v-for="v in versions" :key="v.id" class="xz-record">
          <summary
            >第 {{ v.version }} 版 · {{ v.title }}&emsp;{{ v.reason || '已到期' }}&emsp;{{
              v.closed
            }}</summary
          >
          <p
            >原周期 {{ v.start }} 至 {{ v.originalEnd || v.end }} ·
            {{
              v.effectiveEnd && v.effectiveEnd < v.start
                ? '生效前撤销'
                : '有效至 ' + (v.effectiveEnd || v.end)
            }}</p
          >
          <p v-for="(m, index) in v.meds" :key="index">{{ describe(m) }}</p>
          <PrescriptionLink
            v-if="can(802) && (v.rx || v.evidence)"
            :id="id"
            :number="v.rx"
            :plan="v"
            >查看处方</PrescriptionLink
          >
        </details>
      </template>
    </section>
    <ElDialog
      :model-value="!!details"
      title="计划详情"
      width="480px"
      append-to-body
      @close="details = undefined"
    >
      <div v-if="details" class="xz-body">
        <b>{{ details.title }} · 第 {{ details.version }} 版</b>
        <p>{{ details.start }} 至 {{ details.end }}</p>
        <p class="mt-3">关联处方&emsp;{{ details.rx || '未关联' }}</p>
        <p>最近调整&emsp;{{ details.updated }}</p>
        <p>最近同步&emsp;{{ details.lastSync || '暂无时间记录' }}</p>
      </div>
    </ElDialog>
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
        ><ElDatePicker
          v-model="endDate"
          :disabled-date="outsidePlan"
          value-format="YYYY-MM-DD"
          :clearable="false"
        />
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
      title="计划版本对比"
      :model-value="!!compare"
      width="720px"
      append-to-body
      @close="compare = undefined"
    >
      <ElSelect v-model="other"
        ><ElOption
          v-for="v in alternatives"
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
  </div>
</template>
<script setup lang="ts">
  import { ArrowDown, ArrowRight, ArrowUp } from '@element-plus/icons-vue'
  import { drugKey, useCare, confirmAction } from '../model'
  import type { Plan, Medicine } from '../api'
  import PlanMedicines from './PlanMedicines.vue'
  import PrescriptionLink from './PrescriptionLink.vue'
  const props = defineProps<{
    id: number
    profile?: boolean
    focus?: 'plan' | 'draft' | 'future'
  }>()
  const { busy, can, state, schedules, ui, binding, planFor, save, startIntake, person } = useCare()
  const currentRx = computed(() => person(props.id)?.rx)
  const plans = computed(() => {
    const list = schedules(props.id)
    const next = props.focus === 'future' && list.find((p) => p.start > state.value.today)
    return next ? [next, ...list.filter((p) => p.id !== next.id)] : list
  })
  const drafts = computed(() => state.value.drafts.filter((d) => d.patientId === props.id))
  const expanded = ref(new Set<number>())
  const canFold = (v: Plan, i: number) => i > 0 && v.start > state.value.today
  const folded = (v: Plan, i: number) => canFold(v, i) && !expanded.value.has(v.id)
  function toggle(id: number) {
    if (expanded.value.has(id)) expanded.value.delete(id)
    else expanded.value.add(id)
  }
  function syncLabel(v: Plan) {
    if (v.sync === '无设备') return '未绑定音箱'
    if (v.sync === '待同步') return '音箱离线 · 待同步'
    return '音箱' + v.sync
  }
  const versions = computed(() => {
    const { versions, plans, today } = state.value
    const past = versions.filter((v) => v.patientId === props.id)
    const expired = plans.filter(
      (v) => v.patientId === props.id && v.end < today && !past.some((p) => p.id === v.id)
    )
    return [...past, ...expired].sort((a, b) => (b.version || 0) - (a.version || 0))
  })
  const historyOpen = ref(false)
  const compare = ref<Plan>(),
    other = ref(0),
    details = ref<Plan>(),
    retire = ref<{ v: Plan; i: number }>(),
    endDate = ref('')
  const describe = (m: Medicine) =>
    [
      m.name,
      m.spec,
      m.dose,
      m.times
        .map((t) => t + ' ' + (m.slots?.find((s) => s.time === t)?.guide || m.guide))
        .join('、')
    ]
      .filter(Boolean)
      .join(' · ')
  const alternatives = computed(() => versions.value.filter((v) => v.id !== compare.value?.id))
  const otherMeds = (p: Plan) =>
    (p.id === compare.value?.id ? versions.value.find((v) => v.id === other.value) : compare.value)
      ?.meds || []
  function showComparison(v: Plan) {
    compare.value = v
    other.value = alternatives.value[0].id
  }
  function outsidePlan(day: Date) {
    if (!retire.value) return true
    const v = retire.value.v
    return (
      day < new Date((v.start > state.value.today ? v.start : state.value.today) + 'T00:00:00') ||
      day > new Date(v.end + 'T23:59:59')
    )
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
          endDate.value > state.value.today ? '已设置药品停用日期' : '药品已停用'
        )
      : await save(
          'plans/manage',
          { action: 'stop', patientId: v.patientId, id: v.id, start: endDate.value },
          '已设置计划结束日期'
        )
    if (r) retire.value = undefined
  }
  async function stop(v: Plan) {
    if (
      await confirmAction(
        v.start + ' 至 ' + v.end + ' 的未执行提醒将停止，已发生的记录及其他计划不变。',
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
  function sync(v: Plan) {
    return save(
      'plans/manage',
      { patientId: props.id, id: v.id, action: 'sync', step: true },
      '已重新下发计划'
    )
  }
</script>
<style scoped lang="scss">
  .plan-shelf {
    display: flex;
    flex-direction: column;
    container: plan-area / inline-size;
  }
  .plan-shelf .xz-line,
  .plan-shelf .xz-split {
    flex-wrap: wrap;
    row-gap: 8px;
  }
  .schedule {
    padding: 4px 0 10px;
  }
  .schedule + .schedule {
    padding-top: 14px;
  }
  .schedule.compact {
    padding-bottom: 16px;
  }
  h3 {
    font-size: 17px;
    font-weight: 600;
    color: var(--xz-ink);
  }
  .meta {
    font-size: 13px;
    margin-top: 6px;
    gap: 16px;
    color: var(--xz-text);
  }
  .meta .el-button {
    font-size: 13px;
  }
  .actions {
    gap: 16px;
  }
  .drafts.first {
    order: -1;
    margin-bottom: 14px;
  }
  .draft {
    background: var(--xz-pale);
    padding: 12px 14px;
    border-radius: 8px;
    margin-block: 8px;
  }
  .draft .xz-tag {
    margin-right: 6px;
  }
  .history {
    padding: 8px 0 0;
  }
  .history > button {
    font-size: 15px;
    font-weight: 600;
    color: var(--xz-ink);
    gap: 7px;
    min-height: 34px;
  }
  .history > button:hover {
    color: var(--xz-blue);
  }
  .empty-plan {
    display: grid;
    justify-items: center;
    gap: 14px;
    padding: 30px 0;
  }
  .empty-plan b {
    font-size: 16px;
  }
  @container plan-area (max-width: 760px) {
    .schedule .xz-line {
      column-gap: 9px;
    }
  }
</style>
