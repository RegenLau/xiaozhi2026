<template>
  <HealthDialog v-if="ui.service === 'health'" />
  <ShortageDialog v-if="ui.service === 'shortages'" />
  <MessageDialog v-if="ui.service === 'messages'" />
</template>
<script setup lang="ts">
  import { useCare } from '../model'
  import HealthDialog from '../health/HealthDialog.vue'
  import ShortageDialog from '../shortages/ShortageDialog.vue'
  import MessageDialog from '../messages/MessageDialog.vue'
  const { ui } = useCare()
</script>
