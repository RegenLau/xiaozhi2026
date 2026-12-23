<template>
  <div class="xz-list-search">
    <ElForm class="xz-box search-form" @submit.prevent="emit('search')">
      <ElFormItem v-if="hint" :label="label || '关键词'">
        <ElInput
          v-model="keyword"
          :prefix-icon="Search"
          :placeholder="hint"
          clearable
          @clear="emit('search')"
        />
      </ElFormItem>
      <slot />
      <div class="search-actions">
        <ElButton
          v-if="$slots.more"
          type="primary"
          link
          :icon="expanded ? ArrowUp : ArrowDown"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
          >{{ expanded ? '收起筛选' : '更多筛选'
          }}{{ moreCount ? ' (' + moreCount + ')' : '' }}</ElButton
        >
        <ElButton :icon="RefreshLeft" @click="reset">重置</ElButton>
        <ElButton v-if="hint" type="primary" :icon="Search" native-type="submit">查询</ElButton>
      </div>
      <div v-if="expanded && $slots.more" class="search-more"><slot name="more" /></div>
      <div v-if="$slots.context" class="search-context"><slot name="context" /></div>
    </ElForm>
  </div>
</template>

<script setup lang="ts">
  import { ArrowDown, ArrowUp, RefreshLeft, Search } from '@element-plus/icons-vue'
  const props = defineProps<{ label?: string; hint: string; moreCount?: number }>()
  const keyword = defineModel<string>()
  const emit = defineEmits<{ search: []; reset: [] }>()
  const expanded = ref(!!props.moreCount)
  function reset() {
    expanded.value = false
    emit('reset')
  }
</script>

<style scoped lang="scss">
  .xz-list-search {
    container: list-search / inline-size;
  }
  .search-form {
    display: grid;
    grid-template-columns: minmax(282px, 2fr) minmax(188px, 1.18fr) minmax(max-content, 1.64fr);
    align-items: center;
    gap: 14px clamp(20px, 2.3vw, 44px);
    padding: 16px 20px;
    &:has(> .el-form-item:nth-child(3)) {
      grid-template-columns: minmax(308px, 1.5fr) repeat(2, minmax(148px, 1fr)) minmax(
          max-content,
          1.15fr
        );
      column-gap: clamp(14px, 1.8cqi, 34px);
    }
    :deep(.el-form-item) {
      margin-bottom: 0;
      min-width: 0;
    }
    :deep(.el-form-item__label) {
      color: var(--xz-text);
      align-items: center;
      height: auto;
    }
    :deep(.el-input__wrapper),
    :deep(.el-select__wrapper) {
      min-height: 36px;
    }
  }
  .search-actions,
  .search-more,
  .search-context {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    row-gap: 10px;
  }
  .search-actions {
    justify-content: flex-end;
  }
  .search-more,
  .search-context {
    grid-column: 1 / -1;
    contain: inline-size;
    min-width: 0;
    gap: 12px 20px;
    &:empty {
      display: none;
    }
  }
  .search-more {
    border-top: 1px solid var(--xz-line);
    padding-top: 14px;
    :deep(.el-form-item) {
      flex: 0 1 236px;
    }
    :deep(.range) {
      flex: 0 1 324px;
      .el-date-editor {
        width: 100%;
      }
    }
  }
  @container list-search (max-width: 995px) {
    .search-form:has(> .el-form-item:nth-child(3)) {
      grid-template-columns: 1.15fr 1fr;
    }
  }
  @container list-search (min-width: 825px) and (max-width: 995px) {
    .search-form:has(> .el-form-item:nth-child(3)):not(:has(.search-actions .is-link)) {
      grid-template-columns: 1.2fr 1fr 1fr max-content;
    }
  }
  @container list-search (min-width: 1030px) {
    .search-form:has(> .el-form-item:nth-child(4)) {
      grid-template-columns: minmax(289px, 1.65fr) repeat(3, minmax(146px, 1fr)) max-content;
      column-gap: clamp(12px, 1.35cqi, 24px);
    }
  }
  @container list-search (min-width: 736px) and (max-width: 1029px) {
    .search-form:has(> .el-form-item:nth-child(4)) {
      grid-template-columns: repeat(3, minmax(0, 1fr)) max-content;
      column-gap: 12px;
      > :first-child {
        grid-column: 1 / -1;
      }
    }
  }
  @container list-search (max-width: 735px) {
    .search-form,
    .search-form:has(> .el-form-item:nth-child(3)) {
      grid-template-columns: 1.3fr 1fr;
    }
    .search-actions {
      grid-column: 1 / -1;
    }
    .search-form:has(> .el-form-item:nth-child(3)) > :first-child {
      grid-column: 1 / -1;
    }
  }
  @container list-search (max-width: 540px) {
    .search-form,
    .search-form:has(> .el-form-item:nth-child(3)) {
      grid-template-columns: minmax(0, 1fr);
      padding: 14px;
      :deep(.el-form-item__label) {
        width: 68px;
      }
      :deep(.el-form-item) {
        flex: 1 1 100%;
      }
    }
    .search-actions :deep(.el-button) {
      padding-inline: 10px;
    }
    .search-actions :deep(.el-button.is-link) {
      padding-inline: 0;
    }
  }
</style>
