<template>
  <div>
    <div class="xz-split">
      <div class="xz-label">分配小智音箱</div>
      <div v-if="!locked" class="xz-line">
        <ElButton link type="primary" :icon="Camera" @click="camera = true">扫码识别</ElButton>
        <ElButton v-if="canReadImage" link type="primary" @click="file?.click()"
          >上传设备码</ElButton
        >
        <ElButton v-if="model.primary" link type="primary" size="small" @click="pick()"
          >移除</ElButton
        ></div
      >
    </div>
    <ElSelect
      :disabled="locked"
      :model-value="model.primary || undefined"
      placeholder="扫描设备码、输入设备编号或 MAC，或选择待分配的音箱"
      :no-data-text="emptyText"
      filterable
      default-first-option
      clearable
      aria-label="音箱"
      @change="pick"
    >
      <ElOption
        v-for="d in options"
        :key="d.id"
        :label="d.code + ' · ' + d.mac + ' · ' + d.alias + (d.online ? ' · 在线' : ' · 离线')"
        :value="d.id"
      />
    </ElSelect>
    <p v-if="!locked && !options.length" class="xz-warn">{{ emptyHint }}</p>
    <p v-else-if="model.primary && !device(model.primary)?.online" class="xz-warn"
      >音箱离线，恢复连接后才能同步提醒。</p
    >
    <p v-else-if="!model.primary && !patientId" class="xz-hint"
      >可暂不分配设备，之后在患者详情中分配。分配前音箱不会收到提醒。</p
    >
    <p
      v-if="model.primary && device(model.primary)?.mini && !device(model.primary)?.patientId"
      class="xz-warn"
      >分配给新患者后，原小程序绑定将解除。请新患者重新扫码。</p
    >
    <PrescriptionCamera
      v-if="camera"
      subject="设备码"
      @photo="detect"
      @upload="file?.click()"
      @close="camera = false"
    />
    <input
      type="file"
      hidden
      ref="file"
      accept="image/png,image/jpeg,image/webp"
      @change="upload"
    />
    <p v-if="error" class="xz-warn">{{ error }}</p>
  </div>
</template>
<script setup lang="ts">
  import PrescriptionCamera from './PrescriptionCamera.vue'
  import { Camera } from '@element-plus/icons-vue'
  import { availableForIntake, useCare } from '../model'
  const props = defineProps<{ patientId: number; lockedIds?: number[] }>()
  const model = defineModel<{ primary: number; devices: number[] }>({ required: true })
  const { state, device, person, hospitalName } = useCare()
  const canReadImage = 'BarcodeDetector' in window
  const locked = computed(
    () => !!model.value.primary && props.lockedIds?.includes(model.value.primary)
  )
  const targetHospitalId = computed(
    () => person(props.patientId)?.hospitalId || state.value.hospitalId
  )
  const targetHospital = computed(() =>
    targetHospitalId.value ? hospitalName(targetHospitalId.value) : ''
  )
  const options = computed(() =>
    state.value.devices.filter(
      (d) =>
        d.hospitalId &&
        d.hospitalId === targetHospitalId.value &&
        (props.patientId ? !d.patientId || d.patientId === props.patientId : availableForIntake(d))
    )
  )
  const hasMiniOnly = computed(
    () =>
      !props.patientId &&
      !options.value.length &&
      state.value.devices.some(
        (d) => d.hospitalId && d.hospitalId === targetHospitalId.value && !d.patientId && d.mini
      )
  )
  const emptyText = computed(() =>
    state.value.platform && targetHospital.value
      ? `「${targetHospital.value}」暂无可分配的音箱`
      : '暂无可分配的音箱'
  )
  const emptyHint = computed(() => {
    if (hasMiniOnly.value)
      return '建档仅可选择未绑定小程序的本院待分配音箱，可先完成建档后再从患者详情分配。'
    const suffix = !props.patientId ? '，或先完成建档后再分配。' : '。'
    if (state.value.platform && targetHospital.value)
      return `「${targetHospital.value}」暂无可分配的音箱。设备仅支持分配给同院患者，可先在设备管理为该院添加设备${suffix}`
    return `本院暂无可分配的音箱，请先在设备管理添加设备${suffix}`
  })
  const file = ref<HTMLInputElement>(),
    camera = ref(false),
    error = ref('')
  async function upload() {
    const value = file.value?.files?.[0]
    if (file.value) file.value.value = ''
    if (!value) return
    if (value.size > 5 * 1024 * 1024) {
      error.value = '设备码图片不能超过 5 MB'
      return
    }
    const url = URL.createObjectURL(value)
    try {
      await detect(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  async function detect(src: string) {
    const Detector = (
      window as Window & {
        BarcodeDetector?: new () => {
          detect: (image: HTMLImageElement) => Promise<{ rawValue: string }[]>
        }
      }
    ).BarcodeDetector
    if (!Detector) {
      error.value = '当前浏览器不支持相机解码，可用扫码枪或输入设备编号'
      return
    }
    try {
      const image = new Image()
      image.src = src
      await image.decode()
      const codes = await new Detector().detect(image)
      const candidates = options.value.filter((d) =>
        codes.some(({ rawValue }) =>
          [d.code, d.mac, d.sn].some((v) => v?.toUpperCase() === rawValue.trim().toUpperCase())
        )
      )
      if (candidates.length === 1 && !locked.value) pick(candidates[0].id)
      else error.value = '未识别到唯一可分配的音箱，请检查设备码或输入编号'
    } catch {
      error.value = '设备码读取失败，请重试或输入设备编号'
    }
  }
  function pick(id?: number) {
    error.value = ''
    model.value = { devices: id ? [id] : [], primary: id || 0 }
  }
</script>
