import type { Medicine, Plan } from './api'
import { drugKey } from './model'
import { arrangeByRoutine, entry, normalize, type Entry } from './planning'

export type PrescriptionRow = {
  before?: Medicine
  next: Entry
  kind: '同药' | '新增' | '原有' | '规格不同' | '同名药品'
  choice: 'apply' | 'keep' | 'omit' | ''
  expanded: boolean
}

function sameSchedule(a: Entry, b: Entry) {
  return a.slots.length === b.slots.length && a.slots.every((s, i) => s.guide === b.slots[i].guide)
}
export function changeKind(row: PrescriptionRow) {
  if (row.kind !== '同药') return row.kind
  if (!row.before) return '新增'
  if (row.choice === 'keep') return '沿用'
  const prior = entry(row.before)
  const next = row.next
  return prior.amount === next.amount &&
    prior.unit === next.unit &&
    sameSchedule(prior, next) &&
    prior.slots.every((s, i) => s.time === next.slots[i].time)
    ? '沿用'
    : '调整'
}

export function comparePrescription(items: Medicine[], plan: Plan | undefined, routine: string[]) {
  const previous = plan?.meds ?? []
  // 先留出完全匹配项，避免同名的另一种规格先占用它。
  const unmatched = previous.filter((m) => !items.some((r) => drugKey(r) === drugKey(m)))
  const rows = items.map((m): PrescriptionRow => {
    const next = entry(m)
    const exact = previous.find((v) => drugKey(v) === drugKey(m))
    const index = unmatched.findIndex((v) => v.name === m.name)
    const before = exact ?? (index >= 0 ? unmatched.splice(index, 1)[0] : undefined)
    const conflict =
      !exact &&
      (previous.some((v) => v.name === m.name) ||
        items.some((other) => other !== m && other.name === m.name))
    let kind: PrescriptionRow['kind'] = '新增'
    if (conflict) kind = before && before.spec !== m.spec ? '规格不同' : '同名药品'
    if (exact) {
      const prior = entry(exact)
      kind = '同药'
      if (sameSchedule(prior, next)) next.slots = prior.slots
      else arrangeByRoutine(next.slots, routine)
      next.remaining = exact.remaining
      if (next.quantity == null) {
        next.quantity = exact.quantity
        next.quantityUnit = exact.quantityUnit
      }
    } else arrangeByRoutine(next.slots, routine)
    return {
      before,
      next,
      kind,
      choice: conflict ? '' : 'apply',
      expanded: !conflict && !next.amount
    }
  })
  for (const before of unmatched) {
    rows.push({ before, next: entry(before), kind: '原有', choice: 'keep', expanded: false })
  }
  return rows
}

export function selectedMedicines(rows: PrescriptionRow[], start: string) {
  return rows.flatMap((row) => {
    if (row.choice === 'keep' && row.before) return [row.before]
    if (row.choice !== 'apply') return []
    const med = normalize(row.next)
    const originalStart = row.before?.startDate
    med.startDate = changeKind(row) === '沿用' && originalStart ? originalStart : start
    return [med]
  })
}
