<template>
  <div class="xz-record" v-loading="pending">
    <b>{{ future ? '今日任务不变' : '今日任务变化' }}</b>
    <p v-if="failed" class="xz-warn"
      >预览未通过，请检查时间或调整保留项。<ElButton link type="primary" @click="load"
        >重试</ElButton
      ></p
    >
    <template v-else-if="data && !future">
      <div class="xz-formgrid">
        <div v-for="k in keys" :key="k"
          ><small>{{ k === 'before' ? '变更前' : '变更后' }} · {{ data[k].length }} 次</small>
          <p v-for="(t, i) in data[k]" :key="i"
            >{{ t.time }} {{ t.drug }} · {{ t.dose }} · {{ t.status
            }}<small v-if="t.carry" class="xz-warn">{{ t.carry }}</small></p
          >
        </div></div
      >
    </template>
    <template v-if="exceptions.length"
      ><div class="xz-label">保留临时调整与暂停</div>
      <p class="xz-hint">取消勾选后按新时间执行。被移除的药品或时段不再生成任务。</p>
      <div v-for="s in exceptions" :key="s.id"
        ><ElCheckbox
          :model-value="!skip.includes(s.id)"
          @change="(v) => (skip = v ? skip.filter((id) => id !== s.id) : [...skip, s.id])"
          >{{ s.date }} {{ s.drug }} {{ s.spec }} · {{ s.time }} → {{ s.actual }} · {{ s.dose }} ·
          {{ s.status }}</ElCheckbox
        ></div
      >
    </template>
  </div>
</template>
<script setup lang="ts">
  import { previewChange, type Plan, type Payload, type Exception } from '../api'
  const props = defineProps<{
    body: Plan | Payload<'patients/manage'>
    exceptions: Exception[]
    future?: boolean
  }>()
  const skip = defineModel<string[]>({ required: true })
  const emit = defineEmits<{ valid: [value: boolean]; count: [value?: number] }>()
  const keys = ['before', 'after'] as const
  const data = ref<Awaited<ReturnType<typeof previewChange>>>()
  const pending = ref(false),
    failed = ref(false)
  let generation = 0
  async function load() {
    const token = ++generation
    pending.value = true
    failed.value = false
    emit('valid', false)
    try {
      const r = await previewChange({ ...props.body, skip: skip.value })
      if (token === generation) {
        data.value = r
        emit('count', r.firstCount)
        emit('valid', true)
      }
    } catch {
      if (token === generation) failed.value = true
    } finally {
      if (token === generation) pending.value = false
    }
  }
  watch(() => JSON.stringify([props.body, skip.value]), load, { immediate: true })
</script>
