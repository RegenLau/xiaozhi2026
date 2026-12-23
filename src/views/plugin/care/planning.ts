import type { Medicine, Slot, Product } from './api'
import { slotTime } from './model'
export type Entry = Medicine & { amount: number | undefined; unit: string; slots: Slot[] }
export function entry(m: Medicine): Entry {
  return {
    ...m,
    quantityUnit: m.quantityUnit || '盒',
    stockUnit: m.stockUnit || m.unit || '片',
    amount: parseFloat(m.dose) || undefined,
    unit: m.unit || m.dose.replace(/^[\d.]+\s*/, '') || '片',
    slots: m.slots
      ? m.slots.map((s) => ({ ...s }))
      : m.times.map((time) => ({ time, anchor: -1, guide: m.guide, offset: 0 }))
  }
}
export function prescriptionEntries(meds: Medicine[], startDate: string): Entry[] {
  return meds.map((m) => ({ ...entry(m), startDate }))
}
export function arrangeByRoutine(slots: Slot[], routine: string[]) {
  slots.forEach((s, i) => {
    if (i > 3) return
    const anchor = slots.length === 2 && i === 1 ? 2 : i
    s.anchor =
      s.guide === '睡前'
        ? 3
        : ['餐前', '餐后', '随餐'].includes(s.guide)
          ? Math.min(2, anchor)
          : anchor
    s.offset = s.guide === '餐前' ? -30 : s.guide === '餐后' ? 30 : 0
    s.time = slotTime(routine, s)
  })
}
export function productEntry(p: Product, routine: string[]): Entry {
  return {
    ...p,
    quantityUnit: '盒',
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
    startDate: m.startDate,
    quantity: m.quantity,
    quantityUnit: m.quantityUnit,
    dose: (m.amount || '') + ' ' + m.unit,
    unit: m.unit,
    slots,
    guide: slots[0]?.guide,
    times: slots.map((s) => s.time)
  }
}
