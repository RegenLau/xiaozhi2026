<template>
  <div class="mini-bind">
    <QrcodeVue v-if="code" :size="148" :value="code" />
    <div>
      <b>扫码绑定小程序用户</b>
      <p v-if="error" class="xz-warn">绑定码已失效或暂时无法读取，请重新出示。</p>
      <p v-else-if="code" role="status" class="xz-hint">等待患者扫码，扫码后自动更新</p>
      <p v-else class="xz-hint">正在获取绑定码…</p>
      <ElButton v-if="error" type="primary" link @click="begin">重新出示</ElButton>
    </div>
  </div>
</template>
<script setup lang="ts">
  import QrcodeVue from 'qrcode.vue'
  import { bindCode, bindStatus } from '../api/xiaozhi'
  const props = defineProps<{ deviceId: number; patientId: number }>()
  const emit = defineEmits<{ scanned: [ticket: string] }>()
  const code = ref(''),
    error = ref(false)
  let generation = 0,
    timer: number | undefined
  function cancel() {
    generation++
    clearTimeout(timer)
  }
  async function begin() {
    cancel()
    const key = generation
    const { deviceId, patientId } = props
    code.value = ''
    error.value = false
    try {
      const response = await bindCode(deviceId, patientId)
      if (key !== generation) return
      code.value = response.code
      const poll = async () => {
        try {
          const result = await bindStatus(deviceId, patientId, response.ticket)
          if (key !== generation) return
          if (result.scanned) emit('scanned', response.ticket)
          else timer = window.setTimeout(poll, 1100)
        } catch {
          if (key === generation) {
            code.value = ''
            error.value = true
          }
        }
      }
      timer = window.setTimeout(poll, 1100)
    } catch {
      if (key === generation) error.value = true
    }
  }
  watch(() => [props.deviceId, props.patientId], begin, { immediate: true })
  onBeforeUnmount(cancel)
</script>
<style scoped>
  .mini-bind {
    display: flex;
    gap: 24px;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    padding: 18px;
    background: var(--xz-pale);
    border-radius: 10px;
    margin-top: 16px;
  }
  .mini-bind :deep(canvas) {
    border: 8px solid white;
    box-sizing: content-box;
  }
</style>
