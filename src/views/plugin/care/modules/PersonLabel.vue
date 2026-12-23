<template>
  <button class="xz-person" type="button" v-if="p" :disabled="!can(802)" @click="showPatient(id)">
    <span :class="['xz-avatar', 'v' + (p.id % 5)]">{{ shortName(p) }}</span>
    <span
      ><b
        >{{ p.name
        }}<ElIcon v-if="p.focus" class="xz-star" aria-label="重点关注"><StarFilled /></ElIcon></b
      ><small v-if="!hideDetail">{{
        detail || (p.gender ? p.gender + ' · ' + p.age + ' 岁' : p.code)
      }}</small></span
    >
  </button>
</template>
<script setup lang="ts">
  import { StarFilled } from '@element-plus/icons-vue'
  import { useCare, shortName } from '../model'
  const props = defineProps<{ id: number; detail?: string; hideDetail?: boolean }>()
  const { can, person, showPatient } = useCare()
  const p = computed(() => person(props.id))
</script>
