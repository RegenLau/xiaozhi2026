import { formatDateTime } from './helpers.js'

export const careMenus = [
  [801, 0, '工作台', 'CareWorkbench', 'workbench', 'ri:dashboard-line'],
  [810, 0, '患者管理', 'CarePeople', 'people', 'ri:group-line', true],
  [802, 810, '患者档案', 'CarePatients', 'patients', 'ri:contacts-book-line'],
  [806, 810, '慢病指标', 'CareHealth', 'health', 'ri:heart-pulse-line'],
  [811, 0, '用药管理', 'CareMedication', 'medication', 'ri:capsule-line', true],
  [803, 811, '用药计划', 'CarePlans', 'plans', 'ri:calendar-schedule-line'],
  [804, 811, '服药任务', 'CareTasks', 'tasks', 'ri:calendar-check-line'],
  [807, 811, '缺药上报', 'CareShortages', 'shortages', 'ri:medicine-bottle-line'],
  [805, 0, '设备管理', 'CareDevices', 'devices', 'ri:device-line'],
  [812, 0, '消息与对话', 'CareCommunication', 'communication', 'ri:chat-3-line', true],
  [808, 812, '提醒消息', 'CareMessages', 'messages', 'ri:notification-3-line'],
  [809, 812, '对话记录', 'CareConversations', 'conversations', 'ri:chat-history-line'],
  [813, 3, '知情同意书设置', 'CareConsent', 'consent', 'ri:file-shield-2-line']
].map(([id, parent, title, code, path, icon, group], i) => [
  id,
  parent,
  title,
  code,
  group ? 1 : 2,
  '/' + path,
  group ? '' : '/plugin/care/' + path + '/index',
  icon,
  { sort: 310 - i }
])

export function shiftDay(date, offset) {
  const day = new Date(date + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() + offset)
  return day.toISOString().slice(0, 10)
}

export function createCareState() {
  const today = formatDateTime().slice(0, 10)
  const patients = [
    ['宋兰芝', '女', 68, '高血压', true],
    ['赵建华', '男', 72, '冠心病', true],
    ['林淑琴', '女', 63, '高血压', false],
    ['陈国安', '男', 70, '糖尿病', false],
    ['许秀梅', '女', 65, '高血脂', true],
    ['徐正林', '男', 59, '高血压', false],
    ['江文静', '女', 54, '糖尿病', false],
    ['丁海峰', '男', 77, '高血脂', false],
    ['施美芳', '女', 61, '高血压', false],
    ['周永福', '男', 69, '冠心病', false],
    ['郑丽君', '女', 58, '高血压', false],
    ['胡振南', '男', 66, '', false]
  ].map(([name, gender, age, history, focus], i) => ({
    id: i + 1,
    code: 'P' + (26001 + i),
    name,
    gender,
    age,
    history,
    focus,
    // 最后两位患者共用家庭联系电话。
    phone: '1390000' + (i === 11 ? 1111 : 1101 + i),
    contact: i % 3 ? '' : name.slice(0, 1) + '女士（女儿）',
    allergy: '',
    consent: i < 9,
    rx: i < 10 ? 'RX-' + (617201 + i) : '',
    primary: 0,
    created: shiftDay(today, -35 + i),
    pharmacist: i % 3 === 1 ? '林药师' : '周药师'
  }))
  const devices = []
  for (const kind of ['音箱', '药盒']) {
    const owners = kind === '音箱' ? [1, 2, 4, 5, 7, 9, 10, 0, 0, 0] : [1, 3, 4, 6, 8, 9, 0, 0, 0]
    owners.forEach((patientId, i) => {
      const id = devices.length + 1
      const online = ![3, 8, 12, 18].includes(id)
      const patient = patients.find((p) => p.id === patientId)
      if (patient && (!patient.primary || patient.id === 4)) patient.primary = id
      devices.push({
        id,
        kind,
        code: (kind === '音箱' ? 'XZ' : 'YH') + '-' + (1001 + i),
        patientId,
        alias: (kind === '音箱' ? '小智音箱' : '智慧药盒') + ' ' + String(i + 1).padStart(2, '0'),
        version: kind === '音箱' ? '2.3.1' : '1.8.2',
        online,
        battery: kind === '药盒' ? 94 - i * 7 : null,
        bound: patientId ? shiftDay(today, -23 + i) : '',
        heartbeat: online ? '10:29' : '昨日 21:36'
      })
    })
  }
  const catalog = [
    '苯磺酸氨氯地平片',
    '阿托伐他汀钙片',
    '缬沙坦胶囊',
    '盐酸二甲双胍片',
    '瑞舒伐他汀钙片',
    '硝苯地平控释片',
    '阿卡波糖片',
    '氯沙坦钾片',
    '阿司匹林肠溶片',
    '维生素 C 片',
    '碳酸钙 D3 片',
    '奥美拉唑肠溶胶囊'
  ]
  const plans = patients.slice(0, 10).map(({ id }, index) => {
    const times = [
      ['08:00', '12:00', '18:00'],
      ['08:30', '20:00'],
      ['09:00', '12:00'],
      ['07:30', '12:00', '18:00'],
      ['08:00', '19:00'],
      ['08:30', '11:30'],
      ['07:30', '11:30', '17:30'],
      ['09:00', '20:00'],
      ['07:30', '18:00'],
      ['09:00', '20:30']
    ][index]
    return {
      id,
      patientId: id,
      title: '日常用药计划',
      start: shiftDay(today, -12),
      end: shiftDay(today, 35),
      meds: [
        {
          name: catalog[index],
          dose: index === 2 ? '1 粒' : '1 片',
          times,
          guide: index % 2 ? '餐后' : '遵医嘱'
        }
      ]
    }
  })
  const routine = ['07:30', '12:00', '18:00', '22:00']
  const staff = ['周药师', '林药师', '宋药师']
  const products = catalog.map((name, i) => ({
    name,
    spec: [
      '5 mg',
      '10 mg',
      '80 mg',
      '0.5 g',
      '10 mg',
      '30 mg',
      '50 mg',
      '50 mg',
      '100 mg',
      '0.1 g',
      '600 mg',
      '20 mg'
    ][i],
    pack: i % 2 ? '14 粒/盒' : '28 片/盒',
    maker: ['云川制药', '松庭药业', '海和制药'][i % 3] + '（模拟）',
    unit: name.includes('胶囊') ? '粒' : '片',
    color: ['#326fe2', '#139d94', '#e6964a', '#8267d4'][i % 4]
  }))
  products.forEach((p) => {
    p.pack = p.pack.replace(/[片粒]/, p.unit)
  })
  products.push({
    ...products[0],
    spec: '2.5 mg',
    pack: '7 片/盒',
    maker: products[1].maker,
    color: '#139d94'
  })
  for (const [i, p] of patients.entries()) {
    Object.assign(p, {
      birthday: String(Number(today.slice(0, 4)) - p.age) + '-01-01',
      document: 'DEMO-' + p.code,
      diagnosis: p.history,
      firstPharmacist: staff[0],
      past: i === 0 ? '曾做过白内障手术' : '',
      allergy: i === 0 ? '示例过敏原 A · 皮疹' : '',
      routine: [...routine],
      signed: p.consent ? p.created : '',
      consentStatus: p.consent ? '已确认' : '待确认',
      archived: false,
      source: i % 2 ? '药盒档案' : '小智档案',
      family:
        i % 3 === 0 || i === 1
          ? [
              {
                name: p.name.slice(0, 1) + '女士',
                relation: '女儿',
                phone: '1390000' + (3001 + i),
                primary: true,
                bound: i % 2 === 0
              }
            ]
          : [],
      memories: i === 0 ? ['偏好使用普通话沟通', '习惯在家人陪同时核对计划'] : [],
      health:
        i < 3
          ? [
              {
                date: shiftDay(today, -1),
                label: '血压',
                value: '12' + (i + 1) + '/80 mmHg',
                source: '家属代录'
              }
            ]
          : [],
      messages:
        i < 4
          ? [
              {
                date: today + ' 09:' + (12 + i),
                source: i === 2 ? '患者端' : '小智音箱',
                text: [
                  '希望把午间提醒稍微提前。',
                  '早上没有听到音箱的提醒。',
                  '药盒的网络连接不稳定。',
                  '药品快用完了，想确认剩余量。'
                ][i]
              }
            ]
          : []
    })
  }
  for (const d of devices) {
    Object.assign(d, {
      mini: d.kind === '音箱' && !!d.patientId && d.id !== 2,
      wifi: d.online ? '信号良好' : '未连接',
      battery: d.battery ?? 92 - d.id * 3,
      memories: d.kind === '音箱' && d.patientId ? ['播报音量适中'] : [],
      log: d.patientId ? [{ patientId: d.patientId, at: d.bound, text: '首次绑定' }] : [],
      lastAction: ''
    })
  }
  for (const [i, plan] of plans.entries()) {
    const m = plan.meds[0],
      { spec, pack, maker, unit } = products[i]
    Object.assign(m, {
      spec,
      pack,
      maker,
      unit,
      remaining: i === 3 ? 6 : 35,
      slots: m.times.map((time, j) => ({
        time,
        guide: m.guide,
        anchor: plan.patientId === 4 ? j : -1,
        offset: 0
      }))
    })
    Object.assign(plan, {
      updated: plan.start + ' 09:00',
      version: 1,
      routine: [...routine],
      syncIssue: i === 4 ? '同步失败' : '',
      originalEnd: plan.end
    })
  }
  const shortages = [
    {
      id: 1,
      patientId: 4,
      drug: plans[3].meds[0].name,
      remaining: '6 片',
      days: 2,
      source: '家属上报',
      at: today + ' 09:15',
      note: '',
      handler: ''
    }
  ]
  const his = [
    { name: '示例患者甲', age: 58, gender: '女', phone: '13900006781', rx: 'DEMO-HIS-101' },
    { name: '示例患者乙', gender: '男', phone: '13900006782', age: 61, rx: 'DEMO-HIS-102' }
  ]
  return {
    today,
    clock: '10:30',
    patients,
    devices,
    catalog,
    products,
    plans,
    staff,
    routine,
    overrides: {},
    revision: 1,
    drafts: [],
    versions: [],
    shortages,
    his,
    nextPatient: 13,
    nextPlan: 11,
    nextDraft: 1,
    deliveryLog: []
  }
}

export function intakeExample(c, patient) {
  const example = scanExamples(c)
  const { name, age, phone, gender } = patient || example.patient
  const rx = patient
    ? 'RX-' + patient.code + '-' + String(c.prescriptions.length + 1).padStart(4, '0')
    : example.patient.rx
  const meds = example.prescription.map((m) => ({
    ...c.products.find((p) => p.name === m.name),
    ...m
  }))
  return {
    patient: { name, age, phone, gender, rx },
    details: {
      facility: '示例社区卫生服务中心',
      department: '全科门诊',
      prescriber: '示例医师',
      issued: c.today,
      diagnosis: patient?.diagnosis || '高血压随访（模拟）'
    },
    meds
  }
}
export function scanExamples(c) {
  const sample = c.patients.length + 1
  return {
    patient: {
      name: '示例患者' + sample,
      phone: '1390000' + (2000 + sample),
      gender: '女',
      age: 65,
      rx: 'DEMO-' + (26000 + sample)
    },
    prescription: c.catalog.slice(0, 2).map((name, i) => ({
      name,
      dose: '1 片',
      times: [i ? '19:00' : '12:30'],
      guide: '遵医嘱',
      confirmed: false
    }))
  }
}
