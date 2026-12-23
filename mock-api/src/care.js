import {
  initFlow,
  note,
  recordRx,
  pending,
  medKey,
  followUps,
  unverified,
  followPeriod,
  familyAction,
  listExceptions,
  preserveSlots,
  authorized,
  deviceFields,
  agreementFor,
  settle
} from './care-flow.js'
import { failure, nextId, paginate, success, formatDateTime } from './helpers.js'
import { intakeExample, scanExamples, shiftDay } from './care-data.js'

import {
  Invalid,
  check,
  find,
  timeOk,
  dayOk,
  validText,
  match,
  currentPlan,
  activePatient
} from './care-rules.js'
import {
  seedServices,
  serviceWrite,
  serviceList,
  reconcile,
  serviceSnapshot,
  closeReport,
  recordDelivery,
  processScheduled
} from './care-services.js'

function planSync(c, p) {
  const person = find(c.patients, p.patientId)
  const d = c.devices.find((x) => x.id === person.primary)
  return !d
    ? '无设备'
    : !authorized(c, person, d)
      ? '授权受限'
      : !d.online
        ? '待同步'
        : p.syncIssue || '已同步'
}
function schedule(c, date) {
  const rows = []
  for (const plan of c.plans) {
    if (date < plan.start || date > plan.end) continue
    const person = find(c.patients, plan.patientId)
    plan.meds.forEach((med, index) => {
      for (const time of med.times) {
        const id = [date, plan.id, index, time].join('/')
        if (
          date === plan.start &&
          (plan.suppressed?.includes(index + '/' + time) ||
            (plan.cutoff && time <= plan.cutoff && !c.overrides[id]))
        )
          continue
        const device = c.devices.find((d) => d.id === person.primary)
        const row = {
          id,
          date,
          patientId: person.id,
          planId: plan.id,
          deviceId: device?.id || 0,
          drug: med.name,
          dose: med.dose,
          guide: med.slots?.find((s) => s.time === time)?.guide || med.guide,
          spec: med.spec || '',
          freq: med.times.length,
          method: '未打卡',
          delivery: planSync(c, plan) === '已同步' ? '待发送' : planSync(c, plan),
          time,
          status: '待提醒',
          note: '',
          feedback: '',
          changed: false,
          carry: c.overrides[id]?.carry
        }
        // 已发生的提醒按当时的设备归档，换绑不改写历史。
        const historical = c.history?.[id]
        if (historical) rows.push({ ...historical, ...c.overrides[id] })
        else if (c.overrides[id] || date > c.today || (date === c.today && time > c.clock))
          rows.push({ ...row, ...c.overrides[id] })
      }
    })
  }
  // 更新计划时，旧版本的当日已发生任务仍需可查。
  for (const event of Object.values(c.history || {})) {
    if (event.date === date && !rows.some((r) => r.id === event.id))
      rows.push({ ...event, ...c.overrides[event.id] })
  }
  return rows.sort((a, b) => a.time.localeCompare(b.time) || a.patientId - b.patientId)
}

function seedHistory(c) {
  const history = {}
  for (let i = -12; i <= 0; i++) {
    const date = shiftDay(c.today, i)
    for (const plan of c.plans) {
      const person = find(c.patients, plan.patientId)
      const d = find(c.devices, person.primary)
      plan.meds.forEach((med, index) => {
        for (const time of med.times) {
          if (i === 0 && time > c.clock) continue
          const id = [date, plan.id, index, time].join('/')
          const pending = i === 0 && [1, 2, 3].includes(person.id)
          const follow = i === 0 && [4, 5].includes(person.id)
          const status = pending
            ? '待核实'
            : follow
              ? '待跟进'
              : i < 0 && (Math.abs(i) * 3 + person.id + Number(time.slice(0, 2))) % 9 === 0
                ? '未服用'
                : '已服用'
          const note = follow ? '首次联系未接通，稍后回访。' : ''
          const operator = follow ? person.pharmacist : ''
          const recorded = follow ? date + ' 09:45:00' : ''
          const deliveryFailed = pending && person.id === 2
          const events =
            i === 0 && person.id === 6
              ? [
                  { time: '08:30:00', text: '首次发送失败' },
                  { time: '08:30:15', text: '重试成功，药盒已接收' },
                  { time: '08:32:04', text: '药盒打卡，患者确认服用' },
                  { time: '08:32:06', text: '收到重复打卡，保留在同一次任务中' }
                ]
              : undefined
          history[id] = {
            id,
            date,
            patientId: person.id,
            planId: plan.id,
            deviceId: d.id,
            drug: med.name,
            dose: med.dose,
            guide: med.slots?.find((s) => s.time === time)?.guide || med.guide,
            freq: med.times.length,
            spec: med.spec || '',
            delivery: deliveryFailed ? '发送失败' : i === 0 && !d.online ? '设备离线' : '已送达',
            method:
              pending || follow
                ? '未打卡'
                : status === '未服用'
                  ? '人工核实'
                  : d.kind === '药盒'
                    ? '药盒打卡'
                    : '音箱语音',
            time,
            status,
            changed: false,
            events,
            feedback:
              status === '未服用'
                ? '电话核实未服'
                : deliveryFailed
                  ? '提醒发送失败，未收到设备回执'
                  : pending || follow
                    ? d.online
                      ? '已提醒，暂无打卡反馈'
                      : '设备离线，未收到回执'
                    : d.kind === '药盒'
                      ? '药盒打卡 · 患者确认'
                      : '音箱语音确认',
            note,
            ...(follow
              ? {
                  owner: operator,
                  due: date + ' 14:00',
                  operator,
                  recorded,
                  records: [{ status, note, operator, at: recorded }]
                }
              : {})
          }
        }
      })
    }
  }
  return history
}

function snapshot(c, date, access) {
  check(dayOk(date), '请选择有效日期')
  const {
    patients,
    devices,
    catalog,
    products,
    staff,
    routine,
    drafts,
    versions,
    his,
    revision,
    clock,
    today
  } = c
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6))
  const week = days.map((day) => schedule(c, day))
  const current = week[6]
  const summarize = (id) =>
    week.map((rows, i) => {
      const due = rows.filter(
        (t) => (!id || t.patientId === id) && !['待提醒', '已暂停'].includes(t.status)
      )
      const taken = due.filter((t) => t.status === '已服用').length,
        missed = due.filter((t) => t.status === '未服用').length
      return { day: days[i], due: due.length, taken, missed, unknown: due.length - taken - missed }
    })
  const alarms = new Set(
    current
      .filter(
        (t) =>
          ['待核实', '待跟进', '未服用'].includes(t.status) ||
          (['无设备', '待同步', '同步失败', '授权受限', '下发中', '等待回执'].includes(
            t.delivery
          ) &&
            t.status === '待提醒')
      )
      .map((t) => t.patientId)
  )
  return {
    patients: patients
      .filter((p) => !p.deleted)
      .map((p) => ({ ...p, week: summarize(p.id), risk: alarms.has(p.id) })),
    devices,
    staff,
    routine,
    catalog,
    products,
    plans: c.plans.map((p) => ({ ...p, sync: planSync(c, p) })),
    timeline: c.timeline,
    prescriptions: c.prescriptions,
    incoming: c.incoming,
    pendingReview: unverified(c),
    followUps: followUps(c).map((t) => ({ ...t, period: followPeriod(c, t) })),
    planImpact: Object.fromEntries(
      c.plans.map((p) => [
        p.id,
        {
          exceptions: listExceptions(c, p.id),
          todayPending: current.filter(
            (t) => t.planId === p.id && ['待提醒', '已暂停'].includes(t.status)
          ).length,
          exceptionDates: Object.entries(c.overrides)
            .filter(([key, patch]) => {
              const [day, planId] = key.split('/')
              return (
                Number(planId) === p.id &&
                day >= today &&
                day <= p.end &&
                (patch.changed || patch.status === '已暂停')
              )
            })
            .map(([key]) => key.split('/')[0])
        }
      ])
    ),
    drafts,
    versions,
    ...serviceSnapshot(c, access),
    his,
    revision,
    clock,
    today,
    date,
    examples: scanExamples(c),
    week: summarize(0),
    tasks: date === today ? current : schedule(c, date)
  }
}
function logDevice(d, patientId, text) {
  d.log.unshift({ patientId, at: formatDateTime(), text })
}
function bind(c, patientId, ids, primary) {
  const p = activePatient(c, patientId)
  check(Array.isArray(ids) && ids.length <= 2, '每类设备最多绑定一台')
  const devices = ids.map((id) => find(c.devices, id))
  check(new Set(devices.map((d) => d.kind)).size === ids.length, '每类设备最多绑定一台')
  check(
    devices.every((d) => !d.patientId || d.patientId === patientId),
    '设备已被占用'
  )
  check(ids.length ? ids.includes(primary) : primary === 0, '请选择一台已绑定的主提醒设备')
  for (const d of c.devices) {
    if (d.patientId === p.id && !ids.includes(d.id)) {
      logDevice(d, p.id, '解除绑定')
      const period = d.periods.find((x) => !x.end)
      if (period) period.end = formatDateTime()
      note(c, p.id, c.operator, '解绑 ' + d.code)
      Object.assign(d, {
        patientId: 0,
        bound: '',
        mini: false,
        memoryRead: '',
        memories: [],
        lastAction: ''
      })
    } else if (!d.patientId && ids.includes(d.id)) {
      Object.assign(d, { patientId: p.id, bound: c.today })
      logDevice(d, p.id, '绑定设备')
      d.periods.push({ patientId: p.id, start: formatDateTime(), end: '' })
      note(c, p.id, c.operator, '绑定 ' + d.code)
    }
    if (d.patientId === p.id && primary !== p.primary) {
      if (primary === d.id) logDevice(d, p.id, '设为主提醒设备')
      else if (p.primary === d.id) logDevice(d, p.id, '改为辅助设备')
    }
  }
  if (p.primary !== primary)
    for (const v of c.plans.filter((v) => v.patientId === p.id && v.end >= c.today))
      v.syncIssue = ''
  if (p.primary !== primary)
    note(
      c,
      p.id,
      c.operator,
      '主提醒设备 · ' + (devices.find((d) => d.id === primary)?.code || '未指定')
    )
  p.primary = primary
  const policy = agreementFor(c, p, '患者端')
  if (p.consent && p.signedVersion && policy?.version !== p.signedVersion)
    Object.assign(p, { consent: false, consentStatus: '待确认', signed: '' })
  for (const f of p.family)
    if (f.authorized && agreementFor(c, p, '家属端')?.version !== f.version) f.authorized = false
}

function validateRoutine(r) {
  check(
    Array.isArray(r) && r.length === 4 && r.every((v, i) => timeOk(v) && (!i || r[i - 1] < v)),
    '请依次填写早餐、午餐、晚餐及睡眠时间'
  )
}
function transferPatient(c, id, from, to) {
  for (const t of followUps(c))
    if (t.patientId === id && t.owner === from) {
      c.overrides[t.id] = { ...c.overrides[t.id], owner: to }
    }
  for (const s of c.shortages)
    if (s.patientId === id && s.handler === from && s.status === '处理中') s.handler = to
  for (const m of c.messages)
    if (
      m.patientId === id &&
      m.receiver === from &&
      m.channel === '医药师站内' &&
      ['待推送', '预约中', '推送失败'].includes(m.status) &&
      !m.closed
    )
      m.receiver = to
  note(c, id, c.operator, '转交 · ' + from + ' → ' + to)
}
function patientWrite(c, b, isNew) {
  const old = isNew ? null : activePatient(c, b.id)
  const {
    name,
    gender,
    phone,
    rx = '',
    focus = false,
    contact = '',
    allergy = '',
    history = '',
    past = '',
    diagnosis = '',
    birthday = '',
    document = '',
    family = [],
    consent = false,
    pharmacist = '周药师',
    firstPharmacist = pharmacist
  } = b
  const age = birthday
    ? Number(c.today.slice(0, 4)) -
      Number(birthday.slice(0, 4)) -
      Number(c.today.slice(5) < birthday.slice(5))
    : b.age
  check(!birthday || (dayOkAny(birthday) && birthday <= c.today), '请检查出生日期')
  check(
    validText(name, 24) &&
      ['男', '女'].includes(gender) &&
      Number.isInteger(age) &&
      age >= 0 &&
      age <= 120,
    '请补全患者姓名、性别与年龄'
  )
  check(/^1\d{10}$/.test(phone), '请输入 11 位模拟手机号')
  check(
    [rx, contact, allergy, history, past, diagnosis, document].every(
      (x) => typeof x === 'string' && x.length <= 200
    ),
    '请核对档案字段长度'
  )
  check(
    c.staff.includes(pharmacist) &&
      (c.staff.includes(firstPharmacist) || old?.firstPharmacist === firstPharmacist),
    '请选择管理药师与首次接诊药师'
  )
  check(
    Array.isArray(family) &&
      family.every(
        (f) => validText(f.name, 24) && validText(f.relation, 12) && /^1\d{10}$/.test(f.phone)
      ),
    '请填写家属姓名、关系和 11 位模拟手机号'
  )
  check(!family.length || family.filter((f) => f.primary).length === 1, '请选择一名主要联系人')
  check(new Set(family.map((f) => f.phone)).size === family.length, '家属手机号不能重复')
  for (const f of family) {
    const prev = old?.family.find((v) => v.phone === f.phone && v.name === f.name)
    delete f.authorized
    delete f.invited
    delete f.version
    if (prev) {
      f.authorized = !!(prev.authorized && prev.bound && f.bound)
      f.version = prev.version
      f.invited = !!(prev.invited && !f.bound)
    }
  }
  const id = isNew ? c.nextPatient++ : old.id
  check(
    !c.patients.some(
      (p) => !p.deleted && p.id !== id && p.name === name.trim() && p.phone === phone
    ),
    '已有同名同手机号患者，请核对已有档案'
  )
  check(
    !document.trim() ||
      !c.patients.some((p) => !p.deleted && p.id !== id && p.document === document.trim()),
    '证件号已登记，请核对已有档案'
  )
  const status = b.consentStatus || (consent ? '已确认' : '待确认')
  check(['已确认', '待确认', '已撤回'].includes(status), '请选择授权状态')
  const info = {
    name: name.trim(),
    gender,
    age,
    phone,
    rx: rx.trim(),
    focus: !!focus,
    contact,
    allergy,
    history,
    past,
    diagnosis,
    birthday,
    document: document.trim(),
    family,
    pharmacist,
    firstPharmacist,
    consent: status === '已确认',
    consentStatus: status,
    signed: status === '已确认' ? old?.signed || c.today : '',
    updated: formatDateTime()
  }
  if (old) {
    if (old.pharmacist !== pharmacist) transferPatient(c, id, old.pharmacist, pharmacist)
    Object.assign(old, info)
  } else {
    const routine = b.routine || c.routine
    validateRoutine(routine)
    c.patients.unshift({
      id,
      ...info,
      code: 'P' + (26000 + id),
      dept: c.dept || 1,
      created: c.today,
      primary: 0,
      archived: false,
      routine,
      memories: [],
      source: b.source || '手动建档'
    })
    bind(c, id, b.devices || [], b.primary || 0)
    if (b.scanId) {
      const d = find(c.devices, b.scanId)
      check(d.patientId === id && b.checked, '请核对扫码资料与绑定设备')
      if (d.kind === '音箱') {
        d.mini = true
        logDevice(d, id, '扫码绑定小程序')
      }
    }
  }
  const target = find(c.patients, id)
  recordRx(c, target, info.rx, b.source || '档案登记', c.operator)
  note(c, id, c.operator, isNew ? '建立档案' : b.section ? '保存' + b.section : '更新档案')
  return id
}
// 档案、设备、处方和可选方案在同一份模拟状态上校验，通过后才整体提交。
function saveIntake(c, b) {
  const { devices, primary, deviceId, scanId, evidence, plan } = b
  check(Array.isArray(devices), '请核对所选设备')
  check(
    !deviceId || (devices.includes(deviceId) && !find(c.devices, deviceId).patientId),
    '请保留本次待分配设备，或返回设备管理重新选择'
  )
  check(!scanId || (devices.includes(scanId) && b.checked), '请核对扫码信息并保留设备')
  const rx = String(b.rx || '').trim()
  if (evidence) {
    check(
      validText(rx, 60) && !c.prescriptions.some((r) => r.number === rx),
      '请填写未登记的处方编号'
    )
    check(
      Array.isArray(evidence.original) &&
        evidence.original.length &&
        evidence.original.every((m) => m && validText(m.name) && Array.isArray(m.times)) &&
        validText(evidence.source),
      '处方识别资料不完整'
    )
    check(
      !evidence.image ||
        (typeof evidence.image === 'string' &&
          evidence.image.length < 2000000 &&
          /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(evidence.image)),
      '请重新拍摄或选择处方图片'
    )
    const d = evidence.details
    check(
      d &&
        dayOk(d.issued) &&
        [d.facility, d.department, d.prescriber, d.diagnosis].every(
          (s) => typeof s === 'string' && s.length <= 200
        ),
      '请核对处方日期与开方信息'
    )
  }
  let id = b.id
  if (id) {
    const p = activePatient(c, id)
    check(
      b.checked &&
        b.name === p.name &&
        b.phone === p.phone &&
        (!b.document || !p.document || b.document === p.document),
      '请先核对已有患者身份'
    )
    const previous = c.devices.filter((d) => d.patientId === p.id)
    if (devices.length) {
      check(
        previous.every((d) => devices.includes(d.id)),
        '追加处方不能解除原设备，请从档案管理绑定'
      )
      bind(c, id, devices, primary)
    } else check(!primary && !deviceId, '请核对主设备')
    if (scanId && find(c.devices, scanId).kind === '音箱') {
      const d = find(c.devices, scanId)
      d.mini = true
      logDevice(d, id, '扫码绑定小程序')
    }
    if (rx) {
      recordRx(c, p, rx, b.source || '人工登记', c.operator)
      p.rx = rx
    }
  } else {
    id = patientWrite(c, b, true)
  }
  const p = activePatient(c, id)
  if (evidence) {
    const r = c.prescriptions.find((r) => r.patientId === id && r.number === rx)
    r.evidence = evidence
    r.source = evidence.source
  }
  if (plan) {
    check(
      Array.isArray(plan.meds) &&
        plan.meds.every(
          (m) =>
            m &&
            Number.parseFloat(m.dose) > 0 &&
            (!evidence ||
              !evidence.original.some((item) => item.name === m.name) ||
              m.confirmed === true)
        ),
      '请逐项核对识别药品的剂量与提醒安排'
    )
    changePlan(
      c,
      {
        patientId: id,
        title: plan.title,
        meds: plan.meds,
        start: plan.start,
        end: plan.end,
        routine: p.routine,
        rx: rx || p.rx,
        evidence,
        dispatch: true
      },
      false
    )
  }
  return id
}
function dayOkAny(date) {
  return (
    typeof date === 'string' &&
    /^(19|20)\d\d-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])$/.test(date) &&
    shiftDay(date, 0) === date
  )
}
function patientAction(c, b) {
  const p = find(c.patients, b.id)
  check(!p.deleted, '该档案已删除')
  if (b.action === 'restore') {
    p.archived = false
    return
  }
  if (b.action === 'remove') {
    check(
      p.archived &&
        !p.pastBindings?.length &&
        ![...c.health, ...c.messages, ...c.conversations, ...c.shortages, ...c.memoryNodes].some(
          (r) => r.patientId === p.id
        ) &&
        !c.plans.some((v) => v.patientId === p.id) &&
        !Object.values(c.history).some((t) => t.patientId === p.id) &&
        !c.devices.some((d) => d.log.some((v) => v.patientId === p.id)),
      '仅可删除无业务记录的已归档患者'
    )
    p.deleted = true
    return
  }
  activePatient(c, p.id)
  if (b.action === 'family') return familyAction(c, p, b)
  if (b.action === 'rx') {
    check(validText(b.number, 60), '请填写处方编号')
    recordRx(c, p, b.number.trim(), b.source || '人工登记', b.actor, { memo: b.memo || '' })
    p.rx = b.number.trim()
    return
  }
  if (b.action === 'reuse') {
    check(b.checked, '请先核对患者身份')
    bind(c, p.id, b.devices, b.primary)
    if (b.scanId) {
      const d = find(c.devices, b.scanId)
      check(d.patientId === p.id, '请保留所扫设备')
      if (d.kind === '音箱') d.mini = true
    }
    if (b.number) {
      recordRx(c, p, b.number.trim(), '扫码核对', b.actor)
      p.rx = b.number.trim()
    }
    return p.id
  }
  if (b.action === 'merge') {
    const v = find(c.incoming, b.sourceId)
    check(
      v.patientId === p.id && v.status === '待核对' && v.document === p.document && b.confirmed,
      '请核对档案标识及来源'
    )
    check(['保留当前', '采用来源'].includes(b.choice), '请选择保留方案')
    const current = currentPlan(c, p.id, c.today)
    v.previous = {
      name: p.name,
      phone: p.phone,
      rx: p.rx,
      diagnosis: p.diagnosis,
      meds: structuredClone(current?.meds || [])
    }
    v.reviewedBy = b.actor
    v.reviewedAt = formatDateTime()
    if (b.useDiagnosis) p.diagnosis = v.diagnosis
    recordRx(c, p, v.rx, v.source, b.actor)
    if (b.choice === '采用来源') {
      check(current, '请先核对当前方案')
      p.rx = v.rx
      changePlan(
        c,
        {
          ...current,
          start: c.today,
          meds: v.meds,
          rx: v.rx,
          title: '药盒导入计划',
          dispatch: true,
          reason: '双源核对'
        },
        true
      )
    }
    v.status = b.choice
    note(c, p.id, b.actor, '关联原档 ' + v.original + ' · ' + v.status)
    return
  }
  if (b.action === 'archive') {
    check(
      !p.primary &&
        !c.plans.some((v) => v.patientId === p.id && v.end >= c.today) &&
        !c.drafts.some((v) => v.patientId === p.id),
      '请先处理未结束计划、草稿和已绑设备'
    )
    check(
      !c.health.some((v) => v.patientId === p.id && v.status === '待响应') &&
        !c.messages.some(
          (v) =>
            v.patientId === p.id && !v.closed && ['推送失败', '待推送', '预约中'].includes(v.status)
        ) &&
        !c.conversations.some((v) => v.patientId === p.id && v.status === '待跟进') &&
        !c.shortages.some((v) => v.patientId === p.id && v.status !== '已处理') &&
        !Object.values(c.history).some(
          (t) =>
            t.patientId === p.id &&
            (pending(c.overrides[t.id]?.status || t.status) || c.overrides[t.id]?.followOpen)
        ),
      '请先处理待办'
    )
    p.archived = true
  } else if (b.action === 'memory') {
    check(Array.isArray(b.memories) && b.memories.every((m) => validText(m, 180)), '请核对记忆内容')
    check(new Set(b.memories).size === b.memories.length, '记忆内容重复')
    p.memories = b.memories
  } else if (b.action === 'syncMemory') {
    for (const m of c.memoryNodes.filter((m) => m.patientId === p.id)) m.synced = formatDateTime()
  } else if (b.action === 'shortage') {
    const shortage = find(c.shortages, b.shortageId)
    check(
      shortage.patientId === p.id && !shortage.note && validText(b.note, 180),
      '请核对缺药记录并填写处理结果'
    )
    closeReport(shortage, b.note, b.actor)
  } else if (b.action === 'routine') {
    validateRoutine(b.routine)
    const effective = b.start || c.today
    check([c.today, shiftDay(c.today, 1)].includes(effective), '请选择今天或明天生效')
    for (const plan of [...c.plans.filter((v) => v.patientId === p.id && v.end >= effective)]) {
      const meds = plan.meds.map((m) => ({
        ...m,
        slots: m.slots.map((s) => ({ ...s, time: slotTime(s, b.routine) }))
      }))
      if (meds.some((m, i) => m.slots.some((s, j) => s.time !== plan.meds[i].slots[j].time))) {
        changePlan(
          c,
          {
            ...plan,
            meds,
            start: plan.start < effective ? effective : plan.start,
            skip: b.skip,
            routine: b.routine,
            dispatch: true,
            reason: '作息调整'
          },
          true
        )
      }
    }
    p.routine = b.routine
    note(c, p.id, b.actor, '调整作息 · 计划从 ' + effective + ' 生效')
  } else check(false, '未支持的操作')
}
function slotTime(s, routine) {
  if (s.anchor === -1) return s.time
  check(
    Number.isInteger(s.anchor) &&
      s.anchor >= 0 &&
      s.anchor <= 3 &&
      Number.isInteger(s.offset) &&
      Math.abs(s.offset) <= 180,
    '请检查关联作息'
  )
  const [h, m] = routine[s.anchor].split(':').map(Number)
  const n = 60 * h + m + s.offset
  check(n >= 0 && n < 1440, '提醒不能跨日，请调整时间')
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
}
function normalizeMed(m, routine) {
  check(
    m && validText(m.name, 50) && validText(m.dose, 30) && validText(m.guide, 60),
    '请填写药品、剂量和用法'
  )
  const slots = m.slots || m.times?.map((time) => ({ time, guide: m.guide, anchor: -1, offset: 0 }))
  check(
    Array.isArray(slots) &&
      slots.length &&
      slots.every(
        (s) => s && validText(s.guide, 60) && timeOk(s.time) && s.time === slotTime(s, routine)
      ),
    '请核对用法、提醒时间与作息设置'
  )
  slots.sort((a, b) => a.time.localeCompare(b.time))
  const times = slots.map((s) => s.time)
  check(new Set(times).size === times.length, '同药提醒时间不能重复')
  check(m.remaining == null || (Number.isFinite(m.remaining) && m.remaining >= 0), '余量无效')
  check(m.confirmed !== false, '请逐项确认识别结果')
  return {
    name: m.name.trim(),
    dose: m.dose.trim(),
    guide: slots[0].guide,
    slots,
    times,
    spec: m.spec || '',
    unit: m.unit || '',
    maker: m.maker || '',
    pack: m.pack || '',
    stockUnit: m.stockUnit || m.unit || '片',
    remaining: m.remaining ?? null
  }
}
function closePlan(c, plan, end, reason) {
  c.versions.unshift({ ...plan, closed: formatDateTime(), effectiveEnd: end, reason })
  plan.end = end
  c.plans = c.plans.filter((p) => p.start <= p.end)
}
function changePlan(c, b, edit) {
  const { patientId, title, start, end, meds } = b
  const patient = activePatient(c, patientId)
  check(
    dayOk(start) && dayOk(end) && start >= c.today && start <= end,
    '生效日期须从今天起，结束日期不能早于生效日期'
  )
  check(
    validText(title, 40) && Array.isArray(meds) && meds.length > 0 && meds.length <= 15,
    '请填写计划名称和药品明细'
  )
  const routine = b.routine || patient.routine
  validateRoutine(routine)
  const medicines = meds.map((m) => normalizeMed(m, routine))
  const keys = medicines.flatMap((m) => m.times.map((t) => m.name + '@' + t))
  check(new Set(keys).size === keys.length, '同一药品在同一时间只能安排一次')
  const old = edit ? find(c.plans, b.id) : undefined
  if (edit) {
    check(
      old.patientId === patientId &&
        old.end >= c.today &&
        start >= old.start &&
        start <= shiftDay(old.end, 1),
      '调整日期不能跨过原计划，请新建后续计划'
    )
    check(!b.baseUpdated || b.baseUpdated === old.updated, '原方案已变更，请重新核对草稿')
    closePlan(c, old, shiftDay(start, -1), b.reason || '调整方案')
  }
  check(
    !c.plans.some((p) => p.patientId === patientId && p.start <= end && p.end >= start),
    '该患者已有同期计划，请调整原计划或更换生效日期'
  )
  if (b.draftId) {
    const draft = find(c.drafts, b.draftId)
    check(draft.patientId === patientId, '草稿不属于该患者')
    c.drafts = c.drafts.filter((v) => v.id !== draft.id)
  }
  if (b.primary !== undefined && b.reason !== '作息调整') {
    check(
      b.primary === patient.primary || start === c.today,
      '后续计划沿用患者主设备，不能提前切换'
    )
    if (b.primary !== patient.primary)
      bind(
        c,
        patient.id,
        c.devices.filter((d) => d.patientId === patient.id).map((d) => d.id),
        b.primary
      )
  }
  const version =
    Math.max(
      0,
      ...[...c.plans, ...c.versions].filter((v) => v.patientId === patientId).map((v) => v.version)
    ) + 1
  const rx = b.rx ?? old?.rx ?? patient.rx
  if (rx)
    check(
      c.prescriptions.some((r) => r.patientId === patientId && r.number === rx),
      '请选择患者已有处方'
    )
  const created = {
    suppressed: [],
    rx,
    evidence: b.evidence || old?.evidence,
    id: c.nextPlan++,
    patientId,
    title: title.trim(),
    start,
    end,
    originalEnd: end,
    meds: medicines,
    cutoff: start === c.today ? c.clock : '',
    version,
    routine,
    updated: formatDateTime(),
    syncIssue: b.dispatch ? '下发中' : ''
  }
  preserveSlots(c, old, created, b.skip)
  created.firstCount = medicines.reduce(
    (count, m, i) =>
      count +
      m.times.filter(
        (t) =>
          !created.suppressed.includes(i + '/' + t) &&
          (t > created.cutoff || c.overrides[[start, created.id, i, t].join('/')])
      ).length,
    0
  )
  check(created.firstCount > 0 || start < end, '此周期内没有可生成的任务，请核对生效日期和提醒时间')
  c.plans.push(created)
  if (old && start === c.today)
    for (const s of c.shortages.filter((r) => r.planId === old.id && r.status !== '已处理')) {
      if (medicines.some((m) => medKey(m) === s.key)) s.planId = created.id
    }
  const dates = new Set([
    start,
    ...Object.keys(c.overrides)
      .filter((id) => +id.split('/')[1] === created.id)
      .map((id) => id.slice(0, 10))
  ])
  for (const date of dates) {
    const keys = schedule(c, date)
      .filter((t) => t.patientId === patientId)
      .map((t) => t.drug + '@' + t.time)
    check(new Set(keys).size === keys.length, '保留的临时安排与新计划重叠，请核对调整时间')
  }
  note(
    c,
    patientId,
    c.operator,
    (b.reason || (edit ? '变更计划' : '创建计划')) +
      ' · ' +
      title +
      ' V' +
      version +
      ' · ' +
      start +
      ' 生效'
  )
  return patientId
}
function planAction(c, b) {
  const p = activePatient(c, b.patientId)
  if (b.action === 'draft') {
    const v = b.content
    check(
      v &&
        Array.isArray(v.meds) &&
        v.meds.length <= 15 &&
        validText(v.title, 40) &&
        v.patientId === p.id,
      '请核对草稿内容'
    )
    if (v.baseId) check(find(c.plans, v.baseId).patientId === p.id, '原计划无效')
    const id = b.id || c.nextDraft++
    if (b.id) check(find(c.drafts, id).patientId === p.id, '草稿不存在')
    c.drafts = c.drafts.filter((d) => d.id !== id)
    c.drafts.unshift({ ...v, id, patientId: p.id, updated: formatDateTime() })
    return id
  }
  if (b.action === 'discard') {
    check(find(c.drafts, b.id).patientId === p.id, '未找到草稿')
    c.drafts = c.drafts.filter((d) => d.id !== b.id)
    return
  }
  const plan = find(c.plans, b.id)
  check(plan.patientId === p.id && plan.end >= c.today, '计划已失效')
  if (b.action === 'stop') {
    if (b.start)
      check(
        dayOk(b.start) && b.start >= c.today && b.start >= plan.start && b.start <= plan.end,
        '停用日期须在剩余周期内'
      )
    closePlan(c, plan, shiftDay(b.start || c.today, -1), '停用计划')
    note(c, p.id, b.actor, '停用计划 · ' + plan.title)
  } else if (b.action === 'sync') {
    check(
      c.devices.some((d) => d.id === p.primary && d.online),
      '请先连接主设备'
    )
    check(authorized(c, p, find(c.devices, p.primary)), '请先核对患者授权')
    const steps = { 下发中: '等待回执', 等待回执: b.fail ? '同步失败' : '' }
    plan.syncIssue = b.step ? (steps[plan.syncIssue] ?? '下发中') : ''
    note(c, p.id, b.actor, plan.title + ' · ' + (plan.syncIssue || '设备已回执'))
    plan.lastSync = formatDateTime()
  } else check(false, '无效操作')
}
function taskWrite(c, b) {
  const { date, id, action } = b
  check(dayOk(date), '无效日期')
  const rows = schedule(c, date)
  const target = find(rows, id)
  const patch = c.overrides[id] || {}
  const at = formatDateTime()
  const record = (status, note) => {
    patch.records = [
      ...(patch.records || target.records || []),
      { status, note, at, operator: b.actor }
    ]
  }
  if (action === 'finishFollow') {
    check(target.followOpen && validText(b.note, 200), '请确认回访状态并填写结果')
    Object.assign(patch, { followOpen: false, due: '', owner: '' })
    record('完成回访', b.note)
  } else if (action === 'verify' || action === 'correct') {
    if (action === 'correct') {
      check(
        ['已服用', '未服用'].includes(target.status) &&
          ['已服用', '未服用'].includes(b.status) &&
          validText(b.reason, 200),
        '请核对原记录并填写更正原因'
      )
      record('更正前 · ' + target.status, (target.note || target.feedback) + ' · ' + b.reason)
    } else check(['待核实', '待跟进'].includes(target.status), '任务已处理或尚未到期，请刷新')
    check(
      ['已服用', '未服用', '待跟进'].includes(b.status) && validText(b.note, 200),
      '请选择核实结果并填写核实依据'
    )
    const follow = b.status === '待跟进' || (b.status === '未服用' && b.book)
    const owner = follow ? b.owner || '周药师' : ''
    const due = follow ? b.due || shiftDay(c.today, c.clock < '16:00' ? 0 : 1) + ' 16:00' : ''
    if (follow)
      check(
        c.staff.includes(owner) &&
          dayOk(due.slice(0, 10)) &&
          timeOk(due.slice(11)) &&
          due > c.today + ' ' + c.clock,
        '请选择后续跟进时间和药师'
      )
    Object.assign(patch, {
      status: b.status,
      followOpen: !!(follow && b.status === '未服用'),
      note: b.note.trim(),
      owner,
      due,
      operator: b.actor,
      recorded: at,
      method: follow ? target.method : '人工核实'
    })
    record(b.status, b.note.trim() + (follow ? ' · ' + owner + ' ' + due : ''))
  } else if (action === 'retry') {
    check(
      ['待核实', '待跟进'].includes(target.status) &&
        ['发送失败', '设备离线', '同步失败', '授权受限', '下发中', '等待回执'].includes(
          target.delivery
        ),
      '该任务无需重试'
    )
    const d = find(c.devices, target.deviceId)
    check(
      d.online &&
        d.patientId === target.patientId &&
        find(c.patients, d.patientId).primary === d.id,
      '原设备离线或主设备已变更，请人工核实'
    )
    Object.assign(patch, {
      delivery: '已送达',
      feedback: '模拟重试已送达，等待核实',
      events: [
        ...(target.events || [{ time: target.time, text: target.feedback }]),
        { time: at, text: '模拟重试已送达' }
      ]
    })
    check(authorized(c, find(c.patients, d.patientId), d), '请核对患者授权和主设备适用范围')
    recordDelivery(c, id, b.actor)
    record('重试提醒', '沿用原任务，未新增服药次数')
  } else {
    check(
      ['待提醒', '已暂停'].includes(target.status) &&
        !c.history[id] &&
        date + ' ' + target.time > c.today + ' ' + c.clock,
      '仅可调整尚未到期的任务'
    )
    if (action === 'adjust') {
      check(
        timeOk(b.time) &&
          validText(b.dose, 30) &&
          (date > c.today || (date === c.today && b.time > c.clock)),
        '提醒时间须晚于演示时间，且需填写剂量'
      )
      check(
        !rows.some(
          (t) =>
            t.id !== id &&
            t.patientId === target.patientId &&
            t.drug === target.drug &&
            t.time === b.time
        ),
        '该时间已有同药品提醒'
      )
      Object.assign(patch, { time: b.time, dose: b.dose.trim(), changed: true })
      record('单次调整', target.time + ' · ' + target.dose + ' → ' + b.time + ' · ' + b.dose)
    } else {
      check(
        (action === 'pause' && target.status === '待提醒') ||
          (action === 'resume' && target.status === '已暂停'),
        '操作与当前任务状态不符'
      )
      patch.status = action === 'pause' ? '已暂停' : '待提醒'
      patch.reason = action === 'pause' ? b.note?.trim() || '人工暂停' : ''
      record(action === 'pause' ? '暂停提醒' : '恢复提醒', patch.reason || '恢复本次提醒')
    }
  }
  c.overrides[id] = patch
  note(
    c,
    target.patientId,
    b.actor,
    target.date +
      ' ' +
      target.time +
      ' · ' +
      target.drug +
      ' · ' +
      (patch.records?.at(-1)?.status || action) +
      ' ' +
      (b.note || '')
  )
}
function deviceWrite(c, b, edit) {
  const { code, kind, alias } = b
  check(validText(alias, 30), '请填写设备别名')
  if (edit) {
    const d = find(c.devices, b.id)
    deviceFields(c, d, b)
    check(typeof b.online === 'boolean', '设备状态无效')
    Object.assign(d, {
      alias: alias.trim(),
      online: b.online,
      wifi: b.online ? '信号良好' : '未连接',
      heartbeat: b.online ? c.clock : d.heartbeat
    })
    return d.id
  }
  check(
    ['音箱', '药盒'].includes(kind) && /^[A-Z0-9-]{4,32}$/.test(code || ''),
    '设备编号为 4 至 32 位字母、数字或短横线'
  )
  check(!c.devices.some((d) => d.code === code), '设备编号已存在 ' + code)
  check(
    b.battery == null || (Number.isInteger(b.battery) && b.battery >= 0 && b.battery <= 100),
    '请核对电量'
  )
  const d = {
    id: nextId(c.devices),
    kind,
    code,
    alias: alias.trim(),
    patientId: 0,
    online: !!b.online,
    heartbeat: b.online ? c.clock : '暂无',
    bound: '',
    version: b.version || '待同步',
    battery: b.battery ?? null,
    wifi: b.online ? '信号良好' : '未连接',
    mini: false,
    log: [],
    memories: [],
    lastAction: ''
  }
  deviceFields(c, d, b)
  c.devices.unshift(d)
  if (b.patientId) {
    const p = activePatient(c, b.patientId)
    bind(
      c,
      p.id,
      [...c.devices.filter((v) => v.patientId === p.id).map((v) => v.id), d.id],
      p.primary || d.id
    )
  }
  return d.id
}
function deviceAction(c, b) {
  if (b.action === 'refresh') {
    for (const d of c.devices) {
      if (d.online) d.heartbeat = c.clock
      d.lastCheck = formatDateTime()
    }
    return
  }
  const d = find(c.devices, b.id)
  if (b.action === 'mini') {
    check(d.kind === '音箱' && d.patientId, '请先分配音箱')
    d.mini = !d.mini
    logDevice(d, d.patientId, d.mini ? '扫码绑定小程序' : '解除小程序绑定')
  } else if (b.action === 'test') {
    check(d.online, '请先恢复设备连接')
    d.lastAction = '模拟连通测试通过 · ' + formatDateTime()
  } else if (b.action === 'upgrade') {
    check(d.online, '请先恢复设备连接')
    const version = d.kind === '药盒' ? '1.9.0' : '2.4.0'
    check(d.version !== version, '已是最新版本')
    d.version = version
    d.lastAction = '模拟升级成功 · ' + formatDateTime()
  } else if (b.action === 'refreshMemory') {
    check(d.kind === '音箱' && d.patientId && d.online, '请核对音箱绑定和在线状态')
    d.memoryRead = formatDateTime()
  } else if (b.action === 'clear') {
    check(d.kind === '音箱' && d.patientId, '请核对设备')
    d.memories = []
  } else check(false, '未知操作')
}
function list(c, section, q) {
  const date = q.date || c.today
  check(dayOk(date), '日期无效')
  const byPatient = (id) => c.devices.filter((d) => d.patientId === id)
  const person = (id) => c.patients.find((p) => p.id === id)
  const search = (p) =>
    match(
      q.keyword,
      p.name,
      p.phone,
      p.code,
      p.rx,
      ...c.prescriptions.filter((r) => r.patientId === p.id).map((r) => r.number),
      ...byPatient(p.id).map((d) => d.code)
    )
  const status = (value) => !q.status || q.status === value
  const live = c.patients.filter((p) => !p.deleted)
  let rows
  if (section === 'patients') {
    const snapshotPeople = snapshot(c, date).patients
    rows = snapshotPeople.filter(
      (p) =>
        search(p) &&
        (!q.focus || p.focus) &&
        (!q.risk || p.risk) &&
        (!q.consent || p.consentStatus === q.consent) &&
        (!q.family || q.family === (p.family.some((f) => f.bound) ? '已绑定' : '未绑定')) &&
        (!q.archive || q.archive === (p.archived ? '已归档' : '管理中')) &&
        status(['未绑定', '单设备', '双设备'][byPatient(p.id).length])
    )
  } else if (section === 'devices') {
    rows = c.devices.filter(
      (d) =>
        match(q.keyword, d.code, d.sn, d.mac, d.alias, person(d.patientId)?.name) &&
        (!q.kind || q.kind === d.kind) &&
        (!q.role ||
          q.role ===
            (d.patientId
              ? person(d.patientId)?.primary === d.id
                ? '主提醒'
                : '辅助设备'
              : '待分配')) &&
        status(d.online ? '在线' : '离线') &&
        (!q.bound || q.bound === (d.patientId ? '已绑定' : '待分配'))
    )
  } else if (section === 'tasks') {
    const follow = q.period ? followUps(c) : []
    const late = (t) => followPeriod(c, t) === '已逾期'
    rows = (
      q.period === '全部待办'
        ? [...follow.filter(late), ...unverified(c), ...follow.filter((t) => !late(t))]
        : q.period === '全部待核实'
          ? unverified(c)
          : q.period
            ? follow.filter(
                (t) =>
                  q.period === '全部回访' ||
                  followPeriod(c, t) === q.period ||
                  (q.period === '本日' && t.due.startsWith(date))
              )
            : schedule(c, date)
    ).filter(
      (t) =>
        search(person(t.patientId)) &&
        (!q.owner || (t.owner || person(t.patientId).pharmacist) === q.owner) &&
        (!q.taskId || q.taskId === t.id) &&
        (!q.drug || q.drug === t.drug) &&
        (!q.delivery || q.delivery === t.delivery) &&
        (!q.patientId || Number(q.patientId) === t.patientId) &&
        (q.status === '优先处理' ? ['待核实', '待跟进'].includes(t.status) : status(t.status))
    )
  } else {
    rows = live
      .filter((p) => !p.archived)
      .map((p) => {
        const plan =
          (q.status !== '未开始' && currentPlan(c, p.id, date)) ||
          c.plans
            .filter((v) => v.patientId === p.id && v.start > date)
            .sort((a, b) => a.start.localeCompare(b.start))[0]
        const drafts = c.drafts.filter((d) => d.patientId === p.id)
        const sync = plan ? planSync(c, plan) : ''
        const stopped = c.versions.some((v) => v.patientId === p.id && v.reason === '停用计划')
        return {
          ...p,
          sync,
          drafts,
          future: c.plans.filter((v) => v.patientId === p.id && v.start > date).length,
          plan,
          status: plan
            ? plan.start > date
              ? '未开始'
              : '生效中'
            : drafts.length
              ? '草稿'
              : stopped
                ? '已停用'
                : '无计划'
        }
      })
      .filter(
        (p) =>
          search(p) &&
          (!q.sync || p.sync === q.sync) &&
          (q.status === '草稿' ? p.drafts.length > 0 : status(p.status))
      )
  }
  return paginate(rows, q)
}
function staffNames(state) {
  return state.users
    .filter((u) => u.role_ids.includes(801) && u.status === 1)
    .map((u) => u.realname)
}
export function changeStaff(state, req, res) {
  const c = state.care
  const from = state.users.find(
    (u) => u.id === Number(req.body.id) && u.role_ids.includes(801)
  )?.realname
  const to = req.body.to
  if (!from || from === to || !staffNames(state).includes(to))
    return res.json(failure(422, '请选择有效接收药师'))
  c.operator = req.careActor || '系统管理员'
  for (const p of c.patients) {
    if (p.pharmacist === from) p.pharmacist = to
    else if (
      !followUps(c).some((t) => t.patientId === p.id && t.owner === from) &&
      !c.shortages.some((s) => s.patientId === p.id && s.handler === from)
    )
      continue
    transferPatient(c, p.id, from, to)
  }
  c.revision++
  res.json(success({}, '已转交'))
}
function scoped(c, req) {
  if (!req.careScope || req.careScope === '全部患者') return c
  const patients = c.patients.filter((p) =>
    req.careScope === '本人管理' ? p.pharmacist === req.careActor : p.dept === req.careDept
  )
  const ids = new Set(patients.map((p) => p.id))
  const keep = (r) => ids.has(r.patientId)
  const filtered = {
    ...c,
    patients,
    devices: c.devices
      .filter((d) => !d.patientId || keep(d))
      .map((d) => ({ ...d, periods: d.periods.filter(keep), log: d.log.filter(keep) })),
    history: Object.fromEntries(Object.entries(c.history).filter(([, r]) => keep(r)))
  }
  for (const k of [
    'timeline',
    'prescriptions',
    'incoming',
    'shortages',
    'plans',
    'messages',
    'health',
    'conversations',
    'signatures',
    'memoryNodes',
    'versions',
    'drafts'
  ])
    filtered[k] = c[k].filter(keep)
  return filtered
}
function allowWrite(c, req, path, b) {
  const view = scoped(c, req)
  if (view === c) return
  const key = path.split('/')[0]
  if (
    (path === 'patients/save' || (path === 'patients/intake/save' && !b.id)) &&
    req.careScope === '本人管理'
  )
    check(!b.pharmacist || b.pharmacist === req.careActor, '只能为本人建档')
  let id = b.patientId
  if (key === 'tasks') id = find(schedule(c, b.date), b.id).patientId
  if (key === 'patients' && b.id) id = b.id
  if (id)
    check(
      view.patients.some((p) => p.id === id),
      '无此患者的管理权限'
    )
  if (key === 'devices' && (b.id || b.ids)) find(view.devices, b.id || b.ids[0])
}
function previewChange(c, b) {
  const tmp = structuredClone(c)
  const id = b.action === 'routine' ? b.id : b.patientId
  if (b.action === 'routine') patientAction(tmp, b)
  else changePlan(tmp, b, !!b.id)
  const show = (data) =>
    schedule(data, c.today)
      .filter((t) => t.patientId === id)
      .map((t) => ({ drug: t.drug, time: t.time, status: t.status, carry: t.carry, dose: t.dose }))
  const plan = tmp.plans.find((v) => v.patientId === id && v.start === b.start)
  return { before: show(c), after: show(tmp), firstCount: plan?.firstCount }
}
export function registerCare(app, state) {
  initFlow(state.care)
  state.care.history = seedHistory(state.care)
  seedServices(state.care)
  const respond = (c, date, req) => {
    const data = snapshot(scoped(c, req), date, req.careAccess)
    const has = (id) => !req.careAccess || req.careAccess.includes(id)
    data.actor = req.careActor || '系统管理员'
    data.scope = req.careScope || '全部患者'
    if (!has(802)) {
      data.patients = data.patients.map(({ id, name, code, primary, archived }) => ({
        id,
        name,
        code,
        primary,
        archived,
        week: [],
        family: [],
        routine: [],
        memories: []
      }))
      Object.assign(data, { timeline: [], prescriptions: [], incoming: [], his: [], examples: {} })
    }
    if (!has(803))
      Object.assign(data, {
        prescriptions: data.prescriptions.map((r) => ({ ...r, evidence: undefined })),
        plans: [],
        drafts: [],
        versions: [],
        planImpact: {},
        products: [],
        catalog: [],
        incoming: []
      })
    if (!has(804)) {
      Object.assign(data, { tasks: [], followUps: [], pendingReview: [], week: [] })
      data.patients.forEach((p) => {
        p.week = []
        p.risk = false
      })
    }
    if (!has(805)) data.devices = []
    if ([802, 803, 804, 805, 806, 807, 808, 809].some((id) => !has(id))) data.timeline = []
    if (has(802))
      data.patients.forEach((p) => {
        p.policy = agreementFor(c, p, '患者端')?.version
        p.familyPolicy = agreementFor(c, p, '家属端')?.version
      })
    return data
  }
  const base = '/app/care/'
  function handle(fn) {
    return (req, res, next) => {
      try {
        state.care.staff = staffNames(state)
        res.json(success(fn(req)))
      } catch (e) {
        if (e instanceof Invalid) res.json(failure(422, e.message))
        else next(e)
      }
    }
  }
  app.get(
    base + 'overview',
    handle((req) => respond(state.care, req.query.date || state.care.today, req))
  )
  for (const section of ['devices', 'patients', 'plans', 'tasks']) {
    app.get(
      base + section + '/index',
      handle((req) => {
        const result = list(scoped(state.care, req), section, req.query)
        if (section === 'plans' && req.careAccess && !req.careAccess.includes(802))
          result.data = result.data.map(
            ({ id, code, name, status, plan, drafts, sync, future }) => ({
              id,
              code,
              name,
              status,
              plan,
              drafts,
              sync,
              future
            })
          )
        if (section === 'patients' && req.careAccess && !req.careAccess.includes(804))
          result.data.forEach((p) => {
            p.week = []
            p.risk = false
          })
        return result
      })
    )
  }
  const write = (method, path, fn) => {
    app[method](
      base + path,
      handle((req) => {
        const b = { ...req.body, actor: req.careActor || '系统管理员' }
        check(b.revision === state.care.revision, '数据已变化，请刷新后再操作')
        allowWrite(state.care, req, path, b)
        const c = structuredClone(state.care)
        c.operator = b.actor
        c.dept = req.careDept || 1
        const id = fn(c, b)
        if (b.patientId && path.endsWith('manage')) {
          const group = path.split('/')[0]
          const record = c[group]?.find((x) => x.id === (id || b.id))
          const label = {
            shortages: '缺药',
            health: '指标',
            conversations: '对话',
            messages: '消息'
          }[group]
          if (label)
            note(
              c,
              b.patientId,
              b.actor,
              [label, record?.title || record?.label || record?.drug, record?.status, b.note]
                .filter(Boolean)
                .join(' · ')
            )
        }
        reconcile(c, state.care, b)
        settle(c, b.actor)
        c.revision++
        const result = { ...respond(c, b.viewDate || c.today, req), savedId: id }
        state.care = c
        return result
      })
    )
  }
  app.post(
    base + 'plans/preview',
    handle((req) => {
      const b = req.body
      allowWrite(state.care, req, b.action === 'routine' ? 'patients/manage' : 'plans/update', b)
      return previewChange(scoped(state.care, req), b)
    })
  )
  write('put', 'workbench/advance', (c, b) => {
    const until = b.until
    check(
      typeof until === 'string' &&
        dayOk(until.slice(0, 10)) &&
        timeOk(until.slice(11)) &&
        until > c.today + ' ' + c.clock &&
        until.slice(0, 10) <= shiftDay(c.today, 1),
      '请选择当前模拟时间之后、明天结束前的时间'
    )
    for (const date of new Set([c.today, until.slice(0, 10)])) {
      for (const t of schedule(c, date)) {
        if (date + ' ' + t.time > until) continue
        if (t.status === '已暂停' && !c.history[t.id]) {
          c.history[t.id] = t
          delete c.overrides[t.id]
          continue
        }
        if (t.status !== '待提醒') continue
        const ok = t.delivery === '待发送'
        const at = date + ' ' + t.time
        const d = c.devices.find((d) => d.id === t.deviceId)
        const delivery = ok ? '已送达' : t.delivery === '待同步' ? '设备离线' : t.delivery
        c.history[t.id] = {
          ...t,
          status: '待核实',
          feedback: ok ? '已提醒，等待核实' : delivery,
          delivery
        }
        delete c.overrides[t.id]
        const p = find(c.patients, t.patientId)
        const channel = d ? (d.kind === '音箱' ? '小智音箱' : '智慧药盒') : '未绑定'
        const base = {
          patientId: t.patientId,
          taskId: t.id,
          at,
          deviceId: t.deviceId,
          deviceCode: d?.code,
          text: t.drug + ' · ' + t.dose
        }
        c.messages.unshift({
          ...base,
          id: nextId(c.messages),
          source: '系统推送',
          type: '用药提醒',
          scene: '服药任务',
          title: t.time + ' 用药提醒',
          channel,
          recipient: '患者本人',
          receiver: p.name,
          status: ok ? '已推送' : '推送失败',
          sent: ok ? at : '',
          delivered: ok ? at : '',
          reason: ok ? '' : delivery,
          events: [{ actor: '模拟调度', text: delivery, at }]
        })
        if (ok)
          c.conversations.unshift({
            ...base,
            id: nextId(c.conversations),
            source: channel,
            type: '未响应',
            status: '待跟进'
          })
      }
    }
    processScheduled(c, until)
    c.today = until.slice(0, 10)
    c.clock = until.slice(11)
    b.viewDate = c.today
  })
  app.post(
    base + 'recognize',
    (_req, _res, next) => setTimeout(next, 450),
    handle((req) => {
      check(
        req.body?.example || ['image/png', 'image/jpeg', 'image/webp'].includes(req.body?.type),
        '模拟识别仅支持 PNG、JPG、WebP 图片'
      )
      return scanExamples(state.care).prescription
    })
  )
  for (const section of ['health', 'shortages', 'messages', 'conversations', 'consent']) {
    if (section !== 'consent')
      app.get(
        base + section + '/index',
        handle((req) => serviceList(scoped(state.care, req), section, req.query))
      )
    write('put', section + '/manage', (c, b) => serviceWrite(section, c, b, taskWrite))
  }
  app.post(
    base + 'conversations/export',
    handle((req) => {
      const { ids, patientId } = req.body || {}
      check(Array.isArray(ids) && ids.length, '请选择要导出的对话')
      const rows = scoped(state.care, req).conversations.filter(
        (r) => r.patientId === patientId && ids.includes(r.id)
      )
      check(rows.length === ids.length, '请核对导出范围')
      return rows
    })
  )
  write('put', 'patients/manage', patientAction)
  write('put', 'plans/manage', planAction)
  write('put', 'devices/manage', deviceAction)
  write('post', 'patients/import/save', (c, b) => {
    check(Array.isArray(b.rows) && b.rows.length && b.rows.length <= 100, '请选择 1 至 100 条档案')
    for (const row of b.rows)
      patientWrite(
        c,
        {
          ...row,
          devices: [],
          primary: 0,
          source: b.source === '模拟 HIS' ? '模拟 HIS' : '批量导入'
        },
        true
      )
  })
  write('post', 'devices/import/save', (c, b) => {
    check(Array.isArray(b.rows) && b.rows.length && b.rows.length <= 100, '请选择 1 至 100 台设备')
    for (const row of b.rows) deviceWrite(c, { ...row, patientId: 0 }, false)
  })
  app.post(
    base + 'patients/recognize',
    handle((req) => {
      const { type, example, patientId } = req.body || {}
      check(
        example === true || ['image/jpeg', 'image/webp', 'image/png'].includes(type),
        '请选择可识别的图片'
      )
      const target = patientId ? activePatient(scoped(state.care, req), patientId) : undefined
      return intakeExample(state.care, target)
    })
  )
  write('post', 'patients/intake/save', saveIntake)
  write('post', 'patients/save', (c, b) => patientWrite(c, b, true))
  write('put', 'patients/update', (c, b) => patientWrite(c, b, false))
  write('put', 'devices/bind', (c, b) => bind(c, b.patientId, b.devices, b.primary))
  write('post', 'devices/save', (c, b) => deviceWrite(c, b, false))
  write('put', 'devices/update', (c, b) => deviceWrite(c, b, true))
  write('delete', 'devices/destroy', (c, b) => {
    const device = find(c.devices, b.ids?.[0])
    check(
      !device.patientId && !Object.values(c.history).some((t) => t.deviceId === device.id),
      '已绑定或有历史记录的设备不能删除'
    )
    for (const log of device.log) {
      const p = find(c.patients, log.patientId)
      p.pastBindings ??= []
      p.pastBindings.push({ code: device.code, at: log.at, text: log.text })
    }
    c.devices = c.devices.filter((d) => d.id !== device.id)
  })
  write('post', 'plans/save', (c, b) => changePlan(c, b, false))
  write('put', 'plans/update', (c, b) => changePlan(c, b, true))
  write('put', 'tasks/update', taskWrite)
}
