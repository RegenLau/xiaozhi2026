<template>
  <div class="account-login">
    <ElSelect
      v-model="selectedRole"
      :loading="fetching"
      no-data-text="暂无可用的快捷登录账号"
      @visible-change="refreshAccounts"
      aria-label="选择快捷登录账号"
      placeholder="选择快捷登录账号"
      :disabled="loading"
    >
      <ElOption v-for="item in accounts" :key="item.role" :value="item.role" :label="item.label" />
    </ElSelect>
    <ElButton
      type="primary"
      plain
      :disabled="!account || loading || fetching"
      @click="account && emit('login', account)"
    >
      快捷登录
    </ElButton>
  </div>
</template>

<script setup lang="ts">
  import { fetchCarePreviewAccounts, type CarePreviewAccount } from '@/api/auth'

  defineProps<{ loading: boolean }>()
  const emit = defineEmits<{ login: [account: CarePreviewAccount] }>()
  const accounts = ref<CarePreviewAccount[]>([])
  const selectedRole = ref<string>()
  const account = computed(() => accounts.value.find((item) => item.role === selectedRole.value))
  const fetching = ref(false)

  async function refreshAccounts(open: boolean) {
    if (!open || fetching.value) return
    fetching.value = true
    try {
      accounts.value = await fetchCarePreviewAccounts()
    } catch {
      accounts.value = []
    } finally {
      if (!account.value) selectedRole.value = undefined
      fetching.value = false
    }
  }
</script>

<style scoped>
  .account-login {
    display: flex;
    gap: 12px;
    padding-top: 20px;
    margin-top: 22px;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .account-login .el-button {
    height: 40px;
  }
</style>
