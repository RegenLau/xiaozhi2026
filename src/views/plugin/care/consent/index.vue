<template>
  <CareFrame title="知情同意书设置">
    <template #actions
      ><ElButton @click="preview = current">预览当前版本</ElButton>
      <ElButton type="primary" @click="edit">{{
        state.draftAgreement ? '继续编辑草稿' : '新建版本'
      }}</ElButton></template
    >
    <div class="xz-body protocol-layout">
      <section class="xz-box">
        <div class="xz-split"
          ><h2>当前协议</h2
          ><ElSwitch
            :model-value="current.enabled"
            :loading="busy"
            :active-text="current.enabled ? '已启用' : '已停用'"
            @change="toggle"
        /></div>
        <p class="xz-hint mb-4">{{ current.publisher }} · {{ current.published }} 发布</p>
        <AgreementBody :data="current" />
      </section>
      <div>
        <section class="xz-box">
          <div class="xz-split"
            ><h2>患者确认进度</h2><small>管理中 {{ active.length }} 人</small></div
          >
          <div class="consent-meter"
            ><b>{{ rate }}%</b><ElProgress :percentage="rate" :stroke-width="8" :show-text="false"
          /></div>
          <div
            class="xz-split xz-record"
            v-for="status in ['已确认', '待确认', '已撤回']"
            :key="status"
          >
            <span>{{ status }}</span
            ><ElButton
              link
              type="primary"
              @click="go('patients', { consent: status, archive: '管理中' })"
              >{{ total(status) }} 人 ›</ElButton
            ></div
          >
        </section>
        <section class="xz-box mt-4">
          <h2>版本记录</h2>
          <button v-if="state.draftAgreement" class="xz-split xz-record w-full" @click="edit"
            ><b>V{{ state.draftAgreement.version }}</b
            ><span class="xz-tag orange">草稿</span></button
          >
          <div class="xz-split xz-record" v-for="a in state.agreements" :key="a.version"
            ><div
              ><b>V{{ a.version }}</b> {{ a === current ? '当前版本' : '历史版本'
              }}<small>{{ a.published }} · {{ a.publisher }}</small></div
            ><ElButton type="primary" link @click="preview = a">原文</ElButton></div
          >
        </section></div
      ></div
    >
    <ElDialog
      v-if="form"
      :model-value="true"
      :title="state.draftAgreement ? '编辑草稿' : '新建协议版本'"
      class="xz-archive"
      width="730px"
      align-center
      :close-on-click-modal="false"
      :before-close="cancel"
    >
      <div class="xz-body"
        ><ElForm label-position="top">
          <div class="xz-formgrid">
            <ElFormItem label="协议名称" required
              ><ElInput maxlength="60" v-model="form.name"
            /></ElFormItem>
            <ElFormItem label="版本号" required
              ><ElInput maxlength="24" v-model.trim="form.version" placeholder="填写新的唯一版本号"
            /></ElFormItem>
            <ElFormItem label="适用端" required
              ><ElCheckboxGroup v-model="form.ends"
                ><ElCheckbox value="患者端">患者端</ElCheckbox
                ><ElCheckbox value="家属端">家属端</ElCheckbox></ElCheckboxGroup
              ></ElFormItem
            >
            <ElFormItem label="适用设备" required
              ><ElCheckboxGroup v-model="form.devices"
                ><ElCheckbox value="小智音箱">小智音箱</ElCheckbox
                ><ElCheckbox value="智慧药盒">智慧药盒</ElCheckbox></ElCheckboxGroup
              ></ElFormItem
            >
          </div>
          <ElFormItem label="协议摘要"
            ><ElInput
              type="textarea"
              :rows="2"
              v-model="form.summary"
              maxlength="350"
              show-word-limit
          /></ElFormItem>
          <div class="xz-label">协议正文</div>
          <SaEditor
            v-model="form.body"
            height="330px"
            :toolbar-keys="[
              'headerSelect',
              'bold',
              'italic',
              'underline',
              'fontFamily',
              'fontSize',
              'lineHeight',
              'bulletedList',
              'numberedList',
              'undo',
              'redo'
            ]"
          />
          <div class="xz-callout mt-3">
            <b>与 V{{ current.version }} 相比</b>
            <p>{{
              changes.length ? '变更了' + changes.join('、') : '尚未修改协议内容或适用范围'
            }}</p>
            <small>{{ impact }}。保存草稿不影响现有授权。</small>
            <p v-if="!form.enabled" class="xz-warn">新版本发布后为停用状态。</p>
          </div>
          <div class="xz-split mt-4"
            ><ElSwitch v-model="form.enabled" active-text="发布后启用" /><ElButton
              link
              type="primary"
              @click="preview = form"
              >预览排版</ElButton
            ></div
          >
        </ElForm></div
      >
      <template #footer
        ><ElButton @click="cancel">取消</ElButton
        ><ElButton :loading="busy" @click="submit('draft')">保存草稿</ElButton
        ><ElButton type="primary" :loading="busy" @click="submit('publish')"
          >发布新版本</ElButton
        ></template
      >
    </ElDialog>
    <ElDialog
      v-if="preview"
      :model-value="true"
      title="协议预览"
      class="xz-archive"
      width="610px"
      align-center
      @close="preview = undefined"
      ><div class="xz-body"><AgreementBody :data="preview" /></div
    ></ElDialog>
  </CareFrame>
</template>
<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useCarePage, confirmAction } from '../model'
  import type { Agreement } from '../api'
  import CareFrame from '../modules/CareFrame.vue'
  import AgreementBody from '../modules/AgreementBody.vue'
  defineOptions({ name: 'CareConsent' })
  const { state, linked, save, busy, go } = useCarePage()
  const active = computed(() => state.value.patients.filter((p) => !p.archived))
  const total = (status: string) => active.value.filter((p) => p.consentStatus === status).length
  const rate = computed(() =>
    active.value.length ? Math.round((total('已确认') * 100) / active.value.length) : 0
  )
  const current = computed(() => state.value.agreements[0])
  const preview = ref<Agreement>(),
    form = ref<Agreement>()
  function bodyHtml(source: Agreement) {
    if (source.rich) return source.body
    return source.body
      .split('\n')
      .map((s) => {
        const element = document.createElement(s.startsWith('## ') ? 'h3' : 'p')
        s.replace(/^## /, '')
          .replace(/^- /, '• ')
          .split('**')
          .forEach((part, i) => {
            if (i % 2) {
              const strong = document.createElement('strong')
              strong.textContent = part
              element.append(strong)
            } else element.append(part)
          })
        return element.outerHTML
      })
      .join('')
  }
  function changedFields(source: Agreement) {
    const candidate = form.value
    if (!candidate) return []
    const fields = []
    const equal = (a: string[], b: string[]) =>
      a.length === b.length && a.every((v) => b.includes(v))
    if (source.name !== candidate.name) fields.push('协议名称')
    if (!equal(source.devices, candidate.devices)) fields.push('适用设备')
    if (!equal(source.ends, candidate.ends)) fields.push('适用端')
    if ((source.summary || '') !== (candidate.summary || '')) fields.push('摘要')
    if (bodyHtml(source) !== candidate.body) fields.push('正文')
    if (source.enabled !== candidate.enabled) fields.push('启用状态')
    return fields
  }
  const changes = computed(() => changedFields(current.value))
  async function cancel() {
    const draft = state.value.draftAgreement
    if (
      (changedFields(draft || current.value).length ||
        form.value?.version !== (draft?.version || '')) &&
      !(await confirmAction(
        '未保存的修改会丢失。可返回编辑并保存草稿。',
        '放弃本次修改？',
        '放弃修改'
      ))
    )
      return
    form.value = undefined
  }
  const impact = computed(() => {
    const a = form.value
    if (!a) return ''
    const affected = state.value.patients.filter((p) => {
      const ds = linked(p.id)
      return ds.length
        ? ds.some((d) => a.devices.includes(d.kind === '音箱' ? '小智音箱' : '智慧药盒'))
        : a.devices.length === 2
    })
    const people = a.ends.includes('患者端') ? affected.filter((p) => p.consent).length : 0
    const family = a.ends.includes('家属端')
      ? affected.flatMap((p) => p.family.filter((f) => f.bound && f.authorized)).length
      : 0
    return '发布后需重新确认 · 患者 ' + people + ' 人，家属 ' + family + ' 人'
  })
  function edit() {
    const source = state.value.draftAgreement || current.value
    form.value = {
      ...source,
      rich: true,
      body: bodyHtml(source),
      version: state.value.draftAgreement?.version || '',
      devices: [...source.devices],
      ends: [...source.ends]
    }
  }
  async function toggle(enabled: string | number | boolean) {
    if (
      !enabled &&
      !(await confirmAction(
        '停用后暂停签署和面向患者、家属的新消息推送，保留已签记录。',
        '停用协议',
        '确认停用'
      ))
    )
      return
    await save('consent/manage', { action: 'toggle', enabled: !!enabled }, '协议启用状态已更新')
  }
  async function submit(action: 'publish' | 'draft') {
    if (
      !form.value?.name.trim() ||
      !form.value.version ||
      !form.value.body.replace(/<[^>]*>/g, '').trim() ||
      !form.value.devices.length ||
      !form.value.ends.length
    )
      return ElMessage.warning('请补全协议名称、版本号、适用范围和正文')
    if (state.value.agreements.some((a) => a.version === form.value?.version))
      return ElMessage.warning('该版本已发布，请填写新的版本号')
    if (
      action === 'publish' &&
      !(await confirmAction(
        (changes.value.length ? '变更了' + changes.value.join('、') + '。' : '协议内容未变。') +
          impact.value +
          '。对应提醒将受授权限制。',
        '发布 V' + form.value.version,
        '确认发布'
      ))
    )
      return
    if (
      await save(
        'consent/manage',
        { action, template: form.value },
        action === 'draft' ? '草稿已保存' : '新版本已发布'
      )
    )
      form.value = undefined
  }
</script>
<style scoped>
  .consent-meter {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px 0 4px;
  }
  .consent-meter b {
    font-size: 26px;
    color: var(--xz-blue);
  }
  .consent-meter :deep(.el-progress) {
    flex: 1;
  }
  .protocol-layout {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(310px, 1fr);
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 990px) {
    .protocol-layout {
      grid-template-columns: 1fr;
    }
  }
</style>
