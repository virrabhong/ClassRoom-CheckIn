// In-memory stand-in used only by the demo build (VITE_DEMO=1). Nothing is
// saved. All names are made up. The real rules live in the database migration.
import type { Attendance, Classroom, Invite, Layout, Member, Period, Plan, Session, SessionDetail, Student } from '../lib/types'
import { TEMPLATES } from '../lib/plan'
import { bangkokNow, monthRange, toMinutes, weekdayOf } from '../lib/time'
import type { Api } from './api'

type Row = Omit<SessionDetail, 'plan'>
const uid = () => crypto.randomUUID()
const fail = (code: string): never => { throw new Error(code) }
const copy = <T>(v: T): T => structuredClone(v)

export function demoApi(): Api {
  const today = bangkokNow().date
  const classrooms: Classroom[] = [{ id: 'room', name: 'ป.2/1', default_layout_id: 'main', role: 'teacher' }]
  const members: Record<string, Member[]> = {
    room: [
      { user_id: 'me', role: 'teacher', profile: { user_id: 'me', display_name: 'นภา ใจดี', nickname: 'ครูนภา', avatar_key: 'cat', photo_path: null } },
      { user_id: 'koi', role: 'assistant', profile: { user_id: 'koi', display_name: 'ก้อย แสนดี', nickname: 'ครูก้อย', avatar_key: 'rabbit', photo_path: null } },
    ],
  }
  const kid = (nickname: string, display_name: string, avatar_key: string | null, uses_wheelchair = false): Student =>
    ({ id: uid(), display_name, nickname, avatar_key, photo_path: null, photo_consent_at: null, uses_wheelchair, active: true })
  const students: Record<string, Student[]> = {
    room: [
      kid('ภูมิ', 'ภูมิพัฒน์', 'bear', true), kid('เตย', 'ใบเตย', 'frog'), kid('กล้า', 'ต้นกล้า', 'dog'), kid('มายด์', 'มายด์', 'rabbit'),
      kid('ปัณณ์', 'ปัณณวัฒน์', 'panda', true), kid('น้ำใส', 'น้ำใส', 'koala'), kid('ก้อง', 'ก้องภพ', 'fox'), kid('พลอย', 'พลอยไพลิน', 'cat'),
      kid('ธันวา', 'ธันวา', null), kid('ข้าวหอม', 'ข้าวหอม', 'chick'), kid('ไอซ์', 'ไอศูรย์', 'owl'), kid('แพรว', 'แพรวา', 'pig'),
    ],
  }
  const versions: { id: string; layout_id: string; version: number; plan: Plan }[] = []
  const layouts: (Omit<Layout, 'plan' | 'version' | 'version_id'> & { room: string; gone?: boolean })[] = []
  const addVersion = (layout_id: string, plan: Plan) =>
    versions.push({ id: uid(), layout_id, version: versions.filter((v) => v.layout_id === layout_id).length + 1, plan: copy(plan) })
  layouts.push({ id: 'main', name: 'ผังที่ 1', room: 'room' })
  addVersion('main', TEMPLATES[0].make())
  const latest = (id: string) => versions.filter((v) => v.layout_id === id).at(-1)!

  const periods: (Period & { room: string; gone?: boolean })[] = []
  const days = new Set([1, 2, 3, 4, 5, weekdayOf(today)])
  for (const weekday of days) [['ภาษาไทย', '08:00', '08:50'], ['ทักษะชีวิต', '09:00', '09:50'], ['คณิตศาสตร์', '10:00', '10:50'], ['ศิลปะ', '13:00', '13:50']]
    .forEach(([name, start_time, end_time]) => periods.push({ id: uid(), room: 'room', name, weekday, start_time, end_time, alert_after_min: 10, layout_id: null, teacher_id: 'me' }))

  const sessions: (Row & { room: string; opened: number; closed: number | null })[] = []
  const open = (p: Period & { room: string }, date: string) => {
    const layout_id = p.layout_id ?? classrooms.find((c) => c.id === p.room)!.default_layout_id ?? fail('no_layout')
    const s = {
      id: uid(), room: p.room, period_id: p.id, date, period_name: p.name, planned_start: p.start_time, planned_end: p.end_time,
      alert_after_min: p.alert_after_min, is_open: true, attendance: [] as Attendance[], layout_id, layout_version_id: latest(layout_id).id,
      staff: members[p.room].filter((m) => m.user_id === 'me' || m.user_id === p.teacher_id).map(({ user_id, role }) => ({ user_id, role })),
      opened: Date.now(), closed: null as number | null,
    }
    sessions.push(s)
    return s
  }
  // A month of finished lessons, so the hours page has something to add up.
  const seats = latest('main').plan.seats.filter((s) => s.type !== 'off')
  for (let d = 1; d <= Number(today.slice(8)); d++) {
    const date = `${monthRange(today).from.slice(0, 8)}${String(d).padStart(2, '0')}`
    for (const [i, p] of periods.filter((x) => x.weekday === weekdayOf(date)).entries()) {
      if (date === today && i > 1) continue
      const s = open(p, date), half = date === today && i === 1
      s.attendance = students.room.slice(0, half ? 8 : 12).map((k, n): Attendance => {
        const away = (n * 7 + d * 3 + i) % 23
        if (away < 2) return { student_id: k.id, seat_id: null, status: away ? 'leave' : 'absent' }
        const bays = seats.filter((x) => x.type === 'wheelchair')
        const seat = k.uses_wheelchair ? bays[n ? 1 : 0] : seats.filter((x) => x.type !== 'wheelchair')[n]
        return { student_id: k.id, seat_id: seat.id, status: 'present' }
      })
      if (d % 2) s.staff.push({ user_id: 'koi', role: 'assistant' })
      if (!half) { s.is_open = false; s.opened = 0; s.closed = 50 * 60_000 }
    }
  }

  const invites: (Invite & { room: string })[] = []
  const photos = new Map<string, string>()
  const find = (id: string) => sessions.find((s) => s.id === id) ?? fail('session_not_found')
  const writable = (id: string) => { const s = find(id); return s.is_open ? s : fail('session_closed') }
  const usable = (version: string) => new Set(versions.find((v) => v.id === version)!.plan.seats.filter((s) => s.type !== 'off').map((s) => s.id))
  let tell: ((u: string | null, r: boolean) => void) | null = null
  const me = () => members[classrooms[0].id].find((m) => m.user_id === 'me')!.profile

  const api: Api = {
    onUser(cb) { tell = cb; cb('me', false); return () => { tell = null } },
    async signIn() { tell?.('me', false) },
    async signUp() { tell?.('me', false); return 'ok' },
    async signInWithGoogle() { tell?.('me', false) },
    async forgotPassword() {},
    async setPassword() {},
    async signOut() { tell?.(null, false) },

    async me() { return copy({ profile: me(), classrooms }) },
    async saveProfile(p) { for (const list of Object.values(members)) for (const m of list) if (m.user_id === 'me') m.profile = copy(p) },

    async createClassroom(name, plan) {
      const c: Classroom = { id: uid(), name, default_layout_id: null, role: 'teacher' }
      classrooms.push(c)
      members[c.id] = [{ user_id: 'me', role: 'teacher', profile: copy(me()) }]
      students[c.id] = []
      await api.saveLayout(c, { name: 'ผังที่ 1', plan })
      return c.id
    },
    async renameClassroom(id, name) { classrooms.find((c) => c.id === id)!.name = name },
    async members(c) { return copy(members[c]) },
    async removeMember(c, u) {
      if (u === 'me') fail('last_teacher')
      members[c] = members[c].filter((m) => m.user_id !== u)
    },
    async invites(c) { return copy(invites.filter((i) => i.room === c)) },
    async createInvite(room, role) {
      invites.push({ room, role, code: uid().replaceAll('-', '').slice(0, 10).toUpperCase(), expires_at: new Date(Date.now() + 7 * 864e5).toISOString() })
    },
    async revokeInvite(code) { invites.splice(invites.findIndex((i) => i.code === code), 1) },
    async acceptInvite() { return fail('invite_invalid') },

    async students(c) { return copy(students[c]).sort((a, b) => a.display_name.localeCompare(b.display_name, 'th')) },
    async saveStudent(c, s) {
      const old = students[c].find((x) => x.id === s.id)
      if (old) Object.assign(old, copy(s))
      else students[c].push({ ...copy(s), id: uid() })
    },
    async addStudents(c, list) { for (const s of list) await api.saveStudent(c, s) },

    async layouts(c) {
      return copy(layouts.filter((l) => l.room === c && !l.gone).map((l) => {
        const v = latest(l.id)
        return { id: l.id, name: l.name, version_id: v.id, version: v.version, plan: v.plan }
      }))
    },
    async saveLayout(c, l) {
      const id = l.id ?? uid()
      if (l.id) layouts.find((x) => x.id === id)!.name = l.name
      else layouts.push({ id, name: l.name, room: c.id })
      addVersion(id, l.plan)
      if (!c.default_layout_id) await api.setDefaultLayout(c.id, id)
    },
    async archiveLayout(id) { layouts.find((l) => l.id === id)!.gone = true },
    async setDefaultLayout(c, l) { classrooms.find((x) => x.id === c)!.default_layout_id = l },

    async periods(c) {
      return copy(periods.filter((p) => p.room === c && !p.gone)).sort((a, b) => a.start_time.localeCompare(b.start_time))
    },
    async savePeriod(room, p) {
      const old = periods.find((x) => x.id === p.id)
      if (old) Object.assign(old, p)
      else periods.push({ ...p, id: uid(), room })
    },
    async archivePeriod(id) { periods.find((p) => p.id === id)!.gone = true },

    async openSession(id) {
      const p = periods.find((x) => x.id === id && !x.gone) ?? fail('period_not_found'), { date, weekday } = bangkokNow()
      if (p.weekday !== weekday) fail('not_today')
      return (sessions.find((s) => s.period_id === id && s.date === date) ?? open(p, date)).id
    },
    async sessions(c, date) { return copy(sessions.filter((s) => s.room === c && (s.date === date || s.is_open))) as Session[] },
    async session(id) { const s = find(id); return copy({ ...s, plan: versions.find((v) => v.id === s.layout_version_id)!.plan }) },
    async check(id, a, isNew) {
      const s = writable(id), old = s.attendance.find((x) => x.student_id === a.student_id)
      if (isNew && old) fail('one_record_per_student')
      if (!isNew && !old) fail('record_changed')
      if (a.seat_id && !usable(s.layout_version_id).has(a.seat_id)) fail('seat_not_available')
      if (a.seat_id && s.attendance.some((x) => x !== old && x.seat_id === a.seat_id)) fail('one_student_per_seat')
      if (old) Object.assign(old, a)
      else s.attendance.push({ ...a })
    },
    async uncheck(id, student) { const s = writable(id); s.attendance = s.attendance.filter((a) => a.student_id !== student) },
    async setSessionOpen(id, value) {
      const s = find(id)
      if (!value && students[s.room].some((k) => k.active && !s.attendance.some((a) => a.student_id === k.id))) fail('still_pending')
      s.is_open = value
      if (!value) s.closed = Date.now()
    },
    async useLayoutVersion(id, version) {
      const s = writable(id), seatIds = usable(version)
      if (s.attendance.some((a) => a.seat_id && !seatIds.has(a.seat_id))) fail('seat_in_use')
      s.layout_version_id = version
    },
    async setTaught(id, user_id, taught) {
      const s = writable(id)
      s.staff = s.staff.filter((x) => x.user_id !== user_id)
      if (taught) s.staff.push({ user_id, role: members[s.room].find((m) => m.user_id === user_id)!.role })
    },

    async hours(c, from, to) {
      const done = sessions.filter((s) => s.room === c && !s.is_open && s.date >= from && s.date <= to)
      const sum = (list: typeof done) => ({
        scheduled_min: list.reduce((n, s) => n + toMinutes(s.planned_end) - toMinutes(s.planned_start), 0),
        actual_min: Math.floor(list.reduce((n, s) => n + (s.closed! - s.opened) / 60_000, 0)),
      })
      const by = (id: string, st: string) => done.filter((s) => s.attendance.some((a) => a.student_id === id && a.status === st))
      return {
        students: students[c].map((k) => ({
          student_id: k.id, present: by(k.id, 'present').length, absent: by(k.id, 'absent').length, on_leave: by(k.id, 'leave').length,
          ...sum(by(k.id, 'present')),
        })),
        staff: members[c].map((m) => {
          const list = done.filter((s) => s.staff.some((x) => x.user_id === m.user_id))
          return { user_id: m.user_id, role: m.role, taught: list.length, ...sum(list) }
        }).filter((x) => x.taught),
      }
    },

    async uploadPhoto(folder, jpeg) { const path = `${folder}/${uid()}.jpg`; photos.set(path, URL.createObjectURL(jpeg)); return path },
    async removePhoto(path) { photos.delete(path) },
    async photoUrl(path) { return photos.get(path) ?? null },
  }
  return api
}
