<template>
  <div class="xz-list-tabs">
    <div class="xz-list-status" role="group" :aria-label="label">
      <slot />
    </div>
    <slot name="aside" />
  </div>
</template>

<script setup lang="ts">
  defineProps<{ label: string }>()
</script>

<style lang="scss">
  .xz-list-tabs,
  .xz-list-status,
  .xz-list-tabs button {
    display: flex;
    align-items: center;
  }
  .xz-list-tabs {
    margin: 10px 0 12px;
    justify-content: space-between;
    gap: 14px;
    border-bottom: 1px solid var(--xz-line);
    button {
      flex-shrink: 0;
      gap: 6px;
      white-space: nowrap;
      line-height: 20px;
      &:focus-visible {
        outline: 2px solid var(--xz-blue);
        outline-offset: -2px;
      }
      span {
        min-width: 22px;
        padding: 0 6px;
        line-height: 18px;
        border-radius: 9px;
        font-size: 12px;
        font-weight: 600;
        color: var(--xz-soft);
        background: color-mix(in srgb, var(--xz-soft) 12%, transparent);
      }
    }
  }
  .xz-list-status {
    min-width: 0;
    overflow-x: auto;
    gap: clamp(16px, 1.8vw, 36px);
    button {
      padding: 0 2px;
      height: 42px;
      border-bottom: 2px solid transparent;
      &:hover,
      &[aria-pressed='true'] {
        color: var(--xz-blue);
      }
      &[aria-pressed='true'] {
        border-color: currentColor;
        font-weight: 600;
        span {
          color: inherit;
          background: color-mix(in srgb, var(--xz-blue) 11%, transparent);
        }
      }
    }
  }

  .xz-list-status button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  @container list (max-width: 920px) {
    .xz-list-status {
      flex-wrap: wrap;
      row-gap: 0;
    }
  }
  @container list (max-width: 735px) {
    .xz-list-status {
      flex: 1;
      gap: 0 16px;
      button {
        height: 36px;
      }
    }
    .xz-list-status:has(> button:nth-child(6):last-child) {
      display: grid;
      grid-template-columns: repeat(3, max-content);
      justify-content: space-between;
      gap: 0 8px;
      max-width: 400px;
    }
  }
  @container list (max-width: 540px) {
    .xz-list-tabs {
      gap: 4px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .xz-list-status {
      flex: 1 0 270px;
    }
  }
  @container list (max-width: 365px) {
    .xz-list-status button {
      padding-inline: 0;
      gap: 4px;
      font-size: 13px;
    }
  }
</style>
