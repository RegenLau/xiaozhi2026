<template>
  <div class="read-rx">
    <div v-if="!preview" class="rx-start">
      <div class="intake-capture" @dragover.prevent @drop.prevent="drop">
        <div class="sheet-wrapper" aria-hidden="true">
          <div class="rx-sheet"><strong>℞</strong><span></span><span></span><span></span></div>
          <i></i>
        </div>
        <h2>拍摄或上传处方单</h2>
        <p>将处方放在高拍仪或摄像头下，保持文字清晰、四角完整。</p>
        <div class="xz-line">
          <ElButton type="primary" size="large" :icon="Camera" @click="camera = true"
            >拍摄处方</ElButton
          >
          <ElButton size="large" :icon="Upload" @click="upload">上传处方</ElButton>
        </div>
        <small>也可拖拽 JPG、PNG 或 WebP 图片到这里，最大 5 MB</small>
      </div>
      <div class="intake-options">
        <h3>示例处方</h3>
        <button class="demo-rx" @click="sample(false)" :disabled="reading">
          <ElIcon><Document /></ElIcon>
          <span
            ><b>使用示例处方</b
            ><small>{{
              target ? '带入当前患者的复诊资料' : '自动填入患者资料和两种药品'
            }}</small></span
          >
          <ElIcon><ArrowRight /></ElIcon>
        </button>
        <button
          v-if="!target && returning"
          class="demo-rx"
          @click="sample(true)"
          :disabled="reading"
        >
          <ElIcon><User /></ElIcon><span><b>复诊处方</b><small>确认并关联已有患者档案</small></span
          ><ElIcon><ArrowRight /></ElIcon>
        </button>
        <div class="xz-callout mt-4">
          <b>隐私提示</b>
          <p>请勿拍摄或上传真实患者资料。识别结果使用预设样例。</p>
          <p>保存后缩略图仅存于本机，取消建档不留存。</p>
        </div>
      </div>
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
        <div class="xz-label">药品明细 · {{ preview.meds.length }} 种</div>
        <div class="xz-record" v-for="(m, i) in preview.meds" :key="i"
          ><b>{{ m.name }}</b> {{ m.spec }}
          <small>{{ m.dose }} · 每日 {{ m.times.length }} 次 · {{ m.times.join('、') }}</small></div
        >
        <small>下一步确认患者资料，药品用法与提醒时间可在用药方案中调整。</small>
      </div>
    </div>
    <ElAlert v-if="error" class="mt-3" type="warning" :title="error" @close="error = ''" />
    <input
      ref="file"
      type="file"
      hidden
      accept="image/png,image/jpeg,image/webp"
      @change="pickFile"
    />
    <PrescriptionCamera v-if="camera" @close="camera = false" @upload="upload" @photo="photo" />
  </div>
</template>
<script setup lang="ts">
  import { Camera, Upload, User, Document, ArrowRight } from '@element-plus/icons-vue'
  import { recognizeIntake, type IntakeRecognition, type RxDetails } from '../api'
  import { useCare, maskPhone } from '../model'
  import { loadPrescriptionImage } from '../prescriptionImage'
  import PrescriptionCamera from './PrescriptionCamera.vue'
  const props = defineProps<{ preview?: IntakeRecognition & { image?: string }; target: number }>()
  const emit = defineEmits<{
    read: [value: IntakeRecognition & { image?: string; source: string }]
    clear: []
  }>()
  const details = defineModel<RxDetails>('details', { required: true })
  const reading = defineModel<boolean>('reading', { required: true })
  const { state, ui } = useCare()
  const file = ref<HTMLInputElement>(),
    camera = ref(false),
    error = ref('')
  const returning = computed(() => {
    const kind = state.value.devices.find((d) => d.id === ui.intake?.deviceId)?.kind
    return (
      state.value.patients.find(
        (p) =>
          !p.archived &&
          !state.value.devices.some((d) => d.patientId === p.id && (kind ? d.kind === kind : true))
      ) || state.value.patients.find((p) => !p.archived)
    )
  })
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
  function sample(existing: boolean) {
    void recognize('示例处方', undefined, existing ? returning.value?.id : undefined)
  }
  async function recognize(source: string, raw?: string | File, id?: number) {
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
      let image = typeof raw === 'string' ? raw : undefined
      if (raw instanceof File) {
        objectUrl = URL.createObjectURL(raw)
        image = await loadPrescriptionImage(objectUrl)
      }
      const result = await recognizeIntake({
        type: image ? 'image/jpeg' : undefined,
        example: !image,
        patientId: props.target || id
      })
      emit('read', { ...result, image, source })
    } catch {
      error.value = '未能识别处方。请检查图片后重试，或跳过识别手动录入。'
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      reading.value = false
    }
  }
</script>
<style scoped>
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
    min-height: 374px;
    border: 1px dashed color-mix(in srgb, var(--xz-blue) 36%, var(--xz-line));
    padding: 24px;
    text-align: center;
  }
  .intake-capture h2,
  .rx-start h3 {
    font-size: 17px;
    color: var(--xz-ink);
    font-weight: 600;
  }
  .intake-capture h2 {
    font-size: 20px;
  }
  .intake-capture p {
    color: var(--xz-soft);
    font-size: 13px;
    line-height: 1.6;
  }
  .intake-capture .xz-line {
    margin-top: 6px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .intake-options {
    padding: 8px 0;
  }
  .demo-rx {
    width: 100%;
    padding: 15px 12px;
    margin-top: 12px;
    border-radius: 9px;
    border: 1px solid var(--xz-line);
    display: grid;
    grid-template-columns: 34px 1fr auto;
    gap: 11px;
    align-items: center;
    text-align: left;
  }
  .demo-rx:hover {
    border-color: var(--xz-blue);
    background: var(--xz-pale);
  }
  .demo-rx .el-icon:first-child {
    width: 34px;
    height: 36px;
    background: var(--xz-pale);
    color: var(--xz-blue);
    font-size: 19px;
    border-radius: 7px;
  }
  .demo-rx .el-icon:last-child {
    color: var(--xz-soft);
  }
  .sheet-wrapper {
    position: relative;
    margin-bottom: 4px;
  }
  .rx-sheet {
    width: 69px;
    height: 84px;
    border-radius: 8px;
    background: var(--xz-bg);
    border: 1px solid #aec7fb;
    padding: 10px;
    box-shadow: 6px 6px 0 #9cbaff40;
    text-align: left;
  }
  .rx-sheet strong,
  .rx-symbol {
    font-size: 24px;
    color: var(--xz-blue);
  }
  .rx-sheet span {
    display: block;
    background: #c9daf9;
    border-radius: 2px;
    height: 4px;
    margin-top: 6px;
  }
  .rx-sheet span:last-child {
    width: 60%;
  }
  .sheet-wrapper i {
    position: absolute;
    top: 46px;
    height: 2px;
    width: 103px;
    left: -17px;
    background: var(--xz-blue);
    box-shadow: 0 0 7px #357cf593;
  }
  .preview-paper {
    height: 348px;
    overflow: hidden;
    padding: 14px 20px;
  }
  .preview-paper .el-image {
    width: 100%;
    height: 100%;
    cursor: zoom-in;
  }
  .example-paper {
    background: var(--xz-bg);
    box-shadow: 0 2px 15px #13285712;
    padding: 15px 24px;
    width: min(97%, 330px);
    font-size: 12px;
    line-height: 1.6;
  }
  .example-paper h3 {
    font-size: 16px;
    margin: 4px 0;
  }
  .example-paper hr {
    border: 0;
    border-bottom: 1px solid var(--xz-line);
    margin: 9px 0;
  }
  .example-paper p {
    margin-top: 6px;
  }
  @media (max-width: 800px) {
    .rx-start,
    .rx-start.with-image {
      grid-template-columns: 1fr;
    }
  }
</style>
