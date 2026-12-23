import { formatDateTime, placeholderImage } from './helpers.js'

import { careMenus, createCareState } from './care-data.js'

const createdAt = '2026-01-01 00:00:00'

const baseMenus = [
  [1, 0, '仪表盘', 'Dashboard', 1, '/dashboard', '', 'ri:pie-chart-line', { sort: 320 }],
  [2, 1, '工作台', 'Console', 2, 'console', '/dashboard/console', 'ri:home-smile-2-line'],
  [
    21,
    1,
    '个人中心',
    'UserCenter',
    2,
    'user-center',
    '/dashboard/user-center/index',
    'ri:user-2-line',
    { is_hidden: 1 }
  ],
  ...careMenus,
  [3, 0, '系统管理', 'System', 1, '/system', '', 'ri:user-3-line'],
  [4, 3, '用户管理', 'User', 2, 'user', '/system/user', 'ri:user-line'],
  [5, 3, '部门管理', 'Dept', 2, 'dept', '/system/dept', 'ri:node-tree'],
  [6, 3, '角色管理', 'Role', 2, 'role', '/system/role', 'ri:admin-line'],
  [7, 3, '岗位管理', 'Post', 2, 'post', '/system/post', 'ri:signpost-line'],
  [8, 3, '菜单管理', 'Menu', 2, 'menu', '/system/menu', 'ri:menu-line'],
  [18, 3, '系统设置', 'Config', 2, 'config', '/system/config', 'ri:settings-4-line'],
  [10, 0, '运维管理', 'Safeguard', 1, '/safeguard', '', 'ri:shield-check-line'],
  [11, 10, '缓存管理', 'Cache', 2, 'cache', '/safeguard/cache', 'ri:keyboard-box-line'],
  [12, 10, '数据字典', 'Dict', 2, 'dict', '/safeguard/dict', 'ri:database-2-line'],
  [
    13,
    10,
    '附件管理',
    'Attachment',
    2,
    'attachment',
    '/safeguard/attachment',
    'ri:file-cloud-line'
  ],
  [14, 10, '数据表维护', 'Database', 2, 'database', '/safeguard/database', 'ri:database-line'],
  [15, 10, '登录日志', 'LoginLog', 2, 'login-log', '/safeguard/login-log', 'ri:login-circle-line'],
  [16, 10, '操作日志', 'OperLog', 2, 'oper-log', '/safeguard/oper-log', 'ri:shield-keyhole-line'],
  [17, 10, '邮件日志', 'EmailLog', 2, 'email-log', '/safeguard/email-log', 'ri:mail-line'],
  [70, 10, '服务监控', 'Server', 2, 'server', '/safeguard/server', 'ri:server-line'],
  [80, 0, '工具', 'Tool', 1, '/tool', '', 'ri:tools-line'],
  [81, 80, '代码生成', 'Code', 2, 'code', '/tool/code', 'ri:code-s-slash-line'],
  [82, 80, '定时任务', 'Crontab', 2, 'crontab', '/tool/crontab', 'ri:time-line'],
  [
    88,
    0,
    '插件市场',
    'Plugin',
    2,
    '/plugin',
    '/plugin/saipackage/install/index',
    'ri:apps-2-ai-line'
  ],
  [
    19,
    0,
    '官方文档',
    'Document',
    4,
    '',
    '',
    'ri:file-copy-2-fill',
    { link_url: 'https://saithink.top' }
  ],
  [75, 0, '附加权限', 'Permission', 1, 'permission', '', 'ri:apps-2-ai-line', { is_hidden: 1 }]
]

const permissionDefinitions = [
  [2, ['登录数据统计', 'core:console:list']],
  [
    4,
    ['数据列表', 'core:user:index'],
    ['添加', 'core:user:save'],
    ['修改', 'core:user:update'],
    ['读取', 'core:user:read'],
    ['删除', 'core:user:destroy'],
    ['重置密码', 'core:user:password'],
    ['清理缓存', 'core:user:cache'],
    ['设置工作台', 'core:user:home']
  ],
  [
    5,
    ['数据列表', 'core:dept:index'],
    ['添加', 'core:dept:save'],
    ['修改', 'core:dept:update'],
    ['读取', 'core:dept:read'],
    ['删除', 'core:dept:destroy']
  ],
  [
    6,
    ['数据列表', 'core:role:index'],
    ['添加', 'core:role:save'],
    ['修改', 'core:role:update'],
    ['读取', 'core:role:read'],
    ['删除', 'core:role:destroy'],
    ['菜单权限', 'core:role:menu']
  ],
  [
    7,
    ['数据列表', 'core:post:index'],
    ['添加', 'core:post:save'],
    ['修改', 'core:post:update'],
    ['删除', 'core:post:destroy'],
    ['导入', 'core:post:import'],
    ['导出', 'core:post:export']
  ],
  [
    8,
    ['数据列表', 'core:menu:index'],
    ['添加', 'core:menu:save'],
    ['修改', 'core:menu:update'],
    ['删除', 'core:menu:destroy']
  ],
  [
    18,
    ['数据列表', 'core:config:index'],
    ['管理', 'core:config:edit'],
    ['修改', 'core:config:update']
  ],
  [11, ['数据列表', 'core:server:cache'], ['缓存清理', 'core:server:clear']],
  [12, ['数据列表', 'core:dict:index'], ['管理', 'core:dict:edit']],
  [13, ['数据列表', 'core:attachment:index'], ['管理', 'core:attachment:edit']],
  [
    14,
    ['数据表列表', 'core:database:index'],
    ['数据表维护', 'core:database:edit'],
    ['回收站数据', 'core:recycle:index'],
    ['回收站管理', 'core:recycle:edit']
  ],
  [15, ['数据列表', 'core:logs:login'], ['删除', 'core:logs:deleteLogin']],
  [16, ['数据列表', 'core:logs:oper'], ['删除', 'core:logs:deleteOper']],
  [17, ['数据列表', 'core:email:index'], ['删除', 'core:email:destroy']],
  [70, ['数据列表', 'core:server:monitor']],
  [
    75,
    ['上传图片', 'core:system:uploadImage'],
    ['上传文件', 'core:system:uploadFile'],
    ['附件列表', 'core:system:resource'],
    ['用户列表', 'core:system:user']
  ],
  [81, ['数据列表', 'tool:code:index'], ['管理', 'tool:code:edit']],
  [
    82,
    ['数据列表', 'tool:crontab:index'],
    ['管理', 'tool:crontab:edit'],
    ['运行任务', 'tool:crontab:run']
  ]
]

function createMenuRecords() {
  const menus = baseMenus.map((definition) => {
    const [id, parent_id, name, code, type, path, component, icon, extra = {}] = definition
    return {
      id,
      parent_id,
      name,
      code,
      slug: '',
      type,
      path,
      component,
      method: '',
      icon,
      sort: type === 4 ? 90 : 100,
      link_url: '',
      is_iframe: 2,
      is_keep_alive: 2,
      is_hidden: 2,
      is_fixed_tab: 2,
      is_full_page: 2,
      status: 1,
      remark: '',
      create_time: createdAt,
      update_time: createdAt,
      ...extra
    }
  })

  let id = 100
  for (const [parent_id, ...permissions] of permissionDefinitions) {
    for (const [name, slug] of permissions) {
      menus.push({
        id: id++,
        parent_id,
        name,
        code: '',
        slug,
        type: 3,
        path: '',
        component: '',
        method: '',
        icon: '',
        sort: 100,
        link_url: '',
        is_iframe: 2,
        is_keep_alive: 2,
        is_hidden: 2,
        is_fixed_tab: 2,
        is_full_page: 2,
        status: 1,
        remark: '',
        create_time: createdAt,
        update_time: createdAt
      })
    }
  }
  return menus
}

const dictTypes = [
  [2, '存储模式', 'upload_mode', '上传文件存储模式'],
  [3, '数据状态', 'data_status', '通用数据状态'],
  [4, '后台首页', 'dashboard', '用户默认工作台'],
  [5, '性别', 'gender', '用户性别'],
  [12, '附件类型', 'attachment_type', '附件 MIME 分类'],
  [13, '菜单类型', 'menu_type', '菜单、按钮和外链'],
  [14, '是否', 'yes_or_no', '通用是否选项'],
  [20, '定时任务类型', 'crontab_task_type', '定时任务执行方式']
].map(([id, name, code, remark]) => ({
  id,
  name,
  code,
  status: 1,
  remark,
  create_time: createdAt,
  update_time: createdAt
}))

const dictDefinitions = [
  [2, 2, '本地存储', '1', '#5d87ff', 'upload_mode'],
  [3, 2, '阿里云OSS', '2', '#f9901f', 'upload_mode'],
  [4, 2, '七牛云', '3', '#00ced1', 'upload_mode'],
  [5, 2, '腾讯云COS', '4', '#1d84ff', 'upload_mode'],
  [6, 2, '亚马逊S3', '5', '#ff80c8', 'upload_mode'],
  [7, 3, '正常', '1', '#13deb9', 'data_status'],
  [8, 3, '停用', '2', '#ff4d4f', 'data_status'],
  [9, 4, '统计页面', 'statistics', '#00ced1', 'dashboard'],
  [10, 4, '工作台', 'work', '#ff8c00', 'dashboard'],
  [11, 5, '男', '1', '#5d87ff', 'gender'],
  [12, 5, '女', '2', '#ff4500', 'gender'],
  [13, 5, '未知', '3', '#b48df3', 'gender'],
  [16, 12, '图片', 'image', '#60c041', 'attachment_type'],
  [17, 12, '文档', 'text', '#1d84ff', 'attachment_type'],
  [18, 12, '音频', 'audio', '#00ced1', 'attachment_type'],
  [19, 12, '视频', 'video', '#ff4500', 'attachment_type'],
  [20, 12, '应用程序', 'application', '#ff8c00', 'attachment_type'],
  [21, 13, '目录', '1', '#909399', 'menu_type'],
  [22, 13, '菜单', '2', '#1e90ff', 'menu_type'],
  [23, 13, '按钮', '3', '#ff4500', 'menu_type'],
  [24, 13, '外链', '4', '#00ced1', 'menu_type'],
  [25, 14, '是', '1', '#60c041', 'yes_or_no'],
  [26, 14, '否', '2', '#ff4500', 'yes_or_no'],
  [47, 20, 'URL任务GET', '1', '#5d87ff', 'crontab_task_type'],
  [48, 20, 'URL任务POST', '2', '#00ced1', 'crontab_task_type'],
  [49, 20, '类任务', '3', '#ff8c00', 'crontab_task_type']
]

const dictData = dictDefinitions.map(([id, type_id, label, value, color, code], index) => ({
  id,
  type_id,
  label,
  value,
  color,
  code,
  sort: 100 - index,
  status: 1,
  remark: '',
  create_time: createdAt,
  update_time: createdAt
}))

function tableColumns(table) {
  return [
    {
      column_name: 'id',
      column_type: 'bigint',
      column_key: 'PRI',
      column_default: null,
      column_comment: '主键'
    },
    {
      column_name: 'name',
      column_type: 'varchar(100)',
      column_key: '',
      column_default: '',
      column_comment: `${table}名称`
    },
    {
      column_name: 'status',
      column_type: 'tinyint',
      column_key: '',
      column_default: '1',
      column_comment: '状态'
    },
    {
      column_name: 'create_time',
      column_type: 'datetime',
      column_key: '',
      column_default: null,
      column_comment: '创建时间'
    },
    {
      column_name: 'update_time',
      column_type: 'datetime',
      column_key: '',
      column_default: null,
      column_comment: '更新时间'
    }
  ]
}

function generatorColumns(tableId) {
  return tableColumns('业务').map((column, index) => ({
    id: tableId * 100 + index + 1,
    table_id: tableId,
    column_name: column.column_name,
    column_comment: column.column_comment,
    column_type: column.column_type,
    is_required: column.column_name === 'name' ? 2 : 1,
    is_insert: column.column_name === 'id' ? 1 : 2,
    is_edit: column.column_name === 'id' ? 1 : 2,
    is_list: 2,
    is_query: column.column_name === 'name' ? 2 : 1,
    is_sort: ['id', 'create_time'].includes(column.column_name) ? 2 : 1,
    query_type: 'like',
    view_type: column.column_name === 'status' ? 'radio' : 'input',
    dict_type: column.column_name === 'status' ? 'data_status' : '',
    options: {},
    sort: index + 1
  }))
}

export function createInitialState() {
  const menus = createMenuRecords()
  const depts = [
    [1, 0, '产品中心', 'PRODUCT', 1, 100],
    [2, 1, '产品设计部', 'DESIGN', 1, 90],
    [3, 1, '用户研究部', 'RESEARCH', 2, 80],
    [4, 0, '技术中心', 'TECH', 1, 70],
    [5, 4, '前端研发部', 'FRONTEND', 2, 60],
    [6, 4, '质量保障部', 'QA', 3, 50]
  ].map(([id, parent_id, name, code, leader_id, sort]) => ({
    id,
    parent_id,
    name,
    code,
    leader_id,
    leader: { id: leader_id, username: leader_id === 1 ? 'admin' : `user${leader_id}` },
    remark: `${name} Mock 数据`,
    sort,
    status: 1,
    create_time: createdAt,
    update_time: createdAt
  }))

  const roles = [
    {
      id: 1,
      name: '超级管理员',
      code: 'superAdmin',
      level: 1,
      remark: '拥有全部功能权限',
      sort: 100,
      status: 1
    },
    {
      id: 2,
      name: '产品经理',
      code: 'productManager',
      level: 10,
      remark: '产品原型与需求管理',
      sort: 90,
      status: 1
    },
    { id: 3, name: '访客', code: 'viewer', level: 50, remark: '只读演示角色', sort: 10, status: 1 }
  ].map((row) => ({ ...row, create_time: createdAt, update_time: createdAt }))

  const posts = [
    { id: 1, name: '产品经理', code: 'pm', remark: '负责产品方案', sort: 100, status: 1 },
    { id: 2, name: '交互设计师', code: 'ux', remark: '负责交互体验', sort: 90, status: 1 },
    { id: 3, name: '前端工程师', code: 'frontend', remark: '负责前端实现', sort: 80, status: 1 }
  ].map((row) => ({ ...row, create_time: createdAt, update_time: createdAt }))

  const users = [
    {
      id: 1,
      username: 'admin',
      realname: '产品管理员',
      phone: '13800000000',
      email: 'admin@example.com',
      dept_id: 1,
      role_ids: [1],
      post_ids: [1],
      gender: '1',
      dashboard: 'statistics',
      status: 1
    },
    {
      id: 2,
      username: 'lina',
      realname: '李娜',
      phone: '13800000001',
      email: 'lina@example.com',
      dept_id: 2,
      role_ids: [2],
      post_ids: [2],
      gender: '2',
      dashboard: 'work',
      status: 1
    },
    {
      id: 3,
      username: 'chenyu',
      realname: '陈宇',
      phone: '13800000002',
      email: 'chenyu@example.com',
      dept_id: 5,
      role_ids: [3],
      post_ids: [3],
      gender: '1',
      dashboard: 'work',
      status: 1
    }
  ].map((row) => ({
    ...row,
    avatar: placeholderImage(row.realname.slice(0, 2), row.id === 1 ? '#5d87ff' : '#64748b'),
    remark: 'Mock 用户',
    login_time: '2026-08-17 16:30:00',
    create_time: createdAt,
    update_time: createdAt
  }))

  const configGroups = [
    { id: 1, name: '站点配置', code: 'site_config', remark: '' },
    { id: 2, name: '上传配置', code: 'upload_config', remark: '' },
    { id: 3, name: '邮件服务', code: 'email_config', remark: '' }
  ].map((row) => ({ ...row, create_time: createdAt, update_time: createdAt }))

  const configs = [
    [1, 1, 'site_name', 'SaiAdmin', '网站名称', 'input', null, 100, ''],
    [2, 1, 'site_desc', '基于 Vue3 的后台管理系统', '网站描述', 'textarea', null, 90, ''],
    [3, 1, 'site_copyright', 'Copyright © 2026 SaiAdmin', '版权信息', 'textarea', null, 80, ''],
    [
      4,
      2,
      'upload_mode',
      '1',
      '上传模式',
      'select',
      [
        { label: '本地上传', value: '1' },
        { label: '阿里云OSS', value: '2' }
      ],
      100,
      'Mock 环境仅返回本地资源'
    ],
    [5, 2, 'upload_size', '52428800', '上传大小', 'input', null, 90, '单位 Byte'],
    [6, 2, 'local_domain', 'http://127.0.0.1:3010', '本地域名', 'input', null, 80, 'Mock API 地址'],
    [7, 3, 'Host', 'smtp.example.com', 'SMTP服务器', 'input', null, 100, '演示配置'],
    [8, 3, 'Port', '465', 'SMTP端口', 'input', null, 90, ''],
    [9, 3, 'From', 'mock@example.com', '默认发件人', 'input', null, 80, ''],
    [
      10,
      3,
      'SMTPSecure',
      'ssl',
      'SMTP验证方式',
      'radio',
      [
        { label: 'ssl', value: 'ssl' },
        { label: 'tls', value: 'tls' }
      ],
      70,
      ''
    ]
  ].map(([id, group_id, key, value, name, input_type, config_select_data, sort, remark]) => ({
    id,
    group_id,
    key,
    value,
    name,
    input_type,
    config_select_data,
    sort,
    remark,
    create_time: createdAt,
    update_time: createdAt
  }))

  const categories = [
    [1, 0, '全部分类'],
    [2, 1, '图片分类'],
    [3, 1, '文件分类'],
    [4, 1, '系统图片'],
    [5, 1, '其他分类']
  ].map(([id, parent_id, name]) => ({
    id,
    parent_id,
    name,
    label: name,
    value: id,
    sort: 100,
    status: 1,
    create_time: createdAt,
    update_time: createdAt
  }))

  const attachments = [
    {
      id: 1,
      category_id: 2,
      origin_name: '产品蓝图.svg',
      url: placeholderImage('产品蓝图'),
      storage_mode: '1',
      mime_type: 'image/svg+xml',
      size_info: '12 KB'
    },
    {
      id: 2,
      category_id: 4,
      origin_name: '登录插画.svg',
      url: placeholderImage('登录插画', '#8b5cf6'),
      storage_mode: '1',
      mime_type: 'image/svg+xml',
      size_info: '10 KB'
    },
    {
      id: 3,
      category_id: 2,
      origin_name: '数据看板.svg',
      url: placeholderImage('数据看板', '#0ea5e9'),
      storage_mode: '1',
      mime_type: 'image/svg+xml',
      size_info: '14 KB'
    }
  ].map((row) => ({
    ...row,
    object_name: row.origin_name,
    suffix: 'svg',
    create_time: '2026-08-17 10:00:00',
    update_time: '2026-08-17 10:00:00'
  }))

  const loginLogs = [
    {
      id: 3,
      username: 'admin',
      ip: '127.0.0.1',
      ip_location: '本机',
      os: 'macOS',
      browser: 'Chrome',
      status: 1,
      message: '登录成功',
      login_time: '2026-08-17 17:20:00',
      create_time: '2026-08-17 17:20:00'
    },
    {
      id: 2,
      username: 'admin',
      ip: '127.0.0.1',
      ip_location: '本机',
      os: 'macOS',
      browser: 'Chrome',
      status: 1,
      message: '登录成功',
      login_time: '2026-08-16 10:15:00',
      create_time: '2026-08-16 10:15:00'
    },
    {
      id: 1,
      username: 'lina',
      ip: '192.168.1.12',
      ip_location: '局域网',
      os: 'Windows',
      browser: 'Edge',
      status: 2,
      message: '验证码错误',
      login_time: '2026-08-15 09:30:00',
      create_time: '2026-08-15 09:30:00'
    }
  ]

  const operationLogs = [
    {
      id: 3,
      username: 'admin',
      app: 'saiadmin',
      method: 'GET',
      router: '/core/system/menu',
      service_name: '读取菜单',
      ip: '127.0.0.1',
      ip_location: '本机',
      request_data: '{}',
      remark: '',
      create_time: '2026-08-17 17:21:00'
    },
    {
      id: 2,
      username: 'admin',
      app: 'saiadmin',
      method: 'GET',
      router: '/core/user/index',
      service_name: '查看用户列表',
      ip: '127.0.0.1',
      ip_location: '本机',
      request_data: '{}',
      remark: '',
      create_time: '2026-08-17 17:18:00'
    },
    {
      id: 1,
      username: 'lina',
      app: 'saiadmin',
      method: 'PUT',
      router: '/core/config/update',
      service_name: '更新系统配置',
      ip: '192.168.1.12',
      ip_location: '局域网',
      request_data: '{}',
      remark: '',
      create_time: '2026-08-16 14:05:00'
    }
  ]

  const emailLogs = [
    {
      id: 2,
      gateway: 'smtp',
      from: 'mock@example.com',
      email: 'pm@example.com',
      code: '349821',
      content: '这是一封 Mock 测试邮件',
      status: 'success',
      response: '250 OK',
      create_time: '2026-08-17 15:40:00'
    },
    {
      id: 1,
      gateway: 'smtp',
      from: 'mock@example.com',
      email: 'ux@example.com',
      code: '721053',
      content: '产品评审通知',
      status: 'success',
      response: '250 OK',
      create_time: '2026-08-16 11:20:00'
    }
  ]

  const databaseTables = [
    ['sa_system_user', '系统用户表', 3, '96 KB'],
    ['sa_system_role', '系统角色表', 3, '64 KB'],
    ['sa_system_menu', '系统菜单表', 42, '128 KB']
  ].map(([name, comment, rows, data_length], index) => ({
    name,
    comment,
    engine: 'InnoDB',
    rows,
    data_free: index === 2 ? '16 KB' : '0 B',
    data_length,
    collation: 'utf8mb4_unicode_ci',
    create_time: createdAt,
    update_time: '2026-08-17 12:00:00',
    columns: tableColumns(name)
  }))

  const recycle = {
    sa_system_user: [
      {
        id: 1,
        delete_time: '2026-08-15 09:00:00',
        json_data: { id: 9, username: 'archived-user', status: 2 }
      }
    ],
    sa_system_role: [],
    sa_system_menu: [
      {
        id: 2,
        delete_time: '2026-08-14 16:30:00',
        json_data: { id: 99, name: '已停用菜单', status: 2 }
      }
    ]
  }

  const crontabs = [
    {
      id: 1,
      name: '每日数据汇总',
      type: '1',
      rule: '0 0 2 * * *',
      task_style: 1,
      target: 'https://example.com/mock/report',
      parameter: '{}',
      status: 1,
      remark: 'Mock 任务',
      create_time: createdAt,
      update_time: '2026-08-17 08:00:00'
    },
    {
      id: 2,
      name: '缓存健康检查',
      type: '3',
      rule: '0 */10 * * * *',
      task_style: 4,
      target: 'plugin\\saiadmin\\task\\MockTask@run',
      parameter: '',
      status: 1,
      remark: '仅模拟执行',
      create_time: createdAt,
      update_time: '2026-08-17 08:10:00'
    }
  ]

  const crontabLogs = [
    {
      id: 2,
      crontab_id: 1,
      target: 'https://example.com/mock/report',
      parameter: '{}',
      status: 1,
      exception_info: '',
      create_time: '2026-08-17 02:00:00'
    },
    {
      id: 1,
      crontab_id: 2,
      target: 'MockTask@run',
      parameter: '',
      status: 1,
      exception_info: '',
      create_time: '2026-08-17 01:50:00'
    }
  ]

  const generatedTables = [
    {
      id: 1,
      table_name: 'sa_system_user',
      table_comment: '系统用户表',
      class_name: 'SystemUser',
      business_name: 'user',
      source: 'default',
      template: 'app',
      namespace: 'system',
      package_name: 'system',
      stub: 'saiadmin',
      tpl_category: 'crud',
      generate_path: 'app/system',
      generate_menus: 'index,save,update,read,destroy',
      belong_menu_id: 80,
      menu_name: '用户管理',
      component_type: 'dialog',
      form_width: 800,
      is_full: 2,
      remark: 'Mock 代码生成配置',
      options: { relations: [] },
      update_time: '2026-08-17 12:00:00',
      columns: generatorColumns(1)
    }
  ]

  const localPlugins = [
    {
      app: 'saiadmin',
      title: 'SaiAdmin 核心',
      about: '后台管理核心功能',
      author: 'saithink',
      version: '6.1.1',
      support: '6.x',
      website: 'https://saithink.top',
      state: 1,
      npm_dependent_wait_install: 0,
      composer_dependent_wait_install: 0
    },
    {
      app: 'demo-plugin',
      title: '演示插件',
      about: '用于验证插件安装交互的 Mock 插件',
      author: 'Mock Team',
      version: '1.0.0',
      support: '6.x',
      state: 0,
      npm_dependent_wait_install: 1,
      composer_dependent_wait_install: 1
    }
  ]

  const onlineApps = [
    {
      id: 1,
      title: '内容管理',
      about: '文章、分类与发布流程演示',
      logo: placeholderImage('CMS', '#2563eb'),
      version: '1.4.0',
      price: '0.00',
      type: 1,
      username: 'saithink',
      avatar: placeholderImage('S', '#2563eb'),
      sales_num: 1200,
      content: '# 内容管理\n- 文章管理\n- 分类管理\n- 发布流程',
      screenshots: [placeholderImage('内容管理', '#2563eb')]
    },
    {
      id: 2,
      title: '工单中心',
      about: '工单流转和服务台原型',
      logo: placeholderImage('工单', '#16a34a'),
      version: '2.1.0',
      price: '99.00',
      type: 4,
      username: 'Mock Team',
      avatar: placeholderImage('M', '#16a34a'),
      sales_num: 368,
      content: '# 工单中心\n支持状态流转、指派与处理记录。',
      screenshots: [placeholderImage('工单中心', '#16a34a')]
    },
    {
      id: 3,
      title: '数据看板',
      about: '业务指标与趋势图表',
      logo: placeholderImage('看板', '#8b5cf6'),
      version: '1.2.3',
      price: '0.00',
      type: 3,
      username: 'Mock Team',
      avatar: placeholderImage('M', '#8b5cf6'),
      sales_num: 856,
      content: '# 数据看板\n可用于产品原型展示。',
      screenshots: [placeholderImage('数据看板', '#8b5cf6')]
    }
  ]

  return {
    care: createCareState(),
    userInfo: {
      buttons: ['*'],
      roles: ['R_SUPER', 'R_ADMIN'],
      id: 1,
      username: 'admin',
      email: 'admin@example.com',
      phone: '13800000000',
      realname: '产品管理员',
      avatar: placeholderImage('PM'),
      dashboard: 'statistics',
      gender: '1',
      signed: '用可交互原型验证产品方案',
      department: { id: 1, name: '产品中心' }
    },
    menus,
    depts,
    roles,
    posts,
    users,
    roleMenuIds: new Map(roles.map((role) => [role.id, menus.map((menu) => menu.id)])),
    roleDeptIds: new Map(roles.map((role) => [role.id, depts.map((dept) => dept.id)])),
    configGroups,
    configs,
    dictTypes: structuredClone(dictTypes),
    dictData: structuredClone(dictData),
    categories,
    attachments,
    loginLogs,
    operationLogs,
    emailLogs,
    databaseTables,
    recycle,
    crontabs,
    crontabLogs,
    generatedTables,
    localPlugins,
    onlineApps,
    statistics: { user: users.length, attach: attachments.length, login: 864, operate: 1290 },
    loginChart: {
      login_date: ['08-11', '08-12', '08-13', '08-14', '08-15', '08-16', '08-17'],
      login_count: [42, 58, 51, 76, 69, 83, 91]
    },
    loginBarChart: {
      login_month: ['03月', '04月', '05月', '06月', '07月', '08月'],
      login_count: [320, 410, 376, 508, 622, 864]
    },
    updatedAt: formatDateTime()
  }
}
