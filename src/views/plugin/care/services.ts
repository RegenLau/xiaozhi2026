import type { CareState, Person } from './api'

// 厂家参与药品匹配，来源参与导入判断。仅在展示时省略样例标识。
export function displayLabel(value?: string) {
  return value?.replace(/^模拟\s*|（模拟）$/g, '') ?? ''
}

export const labels = ['晨间血压', '晚间血压', '空腹血糖']
export const unit = (label: string) => (label === '空腹血糖' ? 'mmol/L' : 'mmHg')
export const healthSources = ['药师录入', '患者自报', '家属代录', '小智音箱']
export const stockSources = ['药师登记', '患者上报', '家属上报', '小智音箱']
export const messageTypes = ['用药提醒', '漏服提醒', '复诊提醒', '缺药提醒', '音箱离线', '系统提醒']
export const channels = ['患者端', '家属端', '医药师站内', '小智音箱']
export function statusStats(statuses: string[]) {
  return [{ text: '全部记录' }, ...statuses.map((value) => ({ text: value, key: 'status', value }))]
}

export function matchesText(keyword: string, ...values: unknown[]) {
  const key = keyword.trim().toLowerCase()
  return (
    !key ||
    values.some((v) =>
      String(v ?? '')
        .toLowerCase()
        .includes(key)
    )
  )
}

export function matchesPatient(state: CareState, p: Person, keyword: string) {
  if (!keyword) return true
  return matchesText(
    keyword,
    p.name,
    p.phone,
    p.code,
    p.rx,
    ...state.prescriptions.filter((r) => r.patientId === p.id).map((r) => r.number),
    ...state.devices.filter((d) => d.patientId === p.id).flatMap((d) => [d.code, d.mac, d.sn])
  )
}

export function normalizeMac(value: string) {
  const text = value.trim().toUpperCase().replaceAll('-', ':')
  if (/^[0-9A-F]{12}$/.test(text)) return text.match(/../g)!.join(':')
  return /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(text) ? text : ''
}

export function matchingDevices(state: CareState, keyword: string, mini: string) {
  const patients = new Map(state.patients.map((p) => [p.id, p.name]))
  const mac = normalizeMac(keyword)
  return state.devices.filter(
    (d) =>
      ((mac && d.mac === mac) ||
        matchesText(keyword, d.code, d.alias, d.sn, d.mac, patients.get(d.patientId))) &&
      (!mini || mini === (d.mini ? '已绑定' : '未绑定'))
  )
}
