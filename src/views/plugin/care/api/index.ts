import request from '@/utils/http'
import {
  readCare,
  patientList,
  addPatient,
  deletePatient,
  deviceOperation,
  type DeviceTestType
} from './xiaozhi'
export type Family = {
  name: string
  phone: string
  relation: string
  primary: boolean
  invited?: boolean
  bound: boolean
}
export type Day = { day: string; due: number; taken: number; missed: number; unknown: number }
export type Product = {
  name: string
  spec: string
  pack: string
  maker: string
  unit: string
  color: string
}
export type Slot = { anchor: number; offset: number; time: string; guide: string }
export type ServiceEvent = { actor: string; text: string; at: string }
export type Reading = {
  id: number
  patientId: number
  label: string
  value: string
  source: string
  at: string
  status: string
  handler?: string
  handled?: string
  note?: string
}
export type ReadingDay = {
  id: string
  date: string
  patientId: number
  readings: Record<string, Reading[]>
}
export type Interaction = {
  id: number
  patientId: number
  deviceId?: number
  deviceCode?: string
  type: string
  taskId?: string
  source: string
  at: string
  text: string
  status: string
}
export type Conversation = Interaction & {
  stockId?: number
  handler?: string
  handled?: string
  note?: string
}
export type Notice = Interaction & {
  stockId?: number
  closed?: string
  sent?: string
  delivered?: string
  scheduled?: string
  blocked?: string
  title: string
  scene: string
  recipient: string
  channel: string
  receiver: string
  reason?: string
  events: ServiceEvent[]
}
export type Stock = {
  status: string
  events: ServiceEvent[]
  id: number
  patientId: number
  spec?: string
  key?: string
  planId?: number
  outcome?: string
  drug: string
  remaining: string
  days: number
  at: string
  source: string
  handler: string
  note: string
  handled?: string
}
export interface Person {
  hospitalId: number
  id: number
  code: string
  name: string
  age: number
  gender: string
  phone: string
  focus: boolean
  history: string
  allergy: string
  contact: string
  rx: string
  primary: number
  updated?: string
  document: string
  birthday: string
  diagnosis: string
  past: string
  firstPharmacist: string
  source: string
  family: Family[]
  routine: string[]
  archived: boolean
  pastBindings?: { code: string; at: string; text: string }[]
  risk: boolean
  week: Day[]
  memories: string[]

  pharmacist: string
  created: string
}
type PatientRow = Person & { boundDevices?: Pick<Device, 'id' | 'code' | 'kind' | 'online'>[] }
export interface Device {
  hospitalId: number
  id: number
  code: string
  sn?: string
  mac?: string
  periods?: { patientId: number; start: string; end: string }[]
  alias: string
  kind: '音箱'
  patientId: number
  version: string
  battery: number | null
  online: boolean
  bound: string
  mini: boolean
  wifi: string
  memories: string[]
  lastAction: string
  lastCheck?: string
  memoryRead?: string
  log: { text: string; patientId: number; at: string }[]
  heartbeat: string
}
export interface Medicine {
  startDate?: string
  quantity?: number | null
  quantityUnit?: string
  name: string
  guide: string
  dose: string
  times: string[]
  spec?: string
  pack?: string
  maker?: string
  unit?: string
  stockUnit?: string
  remaining?: number | null
  slots?: Slot[]
  confirmed?: boolean
}
export type RxDetails = {
  facility: string
  department: string
  prescriber: string
  issued: string
  diagnosis: string
}
export type Evidence = {
  image?: string
  recognized?: Pick<IntakeRecognition, 'patient' | 'details'>
  original: Medicine[]
  items?: Medicine[]
  source: string
  details?: RxDetails
}
export type IntakeRecognition = { patient: ImportPerson; details: RxDetails; meds: Medicine[] }
export type Exception = {
  id: string
  date: string
  drug: string
  spec: string
  time: string
  actual: string
  dose: string
  status: string
}
export interface Plan {
  firstCount?: number
  suppressed?: string[]
  rx?: string
  evidence?: Evidence
  dispatch?: boolean
  skip?: string[]
  id: number
  patientId: number
  title: string
  meds: Medicine[]
  start: string
  end: string
  originalEnd?: string
  routine?: string[]
  updated?: string
  version?: number
  sync?: string
  lastSync?: string
  cutoff?: string
  reason?: string
  effectiveEnd?: string
  closed?: string
  draftId?: number
  baseId?: number
  baseUpdated?: string
  primary?: number
}
export interface Task {
  id: string
  patientId: number
  planId: number
  deviceId: number
  drug: string
  time: string
  date: string
  dose: string
  guide: string
  status: string
  note: string
  feedback: string
  freq: number
  spec: string
  method: string
  delivery: string
  reason?: string
  due?: string
  owner?: string
  period?: string
  followOpen?: boolean
  carry?: string
  changed: boolean
  events?: { time: string; text: string }[]
  operator?: string
  records?: { status: string; note: string; at: string; operator: string }[]
}
export interface CareState {
  platform: boolean
  hospitalId: number
  hospitals: { id: number; name: string; status: number }[]
  staffByHospital: Record<number, string[]>
  patientCount?: number
  deviceStats?: { total: number; online: number; offline: number; pending: number }
  todayTasks?: Task[]
  actor: string
  scope: string
  followUps: Task[]
  pendingReview: Task[]
  timeline: (ServiceEvent & { patientId: number })[]
  prescriptions: {
    patientId: number
    number: string
    source: string
    at: string
    actor: string
    memo?: string
    storedOnly?: boolean
    evidence?: Evidence
  }[]
  revision: number
  clock: string
  today: string
  date: string
  patients: Person[]
  devices: Device[]
  plans: Plan[]
  planImpact: Record<
    number,
    { exceptions: Exception[]; todayPending: number; exceptionDates: string[] }
  >
  tasks: Task[]
  products: Product[]
  staff: string[]
  week: Day[]
  routine: string[]
  drafts: Plan[]
  versions: Plan[]
  shortages: Stock[]
  access: number[] | null
  health: Reading[]
  messages: Notice[]
  conversations: Conversation[]
  memoryNodes: {
    id: number
    patientId: number
    text: string
    source: string
    created: string
    updated: string
    synced: string
  }[]
  catalog: string[]
  examples: {
    patient: Pick<Person, 'name' | 'phone' | 'gender' | 'age' | 'rx'>
    prescription: Medicine[]
  }
  savedId?: number
}
export type Section =
  | 'messages'
  | 'health'
  | 'shortages'
  | 'patients'
  | 'tasks'
  | 'plans'
  | 'devices'
export type Filters = Record<string, string | number | undefined>
type Info = Partial<Person> &
  Pick<
    Person,
    'name' | 'gender' | 'phone' | 'age' | 'focus' | 'history' | 'contact' | 'allergy' | 'rx'
  >
export type ImportPerson = Pick<Person, 'name' | 'age' | 'gender' | 'phone' | 'rx'>
export type ImportDevice = Pick<Device, 'code' | 'kind' | 'alias' | 'sn' | 'mac'> &
  Partial<Pick<Device, 'version' | 'battery' | 'online'>>
type Binding = { devices: number[]; primary: number }
export type Prescription = CareState['prescriptions'][number]
type PrescriptionPlan = Pick<Plan, 'start' | 'end' | 'meds'> & { id?: number }
interface Actions {
  'workbench/advance': { until: string }
  'health/manage':
    | {
        action: 'batch'
        date: string
        patientId: number
        source: string
        items: { label: string; value: string }[]
      }
    | {
        action: 'create'
        patientId: number
        label: string
        value: string
        date: string
        source: string
      }
    | { action: 'respond'; id: number; patientId: number; note: string }
  'shortages/manage':
    | {
        action: 'create'
        patientId: number
        key?: string
        planId?: number
        spec?: string
        drug: string
        days: number
        remaining: string
        source: string
      }
    | {
        action: 'take' | 'resolve'
        quantity?: number
        outcome?: string
        patientId: number
        id: number
        note?: string
      }
  'messages/manage':
    | {
        action: 'create'
        patientId: number
        stockId?: number
        targets: string[]
        title: string
        text: string
        type: string
        taskId?: string
        scheduled?: string
        pending: boolean
      }
    | { action: 'cancel' | 'send' | 'close'; note?: string; id: number; patientId: number }
  'conversations/manage': { result?: string; id: number; patientId: number; note: string }
  'patients/prescriptions/save': { patientId: number; rx: string } & (
    | { evidence: Evidence; plan?: PrescriptionPlan }
    | { plan: PrescriptionPlan }
  )
  'patients/intake/save': Info &
    Binding & {
      deviceId?: number
      scanId?: number
      checked?: boolean
      evidence?: Evidence
      ticket?: string
      plan?: Pick<Plan, 'title' | 'meds' | 'start' | 'end'> & { id?: number }
    }
  'patients/save': Info & Binding & { scanId?: number; checked?: boolean }
  'patients/manage': {
    id: number
    action: 'remove' | 'memory' | 'syncMemory' | 'shortage' | 'routine' | 'family' | 'rx' | 'reuse'
    start?: string
    skip?: string[]
    phone?: string
    mode?: '邀请' | '主联系人' | '绑定' | '解绑'
    number?: string
    memo?: string
    source?: string
    devices?: number[]
    primary?: number
    checked?: boolean
    scanId?: number
    memories?: string[]
    routine?: string[]
    shortageId?: number
    note?: string
  }
  'patients/import/save': { rows: ImportPerson[] }
  'devices/import/save': { rows: ImportDevice[] }
  'patient/unbind': { id: number }
  'message/send': { macAddress: string; messageType: DeviceTestType; content: string }
  'memory/delete': { macAddress: string; memoryNodeId: string }
  'devices/manage':
    | { action: 'release'; id: number }
    | { action: 'register'; mac: string; alias: string }
    | { action: 'rename'; id: number; alias: string }
    | {
        ticket?: string
        patientId?: number
        id?: number
        index?: number
        text?: string
        action: 'forget' | 'refresh' | 'mini' | 'refreshMemory' | 'clear' | 'upgrade'
      }
  'plans/manage': {
    id?: number
    patientId: number
    action: 'draft' | 'discard' | 'stop' | 'sync'
    start?: string
    step?: boolean
    fail?: boolean
    content?: Partial<Plan>
  }
  'patients/update': Info & { id: number; section?: string }
  'devices/bind': Binding & { patientId: number }
  'devices/save': Pick<Device, 'code' | 'alias' | 'kind' | 'online' | 'mac' | 'sn'> & {
    patientId?: number
  }
  'devices/update': Pick<Device, 'id' | 'online' | 'alias' | 'mac' | 'sn'>
  'devices/destroy': { ids: number[] }
  'plans/save': Omit<Plan, 'id'>
  'plans/update': Plan
  'tasks/daily': { patientId: number; date: string; items: Pick<Task, 'id' | 'dose' | 'time'>[] }
  'tasks/update': {
    patientId?: number
    id: string
    date: string
    action: 'verify' | 'correct' | 'finishFollow' | 'adjust' | 'pause' | 'resume' | 'retry'
    book?: boolean
    reason?: string
    due?: string
    owner?: string
    status?: string
    note?: string
    time?: string
    dose?: string
  }
}
export type Action = keyof Actions
export type Payload<T extends Action> = Actions[T]
const base = '/app/care/'
type PreviewRow = Pick<Task, 'drug' | 'time' | 'status' | 'carry' | 'dose'>
export function previewChange(data: Plan | Actions['patients/manage']) {
  return request.post<{ before: PreviewRow[]; after: PreviewRow[]; firstCount?: number }>({
    url: base + 'plans/preview',
    data
  })
}
export const overview = readCare
export async function list(section: Section, params: Filters) {
  if (section === 'patients') {
    const page = await patientList(params)
    return {
      data: page.data,
      total: page.total,
      per_page: page.perPage,
      current_page: page.currentPage,
      last_page: page.lastPage
    }
  }
  return request.get<
    Api.Common.ApiPage<PatientRow | Device | Task | Stock | Reading | ReadingDay | Notice>
  >({
    url: base + section + '/index',
    params
  })
}
export async function change<T extends Action>(
  path: T,
  payload: Payload<T>,
  revision: number,
  viewDate: string,
  viewHospitalId?: number
) {
  if (path === 'patient/unbind' || path === 'message/send' || path === 'memory/delete')
    return deviceOperation(path, { ...payload, revision, viewDate, viewHospitalId })
  if (path === 'patients/intake/save')
    return addPatient({ ...payload, revision, viewDate, viewHospitalId })
  if (
    path === 'patients/manage' &&
    'action' in payload &&
    payload.action === 'remove' &&
    'id' in payload &&
    payload.id
  )
    return deletePatient(payload.id, revision, viewDate, viewHospitalId)
  let claimTicket: string | undefined
  if (path === 'devices/manage' && 'action' in payload && payload.action === 'register') {
    const receipt = await request.post<{ claimTicket: string }>({
      url: base + 'devices/claim-ticket',
      data: { mac: payload.mac, viewHospitalId }
    })
    claimTicket = receipt.claimTicket
  }
  const method = path.endsWith('/save') ? 'post' : path.endsWith('/destroy') ? 'del' : 'put'
  return request[method]<CareState>({
    url: base + path,
    data: { ...payload, revision, viewDate, viewHospitalId, claimTicket }
  })
}

export function recognizeIntake(data: {
  type: string
  image: string
  kind: 'prescription' | 'package' | 'barcode'
  used: string[]
  patientId?: number
}) {
  return request.post<IntakeRecognition>({ url: base + 'patients/recognize', data })
}
export function recognize(data: { type?: string; example?: boolean }) {
  return request.post<Medicine[]>({ url: base + 'recognize', data })
}

export function exportConversations(patientId: number, ids: number[]) {
  return request.post<Conversation[]>({
    url: base + 'conversations/export',
    data: { patientId, ids }
  })
}
