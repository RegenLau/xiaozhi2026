<template>
  <div ref="cards" class="intake-plan">
    <div class="xz-split mt-3 mb-3">
      <div class="xz-line"
        ><b>药品与提醒 · {{ meds.length }} 种</b>
      </div>
      <ElDropdown v-if="$slots.addOptions" trigger="click" placement="bottom-end">
        <ElButton :icon="Plus" type="primary" plain>
          添加药品<ElIcon class="ml-1"><ArrowDown /></ElIcon>
        </ElButton>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem
              :icon="Search"
              :disabled="meds.length >= 15"
              @click="pickAt = meds.length"
            >
              从药品库添加
            </ElDropdownItem>
            <slot name="addOptions" />
          </ElDropdownMenu>
        </template>
      </ElDropdown>
      <ElButton
        v-else
        :icon="Plus"
        type="primary"
        plain
        :disabled="meds.length >= 15"
        @click="pickAt = meds.length"
        >添加药品</ElButton
      >
    </div>
    <MedicineCard
      v-for="(_, i) in meds"
      :key="i"
      v-model="meds[i]"
      :index="i"
      :routine="routine"
      @replace="pickAt = i"
      @remove="meds.splice(i, 1)"
    />
    <ElEmpty
      v-if="!meds.length"
      :description="emptyText || '暂无药品，请从药品库添加'"
      :image-size="86"
    />
    <MedicationPicker v-if="pickAt !== undefined" @close="pickAt = undefined" @pick="pick" />
  </div>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { ArrowDown, Plus, Search } from '@element-plus/icons-vue'
  import type { Plan, Product } from '../api'
  import { productEntry, type Entry } from '../planning'
  import MedicineCard from './MedicineCard.vue'
  import MedicationPicker from './MedicationPicker.vue'
  const props = defineProps<{ routine: string[]; emptyText?: string }>()
  const plan = defineModel<Pick<Plan, 'title' | 'start' | 'end'>>('plan', { required: true })
  const meds = defineModel<Entry[]>('meds', { required: true })
  const cards = ref<HTMLElement>()
  const pickAt = ref<number>()
  function pick(p: Product) {
    if (pickAt.value === undefined) return
    if (
      meds.value.some(
        (m, i) =>
          i !== pickAt.value && m.name === p.name && m.spec === p.spec && m.maker === p.maker
      )
    ) {
      ElMessage.warning('已添加该药品，请直接修改已有用药')
      return
    }
    const replacement = productEntry(p, props.routine)
    replacement.startDate = plan.value.start
    const index = pickAt.value
    const adding = index === meds.value.length
    meds.value.splice(index, 1, replacement)
    if (adding)
      nextTick(() =>
        cards.value?.querySelectorAll('.medicine-card')[index]?.scrollIntoView({ block: 'nearest' })
      )
    pickAt.value = undefined
  }
</script>
<style scoped>
  .intake-plan {
    container-type: inline-size;
  }
</style>
