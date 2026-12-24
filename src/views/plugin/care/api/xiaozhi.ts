import request from '@/utils/http'
import type { CareState, Device, Person, Filters, Product } from './index'

const base = '/xiaozhiadmin/app/'

// 仅此路由组使用小智的业务码和字段命名。写操作仍返回本地事务提交后的完整快照。
function mapFields(value: unknown, key: (name: string) => string): unknown {
  if (Array.isArray(value)) return value.map((v) => mapFields(v, key))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [key(k), mapFields(v, key)]))
}
function post<T>(path: string, payload: object = {}, snapshot = false) {
  return request.post<T>({
    url: base + path,
    data: mapFields(payload, (k) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())),
    transformResponse: [
      (raw: string) => {
        const body = JSON.parse(raw)
        if (body.code === 0) {
          body.code = 200
          if (!snapshot)
            body.data = mapFields(body.data, (k) =>
              k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
            )
        }
        return body
      }
    ]
  })
}

type Speaker = {
  hospitalId: number
  id: number
  alias: string
  deviceNo: string
  macAddress: string
  appVersion: string
  bindAt: string
  isOnline: boolean
  lastConnectedAt: string
  battery: number | null
  wifi: string
  lastAction: string
  patient: { id: number } | null
  userDevice: { deviceId: number } | null
}
function toDevice(row: Speaker): Device {
  return {
    id: row.id,
    hospitalId: row.hospitalId,
    code: row.deviceNo || row.macAddress,
    mac: row.macAddress,
    alias: row.alias,
    kind: '音箱',
    version: row.appVersion,
    online: !!row.isOnline,
    bound: row.bindAt,
    patientId: row.patient?.id || 0,
    mini: !!row.userDevice,
    heartbeat: row.lastConnectedAt,
    battery: row.battery,
    wifi: row.wifi,
    lastAction: row.lastAction,
    memories: [],
    log: []
  }
}

export const searchProducts = (keyword: string) => post<Product[]>('medicine/list', { keyword })
export type DeviceTestType = 'medicine_reminder' | 'follow_up_reminder' | 'custom'
export type DeviceMemory = { id: string; content: string; updatedAt: string }
export const readMemory = (macAddress: string, page: number, pageSize: number) =>
  post<{ patientId: number; items: DeviceMemory[]; total: number; readAt: string }>('memory/list', {
    macAddress,
    page,
    pageSize
  })
export const deviceOperation = (
  path: 'patient/unbind' | 'message/send' | 'memory/delete',
  payload: object
) => post<CareState>(path, payload, true)
export const bindStatus = (deviceId: number, patientId: number, ticket: string) =>
  post<{ scanned: boolean }>('device/get-device-bind-status', { deviceId, patientId, ticket })
export const bindCode = (deviceId: number, patientId: number) =>
  request.post<{ ticket: string; code: string }>({
    url: '/app/care/devices/bind-code',
    data: { deviceId, patientId }
  })
export const addPatient = (payload: object) => post<CareState>('patient/add', payload, true)
export const deletePatient = (
  patientId: number,
  revision: number,
  viewDate: string,
  viewHospitalId?: number
) => post<CareState>('patient/delete', { patientId, revision, viewDate, viewHospitalId }, true)
export const patientList = (params: Filters) =>
  post<{
    data: Person[]
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }>('patient/list', params)

export async function readCare(date?: string, profile?: number, viewHospitalId?: number) {
  const data = await request.get<CareState>({
    url: '/app/care/overview',
    params: { date, split: 1, viewHospitalId }
  })
  const has = (id: number) => !data.access || data.access.includes(id)
  const { revision } = data
  const [people, devices, plans, tasks, conversations, stats, detail] = await Promise.all([
    has(802) ? patientList({ revision, viewHospitalId, limit: data.patientCount }) : undefined,
    has(805) ? post<Speaker[]>('device/list', { revision, viewHospitalId }) : [],
    has(803)
      ? post<CareState['plans']>('patient/medicine-records', { revision, viewHospitalId })
      : [],
    has(803)
      ? post<CareState['tasks']>('patient/today-medicine-reminders', {
          date: data.date,
          revision,
          viewHospitalId
        })
      : [],
    has(809)
      ? post<CareState['conversations']>('converstation/list', { revision, viewHospitalId })
      : [],
    has(805)
      ? post<CareState['deviceStats']>('device/overview', { revision, viewHospitalId })
      : undefined,
    has(802) && profile
      ? post<Person | null>('patient/info', { patientId: profile, revision, viewHospitalId })
      : undefined
  ])
  const patients = people?.data || data.patients
  if (detail) {
    const index = patients.findIndex((p) => p.id === detail.id)
    if (index >= 0) patients[index] = detail
  }
  return {
    ...data,
    patients,
    devices: devices.map(toDevice),
    plans,
    tasks,
    conversations,
    deviceStats: stats
  }
}
