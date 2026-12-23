import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { createApp } from '../src/app.js'

process.env.NODE_ENV = 'test'

let server
let baseUrl
let token

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers
    }
  })
  const contentType = response.headers.get('content-type') || ''
  const body = contentType.includes('application/json')
    ? await response.json()
    : await response.arrayBuffer()
  return { status: response.status, contentType, body }
}

function authenticated(options = {}) {
  return {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...options.headers
    }
  }
}

describe('SaiAdmin 6.x Mock API', () => {
  before(async () => {
    server = createApp().listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    const address = server.address()
    baseUrl = `http://127.0.0.1:${address.port}`

    const login = await request('/core/login', {
      method: 'POST',
      body: JSON.stringify({
        username: 'admin',
        password: '123456',
        code: '1234',
        uuid: 'mock-captcha'
      })
    })
    token = login.body.data.access_token
  })

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  })

  test('exposes health, captcha and login with the official response envelope', async () => {
    const health = await request('/health')
    const captcha = await request('/core/captcha')

    assert.equal(health.status, 200)
    assert.equal(health.body.code, 200)
    assert.equal(health.body.data.mode, 'memory')
    assert.equal(captcha.body.data.uuid, 'mock-captcha')
    assert.match(captcha.body.data.image, /^data:image\/svg\+xml;base64,/)
    assert.equal(typeof token, 'string')
  })

  test('rejects invalid credentials and protects every application namespace', async () => {
    const login = await request('/core/login', {
      method: 'POST',
      body: JSON.stringify({
        username: 'admin',
        password: 'wrong',
        code: '1234',
        uuid: 'mock-captcha'
      })
    })
    const core = await request('/core/system/menu')
    const tool = await request('/tool/crontab/index')
    const plugin = await request('/app/saipackage/install/index')

    assert.equal(login.body.code, 422)
    assert.equal(core.body.code, 401)
    assert.equal(tool.body.code, 401)
    assert.equal(plugin.body.code, 401)
  })

  test('returns the configured dynamic menu and startup data without the store or docs', async () => {
    const menu = await request('/core/system/menu', authenticated())
    const user = await request('/core/system/user', authenticated())
    const dictionaries = await request('/core/system/dictAll', authenticated())

    const serialized = JSON.stringify(menu.body.data)
    for (const component of [
      '/system/user',
      '/system/dept',
      '/system/role',
      '/system/post',
      '/system/menu',
      '/system/config',
      '/safeguard/attachment',
      '/safeguard/dict',
      '/safeguard/database',
      '/safeguard/login-log',
      '/safeguard/oper-log',
      '/safeguard/email-log',
      '/safeguard/server',
      '/safeguard/cache',
      '/tool/code',
      '/tool/crontab'
    ]) {
      assert.match(serialized, new RegExp(component.replaceAll('/', '\\/')))
    }
    assert.doesNotMatch(
      serialized,
      /插件市场|官方文档|\/plugin\/saipackage|https:\/\/saithink\.top/
    )
    assert.equal(user.body.data.username, 'admin')
    assert.deepEqual(user.body.data.buttons, ['*'])
    assert.equal(dictionaries.body.data.menu_type.length, 4)
    assert.equal(dictionaries.body.data.crontab_task_type.length, 3)
  })

  test('serves every page bootstrap endpoint without missing routes', async () => {
    const paths = [
      '/core/system/statistics',
      '/core/system/loginChart',
      '/core/system/loginBarChart',
      '/core/user/index?page=1&limit=10',
      '/core/role/index?page=1&limit=10',
      '/core/dept/index',
      '/core/post/index?page=1&limit=10',
      '/core/menu/index?tree=true',
      '/core/configGroup/index?page=1&limit=10',
      '/core/config/index?group_id=1&saiType=all',
      '/core/dictType/index?page=1&limit=10',
      '/core/dictData/index?type_id=3',
      '/core/category/index?tree=true',
      '/core/attachment/index?page=1&limit=10',
      '/core/logs/getLoginLogPageList?page=1&limit=10',
      '/core/logs/getOperLogPageList?page=1&limit=10',
      '/core/email/index?page=1&limit=10',
      '/core/server/monitor',
      '/core/server/cache',
      '/core/database/index?page=1&limit=10',
      '/tool/crontab/index?page=1&limit=10',
      '/tool/code/index?page=1&limit=10',
      '/app/saipackage/install/index',
      '/tool/install/online/appList?page=1&limit=12'
    ]

    for (const path of paths) {
      const response = await request(path, authenticated())
      assert.equal(response.status, 200, path)
      assert.equal(response.body.code, 200, path)
    }
  })

  test('supports system CRUD and dependent selectors', async () => {
    const created = await request(
      '/core/role/save',
      authenticated({
        method: 'POST',
        body: JSON.stringify({
          name: 'Mock 评审角色',
          code: 'mockReviewer',
          level: 20,
          sort: 70,
          status: 1
        })
      })
    )
    assert.equal(created.body.code, 200)

    const updated = await request(
      '/core/role/update',
      authenticated({
        method: 'PUT',
        body: JSON.stringify({ ...created.body.data, name: 'Mock 评审负责人' })
      })
    )
    assert.equal(updated.body.data.name, 'Mock 评审负责人')

    const selectors = await Promise.all([
      request('/core/dept/accessDept', authenticated()),
      request('/core/role/accessRole', authenticated()),
      request('/core/post/accessPost', authenticated()),
      request('/core/menu/accessMenu?tree=true', authenticated())
    ])
    assert.ok(selectors.every((response) => response.body.code === 200))

    const removed = await request(
      '/core/role/destroy',
      authenticated({
        method: 'DELETE',
        body: JSON.stringify({ ids: [created.body.data.id] })
      })
    )
    assert.equal(removed.body.data.deleted, 1)
  })

  test('supports uploads, attachment moves and profile updates', async () => {
    const formData = new FormData()
    formData.append('file', new Blob(['mock-image'], { type: 'image/png' }), 'mock.png')
    const uploaded = await request(
      '/core/system/uploadImage',
      authenticated({
        method: 'POST',
        body: formData
      })
    )
    assert.match(uploaded.body.data.url, /^data:image\/svg\+xml;base64,/)

    const attachments = await request('/core/attachment/index?page=1&limit=20', authenticated())
    const uploadedRow = attachments.body.data.data[0]
    const moved = await request(
      '/core/attachment/move',
      authenticated({
        method: 'POST',
        body: JSON.stringify({ ids: [uploadedRow.id], category_id: 4 })
      })
    )
    assert.equal(moved.body.code, 200)

    const profile = await request(
      '/core/user/updateInfo',
      authenticated({
        method: 'POST',
        body: JSON.stringify({ realname: 'Mock 产品经理' })
      })
    )
    assert.equal(profile.body.data.realname, 'Mock 产品经理')
  })

  test('supports operations for database, crontab and code-generator pages', async () => {
    const detail = await request('/core/database/detailed?table=sa_system_user', authenticated())
    assert.equal(detail.body.data[0].column_name, 'id')

    const run = await request(
      '/tool/crontab/run',
      authenticated({
        method: 'POST',
        body: JSON.stringify({ id: 1 })
      })
    )
    const logs = await request(
      '/tool/crontab/logPageList?crontab_id=1&page=1&limit=10',
      authenticated()
    )
    assert.equal(run.body.code, 200)
    assert.ok(logs.body.data.total >= 2)

    const preview = await request('/tool/code/preview?id=1', authenticated())
    const generated = await request(
      '/tool/code/generate',
      authenticated({
        method: 'POST',
        body: JSON.stringify({ ids: [1] })
      })
    )
    assert.equal(preview.body.data.length, 3)
    assert.match(generated.contentType, /application\/zip/)
    assert.ok(generated.body.byteLength > 0)
  })

  test('supports plugin store actions and the terminal event stream', async () => {
    const install = await request(
      '/app/saipackage/install/install',
      authenticated({
        method: 'POST',
        body: JSON.stringify({ appName: 'demo-plugin' })
      })
    )
    const plugins = await request('/app/saipackage/install/index', authenticated())
    const captcha = await request('/tool/install/online/storeCaptcha', authenticated())
    const login = await request(
      '/tool/install/online/storeLogin',
      authenticated({
        method: 'POST',
        body: JSON.stringify({
          username: 'demo',
          password: 'demo',
          code: '1234',
          uuid: captcha.body.data.uuid
        })
      })
    )
    const terminal = await fetch(
      `${baseUrl}/app/saipackage/index/terminal?command=mock&uuid=test-uuid&token=${token}`
    )
    const events = await terminal.text()

    assert.equal(install.body.code, 200)
    assert.equal(plugins.body.data.data.find((item) => item.app === 'demo-plugin').state, 1)
    assert.equal(login.body.data.access_token, 'mock-store-token')
    assert.match(events, /connection-success/)
    assert.match(events, /exec-completed/)
  })

  test('removes the consent menu and management route for the full administrator', async () => {
    const menu = await request('/core/system/menu', authenticated())
    assert.doesNotMatch(JSON.stringify(menu.body.data), /CareConsent|\/consent|知情同意/)
    const response = await request('/app/care/consent/manage', authenticated({ method: 'PUT' }))
    assert.equal(response.status, 404)
    assert.equal(response.body.code, 404)
  })

  test('reports unmapped API contracts explicitly', async () => {
    const response = await request('/core/not-real', authenticated())
    assert.equal(response.status, 404)
    assert.equal(response.body.code, 404)
    assert.match(response.body.message, /Mock route not found/)
  })
})
