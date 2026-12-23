import type { Medicine, Slot, Product } from './api'
export type Entry = Medicine & { amount: number | undefined; unit: string; slots: Slot[] }
export function entry(m: Medicine): Entry {
  return {
    ...m,
    stockUnit: m.stockUnit || m.unit || '片',
    amount: parseFloat(m.dose) || undefined,
    unit: m.unit || m.dose.replace(/^[\d.]+\s*/, '') || '片',
    slots: m.slots
      ? m.slots.map((s) => ({ ...s }))
      : m.times.map((time) => ({ time, anchor: -1, guide: m.guide, offset: 0 }))
  }
}
export function productEntry(p: Product, routine: string[]): Entry {
  return {
    ...p,
    stockUnit: p.unit,
    guide: '遵医嘱',
    times: [routine[0]],
    dose: '',
    amount: undefined,
    slots: [{ time: routine[0], anchor: 0, offset: 0, guide: '遵医嘱' }]
  }
}
export function normalize(m: Entry): Medicine {
  const slots = m.slots.map((s) => ({ ...s })).sort((a, b) => a.time.localeCompare(b.time))
  return {
    name: m.name.trim(),
    spec: m.spec || '',
    pack: m.pack || '',
    maker: m.maker || '',
    stockUnit: m.stockUnit,
    remaining: m.remaining ?? null,
    confirmed: m.confirmed,
    dose: (m.amount || '') + ' ' + m.unit,
    unit: m.unit,
    slots,
    guide: slots[0]?.guide,
    times: slots.map((s) => s.time)
  }
}
