import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { shiftDay } from '../src/care-data.js'
process.env.NODE_ENV = 'test'

async function startCareServer(t, role) {
  const server = createApp().listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const origin = 'http://127.0.0.1:' + server.address().port
  let auth = ''
  let revision
  const req = async (path, body, method = body ? 'PUT' : 'GET', expected = 200) => {
    const res = await fetch(origin + (path.startsWith('/') ? path : '/app/care/' + path), {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: auth },
      body: body ? JSON.stringify({ revision, ...body }) : undefined
    })
    const result = await res.json()
    assert.equal(result.code, expected, result.message)
    revision = result.data?.revision ?? revision
    return result.data
  }
  await req('overview', null, 'GET', 401)
  // 已退出小智业务端的历史接口，继续使用脚手架的独立本地账号验证原有数据行为。
  const signIn = (name) =>
    typeof name === 'object'
      ? req('/core/login', { ...name, code: '1234', uuid: 'mock-captcha' }, 'POST')
      : name === 'scaffold'
        ? req(
            '/core/login',
            {
              username: 'admin',
              password: '123456',
              code: '1234',
              uuid: 'mock-captcha'
            },
            'POST'
          )
        : req('/mock/care-preview', { role: name }, 'POST')
  const login = await signIn(role)
  auth = 'Bearer ' + login.access_token
  await req('/core/system/dictAll')
  const c = await req('overview')
  async function switchTo(role) {
    const login = await signIn(role)
    auth = 'Bearer ' + login.access_token
    return req('/core/system/menu')
  }
  return { req, c, switchTo }
}

test('拍摄处方建档、绑定音箱与用药方案一起保存，校验不通过时不分配设备', async (t) => {
  const { c, req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const speaker = c.devices.find((d) => !d.patientId && d.online && d.kind === '音箱').id
  const spare = c.devices.find((d) => !d.patientId && d.online && d.id !== speaker).id
  const r = await req('patients/recognize', { type: 'image/jpeg' }, 'POST')
  assert.equal(r.meds.length, 2)
  assert.ok(r.meds.every((m) => !m.confirmed))
  const input = {
    ...r.patient,
    devices: [speaker],
    primary: speaker,
    deviceId: speaker,
    scanId: speaker,
    checked: true,
    evidence: {
      source: '拍摄处方',
      details: { ...r.details, department: '已修改科室' },
      recognized: { patient: r.patient, details: r.details },
      original: r.meds,
      image: 'data:image/jpeg;base64,/9j/2Q=='
    },
    plan: { title: '确认后创建', start: c.today, end: shiftDay(c.today, 29), meds: r.meds }
  }
  await req(
    'patients/intake/save',
    { ...input, plan: { ...input.plan, meds: [{ ...r.meds[0], dose: '' }] } },
    'POST',
    422
  )
  assert.ok(r.meds.every((m) => !('confirmed' in m)))
  await req('patients/intake/save', { ...input, devices: [spare], primary: spare }, 'POST', 422)
  await req('patients/intake/save', { ...input, devices: [speaker, spare] }, 'POST', 422)
  await req(
    'patients/intake/save',
    { ...input, evidence: { ...input.evidence, image: 'invalid' } },
    'POST',
    422
  )
  await req(
    'patients/intake/save',
    { ...input, evidence: { ...input.evidence, recognized: { patient: {}, details: r.details } } },
    'POST',
    422
  )
  const unchanged = await req('overview')
  assert.equal(unchanged.revision, c.revision)
  assert.equal(unchanged.patients.length, c.patients.length)
  assert.equal(unchanged.prescriptions.length, c.prescriptions.length)
  assert.ok(!unchanged.devices.find((d) => d.id === speaker).patientId)
  const { savedId } = await req('patients/intake/save', input, 'POST')
  const state = await req('overview')
  const p = state.patients.find((v) => v.id === savedId)
  assert.equal(p.primary, speaker)
  assert.ok(!('consentStatus' in p))
  assert.equal(state.devices.filter((d) => d.patientId === p.id).length, 1)
  assert.ok(state.devices.find((d) => d.id === speaker).mini)
  assert.deepEqual(state.prescriptions.find((v) => v.number === p.rx).evidence, input.evidence)
  assert.equal(state.plans.find((v) => v.patientId === p.id).sync, '下发中')
  assert.deepEqual(
    state.tasks.filter((v) => v.patientId === p.id).map((v) => v.deviceId),
    [speaker, speaker]
  )
  await req('patients/intake/save', input, 'POST', 422)
  await switchTo('R_DEVICE')
  await req('patients/recognize', { example: true }, 'POST', 403)
  await req('patients/intake/save', input, 'POST', 403)
})
test('新增患者只接受未绑定患者且未绑定小程序的音箱，保存档案不绑定小程序', async (t) => {
  const { c, req } = await startCareServer(t, 'R_CARE_ADMIN')
  const assigned = c.devices.find((d) => d.patientId && !d.mini)
  const linked = c.devices.find((d) => !d.patientId && d.mini)
  const free = c.devices.find((d) => !d.patientId && !d.mini && !d.online)
  const add = (d, expected, deviceId = 0) =>
    req(
      '/xiaozhiadmin/app/patient/add',
      { ...c.examples.patient, devices: [d.id], primary: d.id, device_id: deviceId },
      'POST',
      expected
    )
  await add(assigned, 422)
  await add(linked, 422)
  await add(linked, 422, linked.id)
  const unchanged = await req('overview')
  assert.equal(unchanged.revision, c.revision)
  assert.deepEqual(unchanged.devices, c.devices)
  assert.equal(unchanged.patients.length, c.patients.length)
  const saved = await add(free, 0)
  const speaker = saved.devices.find((d) => d.id === free.id)
  assert.equal(speaker.patientId, saved.savedId)
  assert.equal(speaker.mini, false)
})

test('手动无设备建档，建档入口不允许覆盖已有患者，旧接口保留身份和重复校验', async (t) => {
  const { c, req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const fields = { ...c.examples.patient, devices: [], primary: 0, rx: '', history: '示例病史' }
  const { savedId: id } = await req('patients/intake/save', fields, 'POST')
  await req('patients/intake/save', fields, 'POST', 422)
  const r = await req('patients/recognize', { patientId: id, example: true }, 'POST')
  assert.equal(r.patient.phone, fields.phone)
  const input = {
    ...fields,
    id,
    rx: r.patient.rx,
    history: '不应覆盖',
    checked: true,
    evidence: { source: '示例处方', original: r.meds, details: r.details }
  }
  await req('patients/intake/save', input, 'POST', 403)
  assert.equal((await req('overview')).patients.find((p) => p.id === id).rx, '')
  await switchTo('scaffold')
  await req('patients/intake/save', { ...input, checked: false }, 'POST', 422)
  await req('patients/intake/save', { ...input, phone: '13900009999' }, 'POST', 422)
  await req('patients/intake/save', input, 'POST')
  await req('patients/intake/save', input, 'POST', 422)
  const state = await req('overview')
  const p = state.patients.find((v) => v.id === id)
  assert.equal(state.patients.length, c.patients.length + 1)
  assert.equal(p.history, fields.history)
  assert.equal(p.primary, 0)
  assert.equal(p.rx, r.patient.rx)
  assert.equal(state.plans.length, c.plans.length)
  assert.equal(state.prescriptions.find((v) => v.number === p.rx).evidence.original.length, 2)
})
test('扫码建档到更换音箱、草稿发布、模拟回执、回访和跨天查账', async (t) => {
  const { c, req } = await startCareServer(t, 'scaffold')
  const [speaker, replacement] = c.devices.filter((d) => !d.patientId && d.online).map((d) => d.id)
  const devices = [speaker]
  const { savedId: patientId } = await req(
    'patients/save',
    { ...c.examples.patient, devices, primary: speaker },
    'POST'
  )
  const tomorrow = shiftDay(c.today, 1)
  const content = {
    patientId,
    primary: speaker,
    title: '音箱换机验证',
    start: c.today,
    end: tomorrow,
    dispatch: true,
    meds: c.examples.prescription.map((m) => ({ ...m, confirmed: true }))
  }
  const draft = await req('plans/manage', { action: 'draft', patientId, content })
  assert.equal(draft.patients.find((p) => p.id === patientId).primary, speaker)
  const input = { ...content, draftId: draft.savedId }
  const preview = await req('plans/preview', input, 'POST')
  assert.equal(preview.firstCount, 2)
  const active = await req('plans/save', input, 'POST')
  const plan = (s) => s.plans.find((v) => v.patientId === patientId)
  assert.equal(plan(active).sync, '下发中')
  assert.equal(active.patients.find((p) => p.id === patientId).primary, speaker)
  const step = { action: 'sync', patientId, id: plan(active).id, step: true }
  for (const [fail, status] of [
    [false, '等待回执'],
    [true, '同步失败'],
    [false, '下发中'],
    [false, '等待回执'],
    [false, '已同步']
  ])
    assert.equal(plan(await req('plans/manage', { ...step, fail })).sync, status)
  const advance = (until) => req('workbench/advance', { until })
  const after = await advance(c.today + ' 12:31')
  const [first, second] = after.tasks.filter((v) => v.patientId === patientId)
  assert.equal(first.delivery, '已送达')
  assert.equal(first.deviceId, speaker)
  assert.equal(
    after.messages.filter((m) => m.taskId === first.id && m.status === '已推送').length,
    1
  )
  const changed = await req('devices/bind', {
    patientId,
    devices: [replacement],
    primary: replacement
  })
  assert.deepEqual(
    changed.tasks.filter((v) => v.patientId === patientId).map((v) => v.deviceId),
    [speaker, replacement]
  )
  await req('tasks/update', { id: second.id, date: c.today, action: 'pause', note: '模拟暂停' })
  await req('tasks/update', {
    id: first.id,
    date: c.today,
    action: 'verify',
    status: '未服用',
    book: true,
    due: tomorrow + ' 09:00',
    owner: c.staff[0],
    note: '联系家属'
  })
  const next = await advance(tomorrow + ' 09:01')
  assert.equal(next.today, tomorrow)
  assert.equal(next.date, tomorrow)
  assert.equal(next.followUps.find((v) => v.id === first.id).period, '已逾期')
  assert.ok(!next.messages.some((m) => m.taskId === second.id))
  await req('tasks/update', { action: 'resume', id: second.id, date: c.today }, 'PUT', 422)
  const queue = await req('tasks/index?period=全部待办&limit=100')
  assert.equal(queue.total, next.followUps.length + next.pendingReview.length)
  assert.equal(queue.data.filter((t) => t.id === first.id).length, 1)
  assert.equal((await req('tasks/index?period=全部待办&patientId=' + patientId)).total, 1)
  const done = await req('tasks/update', {
    id: first.id,
    date: c.today,
    action: 'finishFollow',
    note: '已联系家属'
  })
  assert.ok(!done.followUps.some((t) => t.id === first.id))
  assert.equal((await req('tasks/index?period=全部待办&patientId=' + patientId)).total, 0)
})
test('跨天后关闭推送失败记录不再允许从任务再次重试', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const m = c.messages.find((m) => m.status === '推送失败' && m.reason === '发送失败')
  assert.ok(m)
  await req('workbench/advance', { until: shiftDay(c.today, 1) + ' 11:00' })
  await req('messages/manage', {
    action: 'close',
    id: m.id,
    patientId: m.patientId,
    note: '已电话通知'
  })
  await req(
    'tasks/update',
    { action: 'retry', date: m.taskId.slice(0, 10), id: m.taskId },
    'PUT',
    422
  )
  assert.equal((await req('overview')).messages.find((r) => r.id === m.id).closed, '已电话通知')
})
test('作息变更预览与保存相同，已执行时段不重发，越过当前时间保留今日未执行安排', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const times = (s) => s.tasks.filter((v) => v.patientId === 4).map((v) => v.time)
  const first = c.tasks.find((v) => v.patientId === 4)
  await req('tasks/update', {
    action: 'verify',
    date: c.today,
    id: first.id,
    status: '已服用',
    note: '回访已确认'
  })
  for (const [routine, expected] of [
    [
      ['11:00', '12:00', '18:00', '22:00'],
      ['07:30', '12:00', '18:00']
    ],
    [
      ['07:30', '10:00', '18:00', '22:00'],
      ['07:30', '12:00', '18:00']
    ]
  ]) {
    const change = { action: 'routine', id: 4, routine }
    const preview = await req('plans/preview', change, 'POST')
    assert.deepEqual(
      preview.after.map((t) => t.time),
      expected
    )
    assert.deepEqual(times(await req('patients/manage', change)), expected)
    assert.deepEqual(times(await req('overview?date=' + shiftDay(c.today, 1))), routine.slice(0, 3))
  }
})
test('工作台核实、跨天回访、补发失效与更正权限', async (t) => {
  const { c, req, switchTo } = await startCareServer(t, 'scaffold')
  const id = c.tasks.find((t) => t.patientId === 1).id,
    tomorrow = shiftDay(c.today, 1)
  const m = await req('messages/manage', {
    action: 'create',
    patientId: 1,
    taskId: id,
    type: '用药提醒',
    title: '确认',
    text: '演示',
    targets: ['设备/1'],
    pending: true
  })
  const input = {
    date: c.today,
    id,
    action: 'verify',
    note: '模拟',
    status: '待跟进',
    owner: c.staff[1],
    due: tomorrow + ' 14:00'
  }
  await req('tasks/update', input)
  assert.equal((await req('tasks/index?period=本日&date=' + tomorrow)).data[0].id, id)
  await switchTo('scaffold')
  const updated = await req('workbench/advance', { until: tomorrow + ' 14:01' })
  assert.equal(updated.followUps.find((x) => x.id === id).period, '已逾期')
  const v = await req('tasks/update', { ...input, status: '已服用' })
  assert.equal(v.messages.find((x) => x.id === m.savedId).status, '已失效')
  assert.equal(v.conversations.find((x) => x.taskId === id).status, '已跟进')
  assert.ok(!v.followUps.some((x) => x.id === id))
  await req('messages/manage', { action: 'send', id: m.savedId, patientId: 1 }, 'PUT', 422)
  const correction = { ...input, status: '未服用', action: 'correct', reason: '更正测试' }
  await switchTo('R_PHARMACIST')
  await req('tasks/update', correction, 'PUT', 403)
  await switchTo('scaffold')
  const after = await req('tasks/update', { ...correction, viewDate: c.today })
  const task = after.tasks.find((x) => x.id === id)
  assert.equal(task.status, '未服用')
  assert.ok(task.records.some((r) => r.status === '更正前 · 已服用'))
})
test('患者和家属不再有签署字段，旧状态不影响主设备下发或提醒', async (t) => {
  const { c, req } = await startCareServer(t, 'scaffold')
  const patient = c.patients.find((p) => p.id === 10)
  const data = await req('patients/update', {
    ...patient,
    consentStatus: '已撤回',
    consent: false,
    family: patient.family.map((f) => ({ ...f, authorized: true, version: '1.0' }))
  })
  const fields = ['consent', 'consentStatus', 'signed', 'signedVersion', 'policy', 'familyPolicy']
  for (const p of [...data.patients, ...(await req('patients/index?limit=50')).data]) {
    assert.ok(fields.every((key) => !(key in p)))
    assert.ok(p.family.every((f) => !('authorized' in f) && !('version' in f)))
  }
  const plan = data.plans.find((v) => v.patientId === patient.id)
  assert.equal(plan.sync, '已同步')
  const next = data.tasks.find((t) => t.patientId === patient.id && t.status === '待提醒')
  assert.equal(next.delivery, '待发送')
  const sent = await req('messages/manage', {
    action: 'create',
    patientId: patient.id,
    type: '系统提醒',
    title: '测试提醒',
    text: '测试内容',
    targets: ['患者端', '设备/' + patient.primary]
  })
  assert.deepEqual(
    sent.messages.filter((m) => m.title === '测试提醒').map((m) => [m.receiver, m.status]),
    [
      [patient.name, '已推送'],
      [patient.name, '已推送']
    ]
  )
})
test('家属绑定后可接收消息，解绑后阻止待发和新增消息', async (t) => {
  const { c, req } = await startCareServer(t, 'scaffold')
  const p = c.patients.find((p) => p.id === 4)
  const phone = p.family[0].phone
  const family = (mode, code = 200) =>
    req('patients/manage', { action: 'family', mode, id: p.id, phone }, 'PUT', code)
  const message = {
    action: 'create',
    patientId: p.id,
    targets: ['家属端/' + phone],
    title: '家属提醒',
    text: '测试',
    type: '系统提醒',
    pending: true
  }
  await req('messages/manage', message, 'PUT', 422)
  await family('邀请')
  await req('messages/manage', message, 'PUT', 422)
  await family('绑定')
  await family('授权', 422)
  await family('撤回', 422)
  const pending = await req('messages/manage', message)
  const send = { action: 'send', patientId: p.id, id: pending.savedId }
  const sent = await req('messages/manage', send)
  assert.equal(sent.messages.find((m) => m.id === send.id).status, '已推送')
  const queued = await req('messages/manage', message)
  const unbound = await family('解绑')
  assert.ok(unbound.messages.find((m) => m.id === queued.savedId).blocked)
  await req('messages/manage', { ...send, id: queued.savedId }, 'PUT', 422)
  await req('messages/manage', message, 'PUT', 422)
})
test('缺药按计划与规格匹配，完成处理更新对应库存并阻止预约消息', async (t) => {
  const { c, req } = await startCareServer(t, 'scaffold')
  const s = c.shortages[0],
    b = { id: s.id, patientId: s.patientId }
  const m = await req('messages/manage', {
    action: 'create',
    patientId: s.patientId,
    stockId: s.id,
    targets: ['患者端'],
    text: '演示',
    title: '复核',
    type: '缺药提醒',
    scheduled: c.today + ' 12:00'
  })
  const done = await req('shortages/manage', {
    ...b,
    action: 'resolve',
    note: '确认补药',
    outcome: '已补药',
    quantity: 28
  })
  assert.equal(done.plans.find((v) => v.id === s.planId).meds[0].remaining, 28)
  assert.equal(done.messages.find((v) => v.id === m.savedId).status, '已失效')
  for (const product of [c.products[0], c.products.at(-1)]) {
    const { name, spec, maker, pack } = product
    await req('shortages/manage', {
      patientId: 1,
      action: 'create',
      drug: name,
      spec,
      key: [name, spec, maker, pack].join('|'),
      days: 1,
      remaining: '2 片',
      source: '药师登记'
    })
  }
  assert.deepEqual((await req('shortages/index?patientId=1')).data.map((r) => r.spec).sort(), [
    '2.5 mg',
    '5 mg'
  ])
})
test('分日指标整批保存与去重，历史送达记录和预约推送可回查', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const y = await req('overview?date=' + shiftDay(c.today, -1))
  assert.ok(
    y.tasks.length > 0 &&
      y.tasks.every((t) => y.messages.some((m) => m.taskId === t.id && m.delivered))
  )
  const data = {
    patientId: 1,
    action: 'batch',
    date: c.today,
    source: '药师录入',
    items: [
      { label: '晨间血压', value: '120/80' },
      { label: '晚间血压', value: '122/79' },
      { label: '空腹血糖', value: '5.4' }
    ]
  }
  const a = await req('health/manage', data)
  await req('health/manage', data, 'PUT', 422)
  assert.equal((await req('overview')).health.length, c.health.length + 3)
  const q = await req('messages/manage', {
    action: 'create',
    type: '复诊提醒',
    patientId: 1,
    targets: ['患者端'],
    text: '复核',
    title: '模拟',
    scheduled: a.today + ' 11:00'
  })
  const later = await req('workbench/advance', { until: a.today + ' 11:01' })
  assert.equal(later.messages.find((m) => m.id === q.savedId).sent, a.today + ' 11:00')
})
test('指标日汇总按明细条件过滤后合并，同人同日多来源不会被覆盖', async (t) => {
  const { c, req } = await startCareServer(t, 'scaffold')
  const now = c.health.find((r) => r.status === '待响应' && r.at.startsWith(c.today))
  await req('health/manage', {
    patientId: now.patientId,
    action: 'batch',
    date: c.today,
    source: '药师录入',
    items: [{ label: now.label, value: now.value }]
  })
  const query =
    'health/index?status=待响应&patientId=' + now.patientId + '&from=' + c.today + '&to=' + c.today
  const detail = await req(query)
  const grouped = await req(query + '&group=day')
  assert.equal(grouped.total, 1)
  const row = grouped.data[0]
  assert.equal(row.patientId, now.patientId)
  assert.equal(row.date, c.today)
  assert.equal(row.readings[now.label].length, 2)
  assert.equal(new Set(row.readings[now.label].map((r) => r.source)).size, 2)
  assert.deepEqual(
    Object.values(row.readings)
      .flat()
      .map((r) => r.id)
      .sort(),
    detail.data.map((r) => r.id).sort()
  )
  assert.equal((await req(query + '&group=day&keyword=未匹配的名字')).total, 0)
})
test('处方归属和接续计划检索，拒绝旧来源合并操作', async (t) => {
  const { c, req, switchTo } = await startCareServer(t)
  const v = c.plans[0]
  const next = await req(
    'plans/save',
    { ...v, start: shiftDay(v.end, 1), end: shiftDay(v.end, 7) },
    'POST'
  )
  assert.equal((await req('plans/index?status=未开始')).total, 1)
  await req('patients/update', { ...c.patients[0], rx: 'NEW-RX' }, 'PUT', 422)
  await req('patients/manage', { id: 2, action: 'rx', number: 'NEW-RX' }, 'PUT', 403)
  await req('patients/manage', { id: 2, action: 'reuse', number: 'NEW-RX' }, 'PUT', 403)
  await switchTo('scaffold')
  await req('patients/manage', { id: 2, action: 'rx', number: v.rx }, 'PUT', 422)
  await switchTo('R_CARE_ADMIN')
  await req(
    'patients/manage',
    { id: 1, action: 'merge', confirmed: true, choice: '采用来源', sourceId: 1 },
    'PUT',
    422
  )
  const after = await req('overview')
  assert.equal('incoming' in after, false)
  assert.equal(after.revision, next.revision)
  assert.deepEqual(after.tasks, next.tasks)
  assert.deepEqual(after.prescriptions, next.prescriptions)
  assert.deepEqual(after.plans, next.plans)
})
test('工作台收权后裁剪跨模块数据，限定本人可管范围并转交回访', async (t) => {
  const { c, req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const { menus } = await req('/core/role/getMenuByRole?id=801')
  await req(
    '/core/role/menuPermission',
    {
      id: 801,
      menu_ids: menus.map((m) => m.id).filter((id) => ![802, 803, 804, 805].includes(id))
    },
    'POST'
  )
  await switchTo('R_PHARMACIST')
  const view = await req('overview')
  assert.deepEqual(
    [view.plans.length, view.tasks.length, view.devices.length, view.prescriptions.length],
    [0, 0, 0, 0]
  )
  assert.equal(view.patients[0].document, undefined)
  await switchTo('R_CARE_ADMIN')
  await req('/core/role/menuPermission', { id: 801, menu_ids: menus.map((m) => m.id) }, 'POST')
  await req('/core/role/dataPermission', { id: 801, care_scope: '本人管理' }, 'POST')
  await switchTo('R_PHARMACIST')
  const scoped = await req('overview')
  assert.ok(
    scoped.patients.length > 0 &&
      scoped.patients.length < c.patients.length &&
      scoped.patients.every((p) => p.pharmacist === scoped.actor)
  )
  await req(
    'patients/update',
    c.patients.find((p) => p.id === 2),
    'PUT',
    422
  )
  await switchTo('R_CARE_ADMIN')
  await req('/core/user/transfer', { id: 901, to: '宋药师' }, 'POST')
  const a = await req('overview')
  assert.ok(a.patients.every((p) => p.pharmacist !== '林药师'))
  assert.ok(a.followUps.every((t) => t.owner !== '林药师'))
})

test('药师仅可见五组业务菜单，支持按状态查找、空列表和分页', async (t) => {
  const { req } = await startCareServer(t)
  assert.deepEqual(
    (await req('/core/system/menu')).map((m) => m.path),
    ['/dashboard', '/patients', '/plans', '/devices', '/conversations']
  )
  const menu = await req('/core/system/menu')
  assert.deepEqual(
    menu
      .flatMap((m) => m.children || [])
      .filter((m) => !m.meta.isHide)
      .map((m) => m.path),
    ['console']
  )
  await req('consent/manage', { action: 'toggle', enabled: false }, 'PUT', 403)
  await req('/core/user/index', null, 'GET', 403)
  const patients = await req('patients/index?page=2&limit=10')
  assert.equal(patients.data.length, patients.total - 10)
  assert.equal((await req('patients/index?keyword=DOESNOTEXIST')).total, 0)
  assert.ok((await req('plans/index?status=生效中')).data.every((row) => row.plan))
  assert.equal((await req('devices/index?kind=音箱&status=离线')).total, 3)
})
test('患者列表只返回一台小智音箱及其在线状态，未绑定不计入在线或离线', async (t) => {
  const { req, c, switchTo } = await startCareServer(t)
  const query = (params) => req('patients/index?limit=50&' + params)
  const ids = async (params) => (await query(params)).data.map((p) => p.id)
  const unbound = await query('status=未绑定')
  assert.equal(unbound.total, 2)
  assert.ok(unbound.data.every((p) => p.boundDevices.length === 0))
  const online = [1, 2, 4, 5, 6, 7, 8, 9, 10]
  assert.deepEqual(await ids('online=在线'), online)
  assert.deepEqual(await ids('online=离线'), [3])
  assert.deepEqual(await ids('status=已绑定&online=离线'), [3])
  const bound = await query('status=已绑定')
  assert.equal(bound.total, 10)
  assert.ok(
    bound.data.every(
      (p) =>
        p.boundDevices.length === 1 &&
        p.boundDevices[0].id === p.primary &&
        p.boundDevices[0].kind === '音箱'
    )
  )
  assert.deepEqual(await ids('status=未绑定&online=在线'), [])
  assert.deepEqual(await ids('status=未绑定&online=离线'), [])
  const page = await req('patients/index?online=在线&limit=1&page=3')
  assert.equal(page.total, online.length)
  const [patient] = page.data
  assert.equal(patient.id, 4)
  assert.equal(patient.boundDevices[0].online, true)
  const speaker = c.devices.find((d) => !d.online && !d.patientId)
  const filter = 'online=离线&status=已绑定&keyword=' + speaker.code
  assert.deepEqual(await ids(filter), [])
  await req('devices/bind', { patientId: patient.id, devices: [speaker.id], primary: speaker.id })
  const switched = await query(filter)
  assert.equal(switched.total, 1)
  assert.deepEqual(switched.data[0].boundDevices, [
    { id: speaker.id, code: speaker.code, online: false, kind: '音箱' }
  ])
  assert.deepEqual(await ids('online=离线'), [3, 4])
  await req('devices/update', { ...speaker, online: true }, 'PUT', 403)
  await switchTo('scaffold')
  await req('devices/update', { ...speaker, online: true })
  await switchTo('R_PHARMACIST')
  assert.deepEqual(await ids(filter), [])
  assert.deepEqual(await ids('online=在线&status=已绑定'), online)
})
test('没有设备权限时患者列表不下发设备明细，也不能通过筛选探查状态', async (t) => {
  const { req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const { menus } = await req('/core/role/getMenuByRole?id=801')
  await req(
    '/core/role/menuPermission',
    { id: 801, menu_ids: menus.map((m) => m.id).filter((id) => id !== 805) },
    'POST'
  )
  await switchTo('R_PHARMACIST')
  const result = await req('patients/index')
  assert.ok(result.total > 0)
  assert.ok(result.data.every((p) => !('boundDevices' in p)))
  await req('patients/index?online=离线', null, 'GET', 403)
  await req('patients/index?status=已绑定', null, 'GET', 403)
})
test('换机只影响未发生任务，拒绝多绑、占用、绑定不一致和过期写入', async (t) => {
  const { req, c } = await startCareServer(t)
  const p = c.patients[0]
  const next = c.devices.find((d) => !d.patientId && d.online).id
  const body = { patientId: p.id, devices: [next], primary: next }
  await req('devices/bind', { ...body, devices: [p.primary, next] }, 'PUT', 422)
  const changed = await req('devices/bind', body)
  const tasks = changed.tasks.filter((r) => r.patientId === p.id)
  assert.equal(tasks.length, c.tasks.filter((r) => r.patientId === p.id).length)
  assert.equal(tasks.find((r) => r.status === '待核实').deviceId, p.primary)
  assert.ok(tasks.filter((r) => r.status === '待提醒').every((r) => r.deviceId === next))
  await req('devices/bind', { ...body, primary: 0 }, 'PUT', 422)
  await req('devices/bind', { ...body, patientId: 2 }, 'PUT', 422)
  await req('devices/bind', { ...body, revision: c.revision }, 'PUT', 422)
  const unbound = await req('devices/bind', { patientId: p.id, devices: [], primary: 0 })
  assert.ok(
    unbound.tasks
      .filter((r) => r.patientId === p.id && r.status === '待提醒')
      .every((r) => r.deviceId === 0)
  )
  assert.equal(
    unbound.tasks.find((r) => r.patientId === p.id && r.status === '待核实').deviceId,
    p.primary
  )
})
test('待核实三条转跟进、回访完成，禁止覆盖已核实结果', async (t) => {
  const { req } = await startCareServer(t, 'scaffold')
  const pending = () => req('tasks/index?status=待核实')
  const initial = await pending()
  assert.equal(initial.total, 3)
  const { id, date } = initial.data[0]
  const body = { date, id, action: 'verify', status: '待跟进', note: '未接听' }
  await req('tasks/update', { ...body, note: '' }, 'PUT', 422)
  await req('tasks/update', body)
  assert.equal((await pending()).total, 2)
  const result = await req('tasks/update', { ...body, status: '已服用', note: '本人确认' })
  assert.equal(result.tasks.find((r) => r.id === id).records.length, 2)
  await req('tasks/update', body, 'PUT', 422)
  assert.equal((await req('overview')).tasks.find((r) => r.id === id).status, '已服用')
})
test('优先处理只列未解决任务，设备重试与重复反馈不会增加服药次数', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const priority = () => req('tasks/index?status=优先处理')
  const work = await priority()
  assert.equal(work.total, 5)
  assert.equal(work.data.filter((row) => row.status === '待核实').length, 3)
  assert.equal(work.data.filter((row) => row.status === '待跟进').length, 2)
  assert.ok(work.data.some((row) => row.feedback.includes('发送失败')))
  assert.ok(work.data.some((row) => row.feedback.includes('离线')))
  const { id, date, records } = work.data.find((row) => row.status === '待跟进')
  const after = await req('tasks/update', {
    id,
    date,
    action: 'verify',
    status: '已服用',
    note: '回访确认'
  })
  assert.equal((await priority()).total, 4)
  const log = after.tasks.find((r) => r.id === id).records
  assert.equal(log.length, 2)
  assert.deepEqual(log[0], records[0])
  const retry = c.tasks.find((r) => r.events?.length)
  assert.equal(retry.events.length, 4)
  assert.equal(
    c.tasks.filter((r) => r.time === retry.time && r.patientId === retry.patientId).length,
    1
  )
  assert.equal(after.tasks.length, c.tasks.length)
})
test('共用电话保留独立档案，只有绑定音箱承接任务，离线时不自动改派', async (t) => {
  const { req, c } = await startCareServer(t)
  const household = await req('patients/index?keyword=' + c.patients.at(-1).phone)
  assert.equal(household.total, 2)
  assert.notEqual(household.data[0].id, household.data[1].id)
  const speaker = c.devices.find((d) => !d.patientId && d.kind === '音箱' && !d.online)
  const bound = await req(
    'patients/save',
    {
      ...c.examples.patient,
      devices: [speaker.id],
      primary: speaker.id
    },
    'POST'
  )
  const patientId = bound.savedId
  const plan = {
    patientId,
    start: c.today,
    end: c.today,
    title: '示例计划',
    meds: c.examples.prescription
  }
  await req('plans/save', { ...plan, meds: [{ ...plan.meds[0], times: ['24:00'] }] }, 'POST', 422)
  const after = await req('plans/save', plan, 'POST')
  const tasks = after.tasks.filter((t) => t.patientId === patientId)
  assert.equal(tasks.length, 2)
  assert.ok(tasks.every((t) => t.deviceId === speaker.id && t.status === '待提醒'))
})
test('一次调整不改变次日或长期计划，暂停和恢复可追踪', async (t) => {
  const { req, c } = await startCareServer(t)
  const row = c.tasks.find((r) => r.status === '待提醒')
  const tomorrow = 'overview?date=' + shiftDay(c.today, 1)
  const before = await req(tomorrow)
  const body = { id: row.id, date: c.today }
  await req('tasks/update', { ...body, action: 'adjust', time: '07:00', dose: '测试' }, 'PUT', 422)
  const after = await req('tasks/update', {
    ...body,
    action: 'adjust',
    time: '14:25',
    dose: '测试剂量'
  })
  assert.equal(after.tasks.find((r) => r.id === row.id).time, '14:25')
  assert.deepEqual((await req(tomorrow)).tasks, before.tasks)
  assert.deepEqual(after.plans, c.plans)
  assert.deepEqual(after.planImpact[row.planId].exceptionDates, [c.today])
  for (const [action, status] of [
    ['pause', '已暂停'],
    ['resume', '待提醒']
  ]) {
    const result = await req('tasks/update', { ...body, action })
    assert.equal(result.tasks.find((r) => r.id === row.id).status, status)
  }
})
test('按 MAC 登记待分配音箱，重复、无效或过期的请求不新增设备', async (t) => {
  const { req, c } = await startCareServer(t, 'R_DEVICE')
  const register = { action: 'register', alias: ' 小智音箱 A1B2 ', mac: '30-ed-a0-b1-a1-b2' }
  for (const mac of ['', '30:ED:A0:B1:A1', 'https://example.org', c.devices[0].mac, null]) {
    await req('devices/manage', { ...register, mac }, 'PUT', 422)
  }
  await req('devices/manage', register, 'PUT', 422)
  Object.assign(register, await req('devices/claim-ticket', { mac: register.mac }, 'POST'))
  await req('devices/manage', { ...register, mac: '30eda0b1a1b3' }, 'PUT', 422)
  await req('devices/manage', { ...register, alias: '  ' }, 'PUT', 422)
  const result = await req('devices/manage', {
    ...register,
    code: 'XZ-0000',
    online: true,
    patientId: c.patients[0].id,
    battery: 100
  })
  const d = result.devices[0]
  assert.equal(d.id, result.savedId)
  assert.equal(d.alias, '小智音箱 A1B2')
  assert.equal(d.mac, '30:ED:A0:B1:A1:B2')
  assert.match(d.code, /^XZ-\d+$/)
  assert.notEqual(d.code, 'XZ-0000')
  assert.ok(!c.devices.some((old) => old.code === d.code))
  assert.equal(d.patientId, 0)
  assert.equal(d.mini, false)
  assert.equal(d.online, false)
  assert.equal(d.battery, null)
  assert.equal(d.version, '待同步')
  await req('devices/manage', { ...register, mac: d.mac }, 'PUT', 422)
  await req('devices/manage', { ...register, mac: '30eda0b1a1b2' }, 'PUT', 422)
  Object.assign(register, await req('devices/claim-ticket', { mac: '30eda0b1a1b3' }, 'POST'))
  await req(
    'devices/manage',
    { ...register, mac: '30eda0b1a1b3', revision: c.revision },
    'PUT',
    422
  )
  const after = await req('overview')
  assert.equal(after.revision, c.revision + 1)
  assert.equal(after.devices.length, c.devices.length + 1)
  assert.deepEqual(after.devices[0], d)
  const next = await req('devices/manage', { ...register, mac: '30eda0b1a1b3' })
  assert.equal(next.devices[0].mac, '30:ED:A0:B1:A1:B3')
  assert.notEqual(next.devices[0].code, d.code)
})

test('修改音箱名称不改变设备标识、连接状态或绑定关系，并校验权限和数据范围', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const d = c.devices.find((row) => row.patientId && row.online)
  const rename = { action: 'rename', id: d.id, alias: '诊室音箱' }
  await req('devices/manage', { ...rename, alias: ' ' }, 'PUT', 422)
  await req('devices/manage', { ...rename, alias: '测'.repeat(31) }, 'PUT', 422)
  const saved = await req('devices/manage', {
    ...rename,
    online: false,
    mac: '30:ED:A0:B1:A1:B2',
    patientId: 0
  })
  assert.deepEqual(
    saved.devices.find((row) => row.id === d.id),
    { ...d, alias: rename.alias }
  )
  await req('/core/role/dataPermission', { id: 801, care_scope: '本人管理' }, 'POST')
  await switchTo('R_PHARMACIST')
  const scoped = await req('overview')
  const hidden = c.devices.find((row) => !scoped.devices.some((item) => item.id === row.id))
  await req('devices/manage', { ...rename, id: hidden.id }, 'PUT', 422)
  await switchTo('R_CARE_ADMIN')
  const { menus } = await req('/core/role/getMenuByRole?id=801')
  await req(
    '/core/role/menuPermission',
    {
      id: 801,
      menu_ids: menus.map((m) => m.id).filter((id) => id !== 805)
    },
    'POST'
  )
  await switchTo('R_PHARMACIST')
  await req('devices/manage', rename, 'PUT', 403)
  await req(
    'devices/manage',
    { action: 'register', mac: '30:ED:A0:B1:A1:B2', alias: '音箱' },
    'PUT',
    403
  )
})

test('从建档、设备分配到跨日计划生效。拒绝冲突计划及重复提醒时点', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const device = { kind: '音箱', code: 'XZ-2323', alias: '验收设备' }
  await req('devices/save', { ...device, kind: '药盒' }, 'POST', 422)
  const d = (await req('devices/save', device, 'POST')).devices[0]
  await req('devices/save', device, 'POST', 422)
  await req('devices/update', { id: d.id, alias: '验收音箱', online: true })
  const info = {
    name: '模拟新患者',
    phone: '13900000000',
    gender: '女',
    age: 66,
    primary: d.id,
    devices: [d.id]
  }
  const p = await req('patients/save', info, 'POST')
  await req('patients/save', info, 'POST', 422)
  assert.equal((await req('patients/index?keyword=XZ-2323')).data[0].id, p.savedId)
  await req('devices/destroy', { ids: [d.id] }, 'DELETE', 422)
  const med = { name: '示例药品', guide: '示例用法', times: ['08:00', '18:00'], dose: '测试剂量' }
  const plan = {
    title: '验收计划',
    patientId: p.savedId,
    start: c.today,
    end: shiftDay(c.today, 12),
    meds: [med]
  }
  await req('plans/save', { ...plan, meds: [{ ...med, times: ['18:00', '18:00'] }] }, 'POST', 422)
  const created = await req('plans/save', plan, 'POST')
  assert.equal(created.tasks.filter((r) => r.patientId === p.savedId).length, 1)
  await req('plans/save', plan, 'POST', 422)
  const start = shiftDay(c.today, 1)
  const id = created.plans.find((r) => r.patientId === p.savedId).id
  const next = await req('plans/update', {
    ...plan,
    id,
    start,
    meds: [{ ...med, times: ['16:00'] }]
  })
  assert.deepEqual(next.tasks, created.tasks)
  assert.deepEqual(
    (await req('overview?date=' + start)).tasks
      .filter((t) => t.patientId === p.savedId)
      .map((v) => v.time),
    ['16:00']
  )
  await req('devices/bind', { devices: [], primary: 0, patientId: p.savedId })
  await req('devices/destroy', { ids: [d.id] }, 'DELETE')
  assert.equal((await req('devices/index?keyword=XZ-2323')).total, 0)
  const history = (await req('overview')).patients.find((x) => x.id === p.savedId).pastBindings
  assert.ok(history.some((h) => h.code === 'XZ-2323' && h.text === '解除绑定'))
})

test('长期方案草稿沿用绑定音箱，启用时拒绝过期绑定，停用保留原始已执行任务', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const first = c.plans.find((v) => v.patientId === 1)
  const primary = c.devices.find((d) => d.patientId === 1 && d.kind === '音箱').id
  const old = c.tasks.find((r) => r.patientId === 1 && r.time === '08:00')
  const content = {
    ...first,
    baseId: first.id,
    baseUpdated: first.updated,
    primary,
    start: c.today
  }
  const draft = await req('plans/manage', { patientId: 1, action: 'draft', content })
  assert.deepEqual(draft.tasks, c.tasks)
  assert.deepEqual(draft.plans, c.plans)
  assert.equal(draft.patients[0].primary, c.patients[0].primary)
  assert.equal((await req('plans/index?status=草稿')).total, 1)
  await req('plans/manage', { patientId: 2, action: 'discard', id: draft.savedId }, 'PUT', 422)
  const body = { ...content, draftId: draft.savedId }
  await req(
    'plans/update',
    { ...body, primary: c.devices.find((d) => !d.patientId).id },
    'PUT',
    422
  )
  await req(
    'plans/update',
    { ...body, primary: c.devices.find((d) => !d.patientId).id, start: shiftDay(c.today, 1) },
    'PUT',
    422
  )
  assert.equal((await req('overview')).versions.length, 0)
  const enabled = await req('plans/update', body)
  assert.equal(enabled.drafts.length, 0)
  assert.equal(enabled.patients[0].primary, primary)
  assert.equal(enabled.versions[0].version, 1)
  const plan = enabled.plans.find((v) => v.patientId === 1 && v.start === c.today)
  assert.equal(plan.version, 2)
  const rows = enabled.tasks.filter((r) => r.patientId === 1)
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], old)
  assert.ok(rows.slice(1).every((t) => t.deviceId === primary))
  const stopped = await req('plans/manage', { patientId: 1, id: plan.id, action: 'stop' })
  assert.deepEqual(
    stopped.tasks.filter((r) => r.patientId === 1),
    [old]
  )
  assert.equal((await req('plans/index?status=已停用')).total, 1)
  await req('plans/manage', { patientId: 1, id: plan.id, action: 'stop' }, 'PUT', 422)
})
test('同一患者的多张处方按编号独立留存，当前方案只关联其中一张', async (t) => {
  const { c, req } = await startCareServer(t, 'R_CARE_ADMIN')
  const p = c.patients[0]
  const rows = c.prescriptions.filter((r) => r.patientId === p.id)
  assert.equal(rows.length, 3)
  assert.equal(new Set(rows.map((r) => r.number)).size, rows.length)
  assert.equal(new Set(rows.map((r) => r.evidence.image)).size, rows.length)
  for (const row of rows) {
    const content = Buffer.from(row.evidence.image.split(',')[1], 'base64').toString()
    assert.equal(row.evidence.recognized.patient.rx, row.number)
    assert.equal(row.evidence.recognized.patient.name, p.name)
    assert.ok(
      content.includes(row.number) && content.includes(row.evidence.recognized.details.issued)
    )
    const search = await req('patients/index?keyword=' + row.number)
    assert.deepEqual(
      search.data.map((d) => d.id),
      [p.id]
    )
  }
  assert.equal(c.plans.find((v) => v.patientId === p.id).rx, p.rx)
  assert.equal(rows[0].number, p.rx)
})
test('查看处方使用登记时留存的原图和识别内容，不随患者资料或提醒方案变化', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const patient = c.patients.find((p) => p.id === 4)
  const prescription = (state) =>
    state.prescriptions.find((r) => r.patientId === patient.id && r.number === patient.rx)
  const before = prescription(c).evidence
  assert.equal(before.recognized.patient.name, patient.name)
  assert.equal(before.recognized.patient.rx, patient.rx)
  const sheet = Buffer.from(before.image.split(',')[1], 'base64').toString()
  assert.ok(
    sheet.includes(patient.rx) &&
      sheet.includes(patient.name) &&
      sheet.includes(before.original[0].name)
  )
  await req('patients/update', { ...patient, name: '新档案姓名', diagnosis: '变更后的诊断' })
  const changed = await req('patients/manage', {
    id: patient.id,
    action: 'routine',
    routine: ['07:50', '12:50', '18:20', '22:10']
  })
  assert.deepEqual(prescription(changed).evidence, before)
  assert.deepEqual(prescription(await req('overview')).evidence, before)
  const manual = await req('patients/save', { ...c.examples.patient, rx: 'MANUAL-NEW' }, 'POST')
  assert.equal(manual.prescriptions.find((r) => r.number === 'MANUAL-NEW').evidence, undefined)
  await switchTo('R_DEVICE')
  assert.deepEqual((await req('overview')).prescriptions, [])
})
test('作息调整联动关联时点且保留既有记录，固定时点不改，错误输入不写入', async (t) => {
  const { req, c } = await startCareServer(t)
  const body = { action: 'routine', id: 4, routine: ['07:45', '12:30', '18:30', '22:00'] }
  await req(
    'patients/manage',
    { ...body, routine: ['13:00', '12:00', '18:00', '22:00'] },
    'PUT',
    422
  )
  const updated = await req('patients/manage', body)
  const times = (r, id) => r.tasks.filter((x) => x.patientId === id).map((x) => x.time)
  assert.deepEqual(times(updated, 4), ['07:30', '12:30', '18:30'])
  assert.deepEqual(updated.patients.find((p) => p.id === 4).routine, body.routine)
  assert.equal(updated.versions[0].reason, '作息调整')
  assert.deepEqual(
    times(await req('overview?date=' + shiftDay(c.today, 1)), 4),
    body.routine.slice(0, 3)
  )
  const fixed = await req('patients/manage', { ...body, id: 1 })
  assert.deepEqual(times(fixed, 1), times(c, 1))
  assert.equal(fixed.versions.length, 1)
})
test('档案校验多名家属与主要联系人、重复证件，禁止归档，仅未绑设备可直接删除', async (t) => {
  const { req, c } = await startCareServer(t)
  const family = [
    { name: '示例家属甲', phone: '13900005501', relation: '女儿', primary: true, bound: true },
    { name: '示例家属乙', phone: '13900005502', relation: '儿子', primary: false, bound: false }
  ]
  const input = {
    ...c.examples.patient,
    family,
    document: 'DEMO-DOC-01',
    birthday: shiftDay(c.today, -730)
  }
  await req(
    'patients/save',
    { ...input, family: family.map((f) => ({ ...f, primary: true })) },
    'POST',
    422
  )
  const saved = await req('patients/save', input, 'POST')
  const p = saved.patients[0]
  assert.ok(!('signed' in p))
  assert.deepEqual(p.family, family)
  await req('patients/save', { ...input, name: '示例丙' }, 'POST', 422)
  assert.equal((await req('patients/index?keyword=' + p.name + '&family=已绑定')).total, 1)
  const changed = await req('patients/update', {
    ...p,
    family: [{ ...family[0], phone: '13900005503' }, family[1]]
  })
  assert.ok(!changed.patients[0].family[0].bound)
  assert.equal((await req('patients/index?keyword=' + p.name + '&family=未绑定')).total, 1)
  const manage = (action, id = p.id, code = 200) =>
    req('patients/manage', { id, action }, 'PUT', code)
  await manage('archive', 1, 403)
  await manage('archive', p.id, 403)
  await manage('restore', p.id, 403)
  await manage('remove', 1, 422)
  assert.equal((await req('overview')).revision, changed.revision)
  assert.equal((await manage('remove')).patients.length, c.patients.length)
  assert.equal((await req('patients/index?keyword=' + p.name)).total, 0)
  await manage('remove', p.id, 422)
  await req('patients/update', p, 'PUT', 422)
})
test('导入整批校验失败不落半批记录，患者档案、设备台账和识别示例均可回读', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  assert.equal('his' in c, false)
  const patients = [
    { name: '导入甲', gender: '女', age: 58, phone: '13900006781', rx: 'IMPORT-101' },
    { name: '导入乙', gender: '男', age: 61, phone: '13900006782', rx: 'IMPORT-102' }
  ]
  const first = { code: 'TEST-090', alias: '模拟音箱', kind: '音箱', online: true }
  await req('devices/import/save', { rows: [{ ...first, kind: '药盒' }] }, 'POST', 422)
  await req('devices/import/save', { rows: [first, first] }, 'POST', 422)
  await req('patients/import/save', { rows: [patients[0], patients[0]] }, 'POST', 422)
  const before = await req('overview')
  assert.equal(before.revision, c.revision)
  assert.equal(before.devices.length, c.devices.length)
  assert.equal(before.patients.length, c.patients.length)
  await req('patients/import/save', { rows: patients }, 'POST')
  const imported = await req('patients/index?keyword=IMPORT-&status=未绑定')
  assert.equal(imported.total, 2)
  assert.ok(imported.data.every((p) => p.source === '批量导入' && !p.boundDevices.length))
  const batch = await req('devices/import/save', { rows: [first] }, 'POST')
  assert.equal(batch.devices[0].patientId, 0)
  const sample = await req('recognize', { example: true }, 'POST')
  assert.equal(sample.length, 2)
  assert.ok(sample.every((m) => !m.confirmed))
  await req('recognize', { type: 'text/plain' }, 'POST', 422)
})

test('发送失败只能重试一次，回访要保留责任人、下一次联系时间和历史', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const row = c.tasks.find((t) => t.delivery === '发送失败')
  const offline = c.tasks.find((t) => t.delivery === '设备离线')
  const retry = { id: row.id, date: c.today, action: 'retry' }
  await req('tasks/update', { ...retry, id: offline.id }, 'PUT', 422)
  const updated = await req('tasks/update', retry)
  assert.equal(updated.tasks.length, c.tasks.length)
  const findRow = (x) => x.tasks.find((t) => t.id === row.id)
  assert.equal(findRow(updated).delivery, '已送达')
  assert.equal(findRow(updated).status, '待核实')
  await req('tasks/update', retry, 'PUT', 422)
  const follow = {
    ...retry,
    action: 'verify',
    status: '待跟进',
    owner: c.staff[1],
    note: '未接听',
    due: c.today + ' 14:45'
  }
  await req('tasks/update', { ...follow, due: c.today + ' 08:00' }, 'PUT', 422)
  const waiting = findRow(await req('tasks/update', follow))
  assert.equal(waiting.due, follow.due)
  assert.equal(waiting.owner, follow.owner)
  const taken = await req('tasks/update', { ...follow, status: '已服用', note: '回访确认' })
  assert.equal(findRow(taken).records.length, 3)
  assert.equal(findRow(taken).method, '人工核实')
  assert.equal(findRow(taken).due, '')
  assert.equal(taken.week.at(-1).taken, c.week.at(-1).taken + 1)
  assert.equal(taken.week.at(-1).due, c.week.at(-1).due)
})
test('设备小程序绑定独立于患者归属，换绑清理旧设备记忆且历史不串人', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const speaker = c.devices.find((d) => d.code === 'XZ-1002')
  const byId = (x) => x.devices.find((d) => d.id === speaker.id)
  const before = c.tasks.find((t) => t.deviceId === speaker.id && t.delivery === '发送失败')
  assert.equal(speaker.mini, false)
  const mini = await req('devices/manage', { id: speaker.id, action: 'mini' })
  assert.equal(byId(mini).mini, true)
  assert.deepEqual(mini.tasks, c.tasks)
  await req('devices/bind', { devices: [], patientId: speaker.patientId, primary: 0 })
  const next = await req('devices/bind', {
    patientId: 11,
    devices: [speaker.id],
    primary: speaker.id
  })
  assert.equal(byId(next).mini, false)
  assert.deepEqual(byId(next).memories, [])
  assert.equal(byId(next).patientId, 11)
  assert.deepEqual(
    next.tasks.find((t) => t.id === before.id),
    before
  )
  await req('tasks/update', { date: c.today, id: before.id, action: 'retry' }, 'PUT', 422)
  const upgraded = await req('devices/manage', { id: speaker.id, action: 'upgrade' })
  assert.notEqual(byId(upgraded).version, speaker.version)
  await req('devices/manage', { id: speaker.id, action: 'upgrade' }, 'PUT', 422)
})
test('在线音箱自动回执，列表、计划和待提醒任务同步更新，旧回执不影响已停用计划', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const failed = c.plans.find((p) => p.sync === '同步失败')
  const { id, patientId } = failed
  const status = (s) => s.plans.find((p) => p.id === id)?.sync
  const sent = await req('plans/manage', { action: 'sync', step: true, id, patientId })
  assert.equal(status(sent), '下发中')
  t.mock.timers.tick(1000)
  assert.equal(status(await req('overview')), '等待回执')
  t.mock.timers.tick(1000)
  const ack = await req('overview')
  assert.equal(status(ack), '已同步')
  assert.equal(ack.revision, sent.revision)
  assert.equal((await req('plans/index?sync=同步失败')).total, 0)
  assert.ok(ack.tasks.some((s) => s.planId === id && s.delivery === '待发送'))
  assert.deepEqual(
    ack.tasks.filter((s) => s.status !== '待提醒'),
    c.tasks.filter((s) => s.status !== '待提醒')
  )
  const online = c.plans.find((p) => p.sync === '已同步')
  const adjusted = await req('plans/update', { ...online, start: c.today, dispatch: true })
  const next = adjusted.plans.find((p) => p.patientId === online.patientId && p.start === c.today)
  assert.equal(next.sync, '下发中')
  await req('plans/manage', { action: 'stop', id: next.id, patientId: next.patientId })
  t.mock.timers.tick(3000)
  const stopped = await req('overview')
  assert.ok(!stopped.plans.some((p) => p.id === next.id))
  assert.ok(
    !stopped.timeline.some(
      (e) =>
        e.patientId === next.patientId && e.actor === '小智音箱' && e.text.includes('设备已回执')
    )
  )
})
test('计划预览不下发，音箱离线期间保持待同步，恢复后只接收当前计划的回执', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const plan = c.plans.find((p) => p.sync === '待同步')
  const speaker = c.devices.find((d) => d.patientId === plan.patientId)
  const change = { ...plan, start: c.today, dispatch: true }
  await req('plans/preview', change, 'POST')
  t.mock.timers.tick(3000)
  assert.deepEqual((await req('overview')).plans, c.plans)
  const saved = await req('plans/update', change)
  const replacement = saved.plans.find((p) => p.patientId === plan.patientId && p.start === c.today)
  const status = (data) => data.plans.find((p) => p.id === replacement.id)?.sync
  t.mock.timers.tick(3000)
  assert.equal(status(await req('overview')), '待同步')
  assert.equal(status(await req('devices/update', { ...speaker, online: true })), '下发中')
  t.mock.timers.tick(1000)
  assert.equal(status(await req('overview')), '等待回执')
  await req('devices/update', { ...speaker, online: false })
  t.mock.timers.tick(2000)
  assert.equal(status(await req('overview')), '待同步')
  await req('devices/update', { ...speaker, online: true })
  t.mock.timers.tick(1000)
  const result = await req('overview')
  assert.equal(status(result), '已同步')
  assert.equal(
    result.timeline.filter((e) => e.patientId === plan.patientId && e.text.includes('设备已回执'))
      .length,
    1
  )
})
test('计划同步异常、主设备离线和缺药分别处理，工作台与列表口径一致', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const failed = await req('plans/index?sync=同步失败')
  assert.equal(failed.total, 1)
  const plan = failed.data[0].plan
  const before = await req('devices/index?bound=已绑定&status=离线')
  assert.equal(before.total, 1)
  assert.ok(c.tasks.some((t) => t.delivery === '同步失败' && t.planId === plan.id))
  const sync = (v) => ({ patientId: v.patientId, id: v.id, action: 'sync' })
  await req('plans/manage', sync(c.plans.find((v) => v.sync === '待同步')), 'PUT', 422)
  const fixed = await req('plans/manage', sync(plan))
  assert.equal((await req('plans/index?sync=同步失败')).total, 0)
  assert.equal(fixed.tasks.length, c.tasks.length)
  assert.equal(fixed.tasks.filter((t) => t.delivery === '同步失败').length, 0)
  assert.equal(
    (await req('patients/index?risk=1')).total,
    fixed.patients.filter((p) => p.risk).length
  )
  const s = c.shortages[0]
  const body = { action: 'shortage', shortageId: s.id, id: s.patientId, note: '示例上报已处理' }
  await req('patients/manage', { ...body, id: 1 }, 'PUT', 422)
  const stock = await req('patients/manage', body)
  assert.equal(stock.shortages[0].note, body.note)
  assert.ok(stock.shortages[0].handler)
  await req('patients/manage', body, 'PUT', 422)
})

test('仅有草稿时显示草稿状态，既不下发也不计入无计划筛选，取消后恢复', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const patientId = 11
  const content = {
    patientId,
    title: '未完成方案',
    meds: [],
    start: c.today,
    end: shiftDay(c.today, 7)
  }
  const temp = await req('plans/manage', { action: 'draft', patientId, content })
  const draftList = await req('plans/index?status=草稿')
  assert.equal(draftList.data[0].status, '草稿')
  assert.equal((await req('plans/index?status=无计划')).total, 1)
  assert.deepEqual(temp.tasks, c.tasks)
  await req('plans/manage', { action: 'discard', patientId, id: temp.savedId })
  assert.equal((await req('plans/index?status=无计划')).total, 2)
})

test('管理员复用脚手架账号和角色接口，角色授权影响实际菜单和服务访问', async (t) => {
  const { req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const menu = await req('/core/system/menu')
  assert.deepEqual(
    menu.map((m) => m.meta.title),
    ['仪表盘', '患者管理', '提醒方案', '设备管理', '对话记录', '系统管理', '运维管理', '工具']
  )
  assert.deepEqual(
    menu.find((m) => m.name === 'System').children.map((m) => m.component),
    [
      '/system/user',
      '/system/dept',
      '/system/role',
      '/system/post',
      '/system/menu',
      '/system/config'
    ]
  )
  assert.ok((await req('/core/user/index')).total)
  const roles = await req('/core/role/index')
  const role = roles.data.find((r) => r.code === 'R_PHARMACIST')
  const accessMenu = await req('/core/menu/accessMenu')
  assert.ok(accessMenu.find((m) => m.name === '系统管理'))
  assert.doesNotMatch(JSON.stringify(accessMenu), /插件市场|官方文档/)
  const { menus } = await req('/core/role/getMenuByRole?id=' + role.id)
  await req(
    '/core/role/menuPermission',
    { id: role.id, menu_ids: menus.map((m) => m.id).filter((id) => id !== 809) },
    'POST'
  )
  const visible = await switchTo(role.code)
  assert.equal(
    visible.some((m) => m.id === 809),
    false
  )
  await req('conversations/index', null, 'GET', 403)
  assert.equal((await req('overview')).conversations.length, 0)
  await req('health/index', null, 'GET', 403)
  assert.equal((await req('overview')).health.length, 0)
  await switchTo('R_DEVICE')
  assert.equal((await req('overview')).patients[0].phone, undefined)
  await req('messages/index', null, 'GET', 403)
  await req('devices/index')
  await switchTo('R_BUSINESS')
  await req('/core/user/index')
  await req('/core/role/index', null, 'GET', 403)
})
test('指标按日期、来源、状态查询，缺药可接手再完成，重复提交被拦截', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  assert.equal(
    (await req('health/index?patientId=0&deviceId=0&status=待响应')).total,
    c.health.filter((r) => r.status === '待响应').length
  )
  const metric = {
    action: 'create',
    patientId: 1,
    label: '空腹血糖',
    value: '5.6',
    source: '药师录入',
    date: c.today
  }
  await req('health/manage', { ...metric, value: 'x' }, 'PUT', 422)
  const data = await req('health/manage', metric)
  const q =
    'health/index?patientId=1&label=空腹血糖&from=' + c.today + '&source=药师录入&status=待响应'
  assert.equal((await req(q)).total, 1)
  const response = { action: 'respond', id: data.savedId, patientId: 1, note: '已联系' }
  await req('health/manage', response)
  await req('health/manage', response, 'PUT', 422)
  assert.equal((await req(q)).total, 0)
  const report = {
    action: 'create',
    patientId: 1,
    drug: c.catalog[0],
    days: 0,
    remaining: '0 片',
    source: '药师登记'
  }
  const r = await req('shortages/manage', report)
  await req('shortages/manage', report, 'PUT', 422)
  const input = { patientId: 1, id: r.savedId }
  const take = await req('shortages/manage', { ...input, action: 'take' })
  assert.equal(take.shortages[0].status, '处理中')
  assert.equal((await req('shortages/index?status=未完成&patientId=1')).total, 1)
  const done = await req('shortages/manage', {
    ...input,
    action: 'resolve',
    note: '已核对补药情况'
  })
  assert.equal(done.shortages[0].events.length, 3)
  assert.equal((await req('shortages/index?status=未完成&patientId=1')).total, 0)
})
test('原始推送和任务重试共享一次结果，补发不能覆盖核实记录', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  assert.equal(c.messages.find((m) => m.reason === '设备离线').blocked, '设备离线')
  const m = c.messages.find((m) => m.reason === '发送失败')
  const row = await req('messages/manage', { id: m.id, patientId: m.patientId, action: 'send' })
  assert.equal(row.messages.find((r) => r.id === m.id).status, '已推送')
  const task = row.tasks.find((t) => t.id === m.taskId)
  assert.equal(task.delivery, '已送达')
  assert.equal(task.status, '待核实')
  assert.equal(row.tasks.length, c.tasks.length)
  await req('tasks/update', { id: task.id, date: c.today, action: 'retry' }, 'PUT', 422)
  const supplement = await req('messages/manage', {
    patientId: 2,
    action: 'create',
    targets: ['患者端', '医药师站内'],
    title: '确认',
    text: '模拟联系',
    type: '用药提醒',
    taskId: m.taskId
  })
  assert.equal(supplement.messages.filter((r) => r.taskId === m.taskId).length, 3)
  assert.deepEqual(supplement.tasks, row.tasks)
})
test('仅允许使用当前绑定音箱，执行待推送时检查绑定，导出限定当前患者', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'scaffold')
  const base = {
    action: 'create',
    patientId: 1,
    type: '系统提醒',
    title: '核对',
    text: '演示',
    pending: true
  }
  await req('messages/manage', { ...base, targets: ['设备/1', '设备/11'] }, 'PUT', 422)
  const created = await req('messages/manage', { ...base, targets: ['设备/1'] })
  await req('devices/bind', { patientId: 1, devices: [11], primary: 11 })
  const send = { action: 'send', id: created.savedId, patientId: 1 }
  await req('messages/manage', send, 'PUT', 422)
  await req('messages/manage', { ...send, action: 'cancel' })
  const p = (await req('overview')).patients.find((p) => p.id === 1)
  await req('patients/update', { ...p, family: p.family.map((f) => ({ ...f, bound: false })) })
  await req(
    'messages/manage',
    { ...send, id: c.messages.find((r) => r.channel === '家属端').id },
    'PUT',
    422
  )
  const exportInput = { ids: [c.conversations[0].id], patientId: c.conversations[0].patientId }
  await switchTo('R_PHARMACIST')
  await req('conversations/export', exportInput, 'POST', 403)
  await switchTo('R_CARE_ADMIN')
  assert.equal((await req('conversations/export', exportInput, 'POST')).length, 1)
  await req('conversations/export', { ...exportInput, patientId: 99 }, 'POST', 422)
  const logs = await req('/core/logs/getOperLogPageList')
  assert.ok(
    logs.data.some((l) => l.router.endsWith('/conversations/export') && l.request_data === '{}')
  )
})
test('后台不再提供知情同意书、签署记录或相关权限', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  assert.ok(!('agreements' in c || 'signatures' in c || 'draftAgreement' in c))
  assert.doesNotMatch(
    JSON.stringify(await req('/core/menu/accessMenu')),
    /知情|care:authorize|CareConsent/
  )
  for (const role of ['R_CARE_ADMIN', 'R_BUSINESS', 'R_PHARMACIST']) {
    const menus = await switchTo(role)
    assert.doesNotMatch(JSON.stringify(menus), /知情|consent/i)
    const state = await req('overview')
    assert.ok(!state.access.includes(813) && !state.access.includes(816))
    await req('consent/manage', { action: 'publish', template: {} }, 'PUT', 403)
    assert.equal((await req('overview')).revision, c.revision)
  }
})
test('对话跟进、患者记忆和设备记忆独立，换绑保留历史归属', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const r = c.conversations.find((r) => r.status === '待跟进')
  const done = await req('conversations/manage', {
    id: r.id,
    patientId: r.patientId,
    note: '患者已回复'
  })
  assert.equal(done.conversations.find((v) => v.id === r.id).status, '已跟进')
  assert.deepEqual(done.tasks, c.tasks)
  const updated = await req('patients/manage', { id: 1, action: 'memory', memories: ['测试记忆'] })
  assert.equal(updated.memoryNodes.find((r) => r.patientId === 1).synced, '')
  const sync = await req('patients/manage', { id: 1, action: 'syncMemory' })
  assert.ok(sync.memoryNodes.find((r) => r.patientId === 1).synced)
  await req('devices/manage', { id: 1, action: 'clear' })
  await req('devices/bind', { patientId: 1, devices: [11], primary: 11 })
  const next = await req('devices/bind', { patientId: 11, devices: [1], primary: 1 })
  assert.ok(next.conversations.filter((r) => r.deviceId === 1).every((r) => r.patientId === 1))
  assert.equal(next.memoryNodes.find((r) => r.patientId === 1).text, '测试记忆')
  assert.equal((await req('conversations/index?patientId=11&deviceId=1')).total, 0)
})

test('缺药提醒关联原上报，终止任务推送后不能从任务再次重试', async (t) => {
  const { req, c } = await startCareServer(t, 'scaffold')
  const stock = c.shortages[0]
  const msg = {
    action: 'create',
    type: '缺药提醒',
    stockId: stock.id,
    title: '缺药上报',
    text: '核对药品余量',
    targets: ['医药师站内']
  }
  await req('messages/manage', { ...msg, patientId: 1 }, 'PUT', 422)
  const state = await req('messages/manage', { ...msg, patientId: stock.patientId })
  assert.equal(state.messages[0].stockId, stock.id)
  assert.equal(state.messages[0].scene, '缺药上报')
  const m = c.messages.find((m) => m.reason === '发送失败')
  await req('messages/manage', { action: 'cancel', id: m.id, patientId: m.patientId })
  await req('tasks/update', { action: 'retry', id: m.taskId, date: c.today }, 'PUT', 422)
  assert.equal((await req('overview')).tasks.find((t) => t.id === m.taskId).delivery, '发送失败')
})

test('小智的两个业务角色都不再开放旧菜单、导入、推送或人工核实，保留授权的对话导出', async (t) => {
  const { req, switchTo } = await startCareServer(t)
  for (const role of ['R_PHARMACIST', 'R_CARE_ADMIN']) {
    const routes = await switchTo(role)
    assert.equal(routes[0].path, '/dashboard')
    assert.deepEqual(
      routes[0].children.filter((r) => !r.meta.isHide).map((r) => r.component),
      ['/dashboard/console']
    )
    const state = await req('overview')
    for (const key of ['health', 'messages', 'shortages']) {
      assert.deepEqual(state[key], [])
      await req(key + '/index', null, 'GET', 403)
      await req(key + '/manage', { action: 'create' }, 'PUT', 403)
    }
    for (const section of ['patients', 'devices'])
      await req(section + '/import/save', { rows: [] }, 'POST', 403)
    for (const action of ['verify', 'correct', 'finishFollow', 'retry'])
      await req('tasks/update', { action }, 'PUT', 403)
    await req('workbench/advance', {}, 'PUT', 403)
    await req('devices/manage', { id: 1, action: 'clear' }, 'PUT', 403)
    const row = state.conversations[0]
    await req(
      'conversations/export',
      { patientId: row.patientId, ids: [row.id] },
      'POST',
      role === 'R_PHARMACIST' ? 403 : 200
    )
    assert.equal((await req('overview')).revision, state.revision)
  }
})
test('识别建档后按药品开始日期排提醒，数量与剂量独立，支持同一患者的当天调整并保护历史', async (t) => {
  const { req, c } = await startCareServer(t)
  const r = await req('patients/recognize', { type: 'image/jpeg' }, 'POST')
  const device = c.devices.find((d) => !d.patientId && d.online)
  const tomorrow = shiftDay(c.today, 1)
  const meds = r.meds.map((m, i) => ({
    ...m,
    startDate: i ? tomorrow : c.today,
    quantity: 3,
    quantityUnit: '盒'
  }))
  const body = {
    ...r.patient,
    deviceId: device.id,
    primary: device.id,
    devices: [device.id],
    evidence: { source: '拍摄处方', details: r.details, original: r.meds },
    plan: { title: '用药提醒', start: c.today, end: tomorrow, meds }
  }
  await req(
    'patients/intake/save',
    { ...body, plan: { ...body.plan, meds: [{ ...meds[0], startDate: shiftDay(tomorrow, 1) }] } },
    'POST',
    422
  )
  assert.equal((await req('overview')).devices.find((d) => d.id === device.id).patientId, 0)
  const saved = await req('patients/intake/save', body, 'POST')
  const patientId = saved.savedId
  const plan = saved.plans.find((v) => v.patientId === patientId)
  assert.deepEqual(
    plan.meds.map((m) => [m.quantity, m.quantityUnit, m.dose]),
    meds.map((m) => [3, '盒', m.dose])
  )
  const today = saved.tasks.filter((x) => x.patientId === patientId)
  assert.equal(today.length, 1)
  const task = today[0]
  assert.equal(task.deviceId, device.id)
  const input = {
    patientId,
    id: task.id,
    date: c.today,
    action: 'adjust',
    time: '16:40',
    dose: task.dose
  }
  await req('tasks/update', { ...input, patientId: 1 }, 'PUT', 422)
  await req('tasks/update', input)
  const later = (await req('overview?date=' + tomorrow)).tasks.filter(
    (x) => x.patientId === patientId
  )
  assert.deepEqual(
    later.map((x) => x.time),
    meds.flatMap((m) => m.times)
  )
  await req('tasks/update', { ...input, id: later[0].id, date: tomorrow }, 'PUT', 422)
  const past = (await req('overview?date=' + shiftDay(c.today, -1))).tasks[0]
  await req(
    'tasks/update',
    { ...input, id: past.id, patientId: past.patientId, date: past.date },
    'PUT',
    422
  )
  assert.equal((await req('overview')).tasks.find((x) => x.id === task.id).time, input.time)
  await req(
    'plans/update',
    {
      ...plan,
      start: c.today,
      meds: [{ ...meds[0], times: ['11:00', '12:00', '13:00', '14:00', '15:00'] }]
    },
    'PUT',
    422
  )
})
test('设备已分配在线、已分配离线、待分配互斥，小程序单独绑定，清除一条记忆保留其余内容', async (t) => {
  const { req, c } = await startCareServer(t)
  const groups = await Promise.all(
    ['在线', '离线', '待分配'].map(
      async (name) => (await req('devices/index?limit=50&category=' + name)).data
    )
  )
  assert.deepEqual(
    groups
      .flat()
      .map((d) => d.id)
      .sort((a, b) => a - b),
    c.devices.map((d) => d.id)
  )
  assert.ok(groups[2].every((d) => !d.patientId) && groups[2].some((d) => d.mini))
  const d = groups[0].find((d) => !d.mini)
  const data = await req('devices/manage', { id: d.id, action: 'mini' })
  const updated = data.devices.find((v) => v.id === d.id)
  assert.equal(updated.mini, true)
  assert.equal(updated.patientId, d.patientId)
  const remove = { id: d.id, action: 'forget', index: 0, text: updated.memories[0] }
  await req('devices/manage', remove)
  await req('devices/manage', remove, 'PUT', 422)
  const kept = (await req('overview')).devices.find((v) => v.id === d.id).memories
  assert.ok(kept.length > 0)
  assert.deepEqual(kept, updated.memories.slice(1))
  const unbound = await req('devices/bind', { patientId: d.patientId, devices: [], primary: 0 })
  assert.ok(
    unbound.tasks
      .filter((t) => t.patientId === d.patientId && t.status === '待提醒')
      .every((t) => t.deviceId === 0)
  )
})

test('药师仅保存档案后仍能取回本人处方，另存方案才生成提醒，未绑定时没有目标音箱', async (t) => {
  const { req, c } = await startCareServer(t, 'R_PHARMACIST')
  const recognized = await req('patients/recognize', { type: 'image/jpeg' }, 'POST')
  const result = await req(
    'patients/intake/save',
    {
      ...recognized.patient,
      devices: [],
      primary: 0,
      evidence: { source: '上传处方', details: recognized.details, original: recognized.meds }
    },
    'POST'
  )
  const patientId = result.savedId
  const state = await req('overview')
  assert.ok(state.patients.some((p) => p.id === patientId && !p.primary))
  assert.equal(
    state.tasks.some((r) => r.patientId === patientId),
    false
  )
  assert.equal(
    state.plans.some((p) => p.patientId === patientId),
    false
  )
  const rx = state.prescriptions.find(
    (r) => r.patientId === patientId && r.number === recognized.patient.rx
  )
  assert.deepEqual(rx.evidence.original, recognized.meds)
  const plan = {
    title: '日常用药计划',
    patientId,
    start: c.today,
    end: shiftDay(c.today, 29),
    dispatch: true,
    meds: rx.evidence.original.map((m) => ({ ...m, startDate: c.today }))
  }
  const saved = await req('plans/save', plan, 'POST')
  assert.equal(saved.plans.find((p) => p.patientId === patientId).rx, rx.number)
  const tasks = saved.tasks.filter((r) => r.patientId === patientId)
  assert.deepEqual(
    tasks.map((r) => r.time),
    recognized.meds.flatMap((m) => m.times).sort()
  )
  assert.ok(tasks.every((r) => !r.deviceId))
  await req('plans/save', plan, 'POST', 422)
  assert.equal((await req('overview')).plans.filter((p) => p.patientId === patientId).length, 1)
})

test('小智原路径按角色过滤，扫码轮询不提前建档，取消后设备仍待分配', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const xz = (path, body = {}, code = 0) => req('/xiaozhiadmin/app/' + path, body, 'POST', code)
  const rows = await xz('device/list')
  const d = rows.find((d) => !d.patient && !d.user_device && d.is_online)
  assert.ok(d.mac_address && d.app_version && d.device_no)
  const stats = await xz('device/overview')
  assert.equal(stats.total, rows.length)
  assert.equal(stats.total, stats.online + stats.offline + stats.pending)
  const who = await xz('patient/list', { keyword: rows[0].mac_address })
  assert.deepEqual(
    who.data.map((p) => p.id),
    [rows[0].patient.id]
  )
  const input = { deviceId: d.id, patientId: 0 }
  const { ticket } = await req('devices/bind-code', input, 'POST')
  const query = { device_id: d.id, patient_id: 0, ticket }
  assert.deepEqual(await xz('device/get-device-bind-status', query), { scanned: false })
  await xz('device/get-device-bind-status', { ...query, device_id: rows[0].id }, 422)
  const payload = { ...c.examples.patient, devices: [d.id], primary: d.id, device_id: d.id }
  await xz('patient/add', { ...payload, name: '' }, 422)
  await xz('patient/add', { ...payload, checked: true, scan_id: d.id, ticket: 'invalid' }, 422)
  assert.equal((await req('overview')).revision, c.revision)
  assert.equal((await xz('device/list')).find((a) => a.id === d.id).patient, null)
  const saved = await xz('patient/add', payload)
  const patient_id = saved.savedId
  assert.equal((await xz('patient/info', { patient_id })).primary, d.id)
  assert.deepEqual(await xz('patient/medicine-records', { patient_id }), [])
  assert.equal((await xz('patient/list', {})).total, c.patients.length + 1)
  await xz('patient/delete', { patient_id }, 422)
  assert.equal((await xz('patient/info', { patient_id })).primary, d.id)
  await xz('patient/unbind', { id: patient_id })
  assert.equal((await xz('patient/info', { patient_id })).primary, 0)
  await xz('patient/unbind', { id: patient_id }, 422)
  const removed = await xz('patient/delete', { patient_id })
  assert.equal(removed.patients.length, c.patients.length)
  assert.equal((await xz('device/list')).find((a) => a.id === d.id).patient, null)
  await switchTo('R_DEVICE')
  assert.ok((await xz('device/list')).every((d) => !d.phone))
  for (const path of [
    'patient/list',
    'patient/info',
    'patient/add',
    'patient/delete',
    'medicine/list',
    'patient/medicine-records',
    'patient/today-medicine-reminders',
    'converstation/list',
    'device/get-device-bind-status'
  ])
    await xz(path, {}, 403)
  await req('devices/bind-code', input, 'POST', 403)
})

test('多次识别药品，建档接口拒绝已有患者，旧接口保留已执行记录并支持跨月提醒', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const p = c.patients[0]
  const old = c.plans.find((v) => v.patientId === p.id)
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  const recognize = (kind, used = []) =>
    req('patients/recognize', { kind, used, type: 'image/jpeg', image, patientId: p.id }, 'POST')
  const original = await recognize('prescription')
  const used = original.meds.map((m) => m.name)
  const pack = await recognize('package', used)
  const [drug] = pack.meds
  const barcode = await recognize('barcode', [...used, drug.name])
  assert.equal(new Set([...used, drug.name, barcode.meds[0].name]).size, 4)
  const matches = await req('/xiaozhiadmin/app/medicine/list', { keyword: drug.name }, 'POST', 0)
  assert.equal(matches[0].spec, drug.spec)
  const payload = {
    ...original.patient,
    id: p.id,
    checked: true,
    devices: [p.primary],
    primary: p.primary,
    evidence: { source: '拍摄处方', original: original.meds, details: original.details, image },
    plan: {
      id: old.id,
      title: '整体方案',
      start: c.today,
      end: '',
      meds: [...old.meds, original.meds[1]]
    }
  }
  await req('patients/intake/save', payload, 'POST', 403)
  await req('/xiaozhiadmin/app/patient/add', payload, 'POST', 422)
  assert.equal((await req('overview')).revision, c.revision)
  await switchTo('scaffold')
  await req(
    'patients/intake/save',
    { ...payload, plan: { ...payload.plan, id: old.id + 1 } },
    'POST',
    422
  )
  const saved = await req('patients/intake/save', payload, 'POST')
  assert.equal(saved.savedId, p.id)
  assert.equal(saved.patients.length, c.patients.length)
  const previous = c.prescriptions.filter((r) => r.patientId === p.id)
  const records = saved.prescriptions.filter((r) => r.patientId === p.id)
  assert.equal(records.length, previous.length + 1)
  assert.deepEqual(
    records.filter((r) => r.number !== original.patient.rx),
    previous
  )
  const occurred = c.tasks.find((r) => r.patientId === p.id && r.time < c.clock)
  assert.deepEqual(
    saved.tasks.find((r) => r.id === occurred.id),
    occurred
  )
  const later = await req(
    '/xiaozhiadmin/app/patient/today-medicine-reminders',
    { patient_id: p.id, date: shiftDay(c.today, 50) },
    'POST',
    0
  )
  assert.equal(later.length, 4)
  assert.ok(later.every((r) => r.patient_id === p.id))
})

test('今日多条调整一起生效，冲突、串人和过期提交均不写入，整体与次日保持原样', async (t) => {
  const { req, c } = await startCareServer(t, 'R_PHARMACIST')
  const rows = c.tasks.filter((t) => t.patientId === 1 && t.status === '待提醒')
  const items = rows.map(({ id, dose }, i) => ({ id, dose, time: i ? '16:00' : '15:00' }))
  const b = { patientId: 1, date: c.today, items }
  await req('tasks/daily', { ...b, patientId: 2 }, 'PUT', 422)
  await req('tasks/daily', { ...b, date: shiftDay(c.today, 1) }, 'PUT', 422)
  await req(
    'tasks/daily',
    { ...b, items: [items[0], { ...items[1], time: items[0].time }] },
    'PUT',
    422
  )
  await req('tasks/daily', { ...b, items: [items[0], { ...items[1], time: '08:00' }] }, 'PUT', 422)
  assert.deepEqual((await req('overview')).tasks, c.tasks)
  const saved = await req('tasks/daily', b)
  assert.deepEqual(
    saved.tasks.filter((t) => t.patientId === 1 && t.changed).map((r) => r.time),
    ['15:00', '16:00']
  )
  assert.deepEqual(saved.plans, c.plans)
  await req('tasks/daily', { ...b, revision: c.revision }, 'PUT', 422)
  const tomorrow = await req('overview?date=' + shiftDay(c.today, 1))
  assert.deepEqual(
    tomorrow.tasks.filter((t) => t.patientId === 1).map((r) => r.time),
    ['08:00', '12:00', '18:00']
  )
})

test('显式解绑后才可删除，换绑不转交记忆、提醒和对话', async (t) => {
  const { req, c } = await startCareServer(t, 'R_CARE_ADMIN')
  const old = c.patients[0]
  const chat = c.conversations.find((r) => r.deviceId === old.primary)
  await req('patients/manage', { action: 'archive', id: old.id, release: true }, 'PUT', 403)
  await req('patients/manage', { action: 'remove', id: old.id, release: true }, 'PUT', 422)
  const released = await req('/xiaozhiadmin/app/patient/unbind', { id: old.id }, 'POST', 0)
  assert.equal(released.patients.find((p) => p.id === old.id).primary, 0)
  const pending = released.tasks.filter((r) => r.patientId === old.id && r.status === '待提醒')
  assert.ok(pending.length && pending.every((r) => !r.deviceId))
  const bound = await req('devices/bind', {
    patientId: 11,
    devices: [old.primary],
    primary: old.primary
  })
  assert.equal(bound.devices.find((d) => d.id === old.primary).mini, false)
  const xz = (path, body) => req('/xiaozhiadmin/app/' + path, body, 'POST', 0)
  assert.deepEqual((await xz('memory/list', { device_id: old.primary })).items, [])
  assert.deepEqual(await xz('converstation/list', { patient_id: 11 }), [])
  assert.ok((await xz('converstation/list', { patient_id: old.id })).some((r) => r.id === chat.id))
  await req('conversations/export', { ids: [chat.id], patientId: 11 }, 'POST', 422)
  const removed = await xz('patient/delete', { patient_id: old.id })
  assert.ok(!removed.plans.some((p) => p.patientId === old.id && p.end >= c.today))
  assert.equal(await xz('patient/info', { patient_id: old.id }), null)
  await req('conversations/export', { ids: [chat.id], patientId: old.id }, 'POST', 422)
  assert.ok(!(await req('overview')).tasks.some((t) => t.patientId === old.id))
})

test('按音箱 MAC 发送三类测试消息，离线、内容为空和旧版本均拒绝，不产生用药或对话记录', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const xz = (path, body = {}, code = 0) => req('/xiaozhiadmin/app/' + path, body, 'POST', code)
  const devices = await xz('device/list')
  const d = devices.find((d) => d.is_online && d.patient)
  assert.ok(devices.some((d) => d.patient && !d.user_device))
  assert.ok(devices.some((d) => !d.patient && d.user_device))
  const input = { mac_address: d.mac_address, message_type: 'custom', content: '一条测试消息' }
  for (const extra of [
    { content: '  ' },
    { message_type: 'other' },
    { mac_address: 'unknown' },
    { mac_address: devices.find((d) => !d.is_online).mac_address }
  ]) {
    await xz('message/send', { ...input, ...extra }, 422)
  }
  assert.equal((await req('overview')).revision, c.revision)
  for (const message_type of ['custom', 'medicine_reminder', 'follow_up_reminder']) {
    const saved = await xz('message/send', { ...input, message_type })
    const test = saved.devices.find((v) => v.id === d.id).lastTest
    assert.equal(test.messageType, message_type)
    assert.equal(test.content, input.content)
    assert.deepEqual(saved.tasks, c.tasks)
    assert.deepEqual(saved.conversations, c.conversations)
  }
  await xz('message/send', { ...input, revision: c.revision }, 422)
  await switchTo('R_DEVICE')
  const spare = devices.find((d) => d.is_online && !d.patient)
  await xz('message/send', { ...input, mac_address: spare.mac_address })
  await xz('patient/delete', { patient_id: d.patient.id }, 403)
  await xz('patient/unbind', { id: d.patient.id })
  assert.equal((await xz('device/list')).find((v) => v.id === d.id).patient, null)
})
test('按音箱分页读取记忆，按节点清除单条，串设备和重复清除均拒绝', async (t) => {
  const { req, c } = await startCareServer(t, 'R_CARE_ADMIN')
  const xz = (path, body, code = 0) => req('/xiaozhiadmin/app/memory/' + path, body, 'POST', code)
  const [d, other] = c.devices.filter((v) => v.patientId && v.memories.length >= 2)
  const query = { mac_address: d.mac, page_size: 1 }
  const first = await xz('list', { ...query, page: 1 })
  const second = await xz('list', { ...query, page: 2 })
  assert.equal(first.total, d.memories.length)
  assert.equal(first.items.length, 1)
  assert.equal(second.items[0].content, d.memories[1])
  const target = { mac_address: d.mac, memory_node_id: first.items[0].id }
  await xz('list', { ...query, page: 0 }, 422)
  await xz('delete', { ...target, mac_address: other.mac }, 422)
  await xz('delete', target)
  await xz('delete', target, 422)
  const after = await xz('list', query)
  assert.equal(after.total, first.total - 1)
  assert.deepEqual(after.items, second.items)
  assert.equal((await xz('list', { mac_address: other.mac })).total, other.memories.length)
})

async function followUpInput(req, patientId) {
  const image = 'data:image/jpeg;base64,/9j/2Q=='
  const r = await req(
    'patients/recognize',
    { patientId, type: 'image/jpeg', image, kind: 'prescription' },
    'POST'
  )
  return {
    patientId,
    rx: r.patient.rx,
    evidence: {
      source: '上传处方',
      image,
      recognized: { patient: r.patient, details: r.details },
      details: r.details,
      original: r.meds,
      items: r.meds
    }
  }
}

test('复诊仅存处方不改变原方案和设备，次日启用同一记录，不重复登记或改写识别内容', async (t) => {
  const { req, c } = await startCareServer(t, 'R_PHARMACIST')
  const input = await followUpInput(req, 1)
  const save = (body, expected) => req('patients/prescriptions/save', body, 'POST', expected)
  const stored = await save(input)
  assert.deepEqual(stored.plans, c.plans)
  assert.deepEqual(stored.tasks, c.tasks)
  assert.deepEqual(stored.devices, c.devices)
  assert.deepEqual(stored.patients, c.patients)
  assert.equal(stored.prescriptions[0].storedOnly, true)
  assert.deepEqual(stored.prescriptions.slice(1), c.prescriptions)
  await save(input, 422)
  const { patientId, rx } = input
  const original = c.plans.find((p) => p.patientId === patientId)
  const tomorrow = shiftDay(c.today, 1)
  const plan = {
    id: original.id,
    start: tomorrow,
    end: '',
    meds: [{ ...original.meds[0], dose: '2 片' }, input.evidence.items[1]]
  }
  await save({ patientId: 2, rx, plan: { ...plan, id: 2 } }, 422)
  await save({ patientId, rx, plan, revision: c.revision }, 422)
  const updated = await save({ patientId, rx, plan })
  assert.equal(updated.prescriptions.length, stored.prescriptions.length)
  assert.equal(updated.prescriptions[0].storedOnly, false)
  assert.deepEqual(updated.prescriptions[0].evidence, input.evidence)
  assert.deepEqual(updated.tasks, c.tasks)
  const next = await req('overview?date=' + tomorrow)
  const active = next.plans.filter(
    (p) => p.patientId === patientId && p.start <= tomorrow && p.end >= tomorrow
  )
  assert.equal(active.length, 1)
  assert.equal(active[0].rx, rx)
  const rows = next.tasks.filter((r) => r.patientId === patientId)
  assert.deepEqual(
    rows.map((r) => r.dose),
    ['2 片', '2 片', '2 片', '1 片']
  )
  await save({ patientId, rx, plan: { ...plan, id: active[0].id } }, 422)
  assert.equal((await req('overview')).revision, updated.revision)
})

test('复诊当天更新保留已执行任务和单次调整，患者不匹配、用药冲突或过期提交不写入', async (t) => {
  const { req, c } = await startCareServer(t, 'R_CARE_ADMIN')
  const save = (body, expected) => req('patients/prescriptions/save', body, 'POST', expected)
  const input = await followUpInput(req, 1)
  const original = c.plans.find((p) => p.patientId === 1)
  const med = original.meds[0]
  const task = c.tasks.find((v) => v.patientId === 1 && v.status === '待提醒')
  const prior = await req('tasks/daily', {
    patientId: 1,
    date: c.today,
    items: [{ id: task.id, time: '13:00', dose: '1.5 片' }]
  })
  const bad = structuredClone(input)
  bad.evidence.recognized.patient.name = c.patients[1].name
  await save(bad, 422)
  const plan = {
    id: original.id,
    start: c.today,
    end: original.end,
    meds: [{ ...med, dose: '2 片' }, input.evidence.items[1]]
  }
  await save({ ...input, plan: { ...plan, id: 2 } }, 422)
  await save({ ...input, plan: { ...plan, meds: [med, med] } }, 422)
  await save(
    {
      ...input,
      plan: { ...plan, meds: [med, { ...input.evidence.items[1], times: ['13:00', '13:00'] }] }
    },
    422
  )
  const before = await req('overview')
  assert.equal(before.revision, prior.revision)
  assert.deepEqual(before.prescriptions, prior.prescriptions)
  assert.deepEqual(before.plans, prior.plans)
  const updated = await save({ ...input, plan })
  const tasks = updated.tasks.filter((v) => v.patientId === 1)
  assert.deepEqual(
    tasks[0],
    prior.tasks.find((v) => v.patientId === 1)
  )
  assert.deepEqual(
    tasks.slice(1).map((v) => [v.time, v.dose]),
    [
      ['13:00', '1.5 片'],
      ['18:00', '2 片'],
      ['19:00', '1 片']
    ]
  )
  assert.equal(updated.patients.length, c.patients.length)
  assert.deepEqual(updated.devices, c.devices)
  assert.deepEqual(updated.prescriptions[0].evidence, input.evidence)
  await save({ ...input, plan, revision: prior.revision }, 422)
  const final = await req('overview')
  assert.equal(final.revision, updated.revision)
  assert.equal(final.prescriptions.length, c.prescriptions.length + 1)
})

test('已有患者无设备和方案可直接录方，限制患者范围并同时检查患者和方案权限', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const input = await followUpInput(req, 11)
  const plan = { start: c.today, end: '', meds: input.evidence.items }
  const saved = await req('patients/prescriptions/save', { ...input, plan }, 'POST')
  assert.equal(saved.plans.find((p) => p.patientId === 11).sync, '无设备')
  assert.equal(saved.tasks.filter((v) => v.patientId === 11).length, 2)
  assert.deepEqual(saved.devices, c.devices)
  const other = await followUpInput(req, 2)
  await req('/core/role/dataPermission', { id: 801, care_scope: '本人管理' }, 'POST')
  await switchTo('R_PHARMACIST')
  await req('patients/prescriptions/save', { ...other, id: 1 }, 'POST', 422)
  await switchTo('R_CARE_ADMIN')
  const { menus } = await req('/core/role/getMenuByRole?id=801')
  for (const removed of [802, 803]) {
    await req(
      '/core/role/menuPermission',
      { id: 801, menu_ids: menus.map((m) => m.id).filter((id) => id !== removed) },
      'POST'
    )
    await switchTo('R_PHARMACIST')
    await req('patients/prescriptions/save', input, 'POST', 403)
    await switchTo('R_CARE_ADMIN')
  }
  assert.equal((await req('overview')).prescriptions.length, c.prescriptions.length + 1)
})

test('按医院隔离账号、患者、设备和对话，平台解除归属后另一家医院才能重新领取', async (t) => {
  const { req, c, switchTo } = await startCareServer(t, 'R_BUSINESS')
  const xz = (path, body = {}, code = 0) => req('/xiaozhiadmin/app/' + path, body, 'POST', code)
  const d = c.devices.find((d) => d.patientId && c.conversations.some((r) => r.deviceId === d.id))
  const p = c.patients.find((p) => p.id === d.patientId)
  const pending = c.devices.find((item) => !item.patientId)
  const release = { action: 'release', id: d.id }
  const register = {
    action: 'register',
    mac: d.mac.toLowerCase().replaceAll(':', '-'),
    alias: '新院音箱'
  }
  assert.ok(!c.platform && c.hospitalId === 1)
  const history = c.conversations.filter((r) => r.deviceId === d.id)
  assert.ok(history.length)
  await req('devices/manage', release, 'PUT', 403)
  await switchTo('R_CARE_ADMIN')
  await req('devices/manage', release, 'PUT', 422)
  const menus = await switchTo('R_BUSINESS_B')
  assert.doesNotMatch(JSON.stringify(menus), /医院管理/)
  const empty = await req('overview')
  assert.equal(empty.hospitalId, 2)
  assert.equal(empty.hospitals.length, 1)
  for (const key of [
    'devices',
    'patients',
    'prescriptions',
    'plans',
    'tasks',
    'conversations',
    'timeline'
  ])
    assert.deepEqual(empty[key], [])
  assert.ok((await req('/core/user/index')).data.every((u) => u.dept_id === 2))
  await req('/core/user/read?id=900', null, 'GET', 403)
  await req('/core/user/update', { id: 900, dept_id: 2 }, 'PUT', 403)
  await req('/core/user/initUserPassword', { id: 900, password: crypto.randomUUID() }, 'POST', 403)
  await req('overview?viewHospitalId=1', null, 'GET', 403)
  assert.deepEqual(await xz('device/list'), [])
  assert.equal(await xz('patient/info', { patient_id: p.id }), null)
  await xz('memory/list', { mac_address: d.mac }, 422)
  await xz('message/send', { mac_address: d.mac, message_type: 'custom', content: '本地测试' }, 422)
  await req('conversations/export', { ids: [history[0].id], patientId: p.id }, 'POST', 422)
  await req('devices/manage', register, 'PUT', 422)
  await req('devices/bind-code', { deviceId: pending.id, patientId: 0 }, 'POST', 422)
  await req('devices/manage', { action: 'rename', id: pending.id, alias: '修改' }, 'PUT', 422)
  await xz('patient/unbind', { id: p.id }, 422)
  const person = {
    name: p.name,
    phone: p.phone,
    age: p.age,
    gender: p.gender,
    rx: p.rx,
    hospital_id: 1
  }
  await xz('patient/add', { ...person, devices: [pending.id], primary: pending.id }, 422)
  const saved = await xz('patient/add', { ...person, devices: [], primary: 0 })
  assert.equal(saved.patients.length, 1)
  assert.equal(saved.patients[0].hospitalId, 2)
  await req(
    'devices/bind',
    { patientId: saved.savedId, devices: [pending.id], primary: pending.id },
    'PUT',
    422
  )
  await switchTo('R_BUSINESS')
  const after = await xz('patient/unbind', { id: p.id, revision: c.revision })
  assert.equal(after.devices.find((item) => item.id === d.id).hospitalId, 1)
  await req('devices/manage', release, 'PUT', 403)
  await switchTo('R_CARE_ADMIN')
  await req(
    'devices/bind',
    { patientId: saved.savedId, devices: [d.id], primary: d.id },
    'PUT',
    422
  )
  const released = await req('devices/manage', release)
  assert.equal(released.devices.find((item) => item.id === d.id).hospitalId, 0)
  await req('devices/manage', release, 'PUT', 422)
  await switchTo('R_BUSINESS_B')
  assert.equal((await req('overview')).revision, saved.revision)
  assert.deepEqual(await xz('device/list'), [])
  Object.assign(register, await req('devices/claim-ticket', { mac: register.mac }, 'POST'))
  await switchTo('R_BUSINESS')
  await req('devices/manage', register, 'PUT', 422)
  await switchTo('R_BUSINESS_B')
  const claimed = await req('devices/manage', register)
  assert.equal(claimed.savedId, d.id)
  assert.equal(claimed.devices[0].hospitalId, 2)
  assert.deepEqual(claimed.devices[0].memories, [])
  assert.deepEqual(claimed.devices[0].log, [])
  assert.equal(claimed.devices[0].mini, false)
  await req('devices/manage', register, 'PUT', 422)
  await req('devices/manage', release, 'PUT', 403)
  const bound = await req('devices/bind', {
    patientId: saved.savedId,
    devices: [d.id],
    primary: d.id
  })
  assert.deepEqual(bound.conversations, [])
  assert.equal(bound.devices[0].patientId, saved.savedId)
  await switchTo('R_BUSINESS')
  assert.ok(!(await req('overview')).devices.some((row) => row.id === d.id))
  assert.deepEqual(
    (await req('overview')).conversations.filter((r) => r.deviceId === d.id),
    history
  )
  await switchTo('R_CARE_ADMIN')
  assert.deepEqual(
    (await req('overview?viewHospitalId=2')).patients.map((row) => row.id),
    [saved.savedId]
  )
  assert.equal((await xz('device/overview', { view_hospital_id: 2 })).total, 1)
})
test('平台开通医院与独立账号，停用医院后禁止登录，医院账号无法提权或跨院开户', async (t) => {
  const { req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const fields = { name: '测试医院', code: 'TEST', status: 1 }
  const hospital = await req('/core/dept/save', fields, 'POST')
  await req('/core/dept/save', fields, 'POST', 422)
  const login = { username: 'testClinic', password: crypto.randomUUID().slice(0, 14) }
  const form = { ...login, dept_id: hospital.id, role_ids: [802], realname: '测试管理员' }
  const account = await req('/core/user/save', form, 'POST')
  assert.ok(!('password' in account))
  await switchTo(login)
  const view = await req('overview')
  assert.equal(view.hospitalId, hospital.id)
  assert.deepEqual(view.staff, [form.realname])
  await req('/core/user/save', { ...form, username: 'second', dept_id: 1 }, 'POST', 422)
  await req('/core/user/save', { ...form, username: 'second', role_ids: [1] }, 'POST', 422)
  await req('/core/dept/update', { ...fields, id: hospital.id, status: 2 }, 'PUT', 403)
  const receipt = await req('devices/claim-ticket', { mac: 'A100BB22CCEE' }, 'POST')
  const result = await req('devices/manage', {
    ...receipt,
    action: 'register',
    mac: 'A100BB22CCEE',
    alias: '新设备',
    hospitalId: 1
  })
  assert.equal(result.devices[0].hospitalId, hospital.id)
  await switchTo('R_CARE_ADMIN')
  await req('/core/dept/destroy', { ids: [hospital.id] }, 'DELETE', 422)
  await req('/core/dept/update', { id: hospital.id, status: 2 })
  await req('/core/login', { ...login, code: '1234', uuid: 'mock-captcha' }, 'POST', 403)
  await req('/core/dept/update', { id: hospital.id, status: 1 })
  await switchTo(login)
  assert.equal((await req('overview')).devices.length, 1)
})

test('两院同时添加设备互不阻塞，同一台设备只能被一方领取', async (t) => {
  const { req, switchTo, c } = await startCareServer(t, 'R_BUSINESS')
  const register = async (mac) => ({
    action: 'register',
    alias: '新音箱',
    mac,
    ...(await req('devices/claim-ticket', { mac }, 'POST'))
  })
  const first = await register('DE0011223344')
  await switchTo('R_BUSINESS_B')
  const same = await register(first.mac)
  const other = await register('DE0011223355')
  await switchTo('R_BUSINESS')
  const initial = await req('devices/manage', first)
  assert.equal(initial.devices.length, c.devices.length + 1)
  await switchTo('R_BUSINESS_B')
  await req('devices/manage', { ...same, revision: c.revision }, 'PUT', 422)
  const result = await req('devices/manage', { ...other, revision: c.revision })
  assert.equal(result.devices.length, 1)
  assert.equal(result.devices[0].mac, 'DE:00:11:22:33:55')
  await switchTo('R_CARE_ADMIN')
  await req('overview')
  await req('devices/manage', { action: 'release', id: initial.savedId })
  await switchTo('R_BUSINESS_B')
  await req('overview')
  await req('devices/manage', same, 'PUT', 422)
})

test('快捷登录按演示账号当前所属医院显示全名，改名不改变登录目标，停用后不再展示', async (t) => {
  const { req, switchTo } = await startCareServer(t, 'R_CARE_ADMIN')
  const list = () => req('/mock/care-preview')
  const original = await list()
  assert.equal(original.length, 5)
  const hospitals = await req('/core/dept/index')
  const hospital = hospitals.find((h) => h.id === 1)
  const other = hospitals.find((h) => h.id === 2)
  assert.equal(hospital.name, '北京清华长庚医院')
  assert.equal(other.name, '宣武医院')
  assert.ok(hospital.accountCount > other.accountCount)
  assert.ok(hospital.patientCount > other.patientCount)
  assert.equal(original.find((a) => a.role === 'R_BUSINESS').label, hospital.name + ' · 医院管理员')
  assert.equal(original.find((a) => a.role === 'R_BUSINESS_B').label, other.name + ' · 医院管理员')
  const name = '东湖区第一人民医院'
  await req('/core/dept/update', { id: hospital.id, name })
  const renamed = await list()
  assert.deepEqual(
    renamed.map((a) => a.role),
    original.map((a) => a.role)
  )
  for (const { role, label } of renamed) {
    if (['R_PHARMACIST', 'R_BUSINESS', 'R_DEVICE'].includes(role))
      assert.ok(label.startsWith(name + ' · '))
    else assert.equal(label, original.find((a) => a.role === role).label)
  }
  await switchTo('R_BUSINESS')
  assert.equal((await req('/core/system/user')).department.name, name)
  await switchTo('R_CARE_ADMIN')
  await req('/core/dept/update', { id: hospital.id, status: 2 })
  assert.deepEqual((await list()).map((a) => a.role).sort(), ['R_BUSINESS_B', 'R_CARE_ADMIN'])
  await req('/mock/care-preview', { role: 'R_BUSINESS' }, 'POST', 403)
  await req('/core/dept/update', { id: hospital.id, status: 1 })
  assert.deepEqual(await list(), renamed)
})
