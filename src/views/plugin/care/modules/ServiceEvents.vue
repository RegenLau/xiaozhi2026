<template>
  <div class="xz-label">处理记录</div>
  <div v-for="(e, i) in events" :key="i" class="xz-record xz-split"
    ><span>{{ e.text }}</span
    ><small>{{ e.actor }} · {{ e.at }}</small></div
  >
</template>
<script setup lang="ts">
  import type { ServiceEvent } from '../api'
  defineProps<{ events: ServiceEvent[] }>()
</script>
