import { formatDateTime } from './helpers.js'
import { shiftDay } from './care-data.js'
import { check, find, validText } from './care-rules.js'

export const medKey = (m) => [m.name, m.spec || '', m.maker || '', m.pack || ''].join('|')
export const pending = (s) => ['待核实', '待跟进'].includes(s)
export const dayTask = (c, id) => ({ ...c.history[id], ...c.overrides[id] })
export function followUps(c) {
  return Object.keys(c.history)
    .map((id) => dayTask(c, id))
    .filter((t) => t.status === '待跟进' || t.followOpen)
    .sort((a, b) => a.due.localeCompare(b.due))
}
export function unverified(c) {
  return Object.keys(c.history)
    .map((id) => dayTask(c, id))
    .filter((t) => t.status === '待核实')
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.patientId - b.patientId
    )
}
export function followPeriod(c, t) {
  return t.due < c.today + ' ' + c.clock
    ? '已逾期'
    : t.due.startsWith(c.today)
      ? '今日回访'
      : '后续回访'
}
export function note(c, patientId, actor, text, at = formatDateTime()) {
  c.timeline.unshift({ patientId, actor, text, at })
}
export function recordRx(c, p, number, source, actor, extra = {}) {
  if (!number) return
  check(validText(number, 60), '请核对处方编号')
  const prior = c.prescriptions.find((r) => r.number === number)
  check(!prior || prior.patientId === p.id, '其他档案已登记该处方，请先核对患者和处方来源')
  if (!prior) {
    c.prescriptions.unshift({
      patientId: p.id,
      number,
      source,
      at: formatDateTime(),
      actor,
      ...extra
    })
    note(c, p.id, actor, '登记处方 · ' + number)
  }
}
export function initFlow(c) {
  c.timeline = []
  c.prescriptions = []
  c.incoming = []
  for (const p of c.patients) {
    p.dept = p.pharmacist === '林药师' ? 2 : 1
    p.family.forEach((f) => {
      f.authorized = p.consent && f.bound
    })
    p.updated = p.created + ' 09:00'
    note(c, p.id, p.firstPharmacist, '建立档案 · ' + p.source, p.updated)
    if (p.rx)
      c.prescriptions.push({
        patientId: p.id,
        number: p.rx,
        source: p.source,
        at: p.updated,
        actor: p.pharmacist
      })
  }
  for (const d of c.devices) {
    d.sn = d.code
    d.mac = '02:00:00:00:00:' + d.id.toString(16).padStart(2, '0').toUpperCase()
    d.periods = d.patientId ? [{ patientId: d.patientId, start: d.bound + ' 08:00', end: '' }] : []
  }
  for (const v of c.plans) {
    v.rx = find(c.patients, v.patientId).rx
    for (const m of v.meds) m.stockUnit = m.unit
    note(c, v.patientId, '原系统', '启用计划 · ' + v.title + ' · ' + v.rx, v.updated)
  }
  for (const s of c.shortages) {
    const v = c.plans.find((v) => v.patientId === s.patientId)
    const m = v.meds.find((m) => m.name === s.drug)
    Object.assign(s, { key: medKey(m), spec: m.spec, planId: v.id })
  }
  const p = find(c.patients, 1)
  const m = structuredClone(c.plans[0].meds[0])
  m.times = ['08:00', '12:30', '18:00']
  m.slots[1].time = '12:30'
  c.incoming.push({
    id: 1,
    source: '智慧药盒',
    original: 'BOX-P-001',
    patientId: p.id,
    name: p.name,
    phone: p.phone,
    document: p.document,
    diagnosis: '高血压随访',
    rx: 'BOX-RX-001',
    meds: [m],
    status: '待核对',
    start: c.today,
    end: shiftDay(c.today, 35)
  })
}
export function deviceFields(c, d, b) {
  const sn = String(b.sn || d.sn || d.code)
    .trim()
    .toUpperCase()
  const mac = String(b.mac ?? d.mac ?? '')
    .trim()
    .toUpperCase()
    .replaceAll('-', ':')
  check(
    validText(sn, 64) && (!mac || /^([A-F0-9]{2}:){5}[A-F0-9]{2}$/.test(mac)),
    '请核对 SN 与 MAC 地址'
  )
  check(
    !c.devices.some((x) => x.id !== d.id && (x.sn === sn || (mac && x.mac === mac))),
    'SN 或 MAC 地址已登记'
  )
  Object.assign(d, { sn, mac, periods: d.periods || [] })
}
export function applicable(c, p, a, who = '患者端') {
  if (!a.ends.includes(who)) return false
  const types = c.devices
    .filter((d) => d.patientId === p.id)
    .map((d) => (d.kind === '音箱' ? '小智音箱' : '智慧药盒'))
  return types.length ? types.some((k) => a.devices.includes(k)) : a.devices.length === 2
}
export function agreementFor(c, p, who) {
  return c.agreements.find((a) => applicable(c, p, a, who))
}
export function authorized(c, p, d) {
  const a = agreementFor(c, p, '患者端')
  return p.consent && a?.enabled && a.devices.includes(d.kind === '音箱' ? '小智音箱' : '智慧药盒')
}
export function signature(c, p, at, actor = '系统', reason = '', family) {
  const who = family ? '家属端' : '患者端'
  const a = agreementFor(c, p, who)
  check(a, '无适用于当前档案的协议')
  const status = family ? (family.authorized ? '已确认' : '已撤回') : p.consentStatus
  check(status !== '已确认' || a.enabled, '适用协议已停用')
  const signer = family?.name || p.name
  c.signatures.unshift({
    patientId: p.id,
    signer,
    version: a.version,
    who,
    status,
    actor,
    reason,
    at
  })
  if (family) family.version = a.version
  else p.signedVersion = a.version
  note(
    c,
    p.id,
    actor,
    who + ' · ' + signer + ' · ' + status + ' V' + a.version + (reason ? ' · ' + reason : ''),
    at
  )
}
export function settle(c, actor) {
  for (const m of c.messages) {
    if (!['推送失败', '待推送', '预约中'].includes(m.status) || m.closed) continue
    const task = m.taskId && dayTask(c, m.taskId)
    const reason =
      task && !pending(task.status)
        ? '任务已核实'
        : m.stockId && c.shortages.some((s) => s.id === m.stockId && s.status === '已处理')
          ? '缺药已处理'
          : ''
    if (reason) {
      m.closed = reason
      if (m.status !== '推送失败') m.status = '已失效'
      m.events.unshift({ actor, text: reason + '，停止后续推送', at: formatDateTime() })
    }
  }
  for (const r of c.conversations) {
    if (
      r.type === '未响应' &&
      r.status === '待跟进' &&
      r.taskId &&
      !pending(dayTask(c, r.taskId).status)
    ) {
      Object.assign(r, {
        status: '已跟进',
        handler: actor,
        handled: formatDateTime(),
        note: '关联任务已核实 · ' + dayTask(c, r.taskId).status
      })
    }
  }
}
export function familyAction(c, p, b) {
  const f = p.family.find((f) => f.phone === b.phone)
  check(f, '联系人已变更')
  if (b.mode === '邀请') {
    check(!f.bound, '家属已绑定')
    f.invited = true
  } else if (b.mode === '主联系人') {
    p.family.forEach((x) => (x.primary = x === f))
    p.contact = f.name + '（' + f.relation + '）'
  } else if (b.mode === '绑定') {
    check(!f.bound, '家属已绑定')
    Object.assign(f, { bound: true, invited: false, authorized: false })
  } else {
    check(f.bound && ['解绑', '授权', '撤回'].includes(b.mode), '请核对家属状态')
    if (b.mode === '解绑') f.bound = false
    const previous = f.authorized
    f.authorized = b.mode === '授权'
    if (previous !== f.authorized) signature(c, p, formatDateTime(), b.actor, b.note || b.mode, f)
  }
  note(c, p.id, b.actor, '家属 · ' + f.name + ' · ' + b.mode)
}
export function listExceptions(c, id) {
  return Object.entries(c.overrides).flatMap(([key, patch]) => {
    const [date, planId, i, time] = key.split('/')
    if (
      +planId !== id ||
      date < c.today ||
      !(patch.changed || patch.status === '已暂停') ||
      c.history[key]
    )
      return []
    const m = find(c.plans, id).meds[+i]
    return [
      {
        id: key,
        date,
        drug: m.name,
        spec: m.spec,
        time,
        actual: patch.time || time,
        dose: patch.dose || m.dose,
        status: patch.status || '已调整'
      }
    ]
  })
}
// 以原时段跟踪当日的执行结果，不能仅凭新旧时间先后判定是否已经提醒。
export function preserveSlots(c, old, plan, skip = []) {
  if (!old) return
  const today = plan.start === c.today && old.start <= c.today
  const excluded = new Set(skip)
  for (const [i, m] of plan.meds.entries()) {
    const j = old.meds.findIndex((x) => medKey(x) === medKey(m))
    if (j < 0) continue
    const before = old.meds[j]
    const available = new Set(before.times)
    const pairs = m.times.map((t) => {
      if (available.delete(t)) return t
      return ''
    })
    for (const [k, to] of m.times.entries()) {
      const from = pairs[k] || [...available][0]
      if (!from) continue
      available.delete(from)
      const oldId = [c.today, old.id, j, from].join('/')
      const skipToday =
        today &&
        (c.history[oldId] ||
          (old.start === c.today &&
            (old.suppressed?.includes(j + '/' + from) ||
              (from <= old.cutoff && !c.overrides[oldId]))))
      if (skipToday) plan.suppressed.push(i + '/' + to)
      for (const [id, patch] of Object.entries(c.overrides)) {
        const [day, v, index, time] = id.split('/')
        if (
          +v !== old.id ||
          +index !== j ||
          time !== from ||
          day < plan.start ||
          day > plan.end ||
          c.history[id] ||
          excluded.has(id)
        )
          continue
        c.overrides[[day, plan.id, i, to].join('/')] = structuredClone(patch)
      }
      if (today && !skipToday && to <= c.clock) {
        const id = [c.today, plan.id, i, to].join('/')
        const patch = c.overrides[id] || {}
        c.overrides[id] = {
          ...patch,
          time: patch.time || from,
          changed: true,
          carry: '新时点已过，今天保留原安排'
        }
      }
    }
  }
}
