<template>
  <div>
    <div class="xz-label">绑定设备</div>
    <div class="xz-formgrid">
      <div v-for="kind in kinds" :key="kind">
        <div class="xz-split"
          ><span class="xz-caption">{{ kind === '药盒' ? '智慧药盒' : '小智音箱' }}</span>
          <ElButton
            v-if="selected(kind) && !locked(kind)"
            link
            type="primary"
            size="small"
            @click="pick(kind)"
            >移除</ElButton
          ></div
        >
        <ElSelect
          :disabled="locked(kind)"
          :model-value="selected(kind)?.id"
          placeholder="暂不绑定"
          filterable
          default-first-option
          clearable
          :aria-label="kind"
          @change="pick(kind, $event)"
        >
          <ElOption
            v-for="d in options(kind)"
            :key="d.id"
            :label="d.code + (d.online ? ' · 在线' : ' · 离线')"
            :value="d.id"
          />
        </ElSelect>
      </div>
    </div>
    <template v-if="model.devices.length">
      <div class="xz-label">主提醒设备</div>
      <ElRadioGroup v-model="model.primary">
        <ElRadio v-for="d in choices" :key="d.id" :value="d.id"
          >{{ deviceName(d) }} · {{ d.code }}</ElRadio
        >
      </ElRadioGroup>
      <p v-if="!device(model.primary)?.online" class="xz-warn"
        >主设备离线，提醒将等待同步，其他设备不会自动接替。</p
      >
      <p v-else class="xz-hint">后续任务只向主设备发送提醒，历史记录保持不变。</p>
    </template>
    <p v-else class="xz-hint">可以先建档。绑定主设备后才能通过设备提醒。</p>
  </div>
</template>
<script setup lang="ts">
  import { useCare, deviceName } from '../model'
  const props = defineProps<{ patientId: number; lockedIds?: number[] }>()
  const model = defineModel<{ primary: number; devices: number[] }>({ required: true })
  const { state, device } = useCare()
  const kinds = ['音箱', '药盒']
  const choices = computed(() =>
    state.value.devices.filter((d) => model.value.devices.includes(d.id))
  )
  const selected = (kind: string) => choices.value.find((d) => d.kind === kind)
  const locked = (kind: string) => !!props.lockedIds?.includes(selected(kind)?.id || 0)
  const options = (kind: string) =>
    state.value.devices.filter(
      (d) => d.kind === kind && (!d.patientId || d.patientId === props.patientId)
    )
  function pick(kind: string, id?: number) {
    const ids = model.value.devices.filter((n) => device(n)?.kind !== kind)
    if (id) ids.push(id)
    model.value = {
      devices: ids,
      primary: ids.includes(model.value.primary) ? model.value.primary : id || ids[0] || 0
    }
  }
</script>
