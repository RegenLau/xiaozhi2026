<template>
  <ElDrawer
    class="xz-drawer"
    :model-value="true"
    title="编辑患者档案"
    size="min(760px,96vw)"
    :close-on-click-modal="false"
    @close="ui.editing = false"
  >
    <div class="xz-body">
      <ElTabs v-model="section" class="mt-3">
        <ElTabPane label="基本档案" name="基本档案">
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
            <ElFormItem label="出生日期 / 年龄" required
              ><div class="xz-line"
                ><ElDatePicker
                  v-model="form.birthday"
                  value-format="YYYY-MM-DD"
                  type="date"
                  style="width: 162px"
                  placeholder="出生日期"
                  @change="birthdayChanged" /><ElInputNumber
                  v-model="form.age"
                  :disabled="!!form.birthday"
                  :min="0"
                  :max="120"
                  :precision="0"
                  placeholder="岁"
                  style="width: 102px"
                  controls-position="right" /></div
            ></ElFormItem>
            <ElFormItem label="身份证号"
              ><ElInput v-model="form.document" maxlength="22" placeholder="选填，请勿录入真实证件"
            /></ElFormItem>
            <ElFormItem label="处方编号"
              ><ElInput v-model="form.rx" maxlength="35" placeholder="选填"
            /></ElFormItem>
            <ElFormItem label="管理药师"
              ><ElSelect v-model="form.pharmacist" :disabled="state.scope === '本人管理'"
                ><ElOption v-for="s in state.staff" :key="s" :value="s" /></ElSelect
            ></ElFormItem>
            <ElFormItem label="首次接诊药师"
              ><ElSelect v-model="form.firstPharmacist"
                ><ElOption v-for="s in state.staff" :key="s" :value="s" /></ElSelect
            ></ElFormItem>
            <ElFormItem label="关注状态"
              ><ElCheckbox v-model="form.focus">设为重点关注</ElCheckbox></ElFormItem
            >
          </ElForm>
        </ElTabPane>
        <ElTabPane label="联系人" name="联系人">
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
                ><ElOption
                  v-for="r in ['儿子', '女儿', '配偶', '父母', '其他']"
                  :key="r"
                  :value="r"
              /></ElSelect>
              <ElInput v-model="f.phone" maxlength="11" placeholder="手机号" />
            </div>
            <div class="xz-split mt-3"
              ><div class="xz-line"
                ><ElRadio :model-value="f.primary" :value="true" @change="mainFamily(i)"
                  >主要联系人</ElRadio
                ></div
              ><ElButton type="danger" link @click="removeFamily(i)">移除</ElButton></div
            >
          </div>
          <ElEmpty v-if="!form.family.length" description="尚未添加联系人" :image-size="76" />
        </ElTabPane>
        <ElTabPane label="病史与过敏" name="病史与过敏">
          <ElForm label-position="top"
            ><ElFormItem v-for="(v, k) in fields" :key="k" :label="v">
              <div v-if="k === 'history' || k === 'allergy'" class="xz-line mb-2">
                <ElCheckTag
                  v-for="item in options[k]"
                  :key="item"
                  :checked="values(k).includes(item)"
                  @change="toggle(k, item)"
                  >{{ item }}</ElCheckTag
                >
              </div>
              <ElInput
                v-model="form[k]"
                maxlength="200"
                type="textarea"
                :rows="2"
                :placeholder="'填写' + v" /></ElFormItem
          ></ElForm>
        </ElTabPane>
      </ElTabs>
    </div>
    <template #footer
      ><ElButton @click="ui.editing = false">取消</ElButton>
      <ElButton type="primary" :loading="busy" @click="submit">保存修改</ElButton>
    </template>
  </ElDrawer>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useCare } from '../model'
  const { state, ui, person, busy, save } = useCare()
  const section = ref(ui.archiveTab)
  const original = person(ui.editId)!
  const form = reactive({ ...original, family: original.family.map((f) => ({ ...f })) })
  const fields = {
    diagnosis: '诊断信息',
    history: '慢病史',
    past: '既往病史',
    allergy: '过敏史及反应'
  }
  const options = {
    history: ['高血压', '糖尿病', '冠心病', '高脂血症'],
    allergy: ['青霉素', '头孢类', '磺胺类', '阿司匹林']
  }
  type Field = keyof typeof options
  const values = (k: Field) =>
    form[k]
      .split('、')
      .map((v) => v.trim())
      .filter(Boolean)
  function toggle(k: Field, item: string) {
    form[k] = (
      values(k).includes(item) ? values(k).filter((v) => v !== item) : [...values(k), item]
    ).join('、')
  }
  function birthdayChanged() {
    const b = form.birthday,
      t = state.value.today
    if (b)
      form.age = Number(t.slice(0, 4)) - Number(b.slice(0, 4)) - Number(t.slice(5) < b.slice(5))
  }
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
      section.value = '基本档案'
      return ElMessage.warning('请补全姓名、手机号和年龄')
    }
    if (
      form.family.some((f) => !f.name.trim() || !f.relation.trim() || !/^1\d{10}$/.test(f.phone))
    ) {
      section.value = '联系人'
      return ElMessage.warning('请补全联系人姓名、关系和手机号')
    }
    if (
      await save(
        'patients/update',
        { ...form, contact: form.family.find((f) => f.primary)?.name || '' },
        '患者档案已更新'
      )
    )
      ui.editing = false
  }
</script>
