import { check, find, match, dayOk } from './care-rules.js'
import { patientConversations } from './care-services.js'
import { formatDateTime } from './helpers.js'

// 只在小智路由转换字段。未取得原站契约的字段沿用本地业务含义。
export const xzPath = '/xiaozhiadmin/app/'
function mapFields(value, key) {
  if (Array.isArray(value)) return value.map((v) => mapFields(v, key))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [key(k), mapFields(v, key)]))
}
const snake = (o) => mapFields(o, (k) => k.replace(/[A-Z]/g, (v) => '_' + v.toLowerCase()))
export const fromWire = (o) =>
  mapFields(o, (k) => k.replace(/_([a-z])/g, (_, v) => v.toUpperCase()))

function deviceRow(d, p) {
  return {
    id: d.id,
    hospital_id: d.hospitalId,
    alias: d.alias,
    mac_address: d.mac,
    app_version: d.version,
    bind_at: d.bound,
    is_online: d.online,
    mqtt_online: d.online,
    last_connected_at: d.heartbeat,
    name: p?.name || '',
    phone: p?.phone || '',
    patient: p ? { id: p.id, name: p.name } : null,
    user_device: d.mini ? { device_id: d.id } : null,
    device_no: d.code,
    battery: d.battery,
    wifi: d.wifi,
    last_action: d.lastAction
  }
}

export function deviceByMac(c, mac) {
  const d = c.devices.find((row) => row.mac && row.mac === mac)
  check(d, '未找到该音箱，请刷新设备列表')
  return d
}

export function registerXiaozhi(app, { handle, view, respond, list, schedule, plans }) {
  const read = (path, fn) =>
    app.post(
      xzPath + path,
      handle((req) => {
        const c = view(req)
        const b = fromWire(req.body || {})
        check(b.revision == null || b.revision === c.revision, '数据已变化，请刷新后重试')
        return snake(fn(c, b, req))
      }, 0)
    )
  read('patient/list', (c, b, req) => {
    const page = list(c, 'patients', b, req.careAccess)
    if (req.careAccess && !req.careAccess.includes(803))
      for (const p of page.data) Object.assign(p, { week: [], risk: false })
    return page
  })
  read(
    'patient/info',
    (c, b, req) => respond(c, c.today, req).patients.find((p) => p.id === b.patientId) ?? null
  )
  read('patient/medicine-records', (c, b) =>
    plans(c).filter((p) => !b.patientId || p.patientId === b.patientId)
  )
  read('patient/today-medicine-reminders', (c, b) => {
    const date = b.date || c.today
    check(dayOk(date), '日期无效')
    return schedule(c, date).filter((t) => !b.patientId || t.patientId === b.patientId)
  })
  read('medicine/list', (c, b) =>
    c.products.filter((p) => match(b.keyword, p.name, p.spec, p.pack, p.maker))
  )
  read('device/list', (c, b, req) =>
    c.devices.map((d) => {
      const p = c.patients.find((p) => p.id === d.patientId)
      const limited = req.careAccess && !req.careAccess.includes(802)
      return deviceRow(d, limited && p ? { id: p.id, name: p.name } : p)
    })
  )
  read('device/overview', (c) => ({
    total: c.devices.length,
    online: c.devices.filter((d) => d.patientId && d.online).length,
    offline: c.devices.filter((d) => d.patientId && !d.online).length,
    pending: c.devices.filter((d) => d.hospitalId && !d.patientId).length,
    unassigned: c.devices.filter((d) => !d.hospitalId).length
  }))
  read('memory/list', (c, b) => {
    const d = b.macAddress ? deviceByMac(c, b.macAddress) : find(c.devices, b.deviceId)
    const items = d.patientId ? d.memories : []
    const { page = 1, pageSize = 10 } = b
    check(
      Number.isInteger(page) &&
        page > 0 &&
        Number.isInteger(pageSize) &&
        pageSize > 0 &&
        pageSize <= 100,
      '请检查记忆体分页参数'
    )
    return {
      deviceId: d.id,
      patientId: d.patientId,
      items: items.slice((page - 1) * pageSize, page * pageSize),
      total: items.length,
      readAt: formatDateTime()
    }
  })
  // 原站路径使用 converstation 这一拼写。
  read('converstation/list', (c, b) =>
    patientConversations(c).filter((r) => !b.patientId || r.patientId === b.patientId)
  )

  const tickets = new Map()
  app.post(
    '/app/care/devices/bind-code',
    handle((req) => {
      const { deviceId, patientId } = req.body
      const c = view(req)
      const d = find(c.devices, deviceId)
      check(
        d.hospitalId && (!patientId || find(c.patients, patientId).hospitalId === d.hospitalId),
        '请选择同院患者和设备'
      )
      check(!d.patientId || (!d.mini && d.patientId === patientId), '该设备已绑定，请刷新后重试')
      const now = Date.now()
      for (const [key, t] of tickets) if (t.expires <= now) tickets.delete(key)
      const ticket = crypto.randomUUID()
      tickets.set(ticket, {
        deviceId,
        patientId,
        owner: req.careActor,
        revision: view(req).revision,
        ready: now + 4500,
        expires: now + 120000
      })
      return { ticket, code: 'xiaozhi-local:bind/' + ticket }
    })
  )
  function status(c, actor, deviceId, ticket, patientId) {
    const t = tickets.get(ticket)
    check(
      t &&
        t.owner === actor &&
        t.deviceId === deviceId &&
        t.patientId === patientId &&
        Date.now() < t.expires &&
        t.revision === c.revision,
      '绑定码已失效，请重新出示'
    )
    const d = find(c.devices, deviceId)
    check(!d.patientId || (!d.mini && d.patientId === patientId), '设备归属已变化')
    if (!t.scanned && Date.now() >= t.ready) {
      t.scanned = true
      t.expires = Date.now() + 30 * 60 * 1000
    }
    return !!t.scanned
  }
  read('device/get-device-bind-status', (c, b, req) => ({
    scanned: status(c, req.careActor, b.deviceId, b.ticket, b.patientId)
  }))
  return (req, b) => {
    if (!b.ticket) return
    const mini = b.action === 'mini'
    const deviceId = mini ? b.id : b.scanId
    const patientId = mini ? b.patientId : b.id || 0
    check(status(view(req), req.careActor, deviceId, b.ticket, patientId), '请等待患者扫码')
  }
}
