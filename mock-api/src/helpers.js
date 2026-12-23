export const ACCESS_TOKEN = 'mock-access-token'
export const REFRESH_TOKEN = 'mock-refresh-token'

export function clone(value) {
  return structuredClone(value)
}

export function success(data = {}, message = 'success') {
  return { code: 200, message, data }
}

export function failure(code, message) {
  return { code, message, data: null }
}

export function formatDateTime(date = new Date()) {
  return date.toLocaleString('sv-SE', {
    timeZone: 'Asia/Shanghai',
    hour12: false
  })
}

export function normalizeIds(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',')
  return list.map(Number).filter(Number.isInteger)
}

export function nextId(rows) {
  return Math.max(0, ...rows.map((item) => Number(item.id) || 0)) + 1
}

export function paginate(rows, query = {}) {
  const current = Math.max(Number(query.page ?? query.current) || 1, 1)
  const size = Math.max(Number(query.limit ?? query.size) || 10, 1)
  const start = (current - 1) * size

  return {
    total: rows.length,
    per_page: size,
    current_page: current,
    last_page: Math.max(1, Math.ceil(rows.length / size)),
    data: rows.slice(start, start + size)
  }
}

export function sortRows(rows, query = {}) {
  const field = String(query.orderField || 'id')
  const direction = query.orderType === 'asc' ? 1 : -1

  return [...rows].sort((left, right) => {
    const leftValue = left[field]
    const rightValue = right[field]
    if (leftValue === rightValue) return 0
    return leftValue > rightValue ? direction : -direction
  })
}

export function filterRows(rows, query = {}, fields = []) {
  const ignored = new Set([
    'page',
    'current',
    'limit',
    'size',
    'orderField',
    'orderType',
    'saiType',
    'tree',
    'menu'
  ])

  return rows.filter((row) => {
    for (const [key, rawValue] of Object.entries(query)) {
      if (ignored.has(key) || rawValue === '' || rawValue == null) continue

      if (key === 'keyword' || key === 'keywords') {
        const keyword = String(rawValue).toLowerCase()
        const values = fields.length ? fields.map((field) => row[field]) : Object.values(row)
        if (
          !values.some((value) =>
            String(value ?? '')
              .toLowerCase()
              .includes(keyword)
          )
        ) {
          return false
        }
        continue
      }

      if (Array.isArray(rawValue)) continue
      const actualValue = row[key]
      if (actualValue == null) return false
      if (!String(actualValue).toLowerCase().includes(String(rawValue).toLowerCase())) return false
    }
    return true
  })
}

export function toTree(rows, parentId = 0, mapper = (row) => ({ ...row })) {
  return rows
    .filter((row) => Number(row.parent_id) === Number(parentId))
    .sort((left, right) => Number(right.sort || 0) - Number(left.sort || 0))
    .map((row) => {
      const item = mapper(row)
      const children = toTree(rows, row.id, mapper)
      if (children.length) item.children = children
      return item
    })
}

export function captchaImage(text = '1234') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="108" height="40"><rect width="108" height="40" rx="6" fill="#f1f5f9"/><path d="M4 31L104 8M8 8L99 34" stroke="#cbd5e1"/><text x="30" y="27" font-family="Arial" font-size="20" font-weight="700" fill="#2563eb">${text}</text></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

export function placeholderImage(label, color = '#5d87ff') {
  const safeLabel = String(label).replace(/[<>&]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" rx="28" fill="${color}"/><circle cx="520" cy="72" r="110" fill="#fff" opacity=".12"/><circle cx="100" cy="330" r="150" fill="#fff" opacity=".08"/><text x="40" y="190" font-family="Arial,sans-serif" font-size="48" font-weight="700" fill="#fff">${safeLabel}</text><text x="42" y="235" font-family="Arial,sans-serif" font-size="22" fill="#fff" opacity=".8">SaiAdmin Mock Resource</text></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
