import { describe, expect, it } from 'vitest'
import { decodeCsv, parseCsv, studentsFromCsv } from '../src/lib/csv'
import { nearestTable, overlappingSeats, TEMPLATES } from '../src/lib/plan'
import { bangkokNow, duration, monthRange, thaiDate } from '../src/lib/time'

describe('csv', () => {
  it('handles quotes, BOM and CRLF', () => {
    expect(parseCsv('\uFEFFa,"b, ""c"""\r\n\r\nd,"e\nf"')).toEqual([['a', 'b, "c"'], ['d', 'e\nf']])
  })
  it('reads columns in any order and flags duplicates', () => {
    const r = studentsFromCsv('ชื่อเล่น,ชื่อ,ใช้วีลแชร์\nก,สมมติ  เอ,ใช่\nข,สมมติ เอ,\nค,สมมติ บี,\nง,,', ['สมมติ บี'])
    expect(r.map((x) => x.problem)).toEqual([null, 'ซ้ำในไฟล์', 'มีในห้องแล้ว', 'ไม่มีชื่อ'])
    expect(r[0]).toMatchObject({ display_name: 'สมมติ เอ', nickname: 'ก', uses_wheelchair: true })
  })
  it('works without a header row', () => expect(studentsFromCsv('สมมติ เอ,เอ', [])[0].nickname).toBe('เอ'))
  it('falls back to the Thai Windows encoding', () => {
    expect(decodeCsv(new Uint8Array([0xaa, 0xd7, 0xe8, 0xcd]).buffer)).toBe('ชื่อ')
  })
})

describe('templates', () => {
  it.each(TEMPLATES)('$key fits the room, with no overlapping seats', ({ make }) => {
    const p = make()
    expect(overlappingSeats(p.seats).size).toBe(0)
    for (const s of p.seats) {
      expect(s.x).toBeGreaterThanOrEqual(42); expect(s.x).toBeLessThanOrEqual(p.width - 42)
      expect(s.y).toBeGreaterThanOrEqual(42); expect(s.y).toBeLessThanOrEqual(p.height - 42)
    }
    const ids = [...p.seats, ...p.objects].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('attaches a seat to the table it touches', () => {
    const p = TEMPLATES[0].make(), s = p.seats[0]
    expect(nearestTable(s, p.objects)).toBe(s.table)
    expect(nearestTable({ x: 388, y: 330 }, [])).toBeNull()
  })
})

describe('time', () => {
  it('uses the Thai day even late at night UTC', () =>
    expect(bangkokNow(new Date('2026-12-24T17:30:00Z'))).toEqual({ date: '2026-12-25', minutes: 30, weekday: 5 }))
  it('formats Buddhist-era dates', () => expect(thaiDate('2026-12-25')).toBe('ศุกร์ 25 ธ.ค. 2569'))
  it('month ranges cross the year', () => expect(monthRange('2027-01-15', 1)).toEqual({ from: '2026-12-01', to: '2026-12-31' }))
  it('durations', () => expect([0, 50, 60, 135].map(duration)).toEqual(['0 นาที', '50 นาที', '1 ชม.', '2 ชม. 15 นาที']))
})
