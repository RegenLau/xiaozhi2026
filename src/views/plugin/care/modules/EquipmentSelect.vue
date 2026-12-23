<template>
  <div>
    <div class="xz-split">
      <div class="xz-label">绑定小智音箱</div>
      <ElButton v-if="model.primary && !locked" link type="primary" size="small" @click="pick()"
        >移除</ElButton
      >
    </div>
    <ElSelect
      :disabled="locked"
      :model-value="model.primary || undefined"
      placeholder="输入设备编号或选择待分配音箱"
      filterable
      default-first-option
      clearable
      aria-label="音箱"
      @change="pick"
    >
      <ElOption
        v-for="d in options"
        :key="d.id"
        :label="d.code + ' · ' + d.alias + (d.online ? ' · 在线' : ' · 离线')"
        :value="d.id"
      />
    </ElSelect>
    <p v-if="model.primary && !device(model.primary)?.online" class="xz-warn"
      >音箱离线，恢复连接后才能同步提醒。</p
    >
    <p v-else-if="!model.primary" class="xz-hint">未绑定音箱时可以保存档案，设备不会收到提醒。</p>
  </div>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  const props = defineProps<{ patientId: number; lockedIds?: number[] }>()
  const model = defineModel<{ primary: number; devices: number[] }>({ required: true })
  const { state, device } = useCare()
  const locked = computed(() => props.lockedIds?.includes(model.value.primary))
  const options = computed(() =>
    state.value.devices.filter((d) => !d.patientId || d.patientId === props.patientId)
  )
  function pick(id?: number) {
    model.value = { devices: id ? [id] : [], primary: id || 0 }
  }
</script>
