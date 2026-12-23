<template>
  <div class="account-login">
    <ElSelect
      v-model="account"
      value-key="username"
      aria-label="选择快捷登录账号"
      placeholder="选择快捷登录账号"
      :disabled="loading"
    >
      <ElOption
        v-for="item in carePreviewAccounts"
        :key="item.username"
        :value="item"
        :label="item.username"
      />
    </ElSelect>
    <ElButton
      type="primary"
      plain
      :disabled="!account || loading"
      @click="account && emit('login', account)"
    >
      快捷登录
    </ElButton>
  </div>
</template>

<script setup lang="ts">
  import { carePreviewAccounts, type CarePreviewAccount } from '@/api/auth'

  defineProps<{ loading: boolean }>()
  const emit = defineEmits<{ login: [account: CarePreviewAccount] }>()
  const account = ref<CarePreviewAccount>()
</script>

<style scoped>
  .account-login {
    display: flex;
    gap: 12px;
    margin-top: 22px;
    padding-top: 20px;
    border-top: 1px solid var(--el-border-color-lighter);
  }
  .account-login .el-button {
    height: 40px;
  }
</style>
