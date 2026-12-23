import {
  signature,
  applicable,
  agreementFor,
  pending,
  dayTask,
  medKey,
  note,
  settle
} from './care-flow.js'
import { nextId, formatDateTime, paginate } from './helpers.js'
import { shiftDay } from './care-data.js'
import { check, activePatient, dayOk, find, match, validText } from './care-rules.js'

const deviceLabel = (d) => (d.kind === '音箱' ? '小智音箱' : '智慧药盒')
const getDevice = (c, id) => c.devices.find((d) => d.id === id)
const byTime = (a, b) => b.at.localeCompare(a.at) || b.id - a.id
const messagingTypes = ['用药提醒', '漏服提醒', '复诊提醒', '缺药提醒', '药盒离线', '系统提醒']
const agreement = (c) => c.agreements[0]
const event = (actor, text, at = formatDateTime()) => ({ actor, text, at })
export function seedServices(c) {
  const { today } = c
  c.health = []
  c.messages = []
  c.conversations = []
  c.signatures = []
  c.memoryNodes = []
  c.agreements = [
    {
      name: '智能用药提醒服务知情同意书',
      version: '1.0',
      enabled: true,
      ends: ['患者端', '家属端'],
      devices: ['小智音箱', '智慧药盒'],
      published: shiftDay(today, -40) + ' 08:00',
      publisher: '系统管理员',
      summary: '用于用药提醒、打卡反馈与健康数据查看。',
      body: '## 服务说明\n这是用于产品评审的模拟协议。服务依据已确认的用药计划，在指定的主设备上发送提醒。\n## 信息使用\n授权范围包括用药提醒、打卡记录和健康数据的查看。家属端仅限已关联的联系人。\n## 授权变更\n可联系管理药师变更或撤回授权。'
    }
  ]
  for (const p of c.patients) {
    if (p.consent) signature(c, p, p.signed + ' 09:00')
    for (const f of p.family) if (f.authorized) f.version = '1.0'
    for (const text of p.memories)
      c.memoryNodes.push({
        id: nextId(c.memoryNodes),
        patientId: p.id,
        text,
        source: '药师录入',
        created: p.created,
        updated: p.created,
        synced: p.created
      })
    for (const m of p.messages) {
      const d = getDevice(c, p.primary)
      const channel = m.source === '患者端' ? m.source : deviceLabel(d)
      c.conversations.push({
        id: nextId(c.conversations),
        patientId: p.id,
        at: m.date,
        deviceId: channel === '患者端' ? 0 : d.id,
        deviceCode: channel === '患者端' ? '' : d.code,
        source: channel,
        text: m.text,
        type: '患者聊天',
        status: [2, 4].includes(p.id) ? '待跟进' : '已响应'
      })
    }
    delete p.messages
    delete p.health
  }
  for (let n = 0; n < 7; n++) {
    for (const [patientId, label, v, source] of [
      [1, '晨间血压', '12' + (4 - (n % 4)) + '/80', '家属代录'],
      [2, '晚间血压', '12' + (2 + (n % 5)) + '/76', '患者自报'],
      [4, '空腹血糖', (5.6 + (n % 3) / 10).toFixed(1), '患者自报'],
      [3, '晨间血压', '12' + (3 + (n % 4)) + '/78', '药师录入']
    ]) {
      const evening = label === '晚间血压'
      const at =
        shiftDay(today, -n - (evening ? 1 : 0)) + (evening ? ' 19:15' : ' 07:0' + patientId)
      const pending = n === 0 && [1, 4].includes(patientId)
      c.health.push({
        id: nextId(c.health),
        patientId,
        label,
        value: v,
        source,
        at,
        status: pending ? '待响应' : '已响应',
        ...(pending
          ? {}
          : {
              handler: '周药师',
              handled: at.slice(0, 10) + (evening ? ' 20:15' : ' 09:00'),
              note: '已核对上报数据。'
            })
      })
    }
  }
  for (const s of c.shortages)
    Object.assign(s, { status: '待处理', events: [event(s.source, '提交缺药上报', s.at)] })
  for (const t of Object.values(c.history)) {
    const p = find(c.patients, t.patientId),
      d = getDevice(c, t.deviceId)
    const at = t.date + ' ' + t.time
    const failed = t.delivery !== '已送达'
    const src = deviceLabel(d)
    const link = { patientId: p.id, deviceId: d.id, deviceCode: d.code, taskId: t.id, at }
    if (t.date <= today) {
      const status = failed ? '推送失败' : '已推送'
      c.messages.push({
        ...link,
        id: nextId(c.messages),
        type: '用药提醒',
        source: '系统推送',
        scene: '服药任务',
        title: t.time + ' 用药提醒',
        text: t.drug + ' · ' + t.dose,
        channel: src,
        recipient: '患者本人',
        receiver: p.name,
        status,
        sent: failed ? '' : at,
        delivered: failed ? '' : at,
        reason: failed ? t.delivery : '',
        events: [event('系统', status + (failed ? ' · ' + t.delivery : ''), at)]
      })
    }
    if (failed) continue
    const waiting = ['待核实', '待跟进'].includes(t.status)
    c.conversations.push({
      ...link,
      id: nextId(c.conversations),
      source: src,
      type: waiting ? '未响应' : d.kind === '音箱' ? '小智提醒' : '药盒提醒',
      text: t.drug + ' · ' + t.time + ' 提醒，' + (waiting ? '尚未收到患者反馈' : t.feedback),
      status: waiting ? '待跟进' : '已响应'
    })
  }
  const p = c.patients[0]
  c.messages.push({
    id: nextId(c.messages),
    patientId: p.id,
    at: today + ' 10:20',
    source: '后台创建',
    scene: '人工提醒',
    type: '复诊提醒',
    title: '复诊安排',
    text: '请与家人核对下次复诊安排。',
    channel: '家属端',
    recipient: '家属',
    receiver: p.family[0].name,
    phone: p.family[0].phone,
    status: '待推送',
    events: [event('周药师', '创建待推送消息', today + ' 10:20')]
  })
  const chat = c.conversations.find((r) => r.patientId === 4 && r.type === '患者聊天')
  if (chat) chat.stockId = c.shortages[0].id
  c.conversations.sort(byTime)
  c.health.sort(byTime)
  c.messages.sort(byTime)
}

function visibleMessage(c, m) {
  const { phone, ...view } = m
  if (['待推送', '预约中', '推送失败'].includes(m.status)) {
    const patient = find(c.patients, m.patientId)
    view.blocked = m.closed || reason(c, patient, { ...view, phone })
    if (
      m.scene === '服药任务' &&
      !['待核实', '待跟进'].includes(c.overrides[m.taskId]?.status || c.history[m.taskId]?.status)
    )
      view.blocked = '关联任务已核实，无需再次推送'
  }
  return view
}

export function serviceSnapshot(c, access) {
  const allow = (id) => !access || access.includes(id)
  return {
    health: allow(806) ? c.health : [],
    shortages: allow(807) ? c.shortages : [],
    messages: allow(808) ? c.messages.map((m) => visibleMessage(c, m)) : [],
    conversations: allow(809) ? c.conversations : [],
    agreements: allow(802) || allow(813) ? c.agreements : [],
    draftAgreement: allow(813) ? c.draftAgreement : null,
    signatures: allow(802) ? c.signatures : [],
    memoryNodes: allow(802) ? c.memoryNodes : [],
    access: access || null
  }
}
export function serviceList(c, section, q) {
  const rows = c[section].filter((r) => {
    const p = find(c.patients, r.patientId)
    return (
      (!q.patientId || q.patientId === '0' || r.patientId === Number(q.patientId)) &&
      (!q.deviceId || q.deviceId === '0' || r.deviceId === Number(q.deviceId)) &&
      (!q.taskId || r.taskId === q.taskId) &&
      (!q.receiver || match(q.receiver, p.name, p.phone, r.receiver)) &&
      (!q.content || match(q.content, r.title, r.text)) &&
      (!q.active || (!r.closed && r.status === '推送失败')) &&
      (!q.from || r.at.slice(0, 10) >= q.from) &&
      (!q.to || r.at.slice(0, 10) <= q.to) &&
      (!q.status || (q.status === '未完成' ? r.status !== '已处理' : r.status === q.status)) &&
      ['type', 'channel', 'source', 'label', 'recipient', 'scene'].every(
        (k) => !q[k] || r[k] === q[k]
      ) &&
      match(
        q.keyword,
        p.name,
        p.code,
        p.phone,
        p.rx,
        r.title,
        r.text,
        r.receiver,
        r.drug,
        r.deviceCode
      )
    )
  })
  if (section === 'health' && q.group === 'day') {
    const days = new Map()
    for (const r of rows) {
      const date = r.at.slice(0, 10),
        id = date + '/' + r.patientId
      if (!days.has(id)) days.set(id, { id, date, patientId: r.patientId, readings: {} })
      const group = days.get(id).readings
      if (!group[r.label]) group[r.label] = []
      group[r.label].push(r)
    }
    return paginate(
      [...days.values()].sort((a, b) => b.date.localeCompare(a.date) || a.patientId - b.patientId),
      q
    )
  }
  return paginate(section === 'messages' ? rows.map((m) => visibleMessage(c, m)) : rows, q)
}

export function closeReport(s, note, actor) {
  check(s.status !== '已处理' && validText(note, 180), '请核对上报状态并填写处理结果')
  Object.assign(s, {
    status: '已处理',
    handler: actor,
    handled: formatDateTime(),
    note: note.trim()
  })
  s.events.unshift(event(actor, '已处理 · ' + s.note))
}
function report(c, b, actor) {
  const p = activePatient(c, b.patientId)
  if (b.action === 'create') {
    check(
      validText(b.drug, 100) &&
        validText(b.remaining, 32) &&
        Number.isInteger(b.days) &&
        b.days >= 0 &&
        b.days <= 999,
      '请核对药品、余量及预计可用天数'
    )
    check(
      ['药师登记', '患者上报', '家属上报', '智慧药盒', '小智音箱'].includes(b.source),
      '请选择上报来源'
    )
    const plan = b.planId
      ? find(c.plans, b.planId)
      : c.plans.find(
          (v) =>
            v.patientId === p.id &&
            v.end >= c.today &&
            v.meds.some((m) => m.name === b.drug && (!b.key || medKey(m) === b.key))
        )
    const med = plan?.meds.find((m) => m.name === b.drug && (!b.key || medKey(m) === b.key))
    check(
      !b.planId || (plan.patientId === p.id && med && plan.end >= c.today),
      '请重新选择计划药品'
    )
    const key = med ? medKey(med) : b.key || b.drug.trim()
    check(
      !c.shortages.some(
        (s) =>
          s.patientId === p.id && s.key === key && s.planId === plan?.id && s.status !== '已处理'
      ),
      '该药已有未完成上报，请先处理原记录'
    )
    const id = nextId(c.shortages)
    c.shortages.unshift({
      id,
      patientId: p.id,
      drug: b.drug.trim(),
      key,
      planId: plan?.id,
      spec: med?.spec || b.spec || '',
      remaining: b.remaining.trim(),
      days: b.days,
      source: b.source,
      at: formatDateTime(),
      note: '',
      handler: '',
      status: '待处理',
      events: [event(actor, '提交缺药上报')]
    })
    return id
  }
  const s = find(c.shortages, b.id)
  check(s.patientId === p.id, '上报患者不匹配')
  if (b.action === 'take') {
    check(s.status === '待处理', '该记录已接手')
    s.status = '处理中'
    s.handler = actor
    s.events.unshift(event(actor, '接手处理'))
  } else if (b.action === 'resolve') {
    s.outcome = b.outcome || '已处理'
    if (['联系不上', '待补药'].includes(s.outcome)) {
      check(validText(b.note, 180), '请填写跟进说明')
      Object.assign(s, { status: '处理中', handler: actor })
      s.events.unshift(event(actor, s.outcome + ' · ' + b.note))
      return
    }
    if (b.quantity != null) {
      const v = find(c.plans, s.planId),
        m = v.meds.find((m) => medKey(m) === s.key)
      check(
        s.outcome === '已补药' &&
          m &&
          v.end >= c.today &&
          v.patientId === p.id &&
          Number.isFinite(b.quantity) &&
          b.quantity >= 0,
        '请核对补药结果及原计划药品'
      )
      m.remaining = b.quantity
      s.events.unshift(event(actor, '更新计划余量 · ' + b.quantity + ' ' + m.stockUnit))
    }
    closeReport(s, b.note, actor)
  } else check(false, '未知处理方式')
}
function health(c, b, actor) {
  const p = activePatient(c, b.patientId)
  if (b.action === 'batch') {
    check(Array.isArray(b.items) && b.items.length && b.items.length <= 3, '请填写至少一项指标')
    return b.items.map((item) =>
      health(c, { ...b, action: 'create', label: item.label, value: item.value }, actor)
    )[0]
  }
  if (b.action === 'respond') {
    const row = find(c.health, b.id)
    check(
      row.patientId === p.id && row.status === '待响应' && validText(b.note, 200),
      '请核对状态并填写响应说明'
    )
    Object.assign(row, {
      status: '已响应',
      note: b.note.trim(),
      handler: actor,
      handled: formatDateTime()
    })
    return
  }
  check(b.action === 'create' && dayOk(b.date) && b.date <= c.today, '请选择有效的测量日期')
  check(
    ['晨间血压', '晚间血压', '空腹血糖'].includes(b.label) &&
      ['药师录入', '家属代录', '患者自报', '小智音箱', '智慧药盒'].includes(b.source),
    '请选择指标和来源'
  )
  check(
    typeof b.value === 'string' &&
      (b.label === '空腹血糖'
        ? /^[1-9]?\d(\.\d{1,2})?$/.test(b.value) && Number(b.value) > 0
        : /^[1-9]\d{0,2}\/[1-9]\d{0,2}$/.test(b.value)),
    '请核对数值格式，血压按收缩压/舒张压填写'
  )
  check(
    !c.health.some(
      (r) =>
        r.patientId === p.id &&
        r.label === b.label &&
        r.at.startsWith(b.date) &&
        r.source === b.source &&
        r.value === b.value
    ),
    '该患者当日同来源已有相同指标，请勿重复上报'
  )
  const id = nextId(c.health)
  c.health.push({
    id,
    patientId: p.id,
    label: b.label,
    value: b.value,
    source: b.source,
    at: b.date + ' ' + (b.label === '晚间血压' ? '19:00' : '07:00'),
    status: '待响应',
    created: formatDateTime(),
    creator: actor
  })
  c.health.sort(byTime)
  return id
}
function configure(c, b, actor) {
  if (b.action === 'toggle') {
    check(typeof b.enabled === 'boolean', '请指定启用状态')
    agreement(c).enabled = b.enabled
    return
  }
  const { name, version, ends, devices, body, enabled } = b.template || {}
  check(
    validText(name, 60) &&
      validText(version, 24) &&
      validText(body, 12000) &&
      typeof enabled === 'boolean',
    '请填写协议名称、唯一版本号和正文'
  )
  check(
    !c.agreements.some((a) => a.version === version.trim()),
    '已发布版本不可覆盖，请使用新版本号'
  )
  check(
    Array.isArray(ends) &&
      ends.length &&
      ends.every((s) => ['患者端', '家属端'].includes(s)) &&
      Array.isArray(devices) &&
      devices.length &&
      devices.every((s) => ['小智音箱', '智慧药盒'].includes(s)),
    '请指定适用端与设备'
  )
  const summary = String(b.template.summary || '').trim()
  check(summary.length <= 350, '摘要不能超过350字')
  const template = {
    rich: !!b.template.rich,
    summary,
    name: name.trim(),
    version: version.trim(),
    ends,
    devices,
    body,
    enabled
  }
  if (b.action === 'draft') c.draftAgreement = template
  else {
    check(b.action === 'publish', '请选择操作')
    c.agreements.unshift({ ...template, published: formatDateTime(), publisher: actor })
    c.draftAgreement = null
    for (const p of c.patients.filter((p) => !p.deleted)) {
      if (p.consent && applicable(c, p, template)) {
        Object.assign(p, { consent: false, consentStatus: '待确认', signed: '' })
        note(c, p.id, actor, '患者端待确认 · V' + template.version)
      }
      if (applicable(c, p, template, '家属端'))
        for (const f of p.family.filter((f) => f.bound)) {
          f.authorized = false
          note(c, p.id, actor, '家属端待确认 · ' + f.name + ' V' + template.version)
        }
    }
  }
}

function reason(c, p, m) {
  if (m.channel === '医药师站内') return p.pharmacist === m.receiver ? '' : '管理药师已变更'
  const a = agreementFor(c, p, m.channel === '家属端' ? '家属端' : '患者端')
  if (!p.consent || !a?.enabled || !agreementFor(c, p, '患者端')?.enabled)
    return '未确认当前协议或协议已停用'
  if (m.channel === '家属端')
    return p.family.some(
      (f) => f.bound && f.authorized && f.name === m.receiver && f.phone === m.phone
    )
      ? ''
      : '家属未授权或绑定已变更'
  if (m.channel === '患者端') return p.name === m.receiver ? '' : '接收人已变更'
  if (!a.devices.includes(m.channel)) return '设备不在协议范围内'
  const d = getDevice(c, m.deviceId)
  if (!d || d.patientId !== p.id || d.id !== p.primary || deviceLabel(d) !== m.channel)
    return '主设备或绑定关系已变更'
  return d.online ? '' : '设备离线'
}
export function recordDelivery(c, taskId, actor) {
  const m = c.messages.find((m) => m.taskId === taskId && m.scene === '服药任务')
  if (m) {
    check(!m.closed && m.status === '推送失败', '原推送已经处理，请通过人工核实或补发提醒处理')
    Object.assign(m, {
      status: '已推送',
      reason: '',
      sent: formatDateTime(),
      delivered: formatDateTime()
    })
    m.events.unshift(event(actor, '模拟重试成功'))
  }
}
function message(c, b, actor, retry) {
  const p = activePatient(c, b.patientId)
  if (b.action === 'create') {
    check(
      validText(b.title, 60) && validText(b.text, 500) && messagingTypes.includes(b.type),
      '请完善消息类型、标题和内容'
    )
    check(
      Array.isArray(b.targets) && b.targets.length && new Set(b.targets).size === b.targets.length,
      '请选择接收渠道，不要重复选择'
    )
    if (b.scheduled)
      check(
        dayOk(b.scheduled.slice(0, 10)) &&
          /^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(b.scheduled) &&
          b.scheduled > c.today + ' ' + c.clock,
        '预约时间须晚于模拟时间'
      )
    if (b.taskId)
      check(
        c.history[b.taskId]?.patientId === p.id && pending(dayTask(c, b.taskId).status),
        '请选择该患者已发生的服药任务'
      )
    if (b.stockId) {
      const stock = find(c.shortages, b.stockId)
      check(
        stock.patientId === p.id && stock.status !== '已处理' && !b.taskId,
        '请核对缺药上报状态与患者'
      )
    }
    const batch = []
    for (const target of b.targets) {
      const d = getDevice(c, p.primary)
      const f = p.family.find((f) => '家属端/' + f.phone === target && f.bound)
      let to
      if (f) to = { channel: '家属端', recipient: '家属', receiver: f.name, phone: f.phone }
      else if (target === '患者端')
        to = { channel: target, recipient: '患者本人', receiver: p.name }
      else if (target === '医药师站内' && p.pharmacist)
        to = { channel: target, recipient: '医药师', receiver: p.pharmacist }
      else if (d && target === '设备/' + d.id)
        to = {
          channel: deviceLabel(d),
          deviceId: d.id,
          deviceCode: d.code,
          recipient: '患者本人',
          receiver: p.name
        }
      check(to, '接收人或设备已变更')
      const error = reason(c, p, to)
      check(!error || error === '设备离线', error)
      const status = b.scheduled ? '预约中' : b.pending ? '待推送' : error ? '推送失败' : '已推送'
      const at = formatDateTime()
      batch.push({
        ...to,
        patientId: p.id,
        id: nextId(c.messages) + batch.length,
        taskId: b.taskId || '',
        type: b.type,
        stockId: b.stockId,
        scheduled: b.scheduled,
        sent: status === '已推送' ? at : '',
        delivered: status === '已推送' && to.deviceId ? at : '',
        scene: b.taskId ? '任务补发' : b.stockId ? '缺药上报' : '人工提醒',
        source: '后台创建',
        title: b.title.trim(),
        text: b.text.trim(),
        at,
        status,
        reason: b.pending ? '' : error,
        events: [event(actor, status + (error && !b.pending ? ' · ' + error : ''), at)]
      })
    }
    c.messages.unshift(...batch)
    return batch[0].id
  }
  const m = find(c.messages, b.id)
  if (b.action === 'close') {
    check(
      m.patientId === p.id && m.status === '推送失败' && !m.closed && validText(b.note, 180),
      '请核对失败记录并填写处理结果'
    )
    m.closed = b.note
    m.events.unshift(event(actor, '已人工处理 · ' + b.note))
    return
  }
  check(
    m.patientId === p.id && !m.closed && ['待推送', '推送失败', '预约中'].includes(m.status),
    '消息已处理或归属不符'
  )
  if (b.action === 'cancel') {
    m.status = '已取消'
    m.events.unshift(event(actor, '已取消后续推送'))
    return
  }
  check(b.action === 'send' && m.status !== '预约中', '请等待预约时间')
  check(!m.taskId || pending(dayTask(c, m.taskId).status), '关联任务已经核实')
  check(!m.stockId || find(c.shortages, m.stockId).status !== '已处理', '缺药事项已处理')
  const error = reason(c, p, m)
  check(!error, error)
  if (m.scene === '服药任务')
    retry(c, { id: m.taskId, date: m.taskId.slice(0, 10), action: 'retry', actor })
  else {
    Object.assign(m, {
      status: '已推送',
      sent: formatDateTime(),
      delivered: m.deviceId ? formatDateTime() : '',
      reason: ''
    })
    m.events.unshift(event(actor, '模拟推送成功'))
  }
}

export function processScheduled(c, until) {
  settle(c, '模拟调度')
  for (const m of c.messages.filter((m) => m.status === '预约中' && m.scheduled <= until)) {
    const p = find(c.patients, m.patientId)
    const error = reason(c, p, m)
    Object.assign(m, {
      status: error ? '推送失败' : '已推送',
      reason: error,
      sent: error ? '' : m.scheduled,
      delivered: m.deviceId && !error ? m.scheduled : ''
    })
    m.events.unshift(event('模拟调度', m.status + (error ? ' · ' + error : ''), m.scheduled))
  }
}
export function serviceWrite(section, c, b, retry) {
  if (section === 'health') return health(c, b, b.actor)
  if (section === 'shortages') return report(c, b, b.actor)
  if (section === 'messages') return message(c, b, b.actor, retry)
  if (section === 'consent') return configure(c, b, b.actor)
  if (section === 'conversations') {
    const p = activePatient(c, b.patientId)
    const row = find(c.conversations, b.id)
    check(
      row.patientId === p.id && row.status === '待跟进' && validText(b.note, 200),
      '请核对会话并填写跟进结果'
    )
    if (b.result) {
      check(row.taskId, '本次对话没有关联任务')
      retry(c, {
        action: 'verify',
        actor: b.actor,
        date: row.taskId.slice(0, 10),
        id: row.taskId,
        status: b.result,
        note: b.note
      })
    }
    Object.assign(row, {
      note: b.note.trim(),
      handler: b.actor,
      handled: formatDateTime(),
      status: '已跟进'
    })
  }
}

export function reconcile(c, prior, b) {
  for (const p of c.patients) {
    const old = prior.patients.find((x) => x.id === p.id)
    if (p.consentStatus !== old?.consentStatus && p.consentStatus !== '待确认') {
      signature(c, p, formatDateTime(), b.actor, b.reason || '')
    }
    if (p.deleted || old?.memories.join('\n') === p.memories.join('\n')) continue
    const nodes = c.memoryNodes.filter((n) => n.patientId === p.id)
    c.memoryNodes = c.memoryNodes.filter((n) => n.patientId !== p.id)
    for (const [i, text] of p.memories.entries()) {
      const same = nodes.find((n) => n.text === text)
      if (same) c.memoryNodes.push(same)
      else {
        const now = formatDateTime()
        const existing = nodes.length === p.memories.length ? nodes[i] : undefined
        c.memoryNodes.push({
          id: existing?.id || nextId([...nodes, ...c.memoryNodes]),
          patientId: p.id,
          text,
          source: existing?.source || b.actor,
          created: existing?.created || now,
          updated: now,
          synced: ''
        })
      }
    }
  }
}
