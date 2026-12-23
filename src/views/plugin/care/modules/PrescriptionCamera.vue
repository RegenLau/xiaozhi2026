<template>
  <ElDialog
    :model-value="true"
    :title="'拍摄' + subject"
    width="min(780px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    @close="close"
  >
    <div class="xz-body">
      <div class="xz-split mb-3">
        <ElSelect
          v-if="inputs.length"
          v-model="selected"
          aria-label="摄像头"
          style="width: min(325px, 55%)"
          :disabled="loading || !!photo"
          @change="start"
        >
          <ElOption
            v-for="(d, i) in inputs"
            :key="d.deviceId"
            :label="d.label || '摄像头 ' + (i + 1)"
            :value="d.deviceId"
          />
        </ElSelect>
        <span v-else>电脑摄像头或兼容的高拍仪</span>
        <small>请勿拍摄真实个人资料</small>
      </div>
      <div class="camera-view">
        <video
          ref="video"
          v-show="!photo && !error"
          muted
          autoplay
          playsinline
          @playing="ready = true"
        ></video>
        <img v-if="photo" :src="photo" alt="本次拍摄预览" />
        <div v-else-if="error" class="camera-notice" role="alert">
          <ElIcon :size="38"><VideoCamera /></ElIcon>
          <p>{{ error }}</p>
          <ElButton plain @click="start()">重新连接</ElButton>
        </div>
        <div v-else-if="loading || !ready" class="camera-notice" role="status"
          >正在连接摄像头，请在浏览器中允许访问…</div
        >
        <div v-else class="camera-frame"></div>
      </div>
      <small v-if="!error" class="mt-2">{{
        photo
          ? '请确认画面完整、内容清晰，可重拍或使用照片。'
          : '把拍摄对象放在取景框内，拍照或关闭窗口后将停止摄像头。'
      }}</small>
    </div>
    <template #footer>
      <ElButton @click="close">取消</ElButton>
      <template v-if="photo"
        ><ElButton @click="start(selected || undefined)">重拍</ElButton
        ><ElButton type="primary" @click="accept">使用照片</ElButton></template
      >
      <ElButton v-else-if="error" type="primary" @click="upload">改为上传图片</ElButton>
      <ElButton v-else :icon="Camera" :disabled="!ready || loading" type="primary" @click="capture"
        >拍照</ElButton
      >
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { Camera, VideoCamera } from '@element-plus/icons-vue'
  import { prescriptionPhoto } from '../prescriptionImage'
  withDefaults(defineProps<{ subject?: string }>(), { subject: '处方' })
  const emit = defineEmits<{ close: []; photo: [image: string]; upload: [] }>()
  const video = ref<HTMLVideoElement>()
  const ready = ref(false),
    loading = ref(false),
    photo = ref(''),
    error = ref(''),
    selected = ref('')
  const inputs = ref<MediaDeviceInfo[]>([])
  let stream: MediaStream | undefined
  let generation = 0
  function stop() {
    generation++
    ready.value = false
    loading.value = false
    if (video.value) video.value.srcObject = null
    stream?.getTracks().forEach((track) => track.stop())
    stream = undefined
  }
  function close() {
    stop()
    emit('close')
  }
  function upload() {
    close()
    emit('upload')
  }
  function accept() {
    emit('photo', photo.value)
    close()
  }
  async function start(id?: string) {
    stop()
    photo.value = ''
    error.value = ''
    if (!navigator.mediaDevices?.getUserMedia) {
      error.value = '当前环境无法调用摄像头，请用本机地址或 HTTPS 打开，也可以上传图片。'
      return
    }
    const request = generation
    loading.value = true
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 2560 },
          height: { ideal: 1440 },
          ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } })
        }
      })
      if (request !== generation) {
        input.getTracks().forEach((track) => track.stop())
        return
      }
      stream = input
      const track = input.getVideoTracks()[0]
      track.onended = () => {
        if (generation === request) {
          stop()
          error.value = '摄像头已断开，请重新连接设备。'
        }
      }
      selected.value = track.getSettings().deviceId || ''
      if (!video.value) throw new Error()
      video.value.srcObject = input
      await video.value.play()
      if (request !== generation) return
      ready.value = true
      const list = await navigator.mediaDevices.enumerateDevices().catch(() => [])
      if (request === generation) inputs.value = list.filter((v) => v.kind === 'videoinput')
    } catch (e) {
      if (request !== generation) return
      stop()
      const code = (e as Error).name
      error.value =
        code === 'NotAllowedError'
          ? '摄像头权限未开启，请在浏览器站点设置中允许访问，或上传图片。'
          : ['NotFoundError', 'OverconstrainedError'].includes(code)
            ? '未检测到可用摄像头，请检查设备连接。'
            : '摄像头无法启动，请检查设备是否被占用，或改为上传图片。'
    } finally {
      if (request === generation) loading.value = false
    }
  }
  function capture() {
    if (!ready.value || !video.value) return
    try {
      photo.value = prescriptionPhoto(video.value)
    } catch {
      error.value = '没有拍到清晰画面，请重新连接后再试。'
    }
    stop()
  }
  function pause() {
    if (document.hidden && !photo.value && !error.value) {
      stop()
      error.value = '已暂停取景，返回后请重新连接摄像头。'
    }
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', pause)
    start()
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', pause)
    stop()
  })
  onDeactivated(stop)
</script>
<style scoped>
  .camera-view {
    height: clamp(230px, 51vh, 530px);
    position: relative;
    overflow: hidden;
    border-radius: 10px;
    background: #111c2d;
    display: grid;
    place-items: center;
    color: white;
  }
  video,
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    position: absolute;
    inset: 0;
  }
  .camera-frame {
    position: absolute;
    inset: 6%;
    border: 1px dashed #ffffff99;
    border-radius: 10px;
    pointer-events: none;
  }
  .camera-notice {
    display: grid;
    text-align: center;
    justify-items: center;
    gap: 18px;
    margin: 22px;
    position: relative;
    color: #edf4ff;
  }
</style>
