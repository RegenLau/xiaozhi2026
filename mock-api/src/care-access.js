import { careMenus } from './care-data.js'
import { failure, formatDateTime, nextId, paginate, placeholderImage, success } from './helpers.js'

const roles = [
  [801, '药师', 'R_PHARMACIST', '患者与提醒方案管理'],
  [802, '医院管理员', 'R_BUSINESS', '本院业务与账号管理'],
  [803, '设备管理员', 'R_DEVICE', '设备维护与分配']
]
const shortcuts = new Map([
  ['R_CARE_ADMIN', 1],
  ['R_PHARMACIST', 900],
  ['R_BUSINESS', 2],
  ['R_BUSINESS_B', 3],
  ['R_DEVICE', 899]
])
const sections = {
  workbench: 2,
  patients: 802,
  health: 806,
  plans: 803,
  tasks: 803,
  shortages: 807,
  devices: 805,
  messages: 808,
  conversations: 809,
  recognize: 803
}
const titles = {
  health: '慢病指标',
  patients: '患者档案',
  patient: '患者档案',
  plans: '提醒方案',
  tasks: '今日计划',
  shortages: '缺药上报',
  devices: '设备管理',
  messages: '提醒消息',
  conversations: '对话记录',
  user: '管理员',
  role: '角色权限'
}
const business = [1, 2, ...careMenus.map((row) => row[0])]
export function carePermissions(state) {
  const menus = state.menus.filter((m) => m.id !== 21)
  menus.push({
    ...menus.find((m) => m.id === 809),
    id: 814,
    parent_id: 809,
    type: 3,
    name: '导出对话记录',
    path: '',
    component: '',
    slug: 'care:conversations:export',
    code: ''
  })
  return menus
}
function audit(state, req, res, name) {
  if (req.method === 'GET') return
  const reply = res.json.bind(res)
  const router = req.baseUrl + req.path
  const released =
    req.platform && req.path === '/care/devices/manage' && req.body?.action === 'release'
      ? state.care.devices.find((d) => d.id === req.body.id)
      : undefined
  const [group, action] = req.path.replace(/^\/(care\/)?/, '').split('/')
  const actions = {
    transfer: '转交业务',
    correct: '更正结果',
    advance: '推进模拟时间',
    draft: '保存草稿',
    export: '导出',
    take: '接手',
    resolve: '完成处理',
    respond: '响应',
    create: '创建',
    save: '新增',
    register: '登记设备',
    release: '解除医院归属',
    rename: '修改设备名称',
    add: '新增',
    delete: '删除',
    daily: '保存今日调整',
    update: '更新',
    manage: '处理',
    bind: '绑定变更',
    send: '推送',
    cancel: '取消推送',
    retry: '重试',
    verify: '核实',
    sync: '同步',
    destroy: '删除',
    menuPermission: '菜单授权',
    memory: '编辑患者记忆',
    syncMemory: '同步患者记忆',
    refreshMemory: '刷新设备记忆'
  }
  res.json = (body) => {
    if (body.code === 200 || (req.baseUrl === '/xiaozhiadmin/app' && body.code === 0)) {
      state.operationLogs.unshift({
        id: nextId(state.operationLogs),
        username: name,
        app: 'care',
        method: req.method,
        router,
        service_name:
          (titles[group] || '系统') +
          ' · ' +
          (body.message !== 'success' && body.message !== '操作成功'
            ? body.message
            : actions[req.body?.action] || actions[action] || '处理'),
        ip: '127.0.0.1',
        ip_location: '本机',
        request_data: '{}',
        remark: released
          ? released.code + ' · ' + state.depts.find((h) => h.id === released.hospitalId)?.name
          : '',
        create_time: formatDateTime()
      })
    }
    return reply(body)
  }
}

export function setupPreview(app, state, routeMenuTree) {
  const all = carePermissions(state)
  state.care.staff.forEach((realname, i) => {
    state.users.push({
      id: 900 + i,
      username: 'care' + (i + 1),
      realname,
      phone: '1390000800' + i,
      email: 'care' + (i + 1) + '@example.com',
      dept_id: 1,
      role_ids: [801],
      post_ids: [],
      status: 1,
      gender: '3',
      dashboard: 'work',
      create_time: formatDateTime(),
      update_time: formatDateTime()
    })
  })
  state.users.push({
    ...state.users.find((u) => u.id === 900),
    id: 899,
    username: 'equipment',
    realname: '设备管理员',
    role_ids: [803],
    phone: '',
    email: ''
  })
  for (const [id, name, code, remark] of roles) {
    state.roles.push({
      id,
      name,
      code,
      remark,
      status: 1,
      sort: 85,
      level: 10,
      care_scope: '所属机构',
      create_time: formatDateTime(),
      update_time: formatDateTime()
    })
    state.roleMenuIds.set(
      id,
      id === 803
        ? [805]
        : id === 801
          ? [...business]
          : all
              .filter(
                (m) => business.includes(m.id) || [3, 4, 814].includes(m.id) || m.parent_id === 4
              )
              .map((m) => m.id)
    )
  }
  const sessions = new Map()

  const hospitalMenus = new Set([
    ...business,
    3,
    4,
    814,
    ...all.filter((m) => m.parent_id === 4).map((m) => m.id)
  ])
  function access(account) {
    if (!account || account.status !== 1) return
    const platform = account.id === 1
    const hospital = state.depts.find((h) => h.id === account.dept_id)
    if (!platform && hospital?.status !== 1) return
    const active = state.roles.filter(
      (r) => account.role_ids.includes(r.id) && r.status === 1 && (platform || r.id !== 1)
    )
    const selected = new Set(active.flatMap((r) => state.roleMenuIds.get(r.id) || []))
    const rows = all.filter((m) => platform || (hospitalMenus.has(m.id) && selected.has(m.id)))
    const menus = all.filter((m) =>
      m.type === 1
        ? rows.some((r) => r.parent_id === m.id && r.type === 2)
        : m.type === 3
          ? rows.some((r) => r.id === m.parent_id) && rows.includes(m)
          : rows.includes(m)
    )
    if (!menus.length) return
    return { menus, platform, hospital, active }
  }
  function login(account, res) {
    const scope = access(account)
    const home = scope?.menus.find((m) => m.type === 2)
    if (!home) return res.json(failure(403, '账号、医院或角色已停用，或没有可访问页面'))
    const key = crypto.randomUUID()
    sessions.set(key, account.id)
    const now = formatDateTime()
    account.login_time = now
    state.loginLogs.unshift({
      id: nextId(state.loginLogs),
      username: account.username,
      ip: '127.0.0.1',
      ip_location: '本机',
      os: '—',
      browser: '—',
      status: 1,
      message: '登录成功',
      login_time: now
    })
    res.json(
      success({
        token_type: 'Bearer',
        expires_in: 28800,
        access_token: key,
        refresh_token: '',
        home:
          home.id === 2
            ? '/dashboard/console'
            : home.path.startsWith('/')
              ? home.path
              : '/system/' + home.path
      })
    )
  }
  app.get('/mock/care-preview', (_req, res) => {
    const accounts = []
    for (const [role, id] of shortcuts) {
      const account = state.users.find((u) => u.id === id)
      const scope = access(account)
      if (!scope?.menus.some((menu) => menu.type === 2)) continue
      const { hospital, active } = scope
      const title =
        role === 'R_PHARMACIST' ? account.realname : active.map((r) => r.name).join('、')
      accounts.push({ role, label: hospital ? hospital.name + ' · ' + title : title })
    }
    res.set('Cache-Control', 'no-store').json(success(accounts))
  })
  app.post('/mock/care-preview', (req, res) => {
    const id = shortcuts.get(req.body?.role || 'R_PHARMACIST')
    return login(
      state.users.find((u) => u.id === id),
      res
    )
  })
  app.post('/core/login', (req, res, next) => {
    const { username, password, code, uuid } = { ...req.query, ...req.body }
    if (username === 'admin') return next()
    if (uuid !== 'mock-captcha' || code !== '1234')
      return res.json(failure(422, '验证码错误，请输入 1234'))
    const account = state.users.find((u) => u.username === username)
    if (!account || !password || state.passwords.get(account.id) !== password)
      return res.json(failure(422, '用户名或密码错误'))
    return login(account, res)
  })
  state.revokeAccount = (id) => {
    for (const [key, uid] of sessions) if (uid === id) sessions.delete(key)
  }
  return (req, res, next) => {
    const key = req.get('Authorization')?.replace(/^Bearer /, '')
    if (!sessions.has(key)) return next()
    const account = state.users.find((u) => u.id === sessions.get(key))
    const scope = access(account)
    if (!scope) return res.json(failure(401, '医院、账号或角色已停用，请重新登录'))
    const { platform, hospital, menus, active } = scope
    const has = (key) => menus.some((m) => m.id === key)
    const user = {
      ...account,
      avatar: account.avatar || placeholderImage(account.realname.slice(0, 1)),
      roles: platform ? ['R_CARE_ADMIN'] : active.map((r) => r.code),
      platform,
      department: hospital ? { id: hospital.id, name: hospital.name } : undefined
    }
    const deny = () => res.json(failure(403, '当前账号没有此操作权限'))
    req.carePreview = true
    req.platform = platform
    req.accountId = account.id
    req.hospitalId = hospital?.id
    req.careActor = account.realname
    req.careScope = platform
      ? '全部患者'
      : active.every((r) => r.care_scope === '本人管理')
        ? '本人管理'
        : '所属机构'
    req.careAccess = menus.map((m) => m.id)
    if (has(803)) req.careAccess.push(804)
    const buttons = platform ? ['*'] : ['care:manage', ...menus.map((m) => m.slug).filter(Boolean)]
    const core = req.baseUrl === '/core',
      path = req.path
    if (core && path === '/system/user') return res.json(success({ ...user, buttons }))
    if (core && path === '/system/menu') {
      const center = state.menus.find((m) => m.id === 21)
      const parent = menus.find((m) => m.id === 1)
      return res.json(
        success(
          routeMenuTree({
            menus: [
              ...menus,
              {
                ...center,
                parent_id: parent?.id || 0,
                path: parent ? center.path : '/dashboard/user-center'
              }
            ]
          })
        )
      )
    }
    if (core && path === '/user/updateInfo') {
      for (const k of ['realname', 'email', 'phone', 'gender', 'signed', 'avatar'])
        if (req.body?.[k] !== undefined) user[k] = req.body[k]
      if (!platform && account.realname !== user.realname)
        return res.json(failure(422, '请由管理员在账号管理中修改姓名'))
      for (const k of ['realname', 'email', 'phone', 'gender', 'signed', 'avatar'])
        account[k] = user[k]
      return res.json(success({ ...user, buttons }, '个人资料已更新'))
    }
    if (core && ['/system/getLoginLogList', '/system/getOperationLogList'].includes(path)) {
      const source = path.includes('Login') ? state.loginLogs : state.operationLogs
      return res.json(
        success(
          paginate(
            source.filter((l) => l.username === user.username),
            req.query
          )
        )
      )
    }
    if (
      core &&
      [
        '/system/dictAll',
        '/system/clearAllCache',
        '/user/modifyPassword',
        '/system/uploadImage',
        '/system/getResourceCategory',
        '/system/getResourceList'
      ].includes(path)
    )
      return next()
    if (platform && !['/app', '/xiaozhiadmin/app'].includes(req.baseUrl)) return next()
    if (platform && req.baseUrl === '/app' && !path.startsWith('/care/')) return next()
    if (core) {
      if (path.startsWith('/user/') && has(4)) {
        const action = path.split('/')[2]
        const permission =
          {
            transfer: 'update',
            initUserPassword: 'password',
            setHomePage: 'home',
            clearCache: 'cache'
          }[action] || action
        if (!buttons.includes('core:user:' + permission)) return deny()
      } else if (
        !(has(4) && ['/role/accessRole', '/dept/accessDept', '/post/accessPost'].includes(path))
      )
        return deny()
    } else if (req.baseUrl === '/xiaozhiadmin/app') {
      const required = {
        '/patient/list': 802,
        '/patient/info': 802,
        '/patient/add': 802,
        '/patient/delete': 802,
        '/patient/medicine-records': 803,
        '/patient/today-medicine-reminders': 803,
        '/medicine/list': 803,
        '/device/list': 805,
        '/device/overview': 805,
        '/device/get-device-bind-status': 805,
        '/memory/list': 805,
        '/memory/delete': 805,
        '/message/send': 805,
        '/patient/unbind': 805,
        '/converstation/list': 809
      }
      if (req.method !== 'POST' || !has(required[path])) return deny()
      if (path === '/patient/list' && !has(805) && (req.body?.online || req.body?.status))
        return deny()
      if (path === '/device/get-device-bind-status' && !has(802)) return deny()
      if (path === '/patient/add') {
        const b = req.body || {}
        if (
          ((b.plan || b.evidence) && !has(803)) ||
          ((b.device_id || b.primary || b.scan_id || b.devices?.length) && !has(805))
        )
          return deny()
      }
      if (
        ![
          '/patient/add',
          '/patient/delete',
          '/memory/delete',
          '/message/send',
          '/patient/unbind'
        ].includes(path)
      )
        return next()
    } else if (req.baseUrl === '/app' && path.startsWith('/care/')) {
      const section = path.split('/')[2]
      const body = req.body || {}
      if (path === '/care/tasks/update' && !['adjust', 'pause', 'resume'].includes(body.action))
        return deny()
      if (path === '/care/conversations/manage' || path === '/care/workbench/advance') return deny()
      if (
        section === 'patients' &&
        [
          'family',
          'memory',
          'syncMemory',
          'shortage',
          'archive',
          'restore',
          'rx',
          'reuse'
        ].includes(body.action)
      )
        return deny()
      if (
        path === '/care/devices/manage' &&
        !(platform && body.action === 'release') &&
        !['mini', 'forget', 'test', 'refreshMemory', 'refresh', 'register', 'rename'].includes(
          body.action
        )
      )
        return deny()
      if (
        section === 'devices' &&
        !['index', 'manage', 'bind', 'bind-code', 'claim-ticket'].includes(path.split('/')[3])
      )
        return deny()
      if (path.includes('/import/') || (path === '/care/plans/manage' && body.action !== 'stop'))
        return deny()
      if (path === '/care/patients/manage' && body.action === 'routine' && !has(803)) return deny()
      if (
        ['/care/patients/recognize', '/care/patients/prescriptions/save'].includes(path) &&
        !has(803)
      )
        return deny()
      if (
        path === '/care/patients/intake/save' &&
        (body.id ||
          ((body.plan || body.evidence) && !has(803)) ||
          ((body.primary || body.deviceId || body.scanId) && !has(805)))
      )
        return deny()
      if (path === '/care/devices/bind-code' && !has(802)) return deny()
      if (path === '/care/devices/manage' && body.action === 'mini' && !has(802)) return deny()
      if (section === 'patients' && !has(805) && body.devices?.length) return deny()
      if (path === '/care/patients/index' && !has(805) && (req.query.online || req.query.status))
        return deny()
      if (
        section === 'plans' &&
        !has(805) &&
        body.primary &&
        state.care.patients.find((p) => p.id === body.patientId)?.primary !== body.primary
      )
        return deny()
      if (section !== 'overview' && !has(sections[section])) return deny()
      if (path === '/care/conversations/export' && !has(814)) return deny()
      if (path === '/care/patients/manage' && req.body?.action === 'shortage' && !has(807))
        return deny()
    } else return deny()
    if (
      ![
        '/care/plans/preview',
        '/care/devices/bind-code',
        '/care/devices/claim-ticket',
        '/care/patients/recognize'
      ].includes(path)
    )
      audit(state, req, res, user.username)
    next()
  }
}
