import { registerXiaozhi, xzPath, fromWire, deviceByMac } from './xiaozhi.js'
import {
  initFlow,
  note,
  prescriptionInHospital,
  recordRx,
  medKey,
  followUps,
  unverified,
  followPeriod,
  familyAction,
  listExceptions,
  preserveSlots,
  deviceFields,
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
  patientConversations,
  closeReport,
  recordDelivery,
  processScheduled
} from './care-services.js'

function planSync(c, p) {
  const person = find(c.patients, p.patientId)
  const d = c.devices.find((x) => x.id === person.primary && x.patientId === person.id)
  if (!d) return '无设备'
  return d.online ? p.syncIssue || '已同步' : '待同步'
}

// 在写入提交后模拟音箱回执。预览、离线、已替换或停用的计划不能收到旧回执。
function deviceReceipts(state) {
  const pending = new Map()
  function schedule() {
    const c = state.care
    const waiting = new Map()
    for (const plan of c.plans) {
      if (!plan.syncIssue || plan.end < c.today) continue
      const status = planSync(c, plan)
      if (status === '下发中' || status === '等待回执') waiting.set(plan.id, status)
    }
    for (const [id, job] of pending) {
      if (waiting.get(id) === job.status) continue
      clearTimeout(job.timer)
      pending.delete(id)
    }
    for (const [id, status] of waiting) {
      if (pending.has(id)) continue
      const timer = setTimeout(() => {
        pending.delete(id)
        const current = state.care
        const plan = current.plans.find((v) => v.id === id)
        if (!plan || plan.end < current.today || planSync(current, plan) !== status) return
        // 设备状态不改变计划内容的修订号，避免打断药师正在编辑的表单。
        plan.syncIssue = status === '下发中' ? '等待回执' : ''
        if (!plan.syncIssue) {
          plan.lastSync = formatDateTime()
          note(current, plan.patientId, '小智音箱', plan.title + ' · 设备已回执')
        }
        schedule()
      }, 1000)
      pending.set(id, { status, timer: timer.unref() })
    }
  }
  return schedule
}

function schedule(c, date) {
  const rows = []
  for (const plan of c.plans) {
    if (date < plan.start || date > plan.end) continue
    const person = find(c.patients, plan.patientId)
    const sync = planSync(c, plan)
    plan.meds.forEach((med, index) => {
      if (med.startDate && date < med.startDate) return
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
          delivery: sync === '已同步' ? '待发送' : sync,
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
        if (med.startDate && date < med.startDate) return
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
                  { time: '08:30:15', text: '重试成功，音箱已接收' },
                  { time: '08:32:04', text: '音箱语音确认服用' },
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
            method: pending || follow ? '未打卡' : status === '未服用' ? '人工核实' : '音箱语音',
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

function deviceSummary(d) {
  return { ...d, memories: d.memories.map((item) => item.content) }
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
          (['无设备', '待同步', '同步失败'].includes(t.delivery) && t.status === '待提醒')
      )
      .map((t) => t.patientId)
  )
  return {
    patients: patients
      .filter((p) => !p.deleted)
      .map((p) => ({ ...p, week: summarize(p.id), risk: !p.archived && alarms.has(p.id) })),
    devices: devices.map(deviceSummary),
    staff,
    routine,
    catalog,
    products,
    plans: c.plans.map((p) => ({ ...p, sync: planSync(c, p) })),
    timeline: c.timeline,
    prescriptions: c.prescriptions,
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
    revision,
    clock,
    today,
    date,
    examples: scanExamples(c),
    week: summarize(0),
    todayTasks: date === today ? undefined : current,
    tasks: date === today ? current : schedule(c, date)
  }
}
function logDevice(d, patientId, text) {
  d.log.unshift({ patientId, at: formatDateTime(), text })
}
function bind(c, patientId, ids, primary) {
  const p = activePatient(c, patientId)
  check(Array.isArray(ids) && ids.length <= 1, '一位患者只能绑定一台音箱')
  const devices = ids.map((id) => find(c.devices, id))
  check(
    devices.every((d) => d.hospitalId === p.hospitalId),
    '只能绑定本院的设备'
  )
  check(
    devices.every((d) => !d.patientId || d.patientId === patientId),
    '设备已被占用'
  )
  check(ids.length ? ids.includes(primary) : primary === 0, '请选择已绑定的音箱')
  for (const d of c.devices) {
    if (d.patientId === p.id && !ids.includes(d.id)) {
      logDevice(d, p.id, '解除绑定')
      const period = d.periods.find((x) => !x.end)
      if (period) {
        period.end = c.today + ' ' + c.clock + ':59'
        ;(c.bindingHistory ??= []).push({
          deviceId: d.id,
          code: d.code,
          ...period,
          mini: d.mini,
          memories: d.memories
        })
      }
      note(c, p.id, c.operator, '解绑 ' + d.code)
      Object.assign(d, {
        patientId: 0,
        bound: '',
        mini: false,
        memoryRead: '',
        lastTest: undefined,
        memories: [],
        lastAction: ''
      })
    } else if (!d.patientId && ids.includes(d.id)) {
      Object.assign(d, {
        patientId: p.id,
        bound: c.today,
        mini: false,
        memories: [],
        lastTest: undefined,
        lastAction: ''
      })
      logDevice(d, p.id, '绑定设备')
      d.periods.push({ patientId: p.id, start: c.today + ' ' + c.clock + ':59', end: '' })
      note(c, p.id, c.operator, '绑定 ' + d.code)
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
      '提醒音箱 · ' + (devices.find((d) => d.id === primary)?.code || '未指定')
    )
  p.primary = primary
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
    pharmacist = c.staff[0],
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
  check(/^1\d{10}$/.test(phone), '请输入 11 位手机号')
  check(
    [rx, contact, allergy, history, past, diagnosis, document].every(
      (x) => typeof x === 'string' && x.length <= 200
    ),
    '请检查档案字段长度'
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
    '请填写联系人姓名、关系和 11 位手机号'
  )
  check(!family.length || family.filter((f) => f.primary).length === 1, '请选择一名主要联系人')
  check(new Set(family.map((f) => f.phone)).size === family.length, '联系人手机号不能重复')
  const id = isNew ? c.nextPatient++ : old.id
  check(
    !c.patients.some(
      (p) =>
        !p.deleted &&
        p.hospitalId === c.hospitalId &&
        p.id !== id &&
        p.name === name.trim() &&
        p.phone === phone
    ),
    '已有同名同手机号患者，请检查已有档案'
  )
  check(
    !document.trim() ||
      !c.patients.some(
        (p) =>
          !p.deleted &&
          p.hospitalId === c.hospitalId &&
          p.id !== id &&
          p.document === document.trim()
      ),
    '证件号已登记，请检查已有档案'
  )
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
    family: family.map(({ name, phone, relation, primary, bound }) => {
      const prev = old?.family.find((f) => f.phone === phone && f.name === name)
      return {
        name,
        phone,
        relation,
        primary,
        bound: !!bound && (isNew || !!prev?.bound),
        ...(prev?.invited && !prev.bound ? { invited: true } : {})
      }
    }),
    pharmacist,
    firstPharmacist,
    updated: formatDateTime()
  }
  if (old) {
    if (old.pharmacist !== pharmacist) transferPatient(c, id, old.pharmacist, pharmacist)
    Object.assign(old, info)
  } else {
    const routine = b.routine || c.routine
    validateRoutine(routine)
    if (b.primary) check(!find(c.devices, b.primary).mini, '该音箱已绑定小程序，请选择未绑定的音箱')
    c.patients.unshift({
      id,
      ...info,
      code: 'P' + (26000 + id),
      hospitalId: c.hospitalId,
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
      check(d.patientId === id && b.checked, '请检查扫码资料与绑定设备')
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
function validateEvidence(c, rx, evidence) {
  check(validText(rx, 60) && !prescriptionInHospital(c, rx, c.hospitalId), '请填写未登记的处方编号')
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
  if (evidence.items !== undefined)
    check(
      Array.isArray(evidence.items) &&
        evidence.items.length <= 15 &&
        evidence.items.every(
          (m) =>
            m &&
            validText(m.name) &&
            Array.isArray(m.times) &&
            m.times.every(timeOk) &&
            typeof m.dose === 'string'
        ),
      '请检查带入的药品信息'
    )
  const validDetails = (d) =>
    d &&
    dayOk(d.issued) &&
    [d.facility, d.department, d.prescriber, d.diagnosis].every(
      (s) => typeof s === 'string' && s.length <= 200
    )
  check(validDetails(evidence.details), '请检查处方日期与开方信息')
  if (evidence.recognized !== undefined) {
    const patient = evidence.recognized?.patient
    check(
      patient &&
        validText(patient.name, 24) &&
        validText(patient.rx, 60) &&
        typeof patient.phone === 'string' &&
        patient.phone.length <= 20 &&
        typeof patient.gender === 'string' &&
        patient.gender.length <= 10 &&
        Number.isInteger(patient.age) &&
        validDetails(evidence.recognized.details),
      '处方识别信息格式不正确'
    )
  }
}

// 复诊只登记处方和可选的方案，不能借此修改患者身份、作息或设备。
function savePrescription(c, { patientId, rx, evidence, plan }) {
  const patient = activePatient(c, patientId)
  check(validText(rx, 60), '请填写处方编号')
  const number = rx.trim()
  const record = c.prescriptions.find((r) => r.patientId === patientId && r.number === number)
  if (evidence) {
    validateEvidence(c, number, evidence)
    const identity = evidence.recognized?.patient
    check(!evidence.image || identity, '缺少处方识别信息')
    if (identity) {
      check(
        ['name', 'gender', 'age', 'phone'].every(
          (key) => identity[key] === '' || identity[key] === patient[key]
        ),
        '处方患者信息与档案不一致，请检查处方'
      )
    }
    check(evidence.details.issued <= c.today, '开方日期不能晚于今天')
    check(evidence.items?.length, '请先录入处方药品')
    check(new Set(evidence.items.map(medKey)).size === evidence.items.length, '处方药品重复')
    recordRx(c, patient, number, evidence.source, c.operator, { evidence, storedOnly: !plan })
  } else {
    check(plan && record?.storedOnly, '请选择该患者尚未用于方案的处方')
  }
  if (!plan) return patientId

  const prior = c.plans
    .filter((v) => v.patientId === patientId && v.end >= c.today)
    .sort((a, b) => b.start.localeCompare(a.start))[0]
  check(plan.id === prior?.id, '提醒方案已变化，请刷新后重试')
  check([c.today, shiftDay(c.today, 1)].includes(plan.start), '请选择今天或明天生效')
  check(
    Array.isArray(plan.meds) && plan.meds.every((m) => m && Number.parseFloat(m.dose) > 0),
    '请补全药品与单次剂量'
  )
  check(new Set(plan.meds.map(medKey)).size === plan.meds.length, '请勿重复添加同一药品')
  changePlan(
    c,
    {
      id: prior?.id,
      patientId,
      title: prior?.title || '日常用药计划',
      start: plan.start,
      end: plan.end ?? prior?.end ?? '',
      meds: plan.meds,
      rx: number,
      reason: '复诊调整提醒方案',
      dispatch: true
    },
    !!prior
  )
  if (record) record.storedOnly = false
  patient.rx = number
  patient.updated = formatDateTime()
  return patientId
}

// 档案、设备、处方和可选方案在同一份模拟状态上校验，通过后才整体提交。
function saveIntake(c, b) {
  const { devices, primary, deviceId, scanId, evidence, plan } = b
  check(Array.isArray(devices), '请检查所选设备')
  check(
    !deviceId || (devices.includes(deviceId) && !find(c.devices, deviceId).patientId),
    '请保留本次待分配设备，或返回设备管理重新选择'
  )
  check(!scanId || (devices.includes(scanId) && b.checked), '请检查扫码信息并保留设备')
  const rx = String(b.rx || '').trim()
  if (evidence) validateEvidence(c, rx, evidence)
  let id = b.id
  if (id) {
    const p = activePatient(c, id)
    check(
      b.checked &&
        b.name === p.name &&
        b.phone === p.phone &&
        (!b.document || !p.document || b.document === p.document),
      '请先确认已有患者身份'
    )
    const previous = c.devices.filter((d) => d.patientId === p.id)
    if (devices.length) {
      check(
        previous.every((d) => devices.includes(d.id)),
        '追加处方不能解除原设备，请从档案管理绑定'
      )
      bind(c, id, devices, primary)
    } else check(!primary && !deviceId, '请检查绑定音箱')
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
      Array.isArray(plan.meds) && plan.meds.every((m) => m && Number.parseFloat(m.dose) > 0),
      '请补全药品与单次剂量'
    )
    const prior = c.plans.find((v) => v.patientId === id && v.end >= c.today)
    check(!prior || (b.id && plan.id === prior.id), '已有提醒方案，请先确认当前用药')
    changePlan(
      c,
      {
        id: plan.id,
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
      !!prior
    )
  }
  p.updated = formatDateTime()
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
    check(p.archived, '患者已在管理中')
    p.updated = formatDateTime()
    p.archived = false
    return
  }
  if (b.action === 'remove') {
    check(
      !p.primary && !c.devices.some((d) => d.patientId === p.id),
      '请先解绑患者的设备，再删除档案'
    )
    for (const plan of c.plans.filter((v) => v.patientId === p.id && v.end >= c.today))
      closePlan(c, plan, shiftDay(c.today, -1), '删除患者档案')
    p.deleted = true
    p.updated = formatDateTime()
    note(c, p.id, b.actor, '删除档案')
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
    check(b.checked, '请先确认患者身份')
    bind(c, p.id, b.devices, b.primary)
    if (b.scanId) {
      const d = find(c.devices, b.scanId)
      check(d.patientId === p.id, '请保留所扫设备')
      if (d.kind === '音箱') d.mini = true
    }
    if (b.number) {
      recordRx(c, p, b.number.trim(), '扫码录入', b.actor)
      p.rx = b.number.trim()
    }
    return p.id
  }
  if (b.action === 'archive') {
    check(!p.primary, '请先解除患者的音箱绑定')
    check(
      !c.plans.some((v) => v.patientId === p.id && v.end >= c.today),
      '请先在整体方案中停止提醒'
    )
    p.archived = true
  } else if (b.action === 'memory') {
    check(Array.isArray(b.memories) && b.memories.every((m) => validText(m, 180)), '请检查记忆内容')
    check(new Set(b.memories).size === b.memories.length, '记忆内容重复')
    p.memories = b.memories
  } else if (b.action === 'syncMemory') {
    for (const m of c.memoryNodes.filter((m) => m.patientId === p.id)) m.synced = formatDateTime()
  } else if (b.action === 'shortage') {
    const shortage = find(c.shortages, b.shortageId)
    check(
      shortage.patientId === p.id && !shortage.note && validText(b.note, 180),
      '请检查缺药记录并填写处理结果'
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
    '请检查用法、提醒时间与作息设置'
  )
  slots.sort((a, b) => a.time.localeCompare(b.time))
  const times = slots.map((s) => s.time)
  check(new Set(times).size === times.length, '同药提醒时间不能重复')
  check(m.remaining == null || (Number.isFinite(m.remaining) && m.remaining >= 0), '余量无效')
  check(slots.length <= 4, '每日提醒次数应为 1 至 4 次')
  if (m.startDate) check(dayOk(m.startDate), '请检查药品开始日期')
  if (m.quantity != null)
    check(
      Number.isFinite(m.quantity) && m.quantity > 0 && validText(m.quantityUnit, 12),
      '请检查药品数量及单位'
    )
  return {
    startDate: m.startDate,
    quantity: m.quantity ?? null,
    quantityUnit: m.quantityUnit || '盒',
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
  const { patientId, title, start, meds } = b
  // 日期引擎只接受 20xx 年。无结束日期的整体方案覆盖整个可排程范围。
  const end = b.end === '' ? '2099-12-31' : b.end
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
  for (const med of medicines) {
    if (!med.startDate) med.startDate = start
    check(med.startDate <= end, '药品开始日期不能晚于方案结束日期')
  }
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
    check(!b.baseUpdated || b.baseUpdated === old.updated, '原方案已变更，请重新检查草稿')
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
  if (b.primary !== undefined && b.reason !== '作息调整')
    check(b.primary === patient.primary, '绑定音箱已变更，请刷新计划后再保存')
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
    evidence: b.evidence || (rx === old?.rx ? old?.evidence : undefined),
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
          m.startDate <= start &&
          !created.suppressed.includes(i + '/' + t) &&
          (t > created.cutoff || c.overrides[[start, created.id, i, t].join('/')])
      ).length,
    0
  )
  check(created.firstCount > 0 || start < end, '此周期内没有可生成的任务，请检查生效日期和提醒时间')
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
    check(new Set(keys).size === keys.length, '保留的临时安排与新计划重叠，请检查调整时间')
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
      '请检查草稿内容'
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
      c.devices.some((d) => d.id === p.primary && d.patientId === p.id && d.online),
      '请先连接音箱'
    )
    const steps = { 下发中: '等待回执', 等待回执: b.fail ? '同步失败' : '' }
    plan.syncIssue = b.step ? (steps[plan.syncIssue] ?? '下发中') : ''
    note(c, p.id, b.actor, plan.title + ' · ' + (plan.syncIssue || '设备已回执'))
    if (!plan.syncIssue) plan.lastSync = formatDateTime()
  } else check(false, '无效操作')
}
function saveDaily(c, b) {
  check(b.date === c.today && Array.isArray(b.items) && b.items.length, '请提交今日提醒调整')
  activePatient(c, b.patientId)
  const rows = schedule(c, b.date).filter((t) => t.patientId === b.patientId)
  const edits = new Map(b.items.map((item) => [item.id, item]))
  check(edits.size === b.items.length, '请勿重复提交同一条提醒')
  for (const item of b.items) {
    const task = find(rows, item.id)
    check(task.status === '待提醒' && task.time > c.clock, '仅可调整未执行的提醒')
    check(
      timeOk(item.time) &&
        item.time > c.clock &&
        validText(item.dose, 30) &&
        parseFloat(item.dose) > 0,
      '请检查提醒时间和剂量'
    )
  }
  const times = rows.map((r) => r.drug + '@' + (edits.get(r.id)?.time ?? r.time))
  check(new Set(times).size === times.length, '同一药品的提醒时间不能重复')
  for (const { id, time, dose } of b.items) {
    c.overrides[id] = { ...c.overrides[id], time, dose: dose.trim(), changed: true }
  }
  note(c, b.patientId, b.actor, '调整今日提醒 · ' + edits.size + ' 次')
}
function taskWrite(c, b) {
  const { date, id, action } = b
  check(dayOk(date), '无效日期')
  const rows = schedule(c, date)
  const target = find(rows, id)
  if (b.patientId != null) check(b.patientId === target.patientId, '提醒不属于当前患者')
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
        '请检查原记录并填写更正原因'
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
        ['发送失败', '设备离线', '同步失败', '下发中', '等待回执'].includes(target.delivery),
      '该任务无需重试'
    )
    const d = find(c.devices, target.deviceId)
    check(
      d.online &&
        d.patientId === target.patientId &&
        find(c.patients, d.patientId).primary === d.id,
      '原音箱离线或已换机，请人工核实'
    )
    Object.assign(patch, {
      delivery: '已送达',
      feedback: '模拟重试已送达，等待核实',
      events: [
        ...(target.events || [{ time: target.time, text: target.feedback }]),
        { time: at, text: '模拟重试已送达' }
      ]
    })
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
        '提醒时间须晚于当前时间，且需填写剂量'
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
function deviceWrite(c, b, edit, initialWifi = '未连接') {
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
    kind === '音箱' && /^[A-Z0-9-]{4,32}$/.test(code || ''),
    '设备编号为 4 至 32 位字母、数字或短横线'
  )
  check(!c.devices.some((d) => d.code === code), '设备编号已存在 ' + code)
  check(
    b.battery == null || (Number.isInteger(b.battery) && b.battery >= 0 && b.battery <= 100),
    '请检查电量'
  )
  const d = {
    id: nextId(c.devices),
    hospitalId: c.hospitalId,
    kind,
    code,
    alias: alias.trim(),
    patientId: 0,
    online: !!b.online,
    heartbeat: b.online ? c.clock : '暂无',
    bound: '',
    version: b.version || '待同步',
    battery: b.battery ?? null,
    wifi: b.online ? '信号良好' : initialWifi,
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
function registrationMac(value) {
  check(validText(value, 32), '请填写设备 MAC 地址')
  const raw = value.trim().replaceAll('-', ':').toUpperCase()
  const mac = /^[0-9A-F]{12}$/.test(raw) ? raw.match(/../g).join(':') : raw
  check(/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac), '请检查 MAC 地址')
  return mac
}
function registrationTarget(c, mac, hospitalId) {
  const registered = c.devices.find((d) => d.mac === mac)
  if (registered) {
    check(registered.hospitalId !== hospitalId, '该设备已添加，请勿重复添加')
    check(!registered.hospitalId, '该设备已归属其他医院，请联系平台管理员')
  }
  return registered
}
function deviceAction(c, b) {
  if (b.action === 'register') {
    const mac = registrationMac(b.mac)
    const registered = registrationTarget(c, mac, c.hospitalId)
    if (registered) {
      check(validText(b.alias, 30), '请填写设备名称')
      registered.hospitalId = c.hospitalId
      registered.alias = b.alias.trim()
      c.devices.splice(c.devices.indexOf(registered), 1)
      c.devices.unshift(registered)
      return registered.id
    }
    let number = 1000 + nextId(c.devices)
    while (c.devices.some((d) => d.code === 'XZ-' + number || d.sn === 'XZ-' + number)) number++
    return deviceWrite(
      c,
      { kind: '音箱', code: 'XZ-' + number, alias: b.alias, mac },
      false,
      '待同步'
    )
  }
  if (b.action === 'refresh') {
    for (const d of c.devices) {
      if (!b.visibleDevices.has(d.id)) continue
      if (d.online) d.heartbeat = c.clock
      d.lastCheck = formatDateTime()
    }
    return
  }
  const d = find(c.devices, b.id)
  if (b.action === 'release') {
    check(d.hospitalId, '设备已解除医院归属')
    check(!d.patientId && !d.mini, '请先解绑患者和小程序，再解除医院归属')
    Object.assign(d, {
      hospitalId: 0,
      alias: '小智音箱 ' + d.code,
      memories: [],
      memoryRead: '',
      mini: false,
      lastTest: undefined,
      lastAction: '',
      online: false,
      heartbeat: '暂无',
      wifi: '待同步',
      battery: null,
      bound: '',
      log: [],
      periods: []
    })
    return d.id
  }
  check(d.hospitalId, '请先由医院添加设备')
  if (b.action === 'rename') {
    check(validText(b.alias, 30), '请填写 1 至 30 个字符的设备名称')
    d.alias = b.alias.trim()
    return d.id
  } else if (b.action === 'mini') {
    check(d.kind === '音箱' && d.patientId, '请先分配音箱')
    d.mini = !d.mini
    logDevice(d, d.patientId, d.mini ? '扫码绑定小程序' : '解除小程序绑定')
  } else if (b.action === 'test') {
    const kinds = {
      medicine_reminder: '用药提醒',
      follow_up_reminder: '复诊提醒',
      custom: '自定义内容'
    }
    check(Object.hasOwn(kinds, b.messageType), '请选择测试类型')
    check(typeof b.content === 'string' && b.content.trim(), '请输入要下发的测试内容')
    check(d.online, '音箱离线，未能下发测试内容，请在设备上线后重试')
    const at = formatDateTime()
    d.lastTest = { messageType: b.messageType, content: b.content.trim(), at }
    d.lastAction = kinds[b.messageType] + '测试已下发 · ' + at
    logDevice(d, d.patientId, d.lastAction)
  } else if (b.action === 'upgrade') {
    check(d.online, '请先恢复设备连接')
    const version = '2.4.0'
    check(d.version !== version, '已是最新版本')
    d.version = version
    d.lastAction = '模拟升级成功 · ' + formatDateTime()
  } else if (b.action === 'refreshMemory') {
    check(d.kind === '音箱', '请检查设备')
    d.memoryRead = formatDateTime()
  } else if (b.action === 'forget') {
    check(
      Number.isInteger(b.index) &&
        typeof b.text === 'string' &&
        d.memories[b.index]?.content === b.text,
      '记忆已变化，请重新查看'
    )
    d.memories.splice(b.index, 1)
  } else if (b.action === 'clear') {
    check(d.kind === '音箱' && d.patientId, '请检查设备')
    d.memories = []
  } else check(false, '未知操作')
}
function list(c, section, q, access) {
  const date = q.date || c.today
  check(dayOk(date), '日期无效')
  const patientDevices = Map.groupBy(c.devices, (d) => d.patientId)
  const byPatient = (id) => patientDevices.get(id) || []
  const person = (id) => c.patients.find((p) => p.id === id)
  const search = (p) =>
    match(
      q.keyword,
      p.name,
      p.phone,
      p.code,
      p.rx,
      ...c.prescriptions.filter((r) => r.patientId === p.id).map((r) => r.number),
      ...(!access || access.includes(805)
        ? byPatient(p.id).flatMap((d) => [d.code, d.mac, d.sn])
        : [])
    )
  const status = (value) => !q.status || q.status === value
  const live = c.patients.filter((p) => !p.deleted)
  let rows
  if (section === 'patients') {
    rows = snapshot(c, date, access).patients.filter(
      (p) =>
        search(p) &&
        (!q.focus || p.focus) &&
        (!q.risk || (p.risk && !p.archived)) &&
        (!q.family || q.family === (p.family.some((f) => f.bound) ? '已绑定' : '未绑定')) &&
        (!q.management || q.management === (p.archived ? '已归档' : p.focus ? '关注' : '正常')) &&
        (!q.archive || q.archive === (p.archived ? '已归档' : '管理中')) &&
        status(p.primary ? '已绑定' : '未绑定') &&
        (!q.online || byPatient(p.id).some((d) => q.online === (d.online ? '在线' : '离线')))
    )
    if (!access || access.includes(805)) {
      rows = rows.map((p) => ({
        ...p,
        boundDevices: byPatient(p.id).map(({ id, code, kind, online }) => ({
          id,
          code,
          kind,
          online
        }))
      }))
    }
  } else if (section === 'devices') {
    rows = c.devices
      .filter(
        (d) =>
          match(q.keyword, d.code, d.sn, d.mac, d.alias, person(d.patientId)?.name) &&
          (!q.kind || q.kind === d.kind) &&
          status(d.online ? '在线' : '离线') &&
          (!q.mini || q.mini === (d.mini ? '已绑定' : '未绑定')) &&
          (!q.category ||
            q.category ===
              (!d.hospitalId ? '未归属' : !d.patientId ? '待分配' : d.online ? '在线' : '离线')) &&
          (!q.bound || q.bound === (d.patientId ? '已绑定' : '待分配'))
      )
      .map(deviceSummary)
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
function staffNames(state, hospitalId) {
  return state.users
    .filter(
      (u) =>
        (!hospitalId || u.dept_id === hospitalId) &&
        u.status === 1 &&
        u.role_ids.some(
          (id) => [801, 802].includes(id) && state.roles.some((r) => r.id === id && r.status === 1)
        )
    )
    .sort((a, b) => Number(b.role_ids.includes(801)) - Number(a.role_ids.includes(801)))
    .map((u) => u.realname)
}
export function changeStaff(state, req, res) {
  const c = state.care
  const account = state.users.find((u) => u.id === Number(req.body.id) && u.role_ids.includes(801))
  const from = account?.realname
  const to = req.body.to
  if (!account || from === to || !staffNames(state, account.dept_id).includes(to))
    return res.json(failure(422, '请选择同院接收药师'))
  c.operator = req.careActor || '系统管理员'
  for (const p of c.patients) {
    if (p.hospitalId !== account.dept_id) continue
    if (p.pharmacist === from) p.pharmacist = to
    else if (
      !followUps(c).some((t) => t.patientId === p.id && t.owner === from) &&
      !c.shortages.some((s) => s.patientId === p.id && s.handler === from)
    )
      continue
    transferPatient(c, p.id, from, to)
  }
  advanceRevision(c, account.dept_id)
  res.json(success({}, '已转交'))
}
// 全平台视图跟踪所有变动。各医院的独立操作不应使另一院正在填写的表单失效。
function revisionFor(c, hospitalId) {
  if (!hospitalId) return c.revision
  return c.hospitalRevisions?.[hospitalId] ?? c.sharedRevision ?? c.revision
}
export function advanceRevision(c, hospitalId) {
  c.sharedRevision ??= c.revision
  c.hospitalRevisions ??= {}
  c.revision++
  if (hospitalId) c.hospitalRevisions[hospitalId] = c.revision
  else {
    c.sharedRevision = c.revision
    c.hospitalRevisions = {}
  }
}
function scoped(c, req) {
  const inHospital = (row) => (req.platform && !req.hospitalId) || row.hospitalId === req.hospitalId
  const patients = c.patients.filter(
    (p) =>
      !p.deleted &&
      inHospital(p) &&
      (req.careScope !== '本人管理' || p.pharmacist === req.careActor)
  )
  const ids = new Set(patients.map((p) => p.id))
  const keep = (r) => ids.has(r.patientId)
  const filtered = {
    ...c,
    revision: revisionFor(c, req.hospitalId),
    patients,
    devices: c.devices
      .filter((d) => inHospital(d) && (!d.patientId || keep(d)))
      .map((d) => ({ ...d, periods: d.periods.filter(keep), log: d.log.filter(keep) })),
    history: Object.fromEntries(Object.entries(c.history).filter(([, r]) => keep(r)))
  }
  for (const k of [
    'timeline',
    'prescriptions',
    'shortages',
    'plans',
    'messages',
    'health',
    'conversations',
    'memoryNodes',
    'versions',
    'drafts'
  ])
    filtered[k] = c[k].filter(keep)
  return filtered
}
function allowWrite(c, req, path, b) {
  const view = scoped(c, req)
  if (path === 'devices/manage') {
    if (b.action === 'release') check(req.platform, '仅平台管理员可以解除医院归属')
    if (b.action === 'refresh') b.visibleDevices = new Set(view.devices.map((d) => d.id))
  }
  if (Array.isArray(b.devices)) for (const deviceId of b.devices) find(view.devices, deviceId)
  if (b.deviceId) find(view.devices, b.deviceId)
  if (b.scanId) find(view.devices, b.scanId)
  if (b.primary) find(view.devices, b.primary)
  const key = path.split('/')[0]
  if (
    (path === 'patients/save' || (path === 'patients/intake/save' && !b.id)) &&
    req.careScope === '本人管理'
  )
    check(!b.pharmacist || b.pharmacist === req.careActor, '只能为本人建档')
  let id = b.patientId
  if (path === 'tasks/update') id = find(schedule(c, b.date), b.id).patientId
  if (key === 'patients' && b.id && path !== 'patients/prescriptions/save') id = b.id
  if (id)
    check(
      view.patients.some((p) => p.id === id),
      '无此患者的管理权限'
    )
  if (key === 'devices' && (b.id || b.ids)) find(view.devices, b.id || b.ids[0])
  return view.patients.find((p) => p.id === id)?.hospitalId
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
  const updateReceipts = deviceReceipts(state)
  initFlow(state.care)
  state.care.history = seedHistory(state.care)
  seedServices(state.care)
  const respond = (c, date, req) => {
    const data = snapshot(scoped(c, req), date, req.careAccess)
    const has = (id) => !req.careAccess || req.careAccess.includes(id)
    data.actor = req.careActor || '系统管理员'
    data.scope = req.careScope || '全部患者'
    data.platform = !!req.platform
    data.hospitalId = req.hospitalId || 0
    data.hospitals = state.depts
      .filter((h) => req.platform || h.id === req.hospitalId)
      .map(({ id, name, status }) => ({ id, name, status }))
    data.staffByHospital = Object.fromEntries(
      data.hospitals.map((h) => [h.id, staffNames(state, h.id)])
    )
    data.staff = staffNames(state, req.hospitalId)
    if (!has(802)) {
      data.patients = data.patients.map(({ id, name, code, primary, archived, hospitalId }) => ({
        hospitalId,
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
      Object.assign(data, { timeline: [], prescriptions: [], examples: {} })
    }
    if (!has(803))
      Object.assign(data, {
        prescriptions: data.prescriptions.map((r) => ({ ...r, evidence: undefined })),
        plans: [],
        drafts: [],
        versions: [],
        planImpact: {},
        products: [],
        catalog: []
      })
    if (!has(804)) {
      Object.assign(data, { tasks: [], todayTasks: [], followUps: [], pendingReview: [], week: [] })
      data.patients.forEach((p) => {
        p.week = []
        p.risk = false
      })
    }
    if (!has(805)) data.devices = []
    if ([802, 803, 804, 805, 806, 807, 808, 809].some((id) => !has(id))) data.timeline = []
    return data
  }
  const base = '/app/care/'
  function handle(fn, code = 200) {
    return (req, res, next) => {
      try {
        res.json({ ...success(fn(req)), code })
      } catch (e) {
        if (e instanceof Invalid) res.json(failure(422, e.message))
        else next(e)
      }
    }
  }
  // 模拟设备服务返回的短时领取凭证。领取前仍需重查版本和设备归属。
  const claims = new Map()
  app.post(
    base + 'devices/claim-ticket',
    handle((req) => {
      const mac = registrationMac(req.body.mac)
      check(
        state.depts.some((h) => h.id === req.hospitalId && h.status === 1),
        '请选择启用中的医院'
      )
      registrationTarget(state.care, mac, req.hospitalId)
      const now = Date.now()
      for (const [key, claim] of claims) if (claim.expires <= now) claims.delete(key)
      const claimTicket = crypto.randomUUID()
      claims.set(claimTicket, {
        mac,
        accountId: req.accountId,
        hospitalId: req.hospitalId,
        revision: revisionFor(state.care, req.hospitalId),
        expires: now + 120000
      })
      return { claimTicket }
    })
  )
  const checkTicket = registerXiaozhi(app, {
    handle,
    view: (req) => scoped(state.care, req),
    respond,
    list,
    schedule,
    plans: (c) => c.plans.map((p) => ({ ...p, sync: planSync(c, p) }))
  })
  app.get(
    base + 'overview',
    handle((req) => {
      const data = respond(state.care, req.query.date || state.care.today, req)
      if (req.query.split) {
        data.patientCount = data.patients.length
        Object.assign(data, { devices: [], products: [], plans: [], tasks: [], conversations: [] })
        if (!req.careAccess || req.careAccess.includes(802)) data.patients = []
      }
      return data
    })
  )
  for (const section of ['devices', 'patients', 'plans', 'tasks']) {
    app.get(
      base + section + '/index',
      handle((req) => {
        const result = list(scoped(state.care, req), section, req.query, req.careAccess)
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
  const write = (method, path, fn, endpoint) => {
    app[method](
      endpoint ? xzPath + endpoint : base + path,
      handle(
        (req) => {
          const input = endpoint ? fromWire(req.body || {}) : req.body
          const b = { ...input, actor: req.careActor || '系统管理员' }
          if (path === 'patients/update' && req.carePreview) {
            const patient = activePatient(scoped(state.care, req), b.id)
            check(b.rx == null || b.rx === patient.rx, '编辑档案不能更改处方')
            b.rx = patient.rx
          }
          if (endpoint === 'patient/delete')
            Object.assign(b, { id: input.patientId, action: 'remove' })
          if (endpoint === 'patient/add')
            check(!b.id && (!b.scanId || b.ticket), '请重新选择患者或扫码')
          if (endpoint === 'patient/unbind') {
            const patient = activePatient(scoped(state.care, req), input.id)
            check(patient.primary, '该患者没有绑定音箱')
            Object.assign(b, { patientId: patient.id, devices: [], primary: 0 })
            delete b.id
          }
          if (endpoint === 'message/send' || endpoint === 'memory/delete') {
            const d = deviceByMac(scoped(state.care, req), input.macAddress)
            b.id = d.id
            if (endpoint === 'message/send') b.action = 'test'
            else {
              const index = d.memories.findIndex((node) => node.id === input.memoryNodeId)
              check(index >= 0 && d.patientId, '记忆已变化，请刷新后重试')
              Object.assign(b, { action: 'forget', index, text: d.memories[index].content })
            }
          }
          if (path === 'patients/manage' && b.action === 'remove' && req.careAccess) {
            const p = find(scoped(state.care, req).patients, b.id)
            check(
              !state.care.plans.some((v) => v.patientId === p.id && v.end >= state.care.today) ||
                req.careAccess.includes(803),
              '无提醒方案管理权限'
            )
          }
          const registering = path === 'devices/manage' && b.action === 'register'
          if (registering) {
            const mac = registrationMac(b.mac)
            registrationTarget(state.care, mac, req.hospitalId)
            const claim = claims.get(b.claimTicket)
            check(
              claim &&
                claim.mac === mac &&
                claim.accountId === req.accountId &&
                claim.hospitalId === req.hospitalId &&
                claim.revision === b.revision &&
                claim.expires > Date.now(),
              '设备领取凭证无效，请重新添加'
            )
          }
          checkTicket(req, b)
          check(
            b.revision === revisionFor(state.care, req.hospitalId),
            '数据已变化，请刷新后再操作'
          )
          if (req.carePreview && path === 'tasks/update')
            check(b.date === state.care.today, '仅可保存今日调整')
          const patientHospital = allowWrite(state.care, req, path, b)
          const c = structuredClone(state.care)
          c.operator = b.actor
          c.hospitalId = patientHospital || req.hospitalId || 1
          if (
            req.careScope === '本人管理' &&
            (path === 'patients/save' || path === 'patients/intake/save')
          )
            b.pharmacist = req.careActor
          if (
            b.action === 'register' ||
            path === 'patients/save' ||
            path === 'patients/intake/save'
          ) {
            check(
              state.depts.some((h) => h.id === c.hospitalId && h.status === 1),
              '请选择启用中的医院'
            )
          }
          c.staff = staffNames(state, c.hospitalId)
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
          const originalHospital =
            path === 'devices/manage' && b.id
              ? state.care.devices.find((d) => d.id === b.id)?.hospitalId
              : undefined
          advanceRevision(c, req.hospitalId || originalHospital || patientHospital)
          const result = { ...respond(c, b.viewDate || c.today, req), savedId: id }
          if (registering) {
            const mac = registrationMac(b.mac)
            for (const [key, claim] of claims) if (claim.mac === mac) claims.delete(key)
          }
          state.care = c
          updateReceipts()
          return result
        },
        endpoint ? 0 : 200
      )
    )
  }
  write('post', 'patients/intake/save', saveIntake, 'patient/add')
  write('post', 'patients/manage', patientAction, 'patient/delete')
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
        const channel = d ? '小智音箱' : '未绑定'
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
  for (const section of ['health', 'shortages', 'messages', 'conversations']) {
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
      const rows = patientConversations(scoped(state.care, req)).filter(
        (r) => r.patientId === patientId && ids.includes(r.id)
      )
      check(rows.length === ids.length, '请检查导出范围')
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
          source: '批量导入'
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
      const { kind, image, used = [] } = req.body
      if (kind) {
        check(
          typeof image === 'string' &&
            image.length < 2000000 &&
            /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image),
          '请上传可读取的图片'
        )
        check(
          ['prescription', 'package', 'barcode'].includes(kind) && Array.isArray(used),
          '请选择识别类型'
        )
      }
      const result = intakeExample(scoped(state.care, req), target)
      if (kind === 'package' || kind === 'barcode') {
        const products = state.care.products
        const first = kind === 'package' ? 2 : 3
        const product = [...products.slice(first), ...products.slice(0, first)].find(
          (p) => !used.includes(p.name)
        )
        check(product, '没有可追加的药品，请从药品库选择')
        result.meds = [
          {
            ...product,
            dose: '',
            times: [state.care.routine[0]],
            guide: '遵医嘱',
            quantity: 1,
            quantityUnit: '盒'
          }
        ]
      }
      return result
    })
  )
  write('post', 'patients/intake/save', saveIntake)
  write('post', 'patients/prescriptions/save', savePrescription)
  write('post', 'patients/save', (c, b) => patientWrite(c, b, true))
  write('put', 'patients/update', (c, b) => patientWrite(c, b, false))
  const updateBinding = (c, b) => bind(c, b.patientId, b.devices, b.primary)
  write('put', 'devices/bind', updateBinding)
  write('post', 'devices/bind', updateBinding, 'patient/unbind')
  write('post', 'devices/manage', deviceAction, 'message/send')
  write('post', 'devices/manage', deviceAction, 'memory/delete')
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
  write('put', 'tasks/daily', saveDaily)
}
