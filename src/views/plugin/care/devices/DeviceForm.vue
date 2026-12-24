<template>
  <ElDialog
    :model-value="true"
    :title="editing ? '修改设备名称' : '添加设备'"
    width="min(480px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    :show-close="!busy"
    :close-on-press-escape="!busy"
    @open-auto-focus="focusInput"
    @close="ui.deviceForm = false"
  >
    <div class="xz-body">
      <div v-if="!editing" class="scan-actions">
        <ElButton :icon="Camera" type="primary" plain :disabled="locked" @click="camera = true"
          >拍照识别</ElButton
        >
        <ElButton :icon="Upload" :disabled="locked" @click="file?.click()">上传二维码</ElButton>
        <input
          ref="file"
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          @change="upload"
        />
      </div>
      <ElForm label-position="top" :disabled="locked" @submit.prevent>
        <ElFormItem label="MAC 地址" :error="macError" :required="!editing">
          <ElInput
            ref="address"
            :model-value="raw"
            :readonly="editing"
            :clearable="!editing"
            :placeholder="editing ? '—' : '用扫码枪扫描或手动输入 MAC 地址'"
            @input="setAddress"
            @blur="touched = true"
            @keydown.enter.prevent="confirmScan"
          />
        </ElFormItem>
        <ElFormItem label="设备名称" required>
          <ElInput
            ref="name"
            v-model="alias"
            maxlength="30"
            show-word-limit
            :placeholder="editing ? '请输入设备名称' : '输入 MAC 地址后自动生成，可修改'"
          />
        </ElFormItem>
      </ElForm>
      <small v-if="!editing" role="status">{{
        busy
          ? '正在校验领取凭证…'
          : reading
            ? '正在识别二维码…'
            : '设备将归属「' + hospitalName(state.hospitalId) + '」。本地模拟设备领取回执。'
      }}</small>
    </div>
    <template #footer>
      <ElButton :disabled="busy" @click="ui.deviceForm = false">取消</ElButton>
      <ElButton type="primary" :disabled="!canSave" :loading="busy" @click="submit">
        {{ editing ? '保存' : '添加设备' }}
      </ElButton>
    </template>
  </ElDialog>
  <PrescriptionCamera
    v-if="camera"
    subject="设备二维码"
    @photo="recognize"
    @upload="file?.click()"
    @close="camera = false"
  />
</template>

<script setup lang="ts">
  import { Camera, Upload } from '@element-plus/icons-vue'
  import type { InputInstance } from 'element-plus'
  import { useCare } from '../model'
  import { normalizeMac } from '../services'
  import PrescriptionCamera from '../modules/PrescriptionCamera.vue'

  const emit = defineEmits<{ added: [] }>()
  const { state, ui, device, busy, save, hospitalName } = useCare()
  const editing = !!ui.deviceId
  const current = device(ui.deviceId)
  const address = ref<InputInstance>()
  const name = ref<InputInstance>()
  const file = ref<HTMLInputElement>()
  const camera = ref(false)
  const reading = ref(false)
  const locked = computed(() => busy.value || reading.value)
  const raw = ref(current?.mac || '')
  const alias = ref(current?.alias || '')
  const touched = ref(false)
  const scanError = ref('')

  const mac = computed(() => normalizeMac(raw.value))
  const duplicate = computed(
    () => !editing && !!mac.value && state.value.devices.some((d) => d.mac === mac.value)
  )
  const macError = computed(() => {
    if (editing) return ''
    if (scanError.value) return scanError.value
    if (duplicate.value) return '该设备已添加，请勿重复添加'
    if (touched.value && raw.value && !mac.value) return '请检查 MAC 地址，例如 30:ED:A0:B1:A1:B2'
    return ''
  })
  const canSave = computed(
    () =>
      !locked.value &&
      !!alias.value.trim() &&
      (editing ? !!current && alias.value.trim() !== current.alias : !!mac.value && !macError.value)
  )
  function focusInput() {
    requestAnimationFrame(() => {
      if (editing) name.value?.select()
      else address.value?.focus()
    })
  }
  function defaultName(value: string) {
    return value ? '小智音箱 ' + value.replaceAll(':', '').slice(-4) : ''
  }
  function setAddress(value: string) {
    const autoName = !alias.value.trim() || alias.value === defaultName(mac.value)
    raw.value = normalizeMac(value) || value
    if (autoName) alias.value = defaultName(mac.value)
    scanError.value = ''
    touched.value = false
  }
  // 扫码枪通常自带回车，保留焦点供重扫，保存由操作员确认。
  function confirmScan() {
    touched.value = true
    address.value?.select()
  }
  async function recognize(src: string) {
    if (locked.value) return
    reading.value = true
    setAddress('')
    try {
      const { readDeviceQr } = await import('./readDeviceQr')
      const codes = await readDeviceQr(src)
      if (!codes.length) scanError.value = '未识别到二维码，请重拍或手动输入'
      else if (codes.length > 1) scanError.value = '图片中有多个二维码，请只拍一台设备'
      else if (!normalizeMac(codes[0])) scanError.value = '二维码内容不是有效的 MAC 地址'
      else setAddress(codes[0])
    } catch {
      scanError.value = '二维码读取失败，请重试或手动输入'
    } finally {
      reading.value = false
    }
  }
  async function upload() {
    const image = file.value?.files?.[0]
    if (file.value) file.value.value = ''
    if (!image) return
    if (image.size > 5 * 1024 * 1024) {
      scanError.value = '二维码图片不能超过 5 MB'
      return
    }
    const url = URL.createObjectURL(image)
    try {
      await recognize(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  async function submit() {
    if (!canSave.value) return
    const value = alias.value.trim()
    const saved = editing
      ? await save(
          'devices/manage',
          { action: 'rename', id: ui.deviceId, alias: value },
          '设备名称已修改'
        )
      : await save(
          'devices/manage',
          { action: 'register', mac: mac.value, alias: value },
          '设备已添加，待分配'
        )
    if (!saved) return
    ui.deviceForm = false
    if (!editing) emit('added')
  }
</script>

<style scoped>
  .scan-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-bottom: 20px;
  }

  .scan-actions .el-button {
    margin: 0;
  }
</style>
