export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
}

// Excel on Thai Windows often saves CSV as windows-874 instead of UTF-8.
export function decodeCsv(bytes: ArrayBuffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { return new TextDecoder('windows-874').decode(bytes) }
}

export type ImportRow = {
  display_name: string; nickname: string; uses_wheelchair: boolean
  problem: 'ไม่มีชื่อ' | 'ชื่อยาวเกินไป' | 'ซ้ำในไฟล์' | 'มีในห้องแล้ว' | null
}
const NAME = ['ชื่อ', 'ชื่อ-สกุล', 'ชื่อ-นามสกุล', 'ชื่อนักเรียน', 'name', 'display_name']
const NICK = ['ชื่อเล่น', 'nickname', 'nick']
const WHEEL = ['ใช้วีลแชร์', 'วีลแชร์', 'wheelchair', 'uses_wheelchair']
const YES = ['ใช่', 'ใช้', 'yes', 'y', 'true', '1', 'x', '/']
export const nameKey = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()

export function studentsFromCsv(text: string, existing: string[]): ImportRow[] {
  const rows = parseCsv(text)
  const head = (rows[0] ?? []).map((c) => c.toLowerCase())
  const at = (names: string[]) => head.findIndex((c) => names.includes(c))
  const hasHead = at(NAME) >= 0
  const [n, k, w] = hasHead ? [at(NAME), at(NICK), at(WHEEL)] : [0, 1, 2]
  const here = new Set(existing.map(nameKey)), seen = new Set<string>()
  return rows.slice(hasHead ? 1 : 0).map((r) => {
    const display_name = (r[n] ?? '').replace(/\s+/g, ' '), nickname = r[k] ?? '', id = nameKey(display_name)
    const problem = !display_name ? 'ไม่มีชื่อ'
      : display_name.length > 80 || nickname.length > 40 ? 'ชื่อยาวเกินไป'
      : here.has(id) ? 'มีในห้องแล้ว' : seen.has(id) ? 'ซ้ำในไฟล์' : null
    seen.add(id)
    return { display_name, nickname, uses_wheelchair: YES.includes((r[w] ?? '').toLowerCase()), problem }
  })
}
