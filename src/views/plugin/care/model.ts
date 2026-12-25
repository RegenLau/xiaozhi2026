import { ElMessage, ElMessageBox } from 'element-plus'
import {
  overview,
  change,
  type Action,
  type Payload,
  type CareState,
  type Task,
  type Device,
  type Medicine,
  type Person,
  type Plan
} from './api'
import type { InjectionKey } from 'vue'
import './care.scss'

export const needsReview = (s: string) => ['待核实', '待跟进'].includes(s)
export const needsTaskAction = (t: Task) => needsReview(t.status) || !!t.followOpen
export const editableTask = (t: Task, state: CareState) =>
  ['待提醒', '已暂停'].includes(t.status) &&
  (t.date > state.today || (t.date === state.today && t.time > state.clock))
export const planSyncStatuses = ['已同步', '待同步', '同步失败', '无设备', '下发中', '等待回执']
export const hasDeliveryIssue = (t: Task) =>
  ['待同步', '同步失败', '发送失败', '设备离线', '无设备', '下发中', '等待回执'].includes(
    t.delivery
  )
export const taskColors: Record<string, string> = {
  待核实: 'red',
  待跟进: 'orange',
  待提醒: 'blue',
  已服用: 'green',
  未服用: 'gray',
  已暂停: 'gray'
}
export const displayDay = (s: string) => {
  const date = new Date(s + 'T12:00:00')
  return date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
}
export const maskPhone = (s: string) => s.replace(/^(\d{3})\d{4}/, '$1****')
export const deviceName = (d?: Pick<Device, 'kind'>) => (d ? '小智音箱' : '未绑定')
export const availableForIntake = (d?: Device) => !!d?.hospitalId && !d.patientId && !d.mini
export const shortName = (p: Person) => p.name.slice(0, 1)
export async function confirmAction(msg: string, title: string, button = '确认') {
  try {
    await ElMessageBox.confirm(msg, title, {
      confirmButtonText: button,
      cancelButtonText: '取消',
      type: 'warning',
      closeOnClickModal: false
    })
    return true
  } catch {
    return false
  }
}
const destinations: Record<string, string> = {
  'dashboard/console': '工作台',
  patients: '患者管理',
  plans: '提醒方案',
  devices: '设备管理',
  conversations: '对话记录'
}
type Origin = {
  url: string
  title: string
  filters: Record<string, unknown>
  keyword: string
  view: string
  page: number
  size: number
  scroll: number
}
const trail = new Map<string, Origin>()
let trailSeq = 0
// crypto.randomUUID 仅在安全上下文可用，局域网 HTTP 需降级生成本地导航键。
function createTrailKey() {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = crypto.getRandomValues(new Uint8Array(16))
      bytes[6] = (bytes[6] & 0x0f) | 0x40
      bytes[8] = (bytes[8] & 0x3f) | 0x80
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    }
  }
  return `${Date.now().toString(36)}-${(++trailSeq).toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
function scrollContainer() {
  const main = document.getElementById('app-main')
  return main && getComputedStyle(main).overflowY !== 'visible' ? main : document.scrollingElement
}
export const drugKey = (m: Pick<import('./api').Medicine, 'name' | 'spec' | 'maker' | 'pack'>) =>
  [m.name, m.spec || '', m.maker || '', m.pack || ''].join('|')
export function lowStock(state: CareState, plan: Plan, med: Medicine) {
  return (
    plan.start <= state.today &&
    plan.end >= state.today &&
    med.remaining != null &&
    med.unit === med.stockUnit &&
    med.remaining <= parseFloat(med.dose) * med.times.length * 3 &&
    !state.shortages.some((r) => r.planId === plan.id && r.key === drugKey(med))
  )
}
export function useCarePage() {
  const route = useRoute()
  const router = useRouter()
  const snapshot = shallowRef<CareState>()
  const error = ref(false)
  const busy = ref(false)
  const loading = ref(false)
  const date = ref(String(route.query.date || ''))
  let counter = 0
  const state = computed(() => snapshot.value!)
  const returnPoint = computed(() => trail.get(String(route.query.fromKey || '')))
  const backTitle = computed(
    () =>
      returnPoint.value?.title ||
      (route.path === '/patients' && route.query.profile ? destinations.patients : '')
  )
  const resume = computed(() => trail.get(String(route.query.resume || '')))
  const restored = resume.value
  const hospitalFilter = ref(Number(route.query.hospitalId) || undefined)
  const hospitalName = (id: number) =>
    state.value.hospitals.find((h) => h.id === id)?.name || '未归属'
  const chooseFor = ref<'' | '患者' | '设备'>('')
  async function selectHospital(id?: number) {
    hospitalFilter.value = id || undefined
    grid.page = 1
    await router.replace({ query: { ...route.query, hospitalId: hospitalFilter.value } })
    await refresh()
  }
  const grid = reactive({
    filters: restored?.filters || ({} as Record<string, unknown>),
    keyword: restored?.keyword || '',
    view: restored?.view || String(route.query.view || 'list'),
    page: restored?.page || 1,
    size: restored?.size || 10,
    loading: false
  })
  // 同路由切回列表时组件不会重新挂载，跨模块返回时则要等首批表格数据完成渲染。
  let positioned: Origin | undefined
  watchPostEffect((onCleanup) => {
    const target = resume.value
    if (!target?.scroll || target === positioned || !snapshot.value || grid.loading) return
    const frame = requestAnimationFrame(() => {
      positioned = target
      scrollContainer()?.scrollTo({ top: target.scroll })
    })
    onCleanup(() => cancelAnimationFrame(frame))
  })
  function back() {
    const origin = returnPoint.value
    if (!origin) return router.replace('/patients')
    const resolved = router.resolve(origin.url)
    return router.push({
      path: resolved.path,
      query: { ...resolved.query, resume: String(route.query.fromKey) }
    })
  }
  const ui = reactive({
    testDevice: 0,
    memoryDevice: 0,
    stockId: 0,
    medKey: '',
    stockPlan: 0,
    service: '' as '' | 'health' | 'shortages' | 'messages',
    itemId: 0,
    subject: 0,
    relatedTask: '',
    drug: '',
    drawer: false,
    drawerTab: '档案',
    patientId: 0,
    intake: null as { deviceId: number } | null,
    editing: false,
    editId: 0,
    replaceId: 0,
    bind: false,
    bindId: 0,
    deviceId: 0,
    deviceForm: false,
    deviceDetail: false,
    taskId: '',
    taskType: '',
    plan: false,
    single: undefined as number | undefined,
    planId: 0,
    draftId: 0,
    routineId: 0,
    importType: '' as '' | '患者' | '设备',
    editSection: '基本档案' as '基本档案' | '病史与过敏' | '联系信息',
    planPatient: 0,
    preselected: 0
  })
  async function refresh(day?: string) {
    const token = ++counter
    loading.value = true
    try {
      const data = await overview(
        day ?? date.value,
        Number(route.query.profile) || undefined,
        hospitalFilter.value
      )
      if (token !== counter) return
      date.value = data.date
      snapshot.value = data
      error.value = false
    } catch {
      if (token === counter) error.value = true
    } finally {
      if (token === counter) loading.value = false
    }
  }
  async function save<T extends Action>(path: T, body: Payload<T>, message: string) {
    if (busy.value || loading.value) return
    busy.value = true
    try {
      const result = await change(
        path,
        body,
        state.value.revision,
        state.value.date,
        hospitalFilter.value
      )
      date.value = result.date
      snapshot.value = result
      ElMessage.success(message)
      return result
    } catch {
      return undefined
    } finally {
      busy.value = false
    }
  }
  // 只在等待设备反馈时静默读取，不覆盖正在保存、切换日期或其他人已修改的档案。
  const pendingSync = computed(() =>
    snapshot.value?.plans
      .filter((p) => p.end >= state.value.today && (p.sync === '下发中' || p.sync === '等待回执'))
      .map((p) => p.id + '/' + p.sync)
      .join(',')
  )
  watch([pendingSync, busy, loading], ([pending, writing, reading], _, cleanup) => {
    if (!pending || writing || reading) return
    let stopped = false
    let attempts = 0
    let timer = window.setTimeout(checkStatus, 1100)
    cleanup(() => {
      stopped = true
      clearTimeout(timer)
    })
    async function checkStatus() {
      const current = snapshot.value
      try {
        const result = await overview(current?.date, undefined, hospitalFilter.value)
        if (stopped || current !== snapshot.value || current?.revision !== result.revision) return
        snapshot.value = result
      } catch {
        // 请求错误由 HTTP 层提示，保留最近一次返回的状态。
      }
      if (!stopped && ++attempts < 5) timer = window.setTimeout(checkStatus, 1100)
    }
  })
  const person = (id: number) => state.value.patients.find((p) => p.id === id)
  const device = (id: number) => state.value.devices.find((d) => d.id === id)
  const linked = (id: number) => state.value.devices.filter((d) => d.patientId === id)
  const schedules = (id: number) =>
    state.value.plans
      .filter((p) => p.patientId === id && p.end >= state.value.today)
      .sort((a, b) => a.start.localeCompare(b.start))
  // 整体方案编辑最近一次排定的版本，今日用药仍按实际生效日期取任务。
  const latestPlan = (id: number) => schedules(id).at(-1)
  function prescriptionStatus(record: import('./api').Prescription) {
    if (record.storedOnly) return '仅存档'
    const plan = schedules(record.patientId).find((v) => v.rx === record.number)
    return plan ? (plan.start > state.value.today ? '明日生效' : '当前方案') : ''
  }
  const prescriptionsFor = (id: number) =>
    state.value.prescriptions
      .filter((r) => r.patientId === id)
      .sort((a, b) => b.at.localeCompare(a.at))
  const tasksFor = (id: number) => state.value.tasks.filter((t) => t.patientId === id)
  const primary = (id: number) => device(person(id)?.primary || 0)
  function showPatient(id: number, tab = '档案') {
    if (route.path === '/patients' && !route.query.profile) return profile(id)
    Object.assign(ui, { patientId: id, drawerTab: tab, drawer: true })
  }
  async function startIntake(deviceId = 0) {
    if (state.value.platform && !state.value.hospitalId) {
      if (!deviceId) {
        chooseFor.value = '患者'
        return
      }
      await selectHospital(device(deviceId)?.hospitalId)
      if (error.value) return
    }
    if (deviceId && !availableForIntake(device(deviceId))) {
      ElMessage.warning('该音箱已不可用，请重新选择未绑定的音箱')
      return
    }
    if (!state.value.staff.length) {
      ElMessage.warning('请先为本院开通药师或医院管理员账号')
      return
    }
    ui.intake = { deviceId }
  }
  function editPatient(id: number, section: typeof ui.editSection = '基本档案') {
    Object.assign(ui, { editing: true, editId: id, editSection: section })
  }
  function binding(id: number, preselected = 0) {
    Object.assign(ui, { replaceId: 0, bind: true, bindId: id, preselected })
  }
  function showDevice(id: number) {
    Object.assign(ui, { deviceId: id, deviceDetail: true })
  }
  function editDevice(id = 0) {
    if (!id && state.value.platform && !state.value.hospitalId) {
      chooseFor.value = '设备'
      return
    }
    Object.assign(ui, { deviceId: id, deviceForm: true })
  }
  function showTask(t: Task, taskType = 'detail') {
    Object.assign(ui, { taskId: t.id, taskType })
  }
  function planFor(id = 0, plan?: Plan, draftId = 0, single?: number) {
    Object.assign(ui, { single, plan: true, draftId, planId: plan?.id || 0, planPatient: id })
  }
  function patientPlan(id: number) {
    return {
      label: '提醒方案',
      open: () => go('plans', { patientId: id, mode: 'plan' })
    }
  }
  function go(path: string, query: Record<string, string | number> = {}) {
    if (path !== route.path.slice(1)) {
      ui.drawer = false
      ui.deviceDetail = false
      ui.service = ''
    }
    const key = createTrailKey()
    if (trail.size > 60) trail.delete(trail.keys().next().value!)
    const url = router.resolve({
      path: route.path,
      query: {
        ...route.query,
        ...(route.path === '/plans' || route.query.profile ? { date: state.value.date } : {})
      }
    }).fullPath
    trail.set(key, {
      url,
      title: route.query.profile ? '患者详情' : destinations[route.path.slice(1)],
      filters: JSON.parse(JSON.stringify(grid.filters)),
      keyword: grid.keyword,
      view: grid.view,
      page: grid.page,
      size: grid.size,
      scroll: scrollContainer()?.scrollTop || 0
    })
    return router.push({
      path: '/' + path,
      query: { ...query, hospitalId: hospitalFilter.value, fromKey: key }
    })
  }
  async function focus(p: Person) {
    await save(
      'patients/update',
      { ...p, focus: !p.focus },
      p.focus ? '已取消重点关注' : '已标记为重点关注'
    )
  }
  function profile(id: number, section = '基本档案') {
    ui.drawer = false
    ui.service = ''
    return go('patients', { profile: id, section })
  }
  async function pause(t: Task) {
    const resume = t.status === '已暂停'
    let note = ''
    if (!resume) {
      try {
        const answer = await ElMessageBox.prompt(
          t.drug + ' · ' + t.time + '，仅暂停本次。',
          '暂停本次提醒',
          {
            inputPlaceholder: '请填写暂停原因',
            inputPattern: /\S/,
            inputErrorMessage: '请填写暂停原因',
            confirmButtonText: '确认暂停',
            cancelButtonText: '取消'
          }
        )
        note = answer.value
      } catch {
        return
      }
    }
    await save(
      'tasks/update',
      { id: t.id, date: t.date, note, action: resume ? 'resume' : 'pause' },
      resume ? '已恢复提醒' : '本次提醒已暂停'
    )
  }
  const can = (id: number) => !state.value?.access || state.value.access.includes(id)
  function openService(
    service: Exclude<typeof ui.service, ''>,
    subject = 0,
    itemId = 0,
    drug = '',
    relatedTask = '',
    medKey = '',
    stockPlan = 0,
    stockId = 0
  ) {
    Object.assign(ui, { service, subject, itemId, drug, relatedTask, medKey, stockPlan, stockId })
  }
  function relatedTask(id: string) {
    return go('tasks', { date: id.slice(0, 10), taskId: id })
  }
  async function removePatient(p: Person) {
    if (p.primary || linked(p.id).length || busy.value) return
    const stop = schedules(p.id).length ? '删除会同时停止后续提醒。' : ''
    try {
      await ElMessageBox.confirm(
        '确定删除「' + p.name + '」的档案？' + stop + '删除后无法在页面恢复。',
        '删除档案',
        {
          type: 'warning',
          confirmButtonText: '确认删除',
          confirmButtonClass: 'el-button--danger',
          cancelButtonText: '取消',
          closeOnClickModal: false
        }
      )
    } catch {
      return
    }
    await save('patients/manage', { action: 'remove', id: p.id }, '档案已删除')
  }
  const api = {
    selectHospital,
    hospitalName,
    chooseFor,
    hospitalFilter,
    removePatient,
    back,
    backTitle,
    grid,
    restored,
    can,
    openService,
    relatedTask,
    state,
    ui,
    loading,
    pendingSync,
    busy,
    error,
    refresh,
    save,
    person,
    device,
    primary,
    linked,
    schedules,
    latestPlan,
    prescriptionStatus,
    prescriptionsFor,
    tasksFor,
    showPatient,
    editPatient,
    startIntake,
    binding,
    showDevice,
    editDevice,
    showTask,
    planFor,
    patientPlan,
    go,
    profile,
    focus,
    pause
  }
  provide(key, api)
  const pagePath = route.path
  watch(
    () => [route.path, route.query.profile, route.query.date, route.query.hospitalId] as const,
    ([path, profile, day, hospital], [prev, prior, previousDay]) => {
      if (path !== pagePath || prev !== pagePath) return
      const nextHospital = Number(hospital) || undefined
      const switched = nextHospital !== hospitalFilter.value
      const detailChanged =
        (path === '/plans' || path === '/patients') && (prior !== profile || day !== previousDay)
      if (!switched && !detailChanged) return
      hospitalFilter.value = nextHospital
      void refresh(String(day || ''))
    }
  )
  onMounted(() => refresh())
  return api
}
const key: InjectionKey<ReturnType<typeof useCarePage>> = Symbol.for('xiaozhi.care.page')
export function useCare() {
  return inject(key)!
}

export const mealLabels = ['早餐', '午餐', '晚餐', '睡眠']
export const percent = (a: number, b: number) => (b ? Math.round((a * 100) / b) + '%' : '—')
export function dayShift(s: string, n: number) {
  const d = new Date(s + 'T00:00:00Z')
  return Number.isNaN(+d) ? '' : new Date(+d + n * 86400000).toISOString().slice(0, 10)
}
export const currentRatio = (p: Person) =>
  percent(
    p.week.reduce((n, d) => n + d.taken, 0),
    p.week.reduce((n, d) => n + d.due, 0)
  )
export function slotTime(r: string[], s: import('./api').Slot) {
  if (s.anchor === -1) return s.time
  const [h, m] = (r[s.anchor] || '').split(':').map(Number)
  const n = h * 60 + m + s.offset
  return n >= 0 && n < 1440
    ? String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
    : ''
}
export const timeList = (p: Plan) =>
  p.meds
    .flatMap((m) =>
      m.times.map((time) => ({
        time,
        med: m,
        guide: m.slots?.find((s) => s.time === time)?.guide || m.guide
      }))
    )
    .sort((a, b) => a.time.localeCompare(b.time))
export function plannedCount(p: Plan) {
  const days = Math.round((Date.parse(p.end) - Date.parse(p.start)) / 86400000) + 1
  const all = timeList(p)
  if (p.firstCount != null) return Math.max(0, (days - 1) * all.length + p.firstCount)
  return Math.max(
    0,
    (days || 0) * all.length -
      all.filter(
        (x) =>
          x.time <= (p.cutoff || '') || p.suppressed?.includes(p.meds.indexOf(x.med) + '/' + x.time)
      ).length
  )
}

export const reminderStatus = (t: Task) => {
  if (t.status === '待提醒') return '待执行'
  if (t.status === '已服用') return '已完成'
  if (t.status === '待核实' || t.status === '待跟进') return '未打卡'
  return t.status
}
export const reminderTone = (t: Task) =>
  t.status === '已服用'
    ? 'green'
    : t.status === '待提醒'
      ? 'blue'
      : t.status === '未服用'
        ? 'red'
        : 'orange'
export const deviceCategory = (d: Device) =>
  !d.hospitalId ? '未归属' : !d.patientId ? '待分配' : d.online ? '在线' : '离线'
