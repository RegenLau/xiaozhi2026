import { shiftDay } from './care-data.js'
export class Invalid extends Error {}
export function check(ok, message) {
  if (!ok) throw new Invalid(message)
}
export function find(rows, id) {
  const row = rows.find((r) => r.id === id)
  check(row, '记录不存在，请刷新后重试')
  return row
}
export const timeOk = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
export const dayOk = (d) =>
  typeof d === 'string' &&
  /^20\d\d-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])$/.test(d) &&
  shiftDay(d, 0) === d
export const validText = (s, max = 50) => typeof s === 'string' && s.trim() && s.length <= max
export const match = (q, ...values) =>
  !q ||
  values.some((v) =>
    String(v ?? '')
      .toLowerCase()
      .includes(String(q).trim().toLowerCase())
  )
export const currentPlan = (c, id, date) =>
  c.plans.find((p) => p.patientId === id && p.start <= date && p.end >= date)

export function activePatient(c, id) {
  const p = find(c.patients, id)
  check(!p.archived && !p.deleted, '请先恢复患者档案')
  return p
}
