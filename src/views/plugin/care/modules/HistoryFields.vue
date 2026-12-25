<template>
  <ElForm label-position="top" :class="{ 'history-columns': columns }">
    <ElFormItem v-for="(label, key) in labels" :key="key" :label="label">
      <div class="choices">
        <ElCheckTag
          v-for="item in options[key]"
          :key="item"
          :checked="parts(key).includes(item)"
          @change="toggle(key, item)"
          >{{ item }}</ElCheckTag
        >
      </div>
      <ElInput
        v-model="fields[key]"
        type="textarea"
        :rows="2"
        maxlength="200"
        :placeholder="'选择常见项或填写' + label + '，多项用顿号分隔'"
      />
    </ElFormItem>
  </ElForm>
</template>
<script setup lang="ts">
  defineProps<{ columns?: boolean }>()
  const history = defineModel<string>('history', { required: true })
  const allergy = defineModel<string>('allergy', { required: true })
  const fields = reactive({ history, allergy })
  const labels = { history: '慢病史', allergy: '过敏史及反应' }
  const options = {
    history: ['高血压', '糖尿病', '高血脂', '冠心病', '高尿酸'],
    allergy: ['青霉素', '头孢菌素', '磺胺类', '阿司匹林', '他汀类']
  }
  type Field = keyof typeof labels
  const parts = (key: Field) =>
    fields[key]
      .split('、')
      .map((x) => x.trim())
      .filter(Boolean)
  function toggle(key: Field, item: string) {
    const values = parts(key)
    fields[key] = (
      values.includes(item) ? values.filter((v) => v !== item) : [...values, item]
    ).join('、')
  }
</script>
<style scoped>
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 8px;
  }

  .history-columns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 24px;
  }

  .history-columns :deep(.el-form-item) {
    margin-bottom: 0;
  }

  @media (width <= 740px) {
    .history-columns {
      grid-template-columns: 1fr;
      gap: 12px;
    }
  }
</style>
