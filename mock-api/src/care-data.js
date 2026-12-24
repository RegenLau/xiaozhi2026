import { formatDateTime } from './helpers.js'

export const demoHospitalNames = {
  1: '北京清华长庚医院',
  2: '宣武医院'
}

export const careMenus = [
  [802, 0, '患者管理', 'CarePatients', 'patients', 'ri:contacts-book-line'],
  [803, 0, '提醒方案', 'CarePlans', 'plans', 'ri:calendar-schedule-line'],
  [805, 0, '设备管理', 'CareDevices', 'devices', 'ri:device-line'],
  [809, 0, '对话记录', 'CareConversations', 'conversations', 'ri:chat-history-line']
].map(([id, parent, title, code, path, icon], i) => [
  id,
  parent,
  title,
  code,
  2,
  '/' + path,
  '/plugin/care/' + path + '/index',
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
    rx: i < 10 ? 'RX-' + (617201 + i) : '',
    primary: 0,
    created: shiftDay(today, -35 + i),
    pharmacist: i % 3 === 1 ? '林药师' : '周药师'
  }))
  const devices = []
  const owners = [1, 2, 4, 5, 7, 9, 10, 0, 0, 0, 0, 3, 0, 6, 8]
  owners.forEach((patientId, i) => {
    const id = i + 1
    const online = ![8, 12, 13].includes(id)
    const patient = patients.find((p) => p.id === patientId)
    if (patient) patient.primary = id
    devices.push({
      id,
      kind: '音箱',
      code: 'XZ-' + (1001 + i),
      patientId,
      alias: '小智音箱 ' + String(id).padStart(2, '0'),
      version: '2.3.1',
      online,
      battery: null,
      bound: patientId ? shiftDay(today, -28 + i) : '',
      heartbeat: online ? '10:29' : '昨日 21:36'
    })
  })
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
    maker: ['云川制药', '松庭药业', '海和制药'][i % 3],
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
      allergy: i === 0 ? '青霉素 · 皮疹' : '',
      routine: [...routine],
      archived: false,
      source: '小智档案',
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
      memories: i === 0 ? ['偏好使用普通话沟通', '习惯在家人陪同时查看计划'] : [],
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
                  '音箱的网络连接不稳定。',
                  '药品快用完了，想确认剩余量。'
                ][i]
              }
            ]
          : []
    })
  }
  for (const d of devices) {
    Object.assign(d, {
      mini: d.kind === '音箱' && ((!!d.patientId && d.id !== 2) || d.id === 11),
      wifi: d.online ? '信号良好' : '未连接',
      battery: d.battery ?? 92 - d.id * 3,
      memories:
        d.kind === '音箱' && d.patientId
          ? ['播报音量适中', '偏好普通话播报'].map((content, i) => ({
              id: String(d.id * 1000 + 1 + i),
              content,
              updatedAt: d.bound + (i ? ' 09:35' : ' 09:42')
            }))
          : [],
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
      startDate: plan.start,
      quantity: 2,
      quantityUnit: '盒',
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
    nextPatient: 13,
    nextPlan: 11,
    nextDraft: 1,
    deliveryLog: []
  }
}

// 预置病例只有初始化时生成一次处方样张。后续编辑档案、作息或用药都不会重绘处方。
export function initialPrescriptions(patient, plan) {
  const dates = [{ number: patient.rx, issued: patient.created }]
  if (patient.id === 1) {
    dates.push(
      { number: 'RX-610135', issued: shiftDay(patient.created, -28) },
      { number: 'RX-604862', issued: shiftDay(patient.created, -56) }
    )
  }
  return dates.map(({ number, issued }) => ({
    patientId: patient.id,
    number,
    source: patient.source,
    at: issued + ' 09:00',
    actor: patient.pharmacist,
    evidence: plan ? prescriptionSheet(patient, plan, number, issued) : undefined
  }))
}
function prescriptionSheet(patient, plan, rx, issued) {
  const { name, gender, age, phone, diagnosis } = patient
  const details = {
    facility: demoHospitalNames[1],
    department: '全科门诊',
    prescriber: '李文华',
    issued,
    diagnosis
  }
  const original = plan.meds.map(
    ({ name, spec, pack, maker, dose, guide, quantity, quantityUnit, times }) => ({
      name,
      spec,
      pack,
      maker,
      dose,
      guide,
      quantity,
      quantityUnit,
      times: [...times]
    })
  )
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1020" viewBox="0 0 900 1020">
    <rect width="900" height="1020" fill="#fffefb"/>
    <g font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="#293444" font-size="27">
      <text x="450" y="90" text-anchor="middle" font-size="37" font-weight="600">${details.facility}</text>
      <text x="450" y="157" text-anchor="middle" font-size="42" letter-spacing="12">门诊处方笺</text>
      <text x="66" y="234">处方编号&#x3000;${rx}</text><text x="834" y="234" text-anchor="end">开方日期&#x3000;${issued}</text>
      <path stroke="#536173" stroke-width="2" d="M66 260H834 M66 405H834 M66 824H834"/>
      <text x="66" y="312">姓名&#x3000;${name}</text><text x="310" y="312">${gender}&#x3000;${age} 岁</text>
      <text x="834" y="312" text-anchor="end">科室&#x3000;${details.department}</text>
      <text x="66" y="372">临床诊断&#x3000;${diagnosis}</text>
      <text x="66" y="479" font-family="serif" font-weight="bold" font-size="48">Rp.</text>
      ${original
        .map(
          (m, i) => `<g transform="translate(0 ${i * 130})">
        <text x="80" y="548" font-size="32">${i + 1}.&#x3000;${m.name}&#x3000;${m.spec}</text>
        <text x="826" y="548" text-anchor="end">${m.quantity} ${m.quantityUnit}</text>
        <text x="140" y="602">每次 ${m.dose}&#x3000;每日 ${m.times.length} 次&#x3000;${m.guide}</text>
      </g>`
        )
        .join('')}
      <text x="66" y="884">开方医生&#x3000;${details.prescriber}</text>
      <text x="450" y="963" text-anchor="middle" fill="#738093" font-size="23">仅供查阅，不作取药凭证</text>
    </g>
  </svg>`
  return {
    image: 'data:image/svg+xml;base64,' + Buffer.from(sheet).toString('base64'),
    source: patient.source,
    recognized: { patient: { name, gender, age, phone, rx }, details },
    details,
    original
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
      facility: demoHospitalNames[1],
      department: '全科门诊',
      prescriber: '李文华',
      issued: c.today,
      diagnosis: patient?.diagnosis || '高血压随访'
    },
    meds
  }
}
export function scanExamples(c) {
  const sample = c.patients.length + 1
  return {
    patient: {
      name: ['苏秋云', '程惠兰', '余秀华', '冯惠珍'][sample % 4],
      phone: '1390000' + (2000 + sample),
      gender: '女',
      age: 65,
      rx: 'RX-' + (26000 + sample)
    },
    prescription: c.catalog.slice(0, 2).map((name, i) => ({
      name,
      dose: '1 片',
      times: [i ? '19:00' : '12:30'],
      guide: '遵医嘱',
      quantity: 1,
      quantityUnit: '盒'
    }))
  }
}
