<template>
  <div class="detail-heading">
    <ElTooltip :content="backLabel" placement="top" :show-after="300" :trigger-keys="[]">
      <button type="button" class="back" :aria-label="backLabel" @click="emit('back')">
        <ElIcon :size="20" aria-hidden="true"><Back /></ElIcon>
      </button>
    </ElTooltip>
    <component :is="level || 'h1'" class="heading">{{ title }}</component>
  </div>
</template>

<script setup lang="ts">
  import { Back } from '@element-plus/icons-vue'

  defineProps<{ title: string; backLabel: string; level?: 'h1' | 'h2' }>()
  const emit = defineEmits<{ back: [] }>()
</script>

<style scoped>
  .detail-heading {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 36px;
  }
  .heading {
    margin: 0;
    color: var(--xz-ink);
    font-size: 18px;
    font-weight: 600;
    line-height: 26px;
  }
  .back {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 32px;
    height: 32px;
    margin-inline: -6px;
    border-radius: 6px;
    color: var(--xz-text);
  }
  .back:hover,
  .back:focus-visible {
    color: var(--xz-blue);
    background: color-mix(in srgb, var(--xz-blue) 8%, transparent);
  }
  .back:focus-visible {
    outline: 2px solid var(--xz-blue);
  }
</style>
