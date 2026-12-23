<template>
  <div class="xz-medicine">
    <div class="xz-split">
      <div class="xz-line"
        ><span class="xz-order">{{ index + 1 }}</span
        ><div
          ><b class="med-name">{{ item.name }}</b
          ><small>{{
            [item.spec, item.pack, displayLabel(item.maker)].filter(Boolean).join(' · ') ||
            '手工录入'
          }}</small></div
        ></div
      >
      <div class="xz-line"
        ><ElButton link type="primary" @click="$emit('replace')">更换</ElButton
        ><ElButton link type="danger" @click="$emit('remove')">移除</ElButton></div
      >
    </div>
    <div class="rx-fields">
      <label
        >开始执行<ElDatePicker
          v-model="item.startDate"
          value-format="YYYY-MM-DD"
          :clearable="false"
          :disabled-date="disableDate"
      /></label>
      <label
        >单次剂量<ElInputNumber
          v-model="item.amount"
          :min="0.01"
          :precision="2"
          :controls="false"
          placeholder="数量"
      /></label>
      <label
        >单位<ElSelect v-model="item.unit" filterable allow-create default-first-option
          ><ElOption
            v-for="u in ['片', '粒', '袋', '支', 'mg', 'g', 'ml', '滴']"
            :key="u"
            :value="u" /></ElSelect
      ></label>
      <label
        >药品数量<ElInputNumber
          v-model="item.quantity"
          :min="1"
          :controls="false"
          placeholder="选填"
      /></label>
      <label
        >数量单位<ElSelect v-model="item.quantityUnit" filterable allow-create default-first-option
          ><ElOption
            v-for="v in ['片', '粒', '袋', '支', '瓶', '盒', 'ml', 'g', 'mg']"
            :key="v"
            :value="v" /></ElSelect
      ></label>
      <label
        >每日频次<ElSelect :model-value="item.slots.length" @change="frequency"
          ><ElOption v-for="n in 4" :key="n" :value="n" :label="'每日 ' + n + ' 次'" /></ElSelect
      ></label>
    </div>
    <div class="rx-slot xz-muted"
      ><span>用法</span><span>关联作息</span><span>偏移（分钟）</span><span>提醒时间</span></div
    >
    <div v-for="(slot, i) in item.slots" :key="i" class="rx-slot">
      <ElSelect
        v-model="slot.guide"
        filterable
        allow-create
        default-first-option
        @change="guideChange(slot, i)"
      >
        <ElOption
          v-for="g in ['遵医嘱', '餐前', '餐后', '睡前', '空腹', '随餐']"
          :key="g"
          :value="g"
        />
      </ElSelect>
      <ElSelect v-model="slot.anchor" @change="sync(slot)">
        <ElOption label="固定时间" :value="-1" /><ElOption
          v-for="(m, j) in mealLabels"
          :key="m"
          :label="m + ' ' + routine[j]"
          :value="j"
        />
      </ElSelect>
      <ElInputNumber
        v-if="slot.anchor !== -1"
        v-model="slot.offset"
        controls-position="right"
        :min="-180"
        :max="180"
        :precision="0"
        :step="5"
        @change="sync(slot)"
      />
      <span v-else class="xz-muted">不随作息变动</span>
      <ElTimePicker
        :model-value="slot.time"
        :clearable="false"
        value-format="HH:mm"
        format="HH:mm"
        placeholder="选择时间"
        @change="setTime(slot, $event)"
      />
    </div>
    <div class="xz-split mt-3"
      ><small>手动改时间后改为固定提醒</small>
      <ElButton link type="primary" @click="applyRoutine">按作息排时</ElButton>
    </div>
  </div>
</template>
<script setup lang="ts">
  import { displayLabel } from '../services'
  import type { Slot } from '../api'
  import type { Entry } from '../planning'
  import { useCare, mealLabels, slotTime } from '../model'
  const props = defineProps<{ routine: string[]; index: number }>()
  const item = defineModel<Entry>({ required: true })
  defineEmits<{ replace: []; remove: [] }>()
  const { state } = useCare()
  const disableDate = (date: Date) => date < new Date(state.value.today + 'T00:00:00')
  function sync(s: Slot) {
    s.time = slotTime(props.routine, s)
  }
  function setTime(s: Slot, t: string) {
    s.time = t
    s.anchor = -1
    s.offset = 0
  }
  function anchor(i: number) {
    return item.value.slots.length === 2 && i === 1 ? 2 : Math.min(i, 3)
  }
  function guideChange(s: Slot, i: number) {
    if (['餐前', '餐后', '随餐', '睡前'].includes(s.guide)) {
      s.anchor =
        s.guide === '睡前' ? 3 : s.anchor >= 0 && s.anchor < 3 ? s.anchor : Math.min(2, anchor(i))
      s.offset = s.guide === '餐前' ? -30 : s.guide === '餐后' ? 30 : 0
      sync(s)
    } else {
      s.anchor = -1
      s.offset = 0
    }
  }
  function applyRoutine() {
    item.value.slots.forEach((s, i) => {
      if (i > 3) return
      s.anchor = anchor(i)
      s.offset = 0
      if (['餐前', '餐后', '随餐', '睡前'].includes(s.guide)) guideChange(s, i)
      else sync(s)
    })
  }
  function frequency(n: number) {
    const slots = item.value.slots
    if (n < slots.length) {
      slots.splice(n)
      return
    }
    while (slots.length < n) {
      const i = slots.length
      const j = [0, 2, 1, 3][i] ?? -1
      let time = props.routine[j] || '12:00'
      if (slots.some((s) => s.time === time))
        time = props.routine.find((t) => !slots.some((s) => s.time === t)) || ''
      slots.push({
        anchor: time ? props.routine.indexOf(time) : -1,
        time,
        guide: '遵医嘱',
        offset: 0
      })
    }
    slots.sort((a, b) => a.time.localeCompare(b.time))
  }
</script>
