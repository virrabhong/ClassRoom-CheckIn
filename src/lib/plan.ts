import type { ObjectKind, Plan, RoomObject, Seat, SeatType } from './types'

export const SEAT = 64
export const SEAT_NAME: Record<SeatType, string> = {
  chair: 'เก้าอี้', wheelchair: 'ช่องวีลแชร์', floor: 'เบาะนั่งพื้น', off: 'ปิดใช้งาน',
}
export const KIND: Record<ObjectKind, { name: string; w: number; h: number; label: string }> = {
  table: { name: 'โต๊ะสี่เหลี่ยม', w: 144, h: 76, label: 'โต๊ะ' },
  round: { name: 'โต๊ะกลม', w: 108, h: 108, label: 'โต๊ะกลม' },
  kidney: { name: 'โต๊ะโค้ง', w: 144, h: 96, label: 'โต๊ะกลุ่มเล็ก' },
  teacher: { name: 'โต๊ะครู', w: 116, h: 78, label: 'โต๊ะครู' },
  board: { name: 'จอ / กระดาน', w: 224, h: 24, label: 'จอหน้าห้อง' },
  rug: { name: 'พรมรวมกลุ่ม', w: 252, h: 72, label: 'พื้นที่รวมกลุ่ม' },
  circle: { name: 'พรมกลม', w: 224, h: 224, label: 'มุมหนังสือ' },
  zone: { name: 'พื้นที่กิจกรรม', w: 204, h: 176, label: 'มุมกิจกรรม' },
  shelf: { name: 'ชั้นอุปกรณ์', w: 28, h: 196, label: 'ชั้นอุปกรณ์' },
  books: { name: 'ชั้นหนังสือ', w: 184, h: 30, label: '' },
  cart: { name: 'รถเข็นอุปกรณ์', w: 72, h: 52, label: 'รถเข็นอุปกรณ์' },
  sink: { name: 'อ่างน้ำ', w: 40, h: 92, label: 'อ่างน้ำ' },
  lockers: { name: 'ล็อกเกอร์', w: 236, h: 24, label: 'ล็อกเกอร์' },
  door: { name: 'ประตู', w: 112, h: 44, label: 'ประตู' },
  plant: { name: 'ต้นไม้', w: 34, h: 34, label: '' },
}
export const isTable = (k: ObjectKind) => k === 'table' || k === 'round' || k === 'kidney'
export const newId = () => crypto.randomUUID().slice(0, 8)

/** Size on screen: a quarter turn swaps width and height. */
export const box = (o: RoomObject) =>
  o.r % 180 === 0 ? o : { x: o.x + (o.w - o.h) / 2, y: o.y + (o.h - o.w) / 2, w: o.h, h: o.w }

const obj = (kind: ObjectKind, x: number, y: number, label = KIND[kind].label, w = KIND[kind].w, h = KIND[kind].h): RoomObject =>
  ({ id: newId(), kind, label, x, y, w, h, r: 0 })
const seat = (label: string, x: number, y: number, r: number, table: string | null, type: SeatType = 'chair'): Seat =>
  ({ id: newId(), label, x, y, r, type, table })

export function groupTable(label: string, x: number, y: number, wheel: number[] = []) {
  const t = obj('table', x, y, label)
  const seats = [[36, -28, 0], [108, -28, 0], [36, 104, 180], [108, 104, 180]].map(([dx, dy, r], i) =>
    seat(`${label} ที่ ${i + 1}`, x + dx, y + dy, r, t.id, wheel.includes(i + 1) ? 'wheelchair' : 'chair'))
  return { t, seats }
}

const front = () => [obj('board', 276, 14), obj('teacher', 34, 18), obj('door', 560, 582)]
const room = (objects: RoomObject[], seats: Seat[]): Plan => ({ width: 776, height: 636, objects, seats })

export const TEMPLATES: { key: string; name: string; make: () => Plan }[] = [
  {
    key: 'inclusive', name: 'ห้องเรียนรวม', make: () => {
      const g = [groupTable('โต๊ะกลุ่ม 1', 78, 188, [3]), groupTable('โต๊ะกลุ่ม 2', 316, 188), groupTable('โต๊ะกลุ่ม 3', 554, 188, [4])]
      const k = obj('kidney', 70, 452), stem = obj('table', 576, 424, 'STEM', 68, 92)
      return room([
        obj('rug', 262, 46), obj('zone', 14, 372, '', 254, 214), obj('circle', 276, 384), obj('zone', 508, 384, 'มุมทดลอง'),
        ...front(), obj('plant', 156, 14), obj('cart', 664, 20), obj('shelf', 14, 140), obj('shelf', 734, 140, 'ของนักเรียน'),
        ...g.map((x) => x.t), k, obj('books', 296, 352), stem, obj('sink', 722, 404), obj('lockers', 20, 598), obj('plant', 718, 576), obj('plant', 503, 582),
      ], [
        ...g.flatMap((x) => x.seats),
        ...[[43, 510, -82], [95, 436, -28], [189, 436, 28], [241, 510, 82]].map(([x, y, r], i) => seat(`โต๊ะกลุ่มเล็ก ที่ ${i + 1}`, x, y, r, k.id)),
        ...[[342, 440], [434, 440], [342, 552], [434, 552]].map(([x, y], i) => seat(`มุมหนังสือ ที่ ${i + 1}`, x, y, 0, null, 'floor')),
        seat('STEM ที่ 1', 544, 470, -90, stem.id), seat('STEM ที่ 2', 676, 470, 90, stem.id),
      ])
    },
  },
  {
    key: 'rows', name: 'โต๊ะเรียงแถว', make: () => {
      const objects = front(), seats: Seat[] = []
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
        const x = 108 + c * 140, y = 122 + r * 118, t = obj('table', x - 40, y, '', 80, 38)
        objects.push(t)
        seats.push(seat(`แถว ${r + 1} ที่ ${c + 1}`, x, y + 68, 180, t.id))
      }
      return room(objects, seats)
    },
  },
  {
    key: 'group', name: 'โต๊ะกลุ่ม', make: () => {
      const g = [78, 316, 554].flatMap((x, i) => [groupTable(`โต๊ะกลุ่ม ${i + 1}`, x, 168), groupTable(`โต๊ะกลุ่ม ${i + 4}`, x, 400)])
      return room([...front(), ...g.map((x) => x.t)], g.flatMap((x) => x.seats))
    },
  },
  {
    key: 'u', name: 'รูปตัวยู', make: () => {
      const l = obj('table', 130, 160, '', 56, 304), r = obj('table', 590, 160, '', 56, 304), b = obj('table', 130, 464, '', 516, 48)
      return room([obj('rug', 262, 230, 'พื้นที่รวมกลุ่ม', 252, 120), ...front(), l, r, b], [
        ...[200, 274, 348, 422].map((y, i) => seat(`ซ้าย ที่ ${i + 1}`, 96, y, -90, l.id)),
        ...[180, 264, 348, 432, 516].map((x, i) => seat(`หลัง ที่ ${i + 1}`, x + 40, 544, 180, b.id)),
        ...[200, 274, 348, 422].map((y, i) => seat(`ขวา ที่ ${i + 1}`, 680, y, 90, r.id)),
      ])
    },
  },
  { key: 'custom', name: 'เริ่มจากห้องว่าง', make: () => room(front(), []) },
]

/** Seats close enough that a tap could land on the wrong one. */
export function overlappingSeats(seats: Seat[]) {
  const bad = new Set<string>()
  seats.forEach((a, i) => seats.slice(i + 1).forEach((b) => {
    if (Math.abs(a.x - b.x) < 56 && Math.abs(a.y - b.y) < 56) { bad.add(a.id); bad.add(b.id) }
  }))
  return bad
}

/** The table a seat belongs to is the nearest one it touches; it then moves with that table. */
export function nearestTable(p: { x: number; y: number }, objects: RoomObject[]) {
  let best: string | null = null, min = 46
  for (const o of objects) if (isTable(o.kind)) {
    const b = box(o)
    const d = Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h))
    if (d < min) { min = d; best = o.id }
  }
  return best
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const snap = (v: number) => Math.round(v / 4) * 4
export const clampSeat = (p: Plan, x: number, y: number) => ({
  x: clamp(snap(x), 42, p.width - 42), y: clamp(snap(y), 42, p.height - 42),
})

/** First free place for a new seat, searching outward from a point. */
export function freeSpot(plan: Plan, x: number, y: number) {
  for (let ring = 0; ring < 12; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
    const p = clampSeat(plan, x + i * 72, y + j * 72)
    if (plan.seats.every((s) => Math.abs(s.x - p.x) >= 64 || Math.abs(s.y - p.y) >= 64)) return p
  }
  return clampSeat(plan, x, y)
}
