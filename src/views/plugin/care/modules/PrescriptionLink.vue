<template>
  <ElButton :type="toolbar ? 'default' : 'primary'" :link="!toolbar" @click="show"
    ><slot>查看处方</slot></ElButton
  >
  <ElDialog
    v-model="open"
    :title="title"
    width="min(1000px,94vw)"
    align-center
    append-to-body
    destroy-on-close
    @closed="zoomed = false"
  >
    <template #header="{ titleId, titleClass }">
      <div class="rx-header">
        <span :id="titleId" :class="titleClass">{{ title }}</span>
        <div class="pager">
          <template v-if="multiple">
            <ElButton
              :icon="ArrowLeft"
              :disabled="position === 0"
              title="上一张"
              aria-label="上一张处方"
              @click="move(-1)"
            />
            <span aria-live="polite">{{ position + 1 }} / {{ records.length }}</span>
            <ElButton
              :icon="ArrowRight"
              :disabled="position === records.length - 1"
              title="下一张"
              aria-label="下一张处方"
              @click="move(1)"
            />
          </template>
          <ElButton v-if="editable" class="add" :icon="Plus" type="primary" @click="start()"
            >新增处方</ElButton
          >
        </div>
      </div>
    </template>
    <ElEmpty v-if="toolbar && !record" description="暂无处方记录" :image-size="86" />
    <div v-else class="xz-body rx-detail" :key="record?.number">
      <div v-if="record" class="rx-meta">
        <b>{{ record.number }}</b>
        <span
          v-if="prescriptionStatus(record)"
          class="xz-tag"
          :class="record.storedOnly ? 'gray' : 'blue'"
          >{{ prescriptionStatus(record) }}</span
        >
        <span>{{ displayLabel(record.source) }}</span>
        <span>{{ record.actor }} · {{ record.at }}</span>
        <ElButton
          v-if="editable && record.storedOnly"
          class="apply"
          type="primary"
          link
          :disabled="draft"
          @click="start(record)"
          >用于调整方案</ElButton
        >
      </div>
      <p v-if="draft && record?.storedOnly" class="xz-warn"
        >请先保存或放弃整体方案的修改，再使用这张处方。</p
      >
      <p v-if="record?.memo" class="xz-hint">{{ record.memo }}</p>
      <div class="rx-layout-detail">
        <section>
          <div class="xz-split rx-title">
            <h2>处方原图</h2>
            <ElButton
              v-if="evidence?.image && !imageFailed"
              link
              type="primary"
              :icon="ZoomIn"
              @click="photo?.showPreview()"
              >放大查看</ElButton
            >
          </div>
          <div class="picture">
            <ElImage
              v-if="evidence?.image"
              ref="photo"
              fit="contain"
              :src="evidence.image"
              :preview-src-list="[evidence.image]"
              preview-teleported
              alt="处方原图"
              @show="zoomed = true"
              @close="zoomed = false"
              @error="imageFailed = true"
            >
              <template #error><span class="xz-muted">处方图片加载失败</span></template>
            </ElImage>
            <ElEmpty v-else description="本次处方未留存图片" :image-size="80" />
          </div>
        </section>
        <section>
          <div class="xz-split rx-title">
            <h2>{{ recorded || evidence?.source === '手动录入' ? '录入信息' : '识别结果' }}</h2>
            <ElButton v-if="corrected" link type="primary" @click="original = !original">
              {{ original ? '查看录入信息' : '查看原始识别' }}
            </ElButton>
          </div>
          <ElEmpty v-if="!evidence" description="本次处方没有识别记录" :image-size="80" />
          <template v-else>
            <dl class="xz-facts rx-facts" v-if="identity || details">
              <template v-if="identity">
                <dt>患者</dt>
                <dd>{{
                  [
                    identity.name,
                    identity.gender,
                    identity.age != null ? identity.age + ' 岁' : '',
                    maskPhone(identity.phone || '')
                  ]
                    .filter(Boolean)
                    .join(' · ')
                }}</dd>
                <template v-if="identity.rx && identity.rx !== (record?.number || number)">
                  <dt>识别编号</dt><dd>{{ identity.rx }}</dd>
                </template>
              </template>
              <template v-if="details">
                <dt>开方医院</dt><dd>{{ details.facility || '—' }}</dd> <dt>科室</dt
                ><dd>{{ details.department || '—' }}</dd> <dt>开方医生</dt
                ><dd>{{ details.prescriber || '—' }}</dd> <dt>开方日期</dt
                ><dd>{{ details.issued || '—' }}</dd> <dt>诊断</dt
                ><dd>{{ displayLabel(details.diagnosis) || '—' }}</dd>
              </template>
            </dl>
            <h3 class="rx-drugs">处方药品 · {{ drugs.length }} 种</h3>
            <div v-for="(m, i) in drugs" :key="i" class="drug-row">
              <div class="xz-split">
                <b>{{ m.name }}</b>
                <span v-if="m.quantity">{{ m.quantity }} {{ m.quantityUnit }}</span>
              </div>
              <small v-if="m.spec || m.pack || m.maker">{{
                [m.spec, m.pack, displayLabel(m.maker)].filter(Boolean).join(' · ')
              }}</small>
              <p v-if="!m.dose">用法用量未填写</p>
              <p v-else>{{
                [
                  m.dose && '每次 ' + m.dose,
                  m.times.length ? '每日 ' + m.times.length + ' 次' : '',
                  m.guide
                ]
                  .filter(Boolean)
                  .join(' · ')
              }}</p>
              <p v-if="m.dose && m.times.length">{{ m.times.join('、') }}</p>
            </div>
          </template>
        </section>
      </div>
    </div>
  </ElDialog>
  <PrescriptionIntake
    v-if="intake && patient"
    :patient="patient"
    :record="intake.record"
    :draft="draft"
    @saved="saved"
    @close="finish"
  />
</template>
<script setup lang="ts">
  import { ArrowLeft, ArrowRight, ZoomIn, Plus } from '@element-plus/icons-vue'
  import type { ImageInstance } from 'element-plus'
  import { displayLabel } from '../services'
  import { useCare, maskPhone, drugKey } from '../model'
  import type { Medicine, Plan, Prescription } from '../api'
  import PrescriptionIntake from './PrescriptionIntake.vue'
  const props = defineProps<{
    id: number
    number?: string
    plan?: Plan
    toolbar?: boolean
    draft?: boolean
  }>()
  const { prescriptionsFor, prescriptionStatus, person, can } = useCare()
  const patient = computed(() => person(props.id))
  const editable = computed(
    () => props.toolbar && can(802) && can(803) && patient.value && !patient.value.archived
  )
  const intake = ref<{ record?: Prescription }>()
  const title = computed(() =>
    props.toolbar ? '处方记录' : props.number ? '处方详情' : '处方识别记录'
  )
  const open = ref(false)
  const photo = ref<ImageInstance>()
  const imageFailed = ref(false)
  const zoomed = ref(false)
  const selected = ref<string>()
  const original = ref(false)
  watch([open, selected], () => {
    original.value = false
  })
  const records = computed(() => prescriptionsFor(props.id))
  const position = computed(() => records.value.findIndex((r) => r.number === selected.value))
  const record = computed(() => records.value[position.value])
  const multiple = computed(() => position.value >= 0 && records.value.length > 1)
  function show() {
    selected.value = props.number
    imageFailed.value = false
    open.value = true
  }
  function start(record?: Prescription) {
    open.value = false
    intake.value = { record }
  }
  function saved(number: string, applied: boolean) {
    selected.value = number
    if (applied) intake.value = undefined
  }
  function finish() {
    if (intake.value) open.value = true
    intake.value = undefined
    imageFailed.value = false
  }
  function move(direction: number) {
    const next = records.value[position.value + direction]
    if (!next || zoomed.value) return
    selected.value = next.number
    imageFailed.value = false
  }
  watch(open, (visible, _, onCleanup) => {
    if (!visible || !multiple.value) return
    function onKey(e: KeyboardEvent) {
      if (zoomed.value || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey)
        return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        move(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', onKey)
    onCleanup(() => window.removeEventListener('keydown', onKey))
  })
  const evidence = computed(() => {
    if (record.value) return record.value.evidence
    if (props.plan?.patientId === props.id && props.plan.rx === props.number)
      return props.plan.evidence
    return undefined
  })
  const identity = computed(() => evidence.value?.recognized?.patient)
  const corrected = computed(() => {
    const data = evidence.value
    if (record.value?.storedOnly === undefined || !data?.recognized || !data.items) return false
    const fields = (m: Medicine) => [
      drugKey(m),
      m.dose,
      m.guide,
      m.times,
      m.quantity,
      m.quantityUnit
    ]
    return (
      JSON.stringify(data.items.map(fields)) !== JSON.stringify(data.original.map(fields)) ||
      JSON.stringify(data.details) !== JSON.stringify(data.recognized.details)
    )
  })
  const recorded = computed(() => corrected.value && !original.value)
  const drugs = computed(
    () => (recorded.value ? evidence.value?.items : evidence.value?.original) ?? []
  )
  const details = computed(() =>
    recorded.value
      ? evidence.value?.details
      : (evidence.value?.recognized?.details ?? evidence.value?.details)
  )
</script>
<style scoped>
  .rx-header,
  .pager {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .rx-header {
    justify-content: space-between;
    padding: 0 32px 0 8px;
  }
  .pager span {
    font-size: 14px;
    color: var(--el-text-color-regular);
    min-width: 42px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .pager .el-button:not(.add) {
    padding: 0;
    width: 32px;
    height: 32px;
  }
  .pager .add {
    padding-inline: 14px;
  }
  .rx-meta .apply {
    margin-left: auto;
  }
  .rx-detail {
    max-height: calc(90dvh - 85px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 8px 4px;
  }
  .rx-meta {
    display: flex;
    align-items: center;
    gap: 6px 16px;
    color: var(--xz-soft);
    flex-wrap: wrap;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--xz-line);
  }
  .rx-layout-detail {
    display: grid;
    grid-template-columns: minmax(0, 1.02fr) minmax(0, 1fr);
    gap: 28px;
    padding-top: 16px;
  }
  .rx-layout-detail section {
    min-width: 0;
  }
  .rx-layout-detail section:first-child {
    position: sticky;
    top: 0;
    align-self: start;
  }
  .rx-title h2,
  h2.rx-title {
    font-weight: 600;
    font-size: 16px;
    color: var(--xz-ink);
  }
  .rx-title {
    display: flex;
    align-items: center;
    min-height: 36px;
    margin: 0 0 12px;
  }
  .picture {
    height: clamp(300px, calc(90dvh - 211px), 506px);
    padding: 12px;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    background: var(--xz-pale);
    border-radius: 8px;
  }
  .picture .el-image {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .picture :deep(.el-image__inner) {
    height: 100%;
    object-fit: contain;
  }
  .rx-facts {
    margin: 0;
    grid-template-columns: 70px minmax(0, 1fr);
    gap: 10px;
  }
  .rx-drugs {
    border-top: 1px solid var(--xz-line);
    margin-top: 18px;
    padding-top: 16px;
    font-size: 15px;
    color: var(--xz-ink);
    font-weight: 600;
  }
  .drug-row {
    margin-top: 12px;
  }
  .drug-row + .drug-row {
    border-top: 1px solid var(--xz-line);
    padding-top: 12px;
  }
  .drug-row span {
    white-space: nowrap;
  }
  .drug-row p {
    margin-top: 3px;
  }
  @media (max-width: 760px) {
    .rx-layout-detail {
      grid-template-columns: 1fr;
      gap: 16px;
    }
    .rx-layout-detail section:first-child {
      position: static;
    }
    .picture {
      height: 300px;
    }
  }
</style>
