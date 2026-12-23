<template>
  <section class="patient-pane xz-box">
    <aside>
      <div class="choose">
        <div class="xz-split"
          ><h2>选择患者</h2><small>{{ people.length }} 位</small></div
        >
        <ElInput
          v-model.trim="keyword"
          placeholder="姓名、手机、处方或设备号"
          :prefix-icon="Search"
          clearable
        />
      </div>
      <div class="patient-options">
        <button v-for="p in people" :key="p.id" :aria-pressed="p.id === id" @click="select(p.id)">
          <span class="xz-split"
            ><b
              >{{ p.name }} <span class="xz-muted">{{ p.age ? p.age + ' 岁' : '' }}</span></b
            >
            <span
              v-if="can(805)"
              :class="[
                'xz-dot',
                !primary(p.id) ? 'gray' : primary(p.id)?.online ? 'green' : 'orange'
              ]"
              >{{ !primary(p.id) ? '未绑定' : primary(p.id)?.online ? '在线' : '离线' }}</span
            >
          </span>
          <small v-if="p.rx || p.archived">{{
            [p.rx, p.archived ? '已归档' : ''].filter(Boolean).join(' · ')
          }}</small>
          <div class="summary"><slot name="summary" :patient="p" /></div>
        </button>
        <ElEmpty v-if="!people.length" :image-size="60" description="没有匹配患者" />
      </div>
    </aside>
    <div class="patient-content">
      <div v-if="selected" v-show="inResults" :inert="!inResults">
        <div class="xz-split banner">
          <div class="xz-line">
            <span :class="['xz-avatar', 'v' + (selected.id % 5)]">{{ selected.name[0] }}</span>
            <div
              ><h2
                >{{ selected.name }}
                <span class="xz-muted">{{
                  [selected.gender, selected.age ? selected.age + ' 岁' : '', selected.rx]
                    .filter(Boolean)
                    .join(' · ')
                }}</span></h2
              >
              <small v-if="can(802)">{{
                [
                  selected.pharmacist ? '管理药师 ' + selected.pharmacist : '',
                  selected.diagnosis,
                  selected.allergy ? '过敏史 ' + selected.allergy : ''
                ]
                  .filter(Boolean)
                  .join(' · ')
              }}</small>
            </div>
          </div>
          <div class="xz-line"
            ><slot name="actions" :patient="selected" /><ElButton
              v-if="can(802)"
              link
              type="primary"
              @click="showPatient(id)"
              >患者档案 ›</ElButton
            ></div
          >
        </div>
        <slot :patient="selected" />
      </div>
      <ElEmpty
        v-if="!inResults"
        :description="people.length ? '请从左侧选择患者' : keyword ? '没有匹配患者' : '暂无患者'"
      />
    </div>
  </section>
</template>
<script setup lang="ts">
  import { matchesPatient } from '../services'
  import { Search } from '@element-plus/icons-vue'
  import { useCare } from '../model'
  const { state, can, primary, showPatient, grid } = useCare()
  const route = useRoute(),
    router = useRouter()
  const props = defineProps<{ includeArchived?: boolean; order?: number[] }>()
  const keyword = toRef(grid, 'keyword')
  const candidates = computed(() => {
    const rows = state.value.patients.filter((p) => props.includeArchived || !p.archived)
    if (props.order) {
      const ranks = new Map(props.order.map((id, i) => [id, i]))
      rows.sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity))
    }
    return rows
  })
  const id = computed(() =>
    route.query.patientId === undefined
      ? candidates.value[0]?.id || 0
      : Number(route.query.patientId)
  )
  const selected = computed(() => candidates.value.find((p) => p.id === id.value))
  const people = computed(() =>
    candidates.value.filter((p) => matchesPatient(state.value, p, keyword.value))
  )
  // 隐藏不匹配的详情，保留工作区和它的未保存修改拦截器。
  const inResults = computed(() => people.value.some((p) => p.id === id.value))
  watch(inResults, (show) => {
    if (!show) emit('hidden')
  })
  const emit = defineEmits<{ hidden: [] }>()
  function select(patientId: number) {
    if (patientId !== id.value)
      router.replace({ path: route.path, query: { ...route.query, patientId, date: undefined } })
  }
</script>
<style scoped>
  .patient-pane {
    padding: 0;
    display: grid;
    grid-template-columns: clamp(238px, 20vw, 300px) minmax(0, 1fr);
    min-height: 610px;
    overflow: hidden;
  }
  aside {
    border-right: 1px solid var(--xz-line);
  }
  .choose {
    display: grid;
    gap: 14px;
    padding: 20px 18px 16px;
  }
  .patient-options {
    max-height: max(500px, calc(100vh - 285px));
    overflow: auto;
    padding: 0 10px 14px;
  }
  .patient-options button {
    display: block;
    width: 100%;
    padding: 13px 12px;
    text-align: left;
    border-radius: 8px;
    border: 1px solid transparent;
    overflow-wrap: anywhere;
  }
  .patient-options button:hover {
    background: var(--xz-pale);
  }
  .patient-options button[aria-pressed='true'] {
    background: color-mix(in srgb, var(--xz-blue) 6%, var(--xz-bg));
    border-color: color-mix(in srgb, var(--xz-blue) 22%, var(--xz-line));
  }
  .patient-options button[aria-pressed='true'] b {
    color: var(--xz-blue);
  }
  .summary {
    margin-top: 6px;
    font-size: 13px;
  }
  .patient-content {
    padding: 20px 24px;
    min-width: 0;
  }
  .banner {
    padding-bottom: 17px;
    border-bottom: 1px solid var(--xz-line);
    flex-wrap: wrap;
  }
  .banner .xz-avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
  }
  .banner .xz-muted {
    font-weight: 400;
  }
  @media (max-width: 980px) {
    .patient-pane {
      grid-template-columns: 210px minmax(0, 1fr);
    }
    .patient-content {
      padding: 16px;
    }
  }
</style>
