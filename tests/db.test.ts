// Runs against a real Supabase API (e.g. `npx supabase start`). See README.
// It creates throwaway users and classrooms: never point it at production.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_SUPABASE_URL
const key = process.env.TEST_SUPABASE_KEY ?? 'test'

type User = { db: SupabaseClient; id: string }
async function signUp(name: string): Promise<User> {
  const db = createClient(url!, key, { auth: { persistSession: false } })
  const { data, error } = await db.auth.signUp({
    email: `${name}-${crypto.randomUUID()}@example.com`,
    password: 'password-123',
    options: { data: { full_name: name } },
  })
  if (error) throw error
  return { db, id: data.user!.id }
}
const ok = async <T>(q: PromiseLike<{ data: T; error: unknown }>) => {
  const { data, error } = await q
  if (error) throw new Error(JSON.stringify(error))
  return data as NonNullable<T>
}
const fail = async (q: PromiseLike<{ error: { message: string; code?: string } | null }>) => {
  const { error } = await q
  expect(error).not.toBeNull()
  return `${error!.code} ${error!.message}`
}
const bangkok = new Date(Date.now() + 7 * 3600_000)
const weekday = bangkok.getUTCDay() || 7
const plan = (off = false, drop?: string) => ({
  width: 776, height: 636, objects: [],
  seats: [
    { id: 'a', label: 'A', x: 100, y: 100, r: 0, type: off ? 'off' : 'chair' },
    { id: 'b', label: 'B', x: 200, y: 100, r: 0, type: 'wheelchair' },
    { id: 'z', label: 'Z', x: 300, y: 100, r: 0, type: 'off' },
  ].filter((s) => s.id !== drop),
})

describe.skipIf(!url)('database rules', () => {
  let teacher: User, assistant: User, stranger: User
  const room = crypto.randomUUID(), layout = crypto.randomUUID(), period = crypto.randomUUID()
  const kids = [crypto.randomUUID(), crypto.randomUUID()]
  let session = ''

  beforeAll(async () => {
    ;[teacher, assistant, stranger] = await Promise.all(['teacher', 'assistant', 'stranger'].map(signUp))
    const t = teacher.db
    await ok(t.from('classrooms').insert({ id: room, name: 'ป.2/1' }))
    await ok(t.from('layouts').insert({ id: layout, classroom_id: room, name: 'หลัก' }))
    await ok(t.from('layout_versions').insert({ layout_id: layout, plan: plan() }))
    await ok(t.from('classrooms').update({ default_layout_id: layout }).eq('id', room))
    await ok(t.from('students').insert(kids.map((id, i) => ({ id, classroom_id: room, display_name: `เด็ก ${i}` }))))
    await ok(t.from('periods').insert({ id: period, classroom_id: room, name: 'คณิต', weekday, start_time: '09:00', end_time: '09:50' }))
    const [inv] = await ok(t.from('classroom_invites').insert({ classroom_id: room, role: 'assistant' }).select())
    await ok(assistant.db.rpc('accept_invite', { p_code: inv.code.toLowerCase() }))
    expect(await fail(stranger.db.rpc('accept_invite', { p_code: inv.code }))).toContain('invite_invalid')
  }, 30_000)

  it('creator becomes teacher, invited person becomes assistant', async () => {
    const m = await ok(teacher.db.from('classroom_members').select('user_id, role').eq('classroom_id', room))
    expect(m).toHaveLength(2)
    expect(m).toContainEqual({ user_id: teacher.id, role: 'teacher' })
    expect(m).toContainEqual({ user_id: assistant.id, role: 'assistant' })
  })

  it('opening twice at once yields one session', async () => {
    const ids = await Promise.all([teacher, assistant, teacher, assistant].map((u) => ok(u.db.rpc('open_session', { p_period: period }))))
    expect(new Set(ids).size).toBe(1)
    session = ids[0] as string
  })

  it('refuses to open a period on another weekday', async () => {
    const id = crypto.randomUUID()
    await ok(teacher.db.from('periods').insert({ id, classroom_id: room, name: 'x', weekday: (weekday % 7) + 1, start_time: '09:00', end_time: '09:50' }))
    expect(await fail(teacher.db.rpc('open_session', { p_period: id }))).toContain('not_today')
  })

  it('a non-member sees and changes nothing', async () => {
    const s = stranger.db
    for (const t of ['classrooms', 'classroom_members', 'classroom_invites', 'students', 'layouts', 'layout_versions', 'periods', 'sessions', 'session_staff', 'attendance'])
      expect(await ok(s.from(t).select('*')), t).toEqual([])
    expect(await ok(s.from('profiles').select('user_id'))).toEqual([{ user_id: stranger.id }])
    await fail(s.from('students').insert({ classroom_id: room, display_name: 'x' }))
    await fail(s.from('attendance').insert({ session_id: session, student_id: kids[0], status: 'absent' }))
    await fail(s.rpc('open_session', { p_period: period }))
    await s.from('students').update({ display_name: 'hacked' }).eq('id', kids[0])
    expect((await ok(teacher.db.from('students').select('display_name').eq('id', kids[0]).single())).display_name).toBe('เด็ก 0')
    expect(await ok(s.rpc('student_hours', { p_classroom: room, p_from: '2020-01-01', p_to: '2099-01-01' }))).toEqual([])
  })

  it('signed-out visitors are refused', async () => {
    const anon = createClient(url!, key, { auth: { persistSession: false } })
    await fail(anon.from('students').select('*'))
    await fail(anon.rpc('accept_invite', { p_code: 'x' }))
  })

  it('assistants check attendance but cannot change setup', async () => {
    const a = assistant.db
    await ok(a.from('attendance').insert({ session_id: session, student_id: kids[0], seat_id: 'a', status: 'present' }))
    await fail(a.from('students').insert({ classroom_id: room, display_name: 'x' }))
    await fail(a.from('layout_versions').insert({ layout_id: layout, plan: plan() }))
    await fail(a.from('periods').insert({ classroom_id: room, name: 'x', weekday, start_time: '10:00', end_time: '11:00' }))
    await fail(a.from('classroom_invites').insert({ classroom_id: room, role: 'teacher' }))
    await fail(a.from('classroom_members').insert({ classroom_id: room, user_id: stranger.id, role: 'teacher' }))
    await a.from('classroom_members').delete().eq('user_id', teacher.id)
    expect(await ok(a.from('classroom_members').select('user_id').eq('classroom_id', room))).toHaveLength(2)
  })

  it('protects seats and students from double use', async () => {
    const at = () => teacher.db.from('attendance')
    expect(await fail(at().insert({ session_id: session, student_id: kids[1], seat_id: 'a', status: 'present' }))).toContain('one_student_per_seat')
    expect(await fail(at().insert({ session_id: session, student_id: kids[0], seat_id: 'b', status: 'present' }))).toContain('one_record_per_student')
    expect(await fail(at().insert({ session_id: session, student_id: kids[1], seat_id: 'z', status: 'present' }))).toContain('seat_not_available')
    expect(await fail(at().insert({ session_id: session, student_id: kids[1], seat_id: 'nope', status: 'present' }))).toContain('seat_not_available')
    expect(await fail(at().insert({ session_id: session, student_id: kids[1], status: 'present' }))).toContain('seat_only_when_present')
    expect(await fail(at().insert({ session_id: session, student_id: kids[1], seat_id: 'b', status: 'absent' }))).toContain('seat_only_when_present')
    await fail(at().insert({ session_id: session, student_id: kids[1], status: 'absent', checked_by: assistant.id } as never))
  })

  it('moving a seat keeps the original check-in time and checker', async () => {
    const get = () => ok(teacher.db.from('attendance').select('*').eq('student_id', kids[0]).single())
    const before = await get()
    await ok(teacher.db.from('attendance').update({ seat_id: 'b' }).eq('id', before.id))
    expect(await get()).toEqual({ ...before, seat_id: 'b' })
    expect(before.checked_by).toBe(assistant.id)
  })

  it('a layout edit does not touch the open session, and cannot drop an occupied seat from it', async () => {
    const t = teacher.db
    const old = await ok(t.from('sessions').select('layout_version_id').eq('id', session).single())
    const [v2] = await ok(t.from('layout_versions').insert({ layout_id: layout, plan: plan(false, 'b') }).select())
    expect(v2.version).toBe(2)
    expect(await ok(t.from('sessions').select('layout_version_id').eq('id', session).single())).toEqual(old)
    expect(await fail(t.from('sessions').update({ layout_version_id: v2.id }).eq('id', session))).toContain('seat_in_use')
    const [v3] = await ok(t.from('layout_versions').insert({ layout_id: layout, plan: plan(true) }).select())
    await ok(t.from('sessions').update({ layout_version_id: v3.id }).eq('id', session))
    await fail(t.from('layout_versions').update({ plan: plan() }).eq('id', v3.id))
  })

  it('rejects broken plans', async () => {
    const p = plan()
    p.seats[1].id = 'a'
    expect(await fail(teacher.db.from('layout_versions').insert({ layout_id: layout, plan: p }))).toContain('invalid_plan')
    expect(await fail(teacher.db.from('layout_versions').insert({ layout_id: layout, plan: {} }))).toContain('invalid_plan')
    expect(await fail(teacher.db.from('layout_versions').insert({ layout_id: layout, plan: { objects: [], seats: [{ id: 'q', x: 1, y: 1 }] } }))).toContain('invalid_plan')
  })

  it('photos need consent and the right folder', async () => {
    const st = () => teacher.db.from('students')
    const path = `students/${room}/${kids[0]}/x.jpg`
    expect(await fail(st().update({ photo_path: path }).eq('id', kids[0]))).toContain('photo_needs_consent')
    await fail(st().update({ photo_path: `students/${crypto.randomUUID()}/x.jpg`, photo_consent_at: new Date() }).eq('id', kids[0]))
    await ok(st().update({ photo_path: path, photo_consent_at: new Date() }).eq('id', kids[0]))
    await fail(assistant.db.from('profiles').update({ photo_path: `staff/${teacher.id}/x.jpg` }).eq('user_id', assistant.id))
  })

  it('closes only when everyone is checked, then locks, and counts hours', async () => {
    const t = teacher.db
    const close = (u: User, is_open: boolean) => u.db.from('sessions').update({ is_open }).eq('id', session)
    const range = { p_classroom: room, p_from: '2020-01-01', p_to: '2099-01-01' }
    expect(await fail(close(teacher, false))).toContain('still_pending')
    await ok(t.from('attendance').insert({ session_id: session, student_id: kids[1], status: 'leave' }))
    expect(await ok(t.rpc('student_hours', range))).toEqual([])
    await ok(close(assistant, false))
    expect(await fail(t.from('attendance').update({ status: 'absent' }).eq('student_id', kids[1]))).toContain('session_closed')
    expect(await fail(t.from('attendance').delete().eq('student_id', kids[1]))).toContain('session_closed')

    const s = await ok(t.rpc('student_hours', range))
    expect(s).toContainEqual({ student_id: kids[0], present: 1, absent: 0, on_leave: 0, scheduled_min: 50, actual_min: 0 })
    expect(s).toContainEqual({ student_id: kids[1], present: 0, absent: 0, on_leave: 1, scheduled_min: 0, actual_min: 0 })
    const staff = await ok(t.rpc('staff_hours', range))
    expect(staff).toHaveLength(1) // whichever of the two opened it first
    expect(staff[0]).toMatchObject({ taught: 1, scheduled_min: 50 })

    expect(await fail(close(assistant, true))).toContain('teacher_only')
    await ok(close(teacher, true))
    await ok(t.from('session_staff').upsert({ session_id: session, user_id: assistant.id }, { ignoreDuplicates: true }))
    await ok(t.from('session_staff').upsert({ session_id: session, user_id: teacher.id }, { ignoreDuplicates: true }))
    expect(await fail(t.from('session_staff').insert({ session_id: session, user_id: stranger.id }))).toContain('not_a_member')
    await ok(close(teacher, false))
    expect(await ok(t.rpc('staff_hours', range))).toHaveLength(2)
  })

  it('later timetable edits do not change recorded hours', async () => {
    await ok(teacher.db.from('periods').update({ end_time: '12:00', name: 'ใหม่' }).eq('id', period))
    const s = await ok(teacher.db.from('sessions').select('period_name, planned_end').eq('id', session).single())
    expect(s).toEqual({ period_name: 'คณิต', planned_end: '09:50:00' })
  })

  it('the last teacher cannot leave, and a leaver keeps their hours', async () => {
    const leave = (u: User) => u.db.from('classroom_members').delete().eq('classroom_id', room).eq('user_id', u.id)
    expect(await fail(leave(teacher))).toContain('last_teacher')
    await ok(leave(assistant))
    expect(await ok(assistant.db.from('students').select('id'))).toEqual([])
    const hours = await ok(teacher.db.rpc('staff_hours', { p_classroom: room, p_from: '2020-01-01', p_to: '2099-01-01' }))
    expect(hours.map((h: { user_id: string }) => h.user_id)).toContain(assistant.id)
    expect(await ok(teacher.db.from('profiles').select('user_id').eq('user_id', assistant.id))).toHaveLength(1)
  })
})
