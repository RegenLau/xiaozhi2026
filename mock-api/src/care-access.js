import { careMenus } from './care-data.js'
import { failure, formatDateTime, nextId, paginate, placeholderImage, success } from './helpers.js'

const roles = [
  [801, '药师', 'R_PHARMACIST', '周药师', '患者与提醒方案管理'],
  [802, '业务管理员', 'R_BUSINESS', '业务管理员', '业务与账号管理'],
  [803, '设备管理员', 'R_DEVICE', '设备管理员', '设备维护与分配'],
  [1, '系统管理员', 'R_CARE_ADMIN', '系统管理员', '全部管理功能']
]
const token = (id) => 'mock-care-preview' + (id === 801 ? '' : '-' + id)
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
        remark: '',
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
      dept_id: i === 1 ? 2 : 1,
      role_ids: [801],
      post_ids: [],
      status: 1,
      gender: '3',
      dashboard: 'work',
      create_time: formatDateTime(),
      update_time: formatDateTime()
    })
  })
  const profiles = new Map()
  for (const [id, name, code, username, remark] of roles) {
    if (id !== 1) {
      state.roles.push({
        id,
        name,
        code,
        remark,
        status: 1,
        sort: 85,
        level: 10,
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
    profiles.set(id, {
      ...state.userInfo,
      id: 800 + id,
      username,
      realname: username,
      roles: [code],
      email: '',
      phone: '',
      signed: '小智用药管理',
      avatar: placeholderImage(name.slice(0, 1))
    })
  }
  function permissions(id) {
    if (!state.roles.some((r) => r.id === id && r.status === 1)) return []
    const selected = new Set(state.roleMenuIds.get(id))
    const rows = all.filter((m) => id === 1 || selected.has(m.id))
    return all.filter((m) =>
      m.type === 1
        ? rows.some((r) => r.parent_id === m.id && r.type === 2)
        : m.type === 3
          ? rows.some((p) => p.id === m.parent_id) && rows.includes(m)
          : rows.includes(m)
    )
  }
  app.post('/mock/care-preview', (req, res) => {
    const id = roles.find((r) => r[2] === (req.body?.role || 'R_PHARMACIST'))?.[0]
    const home = permissions(id).find((m) => m.type === 2)
    if (!id || !home) return res.json(failure(403, '该角色已禁用或没有可访问页面'))
    const now = formatDateTime()
    state.loginLogs.unshift({
      id: nextId(state.loginLogs),
      username: profiles.get(id).username,
      ip: '127.0.0.1',
      ip_location: '本机',
      os: '—',
      browser: '浏览器',
      status: 1,
      message: '快捷登录',
      login_time: now,
      create_time: now
    })
    res.json(
      success({
        token_type: 'Bearer',
        expires_in: 28800,
        access_token: token(id),
        refresh_token: '',
        home:
          home.id === 2
            ? '/dashboard/console'
            : home.path.startsWith('/')
              ? home.path
              : '/system/' + home.path
      })
    )
  })
  return (req, res, next) => {
    const role = roles.find((r) => req.get('Authorization') === 'Bearer ' + token(r[0]))
    if (!role) return next()
    const id = role[0],
      menus = permissions(id),
      has = (key) => menus.some((m) => m.id === key)
    const user = profiles.get(id)
    const deny = () => res.json(failure(403, '当前角色没有此操作权限'))
    if (!menus.length) return res.json(failure(401, '角色已停用或无可用菜单'))
    req.carePreview = true
    const account = state.users.find((u) => u.id === 900)
    if (id === 801 && (!account || account.status !== 1 || !account.role_ids.includes(801)))
      return deny()
    req.careActor = id === 801 ? account.realname : user.username
    req.careDept = id === 801 ? account.dept_id : 1
    req.careScope = state.roles.find((r) => r.id === id)?.care_scope || '全部患者'
    req.careAccess = menus.map((m) => m.id)
    if (has(803)) req.careAccess.push(804)
    const buttons = id === 1 ? ['*'] : ['care:manage', ...menus.map((m) => m.slug).filter(Boolean)]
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
    if (id === 1 && !(req.baseUrl === '/app' && path.startsWith('/care/'))) return next()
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
        if (id !== 1 && !buttons.includes('core:user:' + permission)) return deny()
      } else if (path.startsWith('/role/') && has(6)) {
        const action = path.split('/')[2]
        const permission = [
          'menuPermission',
          'getMenuByRole',
          'getDeptByRole',
          'dataPermission'
        ].includes(action)
          ? 'menu'
          : action
        if (id !== 1 && action !== 'accessRole' && !buttons.includes('core:role:' + permission))
          return deny()
      } else if (path.startsWith('/logs/') && has(16)) {
        if (!['/logs/getOperLogPageList', '/logs/deleteOperLog'].includes(path)) return deny()
        if (
          id !== 1 &&
          !buttons.includes('core:logs:' + (req.method === 'GET' ? 'oper' : 'deleteOper'))
        )
          return deny()
      } else if (
        !(
          (has(4) || has(6)) &&
          ['/role/accessRole', '/dept/accessDept', '/post/accessPost'].includes(path)
        ) &&
        !(has(6) && path === '/menu/accessMenu')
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
        !['mini', 'forget', 'test', 'refreshMemory', 'refresh', 'register', 'rename'].includes(
          body.action
        )
      )
        return deny()
      if (
        section === 'devices' &&
        !['index', 'manage', 'bind', 'bind-code'].includes(path.split('/')[3])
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
      !['/care/plans/preview', '/care/devices/bind-code', '/care/patients/recognize'].includes(path)
    )
      audit(state, req, res, user.username)
    next()
  }
}
