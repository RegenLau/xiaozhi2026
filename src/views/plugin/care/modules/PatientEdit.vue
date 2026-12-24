<template>
  <ElDrawer
    class="xz-drawer"
    :model-value="true"
    :title="
      section === '基本档案'
        ? '编辑患者档案'
        : section === '联系信息'
          ? '管理联系人'
          : '编辑病史与过敏'
    "
    size="min(760px,96vw)"
    :close-on-click-modal="false"
    @close="ui.editing = false"
  >
    <div class="xz-body">
      <template v-if="section === '基本档案'">
        <ElForm label-position="top" class="xz-formgrid">
          <ElFormItem label="患者姓名" required
            ><ElInput v-model="form.name" maxlength="24" placeholder="请输入患者姓名"
          /></ElFormItem>
          <ElFormItem label="手机号" required
            ><ElInput v-model="form.phone" maxlength="11" placeholder="请输入 11 位手机号"
          /></ElFormItem>
          <ElFormItem label="性别" required
            ><ElRadioGroup v-model="form.gender"
              ><ElRadio value="男">男</ElRadio><ElRadio value="女">女</ElRadio></ElRadioGroup
            ></ElFormItem
          >
          <ElFormItem label="年龄" required>
            <ElInputNumber
              v-model="form.age"
              :min="0"
              :max="120"
              :precision="0"
              controls-position="right"
            />
            <span class="ml-2">岁</span>
          </ElFormItem>
          <ElFormItem label="管理药师"
            ><ElSelect v-model="form.pharmacist" :disabled="state.scope === '本人管理'"
              ><ElOption
                v-for="s in state.staffByHospital[original.hospitalId]"
                :key="s"
                :value="s" /></ElSelect
          ></ElFormItem>
          <ElFormItem label="首次接诊药师"
            ><ElSelect v-model="form.firstPharmacist"
              ><ElOption
                v-for="s in state.staffByHospital[original.hospitalId]"
                :key="s"
                :value="s" /></ElSelect
          ></ElFormItem>
          <ElFormItem label="关注状态"
            ><ElCheckbox v-model="form.focus">设为重点关注</ElCheckbox></ElFormItem
          >
        </ElForm>
      </template>
      <template v-else-if="section === '联系信息'">
        <div class="xz-split"
          ><b>联系人 {{ form.family.length }} 人</b
          ><ElButton type="primary" plain @click="addFamily">新增联系人</ElButton></div
        >
        <div v-for="(f, i) in form.family" :key="i" class="xz-medicine">
          <div class="xz-line">
            <ElInput v-model="f.name" placeholder="联系人姓名" maxlength="24" />
            <ElSelect
              v-model="f.relation"
              filterable
              allow-create
              default-first-option
              placeholder="关系"
              ><ElOption v-for="r in ['儿子', '女儿', '配偶', '父母', '其他']" :key="r" :value="r"
            /></ElSelect>
            <ElInput v-model="f.phone" maxlength="11" placeholder="手机号" />
          </div>
          <div class="xz-split mt-3">
            <span v-if="f.primary" class="xz-tag blue">主要联系人</span>
            <ElButton v-else link type="primary" @click="mainFamily(i)">设为主要联系人</ElButton>
            <ElButton type="danger" link @click="removeFamily(i)">移除</ElButton></div
          >
        </div>
        <ElEmpty v-if="!form.family.length" description="尚未添加联系人" :image-size="76" />
      </template>
      <template v-else>
        <ElForm label-position="top"
          ><ElFormItem label="诊断信息"
            ><ElInput v-model="form.diagnosis" maxlength="200"
          /></ElFormItem>
          <ElFormItem label="既往史"
            ><ElInput v-model="form.past" maxlength="200" placeholder="选填"
          /></ElFormItem>
        </ElForm>
        <HistoryFields v-model:history="form.history" v-model:allergy="form.allergy" />
      </template>
    </div>
    <template #footer
      ><ElButton @click="ui.editing = false">取消</ElButton>
      <ElButton type="primary" :loading="busy" @click="submit">保存修改</ElButton>
    </template>
  </ElDrawer>
</template>
<script setup lang="ts">
  import HistoryFields from './HistoryFields.vue'
  import { ElMessage } from 'element-plus'
  import { useCare } from '../model'
  const { state, ui, person, busy, save } = useCare()
  const section = ui.editSection
  const original = person(ui.editId)!
  const form = reactive({ ...original, family: original.family.map((f) => ({ ...f })) })
  function mainFamily(index: number) {
    form.family.forEach((f, i) => (f.primary = i === index))
  }
  function addFamily() {
    form.family.push({
      name: '',
      phone: '',
      relation: '',
      primary: !form.family.length,
      bound: false
    })
  }
  function removeFamily(i: number) {
    const primary = form.family[i].primary
    form.family.splice(i, 1)
    if (primary) mainFamily(0)
  }
  async function submit() {
    if (!form.name.trim() || !/^1\d{10}$/.test(form.phone) || form.age == null) {
      return ElMessage.warning('请补全姓名、手机号和年龄')
    }
    if (
      section === '联系信息' &&
      form.family.some((f) => !f.name.trim() || !f.relation.trim() || !/^1\d{10}$/.test(f.phone))
    ) {
      return ElMessage.warning('请补全联系人姓名、关系和手机号')
    }
    if (
      await save(
        'patients/update',
        {
          ...form,
          section,
          birthday: form.age === original.age ? form.birthday : '',
          contact:
            section === '联系信息'
              ? form.family.find((f) => f.primary)?.name || ''
              : original.contact
        },
        section + '已更新'
      )
    )
      ui.editing = false
  }
</script>
