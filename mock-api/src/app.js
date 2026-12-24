import express from 'express'
import { registerCare, changeStaff, advanceRevision } from './care.js'
import { setupPreview, carePermissions } from './care-access.js'
import { createInitialState } from './fixtures.js'
import {
  ACCESS_TOKEN,
  REFRESH_TOKEN,
  captchaImage,
  failure,
  filterRows,
  formatDateTime,
  nextId,
  normalizeIds,
  paginate,
  placeholderImage,
  sortRows,
  success,
  toTree
} from './helpers.js'

const asyncRoutePrefixes = ['/core', '/tool', '/app', '/xiaozhiadmin/app']

function requestData(req) {
  return { ...req.query, ...(req.body ?? {}) }
}

function removeRows(rows, ids) {
  const removed = []
  for (let index = rows.length - 1; index >= 0; index--) {
    if (ids.includes(Number(rows[index].id))) {
      removed.push(...rows.splice(index, 1))
    }
  }
  return removed
}

function withoutColumns(row) {
  const result = { ...row }
  delete result.columns
  return result
}

function registerCrud(app, basePath, rows, options = {}) {
  const {
    visible = () => true,
    allocateId = () => nextId(rows),
    fields = ['name', 'code'],
    tree = false,
    defaults = {},
    decorate = (row) => row,
    beforeSave = (row) => row,
    onDelete = () => {}
  } = options

  app.get(`${basePath}/index`, (req, res) => {
    const filtered = sortRows(
      filterRows(rows.filter((row) => visible(req, row)).map(decorate), req.query, fields),
      req.query
    )
    if (tree) {
      res.json(
        success(
          toTree(filtered, 0, (row) => ({
            ...row,
            value: row.id,
            label: row.name
          }))
        )
      )
      return
    }
    if (req.query.saiType === 'all') {
      res.json(success(filtered))
      return
    }
    res.json(success(paginate(filtered, req.query)))
  })

  app.get(`${basePath}/read`, (req, res) => {
    const row = rows.find((item) => visible(req, item) && Number(item.id) === Number(req.query.id))
    res.json(row ? success(decorate(row)) : failure(404, '数据不存在'))
  })

  app.post(`${basePath}/save`, (req, res) => {
    const now = formatDateTime()
    const row = beforeSave({
      ...defaults,
      ...requestData(req),
      id: allocateId(),
      create_time: now,
      update_time: now
    })
    rows.push(row)
    res.json(success(decorate(row), '添加成功'))
  })

  app.put(`${basePath}/update`, (req, res) => {
    const payload = requestData(req)
    const index = rows.findIndex((item) => Number(item.id) === Number(payload.id))
    if (index === -1) {
      res.json(failure(404, '数据不存在'))
      return
    }
    rows[index] = beforeSave({ ...rows[index], ...payload, update_time: formatDateTime() })
    res.json(success(decorate(rows[index]), '修改成功'))
  })

  app.delete(`${basePath}/destroy`, (req, res) => {
    const payload = requestData(req)
    const ids = normalizeIds(payload.ids ?? payload.id)
    if (!ids.length) {
      res.json(failure(422, '请选择要删除的数据'))
      return
    }
    const removed = removeRows(rows, ids)
    onDelete(removed)
    res.json(success({ deleted: removed.length }, '删除成功'))
  })
}

function dictionaryMap(state) {
  return state.dictData
    .filter((item) => Number(item.status) === 1)
    .reduce((result, item) => {
      if (!result[item.code]) result[item.code] = []
      result[item.code].push(item)
      return result
    }, {})
}

function enrichUser(state, user) {
  const dept = state.depts.find((item) => Number(item.id) === Number(user.dept_id))
  const roles = state.roles.filter((item) => user.role_ids?.includes(item.id))
  const posts = state.posts.filter((item) => user.post_ids?.includes(item.id))
  return {
    ...user,
    avatar: user.avatar || placeholderImage((user.realname || user.username || '用').slice(0, 1)),
    roleNames: roles.map((item) => item.name).join('、'),
    depts: dept ? { id: dept.id, name: dept.name } : null,
    dept,
    roleList: roles,
    postList: posts
  }
}

function routeMenuTree(state) {
  const routeRows = state.menus.filter((item) => item.status === 1 && [1, 2, 4].includes(item.type))
  return toTree(routeRows, 0, (item) => {
    const route = {
      id: item.id,
      parent_id: item.parent_id,
      name: item.code,
      path: item.path,
      component: item.type === 1 ? '/index/index' : item.component,
      meta: {
        title: item.name,
        icon: item.icon,
        isIframe: item.is_iframe === 1,
        keepAlive: item.is_keep_alive === 1,
        isHide: item.is_hidden === 1,
        fixedTab: item.is_fixed_tab === 1,
        isFullPage: item.is_full_page === 1
      }
    }
    if (item.type === 4) {
      route.path = '/outside/Iframe'
      route.component = ''
      route.meta.link = item.link_url
    }
    return route
  })
}

function managementMenuTree(state) {
  return toTree(state.menus, 0, (item) => ({
    ...item,
    value: item.id,
    label: item.name
  }))
}

function crontabRule(payload) {
  const value = (key, fallback = '*') =>
    Number.isFinite(Number(payload[key])) ? Number(payload[key]) : fallback
  switch (Number(payload.task_style)) {
    case 1:
      return `0 ${value('minute', 0)} ${value('hour', 0)} * * *`
    case 2:
      return `0 ${value('minute', 0)} * * * *`
    case 3:
      return `0 0 */${Math.max(value('hour', 1), 1)} * * *`
    case 4:
      return `0 */${Math.max(value('minute', 1), 1)} * * * *`
    case 5:
      return `*/${Math.max(value('second', 1), 1)} * * * * *`
    case 6:
      return `0 ${value('minute', 0)} ${value('hour', 0)} * * ${value('week', 1)}`
    case 7:
      return `0 ${value('minute', 0)} ${value('hour', 0)} ${value('day', 1)} * *`
    case 8:
      return `0 ${value('minute', 0)} ${value('hour', 0)} ${value('day', 1)} ${value('month', 1)} *`
    default:
      return payload.rule || '0 0 * * * *'
  }
}

export function createApp() {
  const app = express()
  const state = createInitialState()

  app.disable('x-powered-by')
  app.use(express.json({ limit: '4mb' }))
  app.use(express.urlencoded({ extended: true }))

  app.use((req, res, next) => {
    const startedAt = Date.now()
    res.on('finish', () => {
      if (process.env.NODE_ENV !== 'test') {
        console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - startedAt}ms`)
      }
    })
    next()
  })

  app.get('/health', (req, res) => {
    res.json(success({ status: 'ok', service: 'saiadmin-v6-mock-api', mode: 'memory' }))
  })

  app.get('/core/captcha', (req, res) => {
    res.json(success({ result: 1, uuid: 'mock-captcha', image: captchaImage(), carePreview: true }))
  })

  state.passwords = new Map()
  const preview = setupPreview(app, state, routeMenuTree)
  app.post('/core/login', (req, res) => {
    const { username, password, code, uuid } = requestData(req)
    if (uuid !== 'mock-captcha' || code !== '1234') {
      res.json(failure(422, '验证码错误，请输入 1234'))
      return
    }
    if (username !== 'admin' || password !== '123456') {
      res.json(failure(422, '用户名或密码错误'))
      return
    }
    res.json(
      success({
        token_type: 'Bearer',
        expires_in: 28800,
        access_token: ACCESS_TOKEN,
        refresh_token: REFRESH_TOKEN
      })
    )
  })

  app.use(asyncRoutePrefixes, preview)
  app.use(asyncRoutePrefixes, (req, res, next) => {
    if (req.carePreview) return next()
    const headerToken = req.get('Authorization')
    const queryToken = req.query.token
    if (headerToken !== `Bearer ${ACCESS_TOKEN}` && queryToken !== ACCESS_TOKEN) {
      res.json(failure(401, '登录状态已过期，请重新登录'))
      return
    }
    req.platform = true
    req.accountId = 1
    next()
  })
  app.use(['/app/care', '/xiaozhiadmin/app'], (req, res, next) => {
    const value = req.query.viewHospitalId ?? req.body?.view_hospital_id ?? req.body?.viewHospitalId
    if (value) {
      const id = Number(value)
      if (!req.platform && id !== req.hospitalId) return res.json(failure(403, '无权访问该医院'))
      if (!state.depts.some((h) => h.id === id)) return res.json(failure(422, '医院不存在'))
      req.hospitalId = id
    }
    next()
  })

  registerCare(app, state)
  app.get('/core/system/user', (req, res) => res.json(success(state.userInfo)))
  app.get('/core/system/dictAll', (req, res) => res.json(success(dictionaryMap(state))))
  app.get('/core/system/menu', (req, res) => res.json(success(routeMenuTree(state))))
  app.get('/core/system/statistics', (req, res) => res.json(success(state.statistics)))
  app.get('/core/system/loginChart', (req, res) => res.json(success(state.loginChart)))
  app.get('/core/system/loginBarChart', (req, res) => res.json(success(state.loginBarChart)))
  app.get('/core/system/getLoginLogList', (req, res) =>
    res.json(success(paginate(sortRows(state.loginLogs, req.query), req.query)))
  )
  app.get('/core/system/getOperationLogList', (req, res) =>
    res.json(success(paginate(sortRows(state.operationLogs, req.query), req.query)))
  )
  app.get('/core/system/clearAllCache', (req, res) => res.json(success({}, 'Mock 缓存已清理')))

  app.post('/core/user/updateInfo', (req, res) => {
    const allowed = ['realname', 'email', 'phone', 'gender', 'signed', 'avatar']
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) state.userInfo[key] = req.body[key]
    }
    const admin = state.users.find((item) => item.id === 1)
    if (admin) Object.assign(admin, state.userInfo)
    res.json(success(state.userInfo, '个人资料已更新'))
  })

  app.post('/core/user/modifyPassword', (req, res) => {
    const { oldPassword, newPassword, confirmPassword } = requestData(req)
    if (!req.platform) {
      if (
        !oldPassword ||
        state.passwords.get(req.accountId) !== oldPassword ||
        !newPassword ||
        newPassword.length < 6 ||
        newPassword !== confirmPassword
      )
        return res.json(failure(422, '请核对当前密码和新密码'))
      state.passwords.set(req.accountId, newPassword)
      return res.json(success({}, '密码修改成功'))
    }
    if (oldPassword !== '123456') {
      res.json(failure(422, '当前密码不正确'))
      return
    }
    if (!newPassword || String(newPassword).length < 6 || newPassword !== confirmPassword) {
      res.json(failure(422, '新密码无效或两次输入不一致'))
      return
    }
    res.json(success({}, '密码修改成功；Mock 登录密码仍为 123456'))
  })

  const createUpload = (label) => {
    const id = nextId(state.attachments)
    const attachment = {
      id,
      category_id: 2,
      origin_name: `${label}-${id}.svg`,
      object_name: `${label}-${id}.svg`,
      url: placeholderImage(`${label} ${id}`),
      storage_mode: '1',
      mime_type: 'image/svg+xml',
      suffix: 'svg',
      size_info: '8 KB',
      create_time: formatDateTime(),
      update_time: formatDateTime()
    }
    state.attachments.unshift(attachment)
    state.statistics.attach = state.attachments.length
    return attachment
  }

  app.post('/core/system/uploadImage', (req, res) =>
    res.json(success({ url: createUpload('Mock图片').url }, '图片上传成功'))
  )
  app.post('/core/system/uploadFile', (req, res) =>
    res.json(success({ url: createUpload('Mock文件').url }, '文件上传成功'))
  )
  app.post('/core/system/chunkUpload', (req, res) =>
    res.json(success({ url: createUpload('Mock切片文件').url }, '切片上传完成'))
  )
  app.get('/core/system/getResourceCategory', (req, res) =>
    res.json(
      success(toTree(state.categories, 0, (row) => ({ ...row, label: row.name, value: row.id })))
    )
  )
  app.get('/core/system/getResourceList', (req, res) => {
    const rows = filterRows(state.attachments, req.query, ['origin_name', 'object_name'])
    res.json(success(paginate(rows, req.query)))
  })
  app.get('/core/system/getUserList', (req, res) => {
    const rows = filterRows(
      state.users.map((user) => enrichUser(state, user)),
      req.query,
      ['username', 'realname', 'phone']
    )
    res.json(success(paginate(rows, req.query)))
  })

  const visibleUser = (req, u) =>
    (req.platform || req.hospitalId === u.dept_id) &&
    (!req.query.dept_id || Number(req.query.dept_id) === u.dept_id)
  const accountRoles = () => state.roles.filter((r) => r.id >= 801 && r.status === 1)
  app.use('/core/user', (req, res, next) => {
    const b = requestData(req)
    const reject = (message) => res.json(failure(422, message))
    const add = req.path === '/save'
    const remove = req.path === '/destroy'
    const ids = normalizeIds((remove ? (b.ids ?? b.id) : b.id) ?? [])
    const targets = state.users.filter((u) => ids.includes(u.id))
    if (!add && !remove && req.path !== '/index' && ids.length !== 1) return reject('请选择账号')
    if (
      !add &&
      (targets.some((u) => u.id === 1 || !visibleUser(req, u)) || ids.length !== targets.length)
    )
      return res.json(failure(403, '无权管理该账号'))
    if (!['/save', '/update', '/destroy'].includes(req.path)) return next()
    if (!add && (!ids.length || ids.includes(req.accountId)))
      return reject('不能在此修改自己的账号')
    if (!remove) {
      const data = { ...(!add && targets[0]), ...b }
      const hospital = state.depts.find((h) => h.id === Number(data.dept_id))
      if (
        !hospital ||
        (!req.platform && hospital.id !== req.hospitalId) ||
        (add && hospital.status !== 1)
      )
        return reject('请选择有效的所属医院')
      const roles = normalizeIds(data.role_ids)
      if (!roles.length || roles.some((id) => !accountRoles().some((r) => r.id === id)))
        return reject('请选择有效的医院角色')
      const username = String(data.username || '').trim()
      const realname = String(data.realname || '').trim()
      if (
        !realname ||
        username.length < 2 ||
        state.users.some((u) => (add || u !== targets[0]) && u.username === username)
      )
        return reject('请填写姓名和不重复的账号')
      if (
        state.users.some(
          (u) => (add || u !== targets[0]) && u.dept_id === hospital.id && u.realname === realname
        )
      )
        return reject('本院已有同名账号，请补充姓名标识')
      if (add && (typeof b.password !== 'string' || b.password.length < 6))
        return reject('请填写至少 6 位密码')
      Object.assign(req.body, {
        username,
        realname,
        dept_id: hospital.id,
        role_ids: roles,
        status: Number(data.status ?? 1)
      })
    }
    for (const u of add ? [] : targets) {
      if (
        (remove ||
          req.body.dept_id !== u.dept_id ||
          req.body.status !== 1 ||
          req.body.realname !== u.realname ||
          !req.body.role_ids.some((id) => [801, 802].includes(id))) &&
        state.care.patients.some(
          (p) => !p.deleted && p.hospitalId === u.dept_id && p.pharmacist === u.realname
        )
      )
        return reject('请先在患者档案中变更管理药师')
    }
    for (const u of add ? [] : targets) {
      state.revokeAccount(u.id)
      if (remove) state.passwords.delete(u.id)
    }
    advanceRevision(state.care, req.hospitalId)
    next()
  })
  app.post('/core/user/transfer', (req, res) => changeStaff(state, req, res))
  let nextAccountId = nextId(state.users)
  registerCrud(app, '/core/user', state.users, {
    allocateId: () => nextAccountId++,
    visible: visibleUser,
    fields: ['username', 'realname', 'phone', 'email'],
    decorate: (row) => enrichUser(state, row),
    beforeSave: (row) => {
      if (row.password) state.passwords.set(Number(row.id), row.password)
      const data = Object.fromEntries(
        [
          'avatar',
          'username',
          'realname',
          'phone',
          'email',
          'gender',
          'dashboard',
          'status',
          'remark',
          'login_time',
          'create_time',
          'update_time'
        ].map((k) => [k, row[k] ?? ''])
      )
      return {
        ...data,
        id: Number(row.id),
        dept_id: row.dept_id,
        role_ids: row.role_ids,
        post_ids: normalizeIds(row.post_ids ?? []),
        dashboard: row.dashboard || 'work'
      }
    }
  })

  app.post('/core/user/setHomePage', (req, res) => {
    const user = state.users.find((item) => Number(item.id) === Number(req.body?.id))
    if (user) user.dashboard = req.body?.dashboard || 'work'
    res.json(success({}, '工作台已更新'))
  })
  app.post('/core/user/initUserPassword', (req, res) => {
    const { id, password } = requestData(req)
    if (!id || typeof password !== 'string' || password.length < 6)
      return res.json(failure(422, '请检查账号和密码'))
    state.passwords.set(Number(id), password)
    state.revokeAccount(Number(id))
    res.json(success({}, '密码已修改'))
  })
  app.post('/core/user/clearCache', (req, res) => res.json(success({}, '用户缓存已清理')))

  registerCrud(app, '/core/role', state.roles, {
    fields: ['name', 'code'],
    defaults: { level: 10, remark: '', sort: 100, status: 1 }
  })
  app.get('/core/role/accessRole', (req, res) =>
    res.json(success(accountRoles().map((row) => ({ ...row, label: row.name, value: row.id }))))
  )
  app.get('/core/role/getMenuByRole', (req, res) => {
    const ids = state.roleMenuIds.get(Number(req.query.id)) ?? []
    res.json(
      success({
        menus: (req.carePreview ? carePermissions(state) : state.menus).filter((menu) =>
          ids.includes(menu.id)
        )
      })
    )
  })
  app.post('/core/role/menuPermission', (req, res) => {
    const id = Number(req.body?.id)
    const scope = carePermissions(state).map((m) => m.id)
    const ids = normalizeIds(req.body?.menu_ids)
    const keep = (state.roleMenuIds.get(id) || []).filter((n) => !scope.includes(n))
    state.roleMenuIds.set(
      id,
      req.carePreview ? [...keep, ...ids.filter((n) => scope.includes(n))] : ids
    )
    res.json(success({}, '菜单权限已保存'))
  })
  app.get('/core/role/getDeptByRole', (req, res) => {
    const ids = state.roleDeptIds.get(Number(req.query.id)) ?? []
    res.json(success(state.depts.filter((dept) => ids.includes(dept.id))))
  })
  app.post('/core/role/dataPermission', (req, res) => {
    if (req.body.care_scope) {
      const row = state.roles.find((r) => r.id === Number(req.body.id))
      if (
        !row ||
        row.id === 1 ||
        !['本人管理', '所属机构', '全部患者'].includes(req.body.care_scope)
      )
        return res.json(failure(422, '请选择有效角色和数据范围'))
      row.care_scope = req.body.care_scope
      advanceRevision(state.care)
      return res.json(success({}, '数据范围已保存'))
    }
    state.roleDeptIds.set(Number(req.body?.id), normalizeIds(req.body?.dept_ids))
    res.json(success({}, '数据权限已保存'))
  })

  app.use('/core/dept', (req, res, next) => {
    const b = requestData(req)
    if (req.path === '/destroy') {
      const ids = normalizeIds(b.ids ?? b.id)
      if (
        state.users.some((u) => ids.includes(u.dept_id)) ||
        state.care.devices.some((d) => ids.includes(d.hospitalId)) ||
        state.care.patients.some((p) => ids.includes(p.hospitalId))
      )
        return res.json(failure(422, '医院已有关联数据，请改用停用'))
    }
    if (['/save', '/update'].includes(req.path)) {
      const add = req.path === '/save'
      const data = { ...(!add && state.depts.find((h) => h.id === Number(b.id))), ...b }
      const name = String(data.name || '').trim(),
        code = String(data.code || '')
          .trim()
          .toUpperCase()
      if (
        !name ||
        !code ||
        state.depts.some(
          (h) => (add || h.id !== Number(b.id)) && (h.code === code || h.name === name)
        )
      )
        return res.json(failure(422, '请填写不重复的医院名称和编码'))
      Object.assign(req.body, { name, code, status: Number(data.status ?? 1) })
      if (!add && req.body.status !== 1)
        for (const u of state.users.filter((u) => u.dept_id === Number(b.id)))
          state.revokeAccount(u.id)
      advanceRevision(state.care)
    }
    next()
  })
  registerCrud(app, '/core/dept', state.depts, {
    tree: true,
    beforeSave: (row) => ({ ...row, id: Number(row.id), parent_id: 0 }),
    decorate: (h) => ({
      ...h,
      accountCount: state.users.filter((u) => u.dept_id === h.id).length,
      patientCount: state.care.patients.filter((p) => !p.deleted && p.hospitalId === h.id).length,
      deviceCount: state.care.devices.filter((d) => d.hospitalId === h.id).length
    })
  })
  app.get('/core/dept/accessDept', (req, res) =>
    res.json(
      success(
        state.depts
          .filter((h) => req.platform || h.id === req.hospitalId)
          .map((h) => ({ id: h.id, label: h.name, value: h.id, status: h.status }))
      )
    )
  )

  registerCrud(app, '/core/post', state.posts, {
    fields: ['name', 'code'],
    defaults: { remark: '', sort: 100, status: 1 }
  })
  app.get('/core/post/accessPost', (req, res) =>
    res.json(success(state.posts.map((row) => ({ ...row, label: row.name, value: row.id }))))
  )

  registerCrud(app, '/core/menu', state.menus, {
    fields: ['name', 'path', 'slug'],
    tree: true,
    defaults: {
      parent_id: 0,
      type: 1,
      component: '',
      name: '',
      slug: '',
      path: '',
      icon: '',
      code: '',
      remark: '',
      link_url: '',
      is_iframe: 2,
      is_keep_alive: 2,
      is_hidden: 2,
      is_fixed_tab: 2,
      is_full_page: 2,
      sort: 100,
      status: 1
    },
    beforeSave: (row) => ({
      ...row,
      parent_id: Number(row.parent_id) || 0,
      type: Number(row.type),
      status: Number(row.status)
    })
  })
  app.get('/core/menu/accessMenu', (req, res) =>
    res.json(
      success(managementMenuTree(req.carePreview ? { menus: carePermissions(state) } : state))
    )
  )

  registerCrud(app, '/core/configGroup', state.configGroups, {
    fields: ['name', 'code'],
    defaults: { remark: '' },
    onDelete: (removed) => {
      const ids = removed.map((item) => item.id)
      removeRows(
        state.configs,
        state.configs.filter((item) => ids.includes(item.group_id)).map((item) => item.id)
      )
    }
  })
  app.post('/core/configGroup/email', (req, res) => {
    const email = String(req.body?.email ?? '')
    if (!email.includes('@')) {
      res.json(failure(422, '请输入正确的邮箱地址'))
      return
    }
    state.emailLogs.unshift({
      id: nextId(state.emailLogs),
      gateway: 'smtp',
      from: 'mock@example.com',
      email,
      code: '123456',
      content: 'SaiAdmin Mock 测试邮件',
      status: 'success',
      response: '250 Mock accepted',
      create_time: formatDateTime()
    })
    res.json(success({}, '测试邮件已模拟发送'))
  })

  registerCrud(app, '/core/config', state.configs, {
    fields: ['name', 'key'],
    defaults: {
      group_id: 1,
      key: '',
      value: '',
      name: '',
      input_type: 'input',
      config_select_data: null,
      sort: 100,
      remark: ''
    },
    beforeSave: (row) => ({ ...row, group_id: Number(row.group_id) || 1 })
  })
  app.post('/core/config/batchUpdate', (req, res) => {
    const rows = Array.isArray(req.body) ? req.body : (req.body?.data ?? req.body?.list ?? [])
    for (const payload of rows) {
      const item = state.configs.find((row) => Number(row.id) === Number(payload.id))
      if (item) Object.assign(item, payload, { update_time: formatDateTime() })
    }
    res.json(success({}, '配置已保存'))
  })

  registerCrud(app, '/core/dictType', state.dictTypes, {
    fields: ['name', 'code'],
    defaults: { status: 1, remark: '' },
    onDelete: (removed) => {
      const ids = removed.map((item) => item.id)
      removeRows(
        state.dictData,
        state.dictData.filter((item) => ids.includes(item.type_id)).map((item) => item.id)
      )
    }
  })
  registerCrud(app, '/core/dictData', state.dictData, {
    fields: ['label', 'value'],
    defaults: {
      type_id: 3,
      label: '',
      value: '',
      color: '#5d87ff',
      code: '',
      sort: 100,
      status: 1,
      remark: ''
    },
    beforeSave: (row) => {
      const type = state.dictTypes.find((item) => Number(item.id) === Number(row.type_id))
      return { ...row, type_id: Number(row.type_id), code: row.code || type?.code || '' }
    }
  })

  registerCrud(app, '/core/category', state.categories, {
    fields: ['name'],
    tree: true,
    defaults: { parent_id: 1, sort: 100, status: 1 },
    beforeSave: (row) => ({
      ...row,
      parent_id: Number(row.parent_id) || 1,
      label: row.name,
      value: row.id
    })
  })

  registerCrud(app, '/core/attachment', state.attachments, {
    fields: ['origin_name', 'object_name'],
    defaults: { category_id: 2, storage_mode: '1', mime_type: 'image/svg+xml', size_info: '8 KB' }
  })
  app.post('/core/attachment/move', (req, res) => {
    const ids = normalizeIds(req.body?.ids)
    const categoryId = Number(req.body?.category_id)
    state.attachments
      .filter((row) => ids.includes(row.id))
      .forEach((row) => {
        row.category_id = categoryId
      })
    res.json(success({}, '附件已移动'))
  })

  app.get('/core/logs/getLoginLogPageList', (req, res) =>
    res.json(
      success(
        paginate(
          sortRows(filterRows(state.loginLogs, req.query, ['username', 'ip']), req.query),
          req.query
        )
      )
    )
  )
  app.delete('/core/logs/deleteLoginLog', (req, res) =>
    res.json(
      success(
        { deleted: removeRows(state.loginLogs, normalizeIds(requestData(req).ids)).length },
        '删除成功'
      )
    )
  )
  app.get('/core/logs/getOperLogPageList', (req, res) =>
    res.json(
      success(
        paginate(
          sortRows(
            filterRows(state.operationLogs, req.query, ['username', 'router', 'service_name']),
            req.query
          ),
          req.query
        )
      )
    )
  )
  app.delete('/core/logs/deleteOperLog', (req, res) =>
    res.json(
      success(
        { deleted: removeRows(state.operationLogs, normalizeIds(requestData(req).ids)).length },
        '删除成功'
      )
    )
  )
  app.get('/core/email/index', (req, res) =>
    res.json(
      success(
        paginate(
          sortRows(filterRows(state.emailLogs, req.query, ['from', 'email']), req.query),
          req.query
        )
      )
    )
  )
  app.delete('/core/email/destroy', (req, res) =>
    res.json(
      success(
        { deleted: removeRows(state.emailLogs, normalizeIds(requestData(req).ids)).length },
        '删除成功'
      )
    )
  )

  app.get('/core/server/monitor', (req, res) => {
    res.json(
      success({
        memory: {
          total: '16.00 GB',
          used: '7.25 GB',
          php: '48.00 MB',
          free: '8.75 GB',
          rate: '45.31%'
        },
        phpEnv: {
          php_version: 'Mock 8.3',
          os: 'Mock Service on Node.js 22',
          project_path: '/mock/saiadmin',
          memory_limit: '256M',
          max_execution_time: '0',
          error_reporting: 'E_ALL',
          display_errors: 'Off',
          upload_max_filesize: '50M',
          post_max_size: '50M',
          extension_dir: '/mock/extensions',
          loaded_extensions: 'Mock data only'
        },
        disk: [
          {
            filesystem: '/dev/mock0',
            size: '256 GB',
            used: '96 GB',
            available: '160 GB',
            use_percentage: '38%',
            mounted_on: '/mock'
          }
        ]
      })
    )
  })
  app.get('/core/server/cache', (req, res) => {
    res.json(
      success({
        dict_cache: { tag: 'sai:dict', expire: '3600 秒' },
        config_cache: { tag: 'sai:config', expire: '3600 秒', prefix: 'config:' },
        menu_cache: { tag: 'sai:menu', expire: '3600 秒', prefix: 'menu:' },
        button_cache: { tag: 'sai:button', expire: '3600 秒', prefix: 'button:', role: 'role:' },
        reflection_cache: {
          tag: 'sai:reflection',
          expire: '永久',
          no_need: 'no_need:',
          attr: 'permission:'
        }
      })
    )
  })
  app.post('/core/server/clear', (req, res) =>
    res.json(success({}, `缓存 ${requestData(req).tag || ''} 已清理`))
  )

  app.get('/core/database/index', (req, res) => {
    const rows = state.databaseTables.map(withoutColumns)
    res.json(
      success(
        paginate(sortRows(filterRows(rows, req.query, ['name', 'comment']), req.query), req.query)
      )
    )
  })
  app.get('/core/database/dataSource', (req, res) => res.json(success(['default', 'analytics'])))
  app.get('/core/database/detailed', (req, res) => {
    const table = state.databaseTables.find((item) => item.name === req.query.table)
    res.json(success(table?.columns ?? []))
  })
  app.get('/core/database/recycle', (req, res) =>
    res.json(success(paginate(state.recycle[req.query.table] ?? [], req.query)))
  )
  app.delete('/core/database/delete', (req, res) => {
    const rows = state.recycle[req.body?.table] ?? []
    res.json(
      success({ deleted: removeRows(rows, normalizeIds(req.body?.ids)).length }, '数据已销毁')
    )
  })
  app.post('/core/database/recovery', (req, res) => {
    const rows = state.recycle[req.body?.table] ?? []
    res.json(
      success({ recovered: removeRows(rows, normalizeIds(req.body?.ids)).length }, '数据已恢复')
    )
  })
  app.post('/core/database/optimize', (req, res) => res.json(success({}, '数据表已模拟优化')))
  app.post('/core/database/fragment', (req, res) => {
    const tables = req.body?.tables ?? []
    state.databaseTables
      .filter((item) => tables.includes(item.name))
      .forEach((item) => {
        item.data_free = '0 B'
      })
    res.json(success({}, '表碎片已清理'))
  })

  registerCrud(app, '/tool/crontab', state.crontabs, {
    fields: ['name', 'target'],
    defaults: { type: '1', task_style: 1, target: '', parameter: '', status: 1, remark: '' },
    beforeSave: (row) => ({
      ...row,
      rule: crontabRule(row),
      type: String(row.type),
      status: Number(row.status)
    })
  })
  app.post('/tool/crontab/run', (req, res) => {
    const task = state.crontabs.find((row) => Number(row.id) === Number(req.body?.id))
    if (!task) {
      res.json(failure(404, '任务不存在'))
      return
    }
    state.crontabLogs.unshift({
      id: nextId(state.crontabLogs),
      crontab_id: task.id,
      target: task.target,
      parameter: task.parameter,
      status: 1,
      exception_info: '',
      create_time: formatDateTime()
    })
    res.json(success({}, '任务运行成功'))
  })
  app.get('/tool/crontab/logPageList', (req, res) => {
    const rows = req.query.crontab_id
      ? state.crontabLogs.filter((item) => Number(item.crontab_id) === Number(req.query.crontab_id))
      : state.crontabLogs
    res.json(success(paginate(sortRows(rows, req.query), req.query)))
  })
  app.delete('/tool/crontab/deleteCrontabLog', (req, res) =>
    res.json(
      success(
        { deleted: removeRows(state.crontabLogs, normalizeIds(requestData(req).ids)).length },
        '日志已删除'
      )
    )
  )

  app.get('/tool/code/index', (req, res) => {
    if (req.query.source) {
      const loadedNames = new Set(state.generatedTables.map((item) => item.table_name))
      const rows = state.databaseTables
        .filter((item) => !loadedNames.has(item.name))
        .map(withoutColumns)
      res.json(
        success(
          paginate(
            filterRows(rows, { ...req.query, source: undefined }, ['name', 'comment']),
            req.query
          )
        )
      )
      return
    }
    const rows = state.generatedTables.map(withoutColumns)
    res.json(
      success(
        paginate(
          sortRows(filterRows(rows, req.query, ['table_name', 'table_comment']), req.query),
          req.query
        )
      )
    )
  })
  app.get('/tool/code/read', (req, res) => {
    const table = state.generatedTables.find((item) => Number(item.id) === Number(req.query.id))
    if (!table) {
      res.json(failure(404, '生成配置不存在'))
      return
    }
    res.json(success(withoutColumns(table)))
  })
  app.put('/tool/code/update', (req, res) => {
    const index = state.generatedTables.findIndex(
      (item) => Number(item.id) === Number(req.body?.id)
    )
    if (index === -1) {
      res.json(failure(404, '生成配置不存在'))
      return
    }
    const previousColumns = state.generatedTables[index].columns
    state.generatedTables[index] = {
      ...state.generatedTables[index],
      ...req.body,
      columns: req.body?.columns ?? previousColumns,
      generate_menus: Array.isArray(req.body?.generate_menus)
        ? req.body.generate_menus.join(',')
        : req.body?.generate_menus,
      update_time: formatDateTime()
    }
    res.json(success({}, '生成配置已更新'))
  })
  app.delete('/tool/code/destroy', (req, res) =>
    res.json(
      success(
        { deleted: removeRows(state.generatedTables, normalizeIds(requestData(req).ids)).length },
        '生成配置已删除'
      )
    )
  )
  app.get('/tool/code/getTableColumns', (req, res) => {
    const table = state.generatedTables.find(
      (item) => Number(item.id) === Number(req.query.table_id)
    )
    res.json(success(table?.columns ?? []))
  })
  app.post('/tool/code/loadTable', (req, res) => {
    const names = req.body?.names ?? []
    for (const entry of names) {
      if (state.generatedTables.some((item) => item.table_name === entry.name)) continue
      const id = nextId(state.generatedTables)
      state.generatedTables.push({
        id,
        table_name: entry.name,
        table_comment: entry.comment || entry.name,
        class_name: entry.name
          .split('_')
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(''),
        business_name: entry.name.split('_').at(-1),
        source: req.body?.source || 'default',
        template: 'app',
        namespace: 'system',
        package_name: 'system',
        stub: 'saiadmin',
        tpl_category: 'crud',
        generate_path: 'app/system',
        generate_menus: 'index,save,update,read,destroy',
        belong_menu_id: 80,
        menu_name: entry.comment || entry.name,
        component_type: 'dialog',
        form_width: 800,
        is_full: 2,
        remark: 'Mock 装载',
        options: { relations: [] },
        update_time: formatDateTime(),
        columns: []
      })
    }
    res.json(success({}, '数据表已装载'))
  })
  app.post('/tool/code/sync', (req, res) => res.json(success({}, '表结构已同步')))
  app.get('/tool/code/preview', (req, res) => {
    const table = state.generatedTables.find((item) => Number(item.id) === Number(req.query.id))
    const name = table?.class_name || 'MockEntity'
    res.json(
      success([
        {
          name: 'controller',
          tab_name: 'Controller.php',
          lang: 'php',
          code: `<?php\nclass ${name}Controller\n{\n    // Mock preview only\n}`
        },
        {
          name: 'api',
          tab_name: 'api.ts',
          lang: 'typescript',
          code: `export const list = () => request.get('/app/mock/index')`
        },
        {
          name: 'view',
          tab_name: 'index.vue',
          lang: 'html',
          code: `<template>\n  <div>${name} Mock Page</div>\n</template>`
        }
      ])
    )
  })
  app.post('/tool/code/generate', (req, res) => {
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', 'attachment; filename="code.zip"')
    res.send(Buffer.from('SaiAdmin Mock generated archive'))
  })
  app.post('/tool/code/generateFile', (req, res) =>
    res.json(success({}, '已模拟生成到项目；未写入文件'))
  )

  app.get('/app/saipackage/install/index', (req, res) => {
    res.json(
      success({
        data: state.localPlugins,
        version: {
          saiadmin_version: { describe: '6.1.1', notes: '正常', state: 'success' },
          saipackage_version: { describe: '6.0 Mock', notes: 'Mock 模式', state: 'success' }
        }
      })
    )
  })
  app.post('/app/saipackage/install/upload', (req, res) => {
    const appInfo = {
      app: `uploaded-${state.localPlugins.length + 1}`,
      title: '上传的 Mock 插件',
      about: '未解析真实安装包',
      author: 'Mock User',
      version: '1.0.0',
      support: '6.x',
      state: 0,
      npm_dependent_wait_install: 1,
      composer_dependent_wait_install: 1
    }
    state.localPlugins.push(appInfo)
    res.json(success(appInfo, '插件包上传成功'))
  })
  app.post('/app/saipackage/install/install', (req, res) => {
    const plugin = state.localPlugins.find((item) => item.app === req.body?.appName)
    if (plugin) {
      plugin.state = 1
      plugin.npm_dependent_wait_install = 0
      plugin.composer_dependent_wait_install = 0
    }
    res.json(success({}, '插件安装成功'))
  })
  app.post('/app/saipackage/install/uninstall', (req, res) => {
    const plugin = state.localPlugins.find((item) => item.app === req.body?.appName)
    if (plugin && plugin.app !== 'saiadmin') plugin.state = 0
    res.json(success({}, '插件卸载成功'))
  })
  app.post('/app/saipackage/install/reload', (req, res) =>
    res.json(success({}, 'Mock 服务无需重载'))
  )

  app.get('/tool/install/online/appList', (req, res) => {
    let rows = filterRows(state.onlineApps, { keywords: req.query.keywords }, [
      'title',
      'about',
      'username'
    ])
    if (req.query.type) {
      rows = rows.filter((item) => Number(item.type) === Number(req.query.type))
    }
    if (req.query.price && req.query.price !== 'all') {
      rows = rows.filter((item) =>
        req.query.price === 'free' ? Number(item.price) === 0 : Number(item.price) > 0
      )
    }
    const page = paginate(rows, req.query)
    res.json(success({ data: page.data, total: page.total }))
  })
  app.get('/tool/install/online/storeCaptcha', (req, res) =>
    res.json(success({ image: captchaImage(), uuid: 'mock-store-captcha' }))
  )
  app.post('/tool/install/online/storeLogin', (req, res) => {
    if (req.body?.uuid !== 'mock-store-captcha' || req.body?.code !== '1234') {
      res.json(failure(422, '验证码错误，请输入 1234'))
      return
    }
    res.json(success({ access_token: 'mock-store-token' }))
  })
  app.get('/tool/install/online/storeUserInfo', (req, res) =>
    res.json(success({ username: 'mock-product-manager', nickname: '产品经理', avatar: '' }))
  )
  app.get('/tool/install/online/storePurchasedApps', (req, res) =>
    res.json(
      success(
        state.onlineApps.slice(0, 2).map((item) => ({
          id: item.id,
          app_id: item.id,
          appname: `mock-app-${item.id}`,
          title: item.title,
          logo: item.logo,
          version: item.version,
          developer: item.username,
          about: item.about
        }))
      )
    )
  )
  app.get('/tool/install/online/storeAppVersions', (req, res) =>
    res.json(
      success([
        { id: 101, version: '1.2.0', create_time: '2026-08-10 10:00:00', remark: '优化兼容性' },
        { id: 100, version: '1.1.0', create_time: '2026-07-20 10:00:00', remark: '新增演示数据' }
      ])
    )
  )
  app.post('/tool/install/online/storeDownloadApp', (req, res) => {
    if (!state.localPlugins.some((item) => item.app === 'store-download')) {
      state.localPlugins.push({
        app: 'store-download',
        title: '商店下载插件',
        about: '从 Mock 商店下载',
        author: 'Mock Store',
        version: '1.2.0',
        support: '6.x',
        state: 0,
        npm_dependent_wait_install: 1,
        composer_dependent_wait_install: 1
      })
    }
    res.json(success({}, '应用已下载到本地插件列表'))
  })

  app.get('/app/saipackage/index/terminal', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.flushHeaders()
    const uuid = String(req.query.uuid || '')
    const messages = [
      'connection-success',
      `[Mock] 执行 ${req.query.command || 'task'}\n`,
      '[Mock] 依赖检查完成\n',
      'exec-success',
      'exec-completed'
    ]
    let index = 0
    const timer = setInterval(() => {
      res.write(`data: ${JSON.stringify({ uuid, data: messages[index] })}\n\n`)
      index++
      if (index >= messages.length) {
        clearInterval(timer)
        res.end()
      }
    }, 40)
    req.on('close', () => clearInterval(timer))
  })

  app.use((req, res) => {
    res.status(404).json(failure(404, `Mock route not found: ${req.method} ${req.path}`))
  })

  app.use((error, req, res, next) => {
    void req
    void next
    console.error(error)
    res.status(500).json(failure(500, 'Mock API internal error'))
  })

  return app
}
