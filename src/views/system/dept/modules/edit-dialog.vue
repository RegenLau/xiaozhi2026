<template>
  <ElDialog
    v-model="visible"
    :title="adding ? '新增医院' : '编辑医院'"
    width="min(520px, 92vw)"
    align-center
    :close-on-click-modal="false"
  >
    <ElForm ref="form" :model="fields" label-width="90px" @submit.prevent="submit">
      <ElFormItem
        label="医院名称"
        prop="name"
        :rules="[{ required: true, message: '请输入医院名称' }]"
      >
        <ElInput v-model.trim="fields.name" placeholder="请输入医院全称" maxlength="80" />
      </ElFormItem>
      <ElFormItem
        label="医院编码"
        prop="code"
        :rules="[{ required: true, message: '请输入医院编码' }]"
      >
        <ElInput v-model.trim="fields.code" placeholder="请输入唯一编码" maxlength="30" />
      </ElFormItem>
      <ElFormItem label="联系人"
        ><ElInput v-model.trim="fields.contact" maxlength="32"
      /></ElFormItem>
      <ElFormItem label="联系电话"
        ><ElInput v-model.trim="fields.phone" maxlength="32"
      /></ElFormItem>
      <ElFormItem label="状态"><SaRadio v-model="fields.status" dict="data_status" /></ElFormItem>
      <ElAlert
        v-if="fields.status !== 1"
        type="warning"
        :closable="false"
        title="停用后，本院所有账号将无法访问后台。患者和设备归属保留。"
      />
      <ElFormItem label="备注" class="mt-4"
        ><ElInput type="textarea" v-model="fields.remark" maxlength="200"
      /></ElFormItem>
    </ElForm>
    <template #footer
      ><ElButton @click="visible = false">取消</ElButton
      ><ElButton type="primary" :loading="busy" @click="submit">保存</ElButton></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import type { FormInstance } from 'element-plus'
  import api from '@/api/system/dept'
  const props = defineProps<{ dialogType: string; data?: Record<string, any> }>()
  const emit = defineEmits<{ success: [] }>()
  const visible = defineModel<boolean>()
  const adding = computed(() => props.dialogType === 'add')
  const form = ref<FormInstance>()
  const busy = ref(false)
  const fields = reactive({ name: '', code: '', phone: '', contact: '', remark: '', status: 1 })
  watch(visible, (open) => {
    if (!open) return
    const row = adding.value ? undefined : props.data
    Object.assign(fields, {
      name: row?.name || '',
      code: row?.code || '',
      phone: row?.phone || '',
      contact: row?.contact || '',
      remark: row?.remark || '',
      status: row?.status ?? 1
    })
    form.value?.clearValidate()
  })
  async function submit() {
    if (busy.value || !(await form.value?.validate().catch(() => false))) return
    busy.value = true
    try {
      if (adding.value) await api.save(fields)
      else await api.update({ ...fields, id: props.data?.id })
      ElMessage.success('医院信息已保存')
      visible.value = false
      emit('success')
    } finally {
      busy.value = false
    }
  }
</script>
