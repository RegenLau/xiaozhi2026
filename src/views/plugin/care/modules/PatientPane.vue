<template>
  <section
    class="patient-pane xz-box"
    :class="{ 'plan-pane': scrollContent, 'with-heading': backTitle }"
  >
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
      <div ref="options" class="patient-options">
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
          <small v-if="state.platform" class="xz-muted block">{{
            hospitalName(p.hospitalId)
          }}</small>
          <div class="summary"><slot name="summary" :patient="p" /></div>
        </button>
        <ElEmpty v-if="!people.length" :image-size="60" description="没有匹配患者" />
      </div>
    </aside>
    <div class="patient-content">
      <div v-if="selected" v-show="inResults" :inert="!inResults" class="selected-pane">
        <div class="xz-split banner">
          <div class="xz-line">
            <span :class="['xz-avatar', 'v' + (selected.id % 5)]">{{ selected.name[0] }}</span>
            <div
              ><h2
                ><button
                  type="button"
                  class="profile-link"
                  v-if="linkName && can(802)"
                  title="查看患者档案"
                  @click="profile(id)"
                  >{{ selected.name }}</button
                >
                <template v-else>{{ selected.name }}</template>
                <span class="xz-muted">{{
                  [selected.gender, selected.age ? selected.age + ' 岁' : '']
                    .filter(Boolean)
                    .join(' · ')
                }}</span></h2
              >
              <small v-if="state.platform" class="mr-3">{{
                hospitalName(selected.hospitalId)
              }}</small>
              <small v-if="can(802) && selected.pharmacist"
                >管理药师 {{ selected.pharmacist }}</small
              >
            </div>
          </div>
          <div class="xz-line"
            ><slot name="actions" :patient="selected" /><ElButton
              v-if="can(802) && !linkName"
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
  const { state, hospitalName, can, primary, showPatient, profile, grid, backTitle } = useCare()
  const route = useRoute(),
    router = useRouter()
  const props = defineProps<{ linkName?: boolean; scrollContent?: boolean; order?: number[] }>()
  const keyword = toRef(grid, 'keyword')
  const candidates = computed(() => {
    const rows = state.value.patients.filter((p) => !p.archived)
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
  const options = ref<HTMLElement>()
  function revealSelected() {
    const list = options.value
    const item = list?.querySelector<HTMLElement>('button[aria-pressed="true"]')
    if (!list || !item) return
    const bounds = list.getBoundingClientRect()
    const row = item.getBoundingClientRect()
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom
  }
  onMounted(revealSelected)
  watch([id, keyword, inResults], revealSelected, { flush: 'post' })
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
    display: grid;
    grid-template-columns: clamp(238px, 20vw, 300px) minmax(0, 1fr);
    min-height: 610px;
    padding: 0;
    overflow: hidden;
  }

  .profile-link {
    margin-right: 6px;
    font: inherit;
    color: var(--xz-blue);
  }

  .profile-link:hover {
    text-decoration: underline;
  }

  .plan-pane {
    grid-template-rows: minmax(0, 1fr);
    height: max(440px, calc(100dvh - 132px));
    min-height: 0;
  }

  .plan-pane.with-heading {
    height: max(440px, calc(100dvh - 180px));
  }

  .plan-pane aside {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .plan-pane .patient-options {
    min-height: 0;
    max-height: none;
    overflow-y: auto;
  }

  .plan-pane .patient-content {
    min-height: 0;
    padding-block: 0;
  }

  .plan-pane .selected-pane {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .plan-pane .banner {
    flex: none;
    padding-top: 18px;
  }

  .banner > .xz-line:first-child {
    flex: 1;
    min-width: 205px;
    overflow-wrap: anywhere;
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
    padding: 0 10px 14px;
    overflow: auto;
  }

  .patient-options button {
    display: block;
    width: 100%;
    padding: 13px 12px;
    text-align: left;
    overflow-wrap: anywhere;
    border: 1px solid transparent;
    border-radius: 8px;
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
    min-width: 0;
    padding: 20px 24px;
  }

  .banner {
    flex-wrap: wrap;
    padding-bottom: 17px;
    border-bottom: 1px solid var(--xz-line);
  }

  .banner .xz-avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
  }

  .banner .xz-muted {
    font-weight: 400;
  }

  @media (width <= 980px) {
    .patient-pane {
      grid-template-columns: 210px minmax(0, 1fr);
    }

    .patient-content {
      padding: 16px;
    }
  }
</style>
