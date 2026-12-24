<template>
  <ElDatePicker
    v-model="range"
    type="datetimerange"
    range-separator="至"
    start-placeholder="开始时间"
    end-placeholder="结束时间"
    value-format="YYYY-MM-DD HH:mm:ss"
    :default-value="range?.length ? calendarStart : undefined"
    clearable
    @calendar-change="syncCalendar"
  />
</template>

<script setup lang="ts">
  const range = defineModel<string[] | null>()
  const calendarStart = ref<Date>()

  // Element Plus 2.11 用日历面板的时刻初始化时间列表，重选日期后需与输入框同步。
  function syncCalendar([start, end]: [Date, Date | null]) {
    if (end) calendarStart.value = start
  }
</script>
