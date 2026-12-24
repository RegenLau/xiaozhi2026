<template>
  <span :class="['xz-dot', bound ? 'green' : 'orange']">{{ bound ? '已绑定' : '待绑定' }}</span>
</template>
<script setup lang="ts">
  defineProps<{ bound: boolean }>()
</script>
