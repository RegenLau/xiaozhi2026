<template>
  <article :class="fromPatient ? 'from-patient' : 'from-xiaozhi'">
    <span v-if="fromPatient" class="xz-avatar v2" aria-hidden="true">{{ patientName[0] }}</span>
    <span
      v-else
      :class="['xz-avatar', record.type === '未响应' ? 'v3' : 'v1']"
      role="img"
      aria-label="小智"
    >
      <ArtSvgIcon icon="ri:robot-2-line" class="robot" />
    </span>
    <div class="message">
      <div class="xz-line meta">
        <b>{{ record.type }}</b>
        <span class="xz-muted">{{ record.at.slice(0, 16) }}</span>
        <span v-if="detailed && record.status === '待跟进'" class="xz-tag orange">待关注</span>
      </div>
      <p>{{ record.text }}</p>
      <small v-if="detailed">{{
        [record.source, record.deviceCode].filter(Boolean).join(' · ')
      }}</small>
    </div>
  </article>
</template>
<script setup lang="ts">
  import type { Conversation } from '../api'

  const props = defineProps<{ record: Conversation; patientName: string; detailed?: boolean }>()
  const fromPatient = computed(() => props.record.type === '患者聊天')
</script>
<style scoped>
  article {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 10px 0;
  }

  .robot {
    font-size: 21px;
  }

  .message {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: flex-start;
    min-width: 0;
    max-width: min(80%, 44rem);
    overflow-wrap: anywhere;
  }

  .meta {
    flex-wrap: wrap;
    gap: 4px 10px;
  }

  p {
    padding: 8px 13px;
    line-height: 1.65;
    color: var(--xz-ink);
    white-space: pre-wrap;
    background: var(--xz-pale);
    border-radius: 3px 12px 12px;
  }

  .from-patient p {
    background: color-mix(in srgb, var(--xz-green) 9%, var(--xz-bg));
  }

  .from-xiaozhi,
  .from-xiaozhi .meta {
    flex-direction: row-reverse;
  }

  .from-xiaozhi .message {
    align-items: flex-end;
  }

  .from-xiaozhi p {
    border-radius: 12px 3px 12px 12px;
  }
</style>
