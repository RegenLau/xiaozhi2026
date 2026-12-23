<template>
  <ElDialog
    :model-value="true"
    title="知情同意记录"
    width="650px"
    align-center
    @close="ui.agreementId = 0"
  >
    <div v-if="p" class="xz-body">
      <div class="xz-callout"
        ><b>{{ p.name }} · {{ p.consentStatus }}</b
        ><p
          >当前协议 {{ current.name }} · V{{ current.version }} ·
          {{ current.enabled ? '启用中' : '已停用' }}</p
        >
        <ElButton link type="primary" @click="version = current.version"
          >查看当前原文</ElButton
        ></div
      >
      <div class="xz-split xz-record" v-for="(s, i) in rows" :key="i"
        ><span
          >{{ s.who }} · {{ s.signer }} · {{ s.status }} {{ s.reason
          }}<small>{{ s.at }} · {{ s.actor }}</small></span
        ><ElButton link type="primary" @click="version = s.version"
          >查看 V{{ s.version }} 原文</ElButton
        ></div
      >
      <small v-if="!rows.length">尚无签署记录</small>
      <div class="xz-medicine mt-4"><AgreementBody :data="selected" /></div
    ></div>
    <template #footer
      ><ElButton @click="ui.agreementId = 0">关闭</ElButton
      ><ElButton v-if="!p?.archived && can(816)" type="primary" @click="edit"
        >更新知情状态</ElButton
      ></template
    >
  </ElDialog>
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  import AgreementBody from './AgreementBody.vue'
  const { can, ui, state, person, editPatient } = useCare()
  const p = computed(() => person(ui.agreementId))
  const current = computed(
    () =>
      state.value.agreements.find((a) => a.version === p.value?.policy) || state.value.agreements[0]
  )
  const rows = computed(() => state.value.signatures.filter((s) => s.patientId === ui.agreementId))
  const version = ref(rows.value[0]?.version || current.value.version)
  const selected = computed(
    () => state.value.agreements.find((a) => a.version === version.value) || current.value
  )
  function edit() {
    editPatient(ui.agreementId)
    ui.agreementId = 0
  }
</script>
