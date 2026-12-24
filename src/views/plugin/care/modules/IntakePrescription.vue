<template>
  <div class="read-rx">
    <div class="xz-split capture-nav">
      <ElRadioGroup v-model="kind">
        <ElRadioButton value="prescription">处方单</ElRadioButton>
        <ElRadioButton value="package">药品包装</ElRadioButton>
        <ElRadioButton value="barcode">药品条码</ElRadioButton>
      </ElRadioGroup>
      <ElButton type="primary" plain :icon="Search" @click="pickAt = meds.length"
        >搜索药品库</ElButton
      >
    </div>
    <div v-if="!preview || kind !== 'prescription'" class="rx-start">
      <div
        class="intake-capture"
        :class="{ compact: patientId && meds.length }"
        @dragover.prevent
        @drop.prevent="drop"
      >
        <div class="sheet-wrapper" aria-hidden="true">
          <div class="rx-sheet"
            ><strong>{{ kind === 'prescription' ? '℞' : kind === 'package' ? '药' : '▥' }}</strong
            ><span></span><span></span><span></span
          ></div>
          <i></i>
        </div>
        <h2>拍摄或上传{{ kind === 'prescription' ? '处方单' : subject }}</h2>
        <p>{{
          kind === 'prescription'
            ? '将处方放在高拍仪或摄像头下，保持文字清晰、四角完整。'
            : '每次识别一种药品，可连续添加，已有信息会保留。'
        }}</p>
        <div class="xz-line">
          <ElButton type="primary" size="large" :icon="Camera" @click="camera = true"
            >拍摄{{ subject }}</ElButton
          >
          <ElButton size="large" :icon="Upload" @click="upload">上传{{ subject }}</ElButton>
        </div>
        <small>也可拖拽 JPG、PNG 或 WebP 图片到这里，最大 5 MB</small>
      </div>
      <small class="xz-muted">请使用虚构的处方资料，保存时仅在本机保留缩略图。</small>
    </div>
    <div v-else class="rx-start with-image">
      <div>
        <div class="preview-paper">
          <ElImage
            v-if="preview.image"
            fit="contain"
            :src="preview.image"
            :preview-src-list="[preview.image]"
            preview-teleported
            alt="处方照片"
          />
          <div v-else class="example-paper">
            <small>门诊处方</small>
            <h3>{{ preview.details.facility }}</h3>
            <div>{{ preview.details.department }} · {{ preview.details.issued }}</div>
            <hr />
            <p
              >{{ preview.patient.name }} · {{ preview.patient.gender }} ·
              {{ preview.patient.age }} 岁</p
            >
            <small>{{ preview.patient.rx }}</small>
            <b class="rx-symbol">℞</b>
            <p v-for="(m, i) in preview.meds" :key="i"
              >{{ i + 1 }}. {{ m.name }} · {{ m.spec
              }}<small>{{ m.dose }} · 每日 {{ m.times.length }} 次</small></p
            >
            <hr />
            <small>开方人 · {{ preview.details.prescriber }}</small>
          </div>
        </div>
        <div class="xz-line mt-3">
          <ElButton :icon="Camera" plain @click="camera = true">重新拍摄</ElButton>
          <ElButton link type="primary" @click="upload">更换图片</ElButton>
          <ElButton link @click="$emit('clear')">移除处方</ElButton>
        </div>
      </div>
      <div>
        <h3>识别结果</h3>
        <p class="xz-hint"
          >{{ preview.patient.name }} · {{ preview.patient.gender }} · {{ preview.patient.age }} 岁
          · {{ maskPhone(preview.patient.phone) }}</p
        >
        <ElForm class="xz-formgrid mt-3" label-position="top">
          <ElFormItem label="处方编号" required>
            <ElInput v-model.trim="number" maxlength="60" />
          </ElFormItem>
          <ElFormItem label="诊断">
            <ElInput v-model="details.diagnosis" maxlength="200" />
          </ElFormItem>
          <ElFormItem label="开方医院"
            ><ElInput v-model="details.facility" maxlength="100"
          /></ElFormItem>
          <ElFormItem label="开方日期"
            ><ElDatePicker
              v-model="details.issued"
              value-format="YYYY-MM-DD"
              type="date"
              :clearable="false"
          /></ElFormItem>
          <ElFormItem label="科室"
            ><ElInput v-model="details.department" maxlength="80"
          /></ElFormItem>
          <ElFormItem label="开方医生"
            ><ElInput v-model="details.prescriber" maxlength="50"
          /></ElFormItem>
        </ElForm>
        <small v-if="!patientId"
          >已带入患者资料，可在下一步修改。补拍包装或条码可继续添加药品。</small
        >
      </div>
    </div>
    <ElForm
      v-if="!preview && (!patientId || meds.length)"
      class="xz-formgrid mt-3"
      label-position="top"
    >
      <ElFormItem label="处方编号" :required="!!patientId">
        <ElInput
          v-model.trim="number"
          maxlength="60"
          :placeholder="patientId ? '请输入处方编号' : '手动登记处方时填写（选填）'"
        />
      </ElFormItem>
      <ElFormItem v-if="patientId" label="开方日期" required>
        <ElDatePicker v-model="details.issued" value-format="YYYY-MM-DD" :clearable="false" />
      </ElFormItem>
    </ElForm>
    <div v-if="meds.length" class="med-summary">
      <div class="xz-split"
        ><b>已添加药品 · {{ meds.length }} 种</b
        ><small>{{
          patientId ? '下一步可调整用法与提醒' : '剂量与时间可在用药方案中调整'
        }}</small></div
      >
      <div class="xz-split xz-record" v-for="(m, i) in meds" :key="i">
        <div
          ><b>{{ m.name }}</b> {{ m.spec }}
          <small>{{ [m.pack, m.maker].filter(Boolean).join(' · ') }}</small></div
        >
        <div class="xz-line">
          <span v-if="patientId && !m.dose" class="xz-muted">每次</span>
          <div v-if="patientId && !m.dose" class="manual-dose">
            <MedicineAmount v-model="m.amount" v-model:unit="m.unit" label="单次剂量" :min="0.01" />
          </div>
          <span v-else class="xz-muted">{{
            m.amount ? m.amount + ' ' + m.unit + ' · 每日 ' + m.slots.length + ' 次' : '待设置用法'
          }}</span>
          <ElButton link type="primary" @click="pickAt = i">更换</ElButton>
          <ElButton link type="danger" @click="meds.splice(i, 1)">移除</ElButton>
        </div>
      </div>
    </div>
    <MedicationPicker v-if="pickAt !== undefined" @close="pickAt = undefined" @pick="pick" />
    <ElAlert v-if="error" class="mt-3" type="warning" :title="error" @close="error = ''" />
    <input
      ref="file"
      type="file"
      hidden
      accept="image/png,image/jpeg,image/webp"
      @change="pickFile"
    />
    <PrescriptionCamera
      v-if="camera"
      :subject="subject"
      @close="camera = false"
      @upload="upload"
      @photo="photo"
    />
  </div>
</template>
<script setup lang="ts">
  import { Camera, Upload, Search } from '@element-plus/icons-vue'
  import { recognizeIntake, type IntakeRecognition, type RxDetails, type Product } from '../api'
  import MedicationPicker from './MedicationPicker.vue'
  import MedicineAmount from './MedicineAmount.vue'
  import { ElMessage } from 'element-plus'
  import { productEntry, prescriptionEntries, type Entry } from '../planning'
  import { maskPhone, useCare, drugKey } from '../model'
  import { loadPrescriptionImage } from '../prescriptionImage'
  import PrescriptionCamera from './PrescriptionCamera.vue'
  const props = defineProps<{
    preview?: IntakeRecognition & { image?: string }
    routine: string[]
    patientId?: number
  }>()
  const emit = defineEmits<{
    read: [value: IntakeRecognition & { image?: string; source: string }]
    clear: []
  }>()
  const details = defineModel<RxDetails>('details', { required: true })
  const number = defineModel<string>('number', { required: true })
  const reading = defineModel<boolean>('reading', { required: true })

  const { state } = useCare()
  const meds = defineModel<Entry[]>('meds', { required: true })
  const kind = ref<'prescription' | 'package' | 'barcode'>('prescription')
  const subject = computed(
    () => ({ prescription: '处方', package: '药品包装', barcode: '药品条码' })[kind.value]
  )
  const pickAt = ref<number>()
  function pick(p: Product) {
    if (pickAt.value === undefined) return
    if (meds.value.some((m, i) => i !== pickAt.value && drugKey(m) === drugKey(p)))
      return ElMessage.warning('该药品已添加')
    if (pickAt.value >= 15) return ElMessage.warning('每份方案最多添加 15 种药品')
    meds.value.splice(pickAt.value, 1, {
      ...productEntry(p, props.routine),
      startDate: state.value.today
    })
    pickAt.value = undefined
  }
  const file = ref<HTMLInputElement>(),
    camera = ref(false),
    error = ref('')
  function upload() {
    file.value?.click()
  }
  function pickFile() {
    const value = file.value?.files?.[0]
    if (file.value) file.value.value = ''
    if (value) void recognize('上传处方', value)
  }
  function drop(e: DragEvent) {
    const image = e.dataTransfer?.files[0]
    if (image) void recognize('上传处方', image)
  }
  function photo(image: string) {
    void recognize('拍摄处方', image)
  }
  async function recognize(source: string, raw: string | File) {
    if (reading.value) return
    error.value = ''
    if (
      raw instanceof File &&
      (!['image/png', 'image/jpeg', 'image/webp'].includes(raw.type) || raw.size > 5 * 1024 * 1024)
    ) {
      error.value = '请选择 5 MB 以内的 JPG、PNG 或 WebP 格式图片。'
      return
    }
    reading.value = true
    let objectUrl = ''
    try {
      let image = typeof raw === 'string' ? raw : ''
      if (raw instanceof File) {
        objectUrl = URL.createObjectURL(raw)
        image = await loadPrescriptionImage(objectUrl)
      }
      const result = await recognizeIntake({
        type: 'image/jpeg',
        patientId: props.patientId,
        image,
        kind: kind.value,
        used: meds.value.map((m) => m.name)
      })
      if (kind.value === 'prescription') emit('read', { ...result, image, source })
      else {
        if (meds.value.length >= 15) return ElMessage.warning('每份方案最多添加 15 种药品')
        const [med] = prescriptionEntries(result.meds, state.value.today)
        if (meds.value.some((m) => drugKey(m) === drugKey(med)))
          return ElMessage.warning('该药品已添加')
        meds.value.push(med)
        ElMessage.success('已添加 ' + med.name)
      }
    } catch {
      error.value = '未能识别图片，请重试或从药品库选择。'
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      reading.value = false
    }
  }
</script>
<style scoped>
  .capture-nav {
    margin-bottom: 16px;
  }

  .med-summary {
    margin-top: 16px;
  }

  .manual-dose {
    width: 160px;
  }

  .rx-start:not(.with-image) {
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: stretch;
    text-align: center;
  }

  .rx-start {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(280px, 1fr);
    gap: 30px;
  }

  .rx-start.with-image {
    grid-template-columns: 1fr 1.1fr;
  }

  .intake-capture,
  .preview-paper {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: var(--xz-pale);
    border-radius: 12px;
  }

  .intake-capture {
    gap: 16px;
    min-height: 292px;
    padding: 24px;
    text-align: center;
    border: 1px dashed color-mix(in srgb, var(--xz-blue) 36%, var(--xz-line));
  }

  .intake-capture h2,
  .rx-start h3 {
    font-size: 17px;
    font-weight: 600;
    color: var(--xz-ink);
  }

  .intake-capture h2 {
    font-size: 20px;
  }

  .intake-capture p {
    font-size: 13px;
    line-height: 1.6;
    color: var(--xz-soft);
  }

  .intake-capture .xz-line {
    flex-wrap: wrap;
    justify-content: center;
    margin-top: 6px;
  }

  .intake-capture.compact {
    min-height: 0;
    padding: 16px;
  }

  .compact .sheet-wrapper,
  .compact h2,
  .compact p,
  .compact small {
    display: none;
  }

  .compact .xz-line {
    margin-top: 0;
  }

  .sheet-wrapper {
    position: relative;
    margin-bottom: 4px;
  }

  .rx-sheet {
    width: 69px;
    height: 84px;
    padding: 10px;
    text-align: left;
    background: var(--xz-bg);
    border: 1px solid #aec7fb;
    border-radius: 8px;
    box-shadow: 6px 6px 0 #9cbaff40;
  }

  .rx-sheet strong,
  .rx-symbol {
    font-size: 24px;
    color: var(--xz-blue);
  }

  .rx-sheet span {
    display: block;
    height: 4px;
    margin-top: 6px;
    background: #c9daf9;
    border-radius: 2px;
  }

  .rx-sheet span:last-child {
    width: 60%;
  }

  .sheet-wrapper i {
    position: absolute;
    top: 46px;
    left: -17px;
    width: 103px;
    height: 2px;
    background: var(--xz-blue);
    box-shadow: 0 0 7px #357cf593;
  }

  .preview-paper {
    height: 348px;
    padding: 14px 20px;
    overflow: hidden;
  }

  .preview-paper .el-image {
    width: 100%;
    height: 100%;
    cursor: zoom-in;
  }

  .example-paper {
    width: min(97%, 330px);
    padding: 15px 24px;
    font-size: 12px;
    line-height: 1.6;
    background: var(--xz-bg);
    box-shadow: 0 2px 15px #13285712;
  }

  .example-paper h3 {
    margin: 4px 0;
    font-size: 16px;
  }

  .example-paper hr {
    margin: 9px 0;
    border: 0;
    border-bottom: 1px solid var(--xz-line);
  }

  .example-paper p {
    margin-top: 6px;
  }

  @media (width <= 800px) {
    .rx-start,
    .rx-start.with-image {
      grid-template-columns: 1fr;
    }
  }
</style>
