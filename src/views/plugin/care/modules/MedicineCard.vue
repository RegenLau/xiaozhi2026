<template>
  <article class="medicine-card" :aria-label="item.name">
    <header class="xz-split">
      <div class="xz-line">
        <span class="xz-order">{{ index + 1 }}</span>
        <div class="med-identity">
          <b>{{ item.name }}</b>
          <small>{{
            [item.spec, item.pack, displayLabel(item.maker)].filter(Boolean).join(' · ') ||
            '手工录入'
          }}</small>
        </div>
      </div>
      <div class="xz-line actions">
        <ElButton link type="primary" @click="$emit('replace')">更换</ElButton>
        <ElButton link type="danger" @click="$emit('remove')">移除</ElButton>
      </div>
    </header>
    <div class="med-fields">
      <div>
        <span>开始日期</span>
        <ElDatePicker
          v-model="item.startDate"
          aria-label="开始日期"
          value-format="YYYY-MM-DD"
          :clearable="false"
          :disabled-date="disableDate"
        />
      </div>
      <div>
        <span>单次剂量</span>
        <div class="amount">
          <ElInputNumber
            v-model="item.amount"
            aria-label="单次剂量"
            :min="0.01"
            :precision="2"
            :controls="false"
            placeholder="剂量"
          />
          <ElSelect v-model="item.unit" aria-label="剂量单位">
            <ElOption v-for="u in ['片', '粒', '袋', '支', 'ml']" :key="u" :value="u" />
          </ElSelect>
        </div>
      </div>
      <div>
        <span>每日频次</span>
        <ElSelect :model-value="item.slots.length" aria-label="每日频次" @change="frequency">
          <ElOption v-for="n in 4" :key="n" :value="n" :label="'每日 ' + n + ' 次'" />
        </ElSelect>
      </div>
      <div>
        <span>药品数量</span>
        <div class="amount">
          <ElInputNumber
            v-model="item.quantity"
            aria-label="药品数量"
            :min="1"
            :controls="false"
            placeholder="选填"
          />
          <ElSelect v-model="item.quantityUnit" aria-label="数量单位">
            <ElOption v-for="v in ['盒', '瓶', '板', '袋', '支', '片', '粒']" :key="v" :value="v" />
          </ElSelect>
        </div>
      </div>
    </div>
    <div class="xz-split schedule-caption">
      <span>提醒时间与用法</span>
      <ElButton link type="primary" @click="applyRoutine">按作息排时</ElButton>
    </div>
    <div class="med-slots">
      <div v-for="(slot, i) in item.slots" :key="i" class="med-slot">
        <div class="slot-fields">
          <ElTimePicker
            :model-value="slot.time"
            :aria-label="'第' + (i + 1) + '次提醒时间'"
            :clearable="false"
            value-format="HH:mm"
            format="HH:mm"
            placeholder="选择时间"
            @change="setTime(slot, $event)"
          />
          <ElSelect
            v-model="slot.guide"
            :aria-label="'第' + (i + 1) + '次用法'"
            @change="guideChange(slot, i)"
          >
            <ElOption v-for="g in ['餐后', '餐前', '睡前', '空腹', '遵医嘱']" :key="g" :value="g" />
          </ElSelect>
        </div>
        <small :title="slot.anchor === -1 ? '固定时间不随作息变化' : '手动改时间后改为固定提醒'">
          第 {{ i + 1 }} 次 ·
          {{
            slot.anchor === -1
              ? '固定时间'
              : '关联' + mealLabels[slot.anchor] + ' ' + routine[slot.anchor]
          }}
        </small>
      </div>
    </div>
  </article>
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

<style scoped>
  .medicine-card {
    margin: 12px 0;
    border: 1px solid var(--xz-line);
    background: var(--xz-bg);
    border-radius: 10px;
    padding: 16px 18px;
    scroll-margin-top: 12px;
  }
  .med-identity {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .med-identity b {
    font-size: 16px;
  }
  .actions {
    flex: none;
  }
  .med-fields,
  .med-slots,
  .slot-fields,
  .amount {
    display: grid;
    gap: 12px;
  }
  .med-fields {
    grid-template-columns: minmax(156px, 1.08fr) minmax(148px, 1.12fr) minmax(111px, 0.85fr) minmax(
        148px,
        1.12fr
      );
    margin-top: 16px;
  }
  .med-fields > div > span,
  .schedule-caption {
    display: block;
    font-size: 13px;
    margin-bottom: 6px;
  }
  .schedule-caption {
    display: flex;
    margin-top: 14px;
  }
  .med-fields > div,
  .slot-fields > *,
  .med-slot {
    min-width: 0;
  }
  .amount {
    grid-template-columns: minmax(0, 1fr) 72px;
    gap: 0;
  }
  .medicine-card :deep(.el-date-editor),
  .medicine-card :deep(.el-input-number) {
    width: 100%;
    min-width: 0;
  }
  .amount :deep(.el-input__wrapper) {
    border-radius: var(--el-border-radius-base) 0 0 var(--el-border-radius-base);
  }
  .amount :deep(.el-select__wrapper) {
    border-radius: 0 var(--el-border-radius-base) var(--el-border-radius-base) 0;
    margin-left: -1px;
    background: var(--xz-pale);
  }
  .amount :deep(.el-input__wrapper.is-focus) {
    position: relative;
    z-index: 1;
  }
  .med-slots {
    grid-template-columns: repeat(auto-fit, minmax(207px, 1fr));
    gap: 10px;
  }
  .med-slot {
    padding: 10px 10px 7px;
    background: var(--xz-pale);
    border-radius: 7px;
  }
  .med-slot small {
    margin-top: 6px;
  }
  .slot-fields {
    grid-template-columns: minmax(86px, 1fr) minmax(85px, 1fr);
    gap: 8px;
  }
  .slot-fields :deep(.el-input__wrapper),
  .slot-fields :deep(.el-select__wrapper) {
    padding-inline: 9px;
  }
  @container (min-width: 487px) {
    .med-slot:only-child {
      display: flex;
      align-items: center;
      gap: 14px;
      padding-bottom: 10px;
    }
    .med-slot:only-child .slot-fields {
      width: min(48%, 310px);
    }
    .med-slot:only-child small {
      margin-top: 0;
    }
  }
  @container (max-width: 940px) {
    .med-slots:has(> :nth-child(4)) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container (max-width: 655px) {
    .med-fields {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container (max-width: 486px) {
    .medicine-card {
      padding: 12px;
    }
    .med-slots,
    .med-slots:has(> :nth-child(4)) {
      grid-template-columns: 1fr;
    }
    .med-slot {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .slot-fields {
      flex: 1;
    }
  }
  @container (max-width: 355px) {
    .med-fields {
      grid-template-columns: 1fr;
    }
    header {
      flex-wrap: wrap;
    }
  }
</style>
