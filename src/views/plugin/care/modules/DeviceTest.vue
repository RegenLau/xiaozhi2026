<template>
  <ElDialog
    :model-value="true"
    title="设备测试"
    width="min(530px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    :show-close="!busy"
    :close-on-press-escape="!busy"
    @close="ui.testDevice = 0"
  >
    <div class="xz-body">
      <div class="xz-split">
        <div
          ><b>{{ device.alias }} · {{ person(device.patientId)?.name || '未绑定患者' }}</b>
          <small>{{ device.mac || device.code }}</small>
        </div>
        <span :class="['xz-dot', device.online ? 'green' : 'orange']">{{
          device.online ? '在线' : '离线'
        }}</span>
      </div>
      <ElForm label-position="top" class="mt-5">
        <ElFormItem label="测试类型">
          <ElRadioGroup v-model="kind" :disabled="busy">
            <ElRadioButton v-for="(item, key) in options" :key="key" :value="key">{{
              item.label
            }}</ElRadioButton>
          </ElRadioGroup>
        </ElFormItem>
        <ElFormItem label="测试内容">
          <ElInput
            v-model="options[kind].content"
            aria-label="测试内容"
            type="textarea"
            :rows="4"
            :disabled="busy"
            placeholder="输入要直接下发到设备的内容"
          />
        </ElFormItem>
      </ElForm>
      <p v-if="!device.online" class="xz-warn">音箱离线，恢复连接后可发送测试。</p>
      <small v-else>测试播报不会修改患者的提醒方案。</small>
    </div>
    <template #footer>
      <ElButton :disabled="busy" @click="ui.testDevice = 0">取消</ElButton>
      <ElButton
        type="primary"
        :loading="busy"
        :disabled="!device.online || !device.mac || !options[kind].content.trim()"
        @click="send"
        >发送到设备</ElButton
      >
    </template>
  </ElDialog>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  import type { Device } from '../api'
  import type { DeviceTestType } from '../api/xiaozhi'
  const props = defineProps<{ device: Device }>()
  const { ui, save, busy, person } = useCare()
  const kind = ref<DeviceTestType>('medicine_reminder')
  const options = reactive({
    medicine_reminder: {
      label: '用药提醒',
      content: '小智提醒您，该到服药时间了，请按照药师设置的方案按时用药。'
    },
    follow_up_reminder: {
      label: '复诊提醒',
      content: '小智提醒您，请留意复诊安排，如有不适请及时联系药师或医生。'
    },
    custom: { label: '自定义内容', content: '' }
  })
  async function send() {
    const macAddress = props.device.mac
    const content = options[kind.value].content.trim()
    if (!macAddress || !content || !props.device.online || busy.value) return
    if (
      await save(
        'message/send',
        { macAddress, messageType: kind.value, content },
        '测试内容已下发到设备'
      )
    )
      ui.testDevice = 0
  }
</script>
