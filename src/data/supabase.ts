import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Attendance, Layout, Member, Period, Plan, Session } from '../lib/types'
import { hhmm } from '../lib/time'
import type { Api } from './api'

async function ok<R extends { data: unknown; error: unknown }>(q: PromiseLike<R>) {
  const { data, error } = await q
  if (error) throw error
  return data as NonNullable<R['data']>
}

const SESSION = 'id, period_id, date, period_name, planned_start, planned_end, alert_after_min, is_open, attendance(student_id, seat_id, status)'
const times = <T extends Session>(s: T): T => ({ ...s, planned_start: hhmm(s.planned_start), planned_end: hhmm(s.planned_end) })

export function supabaseApi(url: string, key: string): Api {
  const db: SupabaseClient = createClient(url, key, { auth: { flowType: 'pkce' } })
  const urls = new Map<string, { url: string; until: number }>()

  return {
    onUser(cb) {
      let recovery = false
      const { data } = db.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') recovery = true
        if (event === 'USER_UPDATED' || event === 'SIGNED_OUT') recovery = false
        cb(session?.user.id ?? null, recovery)
      })
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) { await ok(db.auth.signInWithPassword({ email, password })) },
    async signUp(name, email, password) {
      const data = await ok(db.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: location.origin } }))
      return data.session ? 'ok' : 'confirm'
    },
    async signInWithGoogle() { await ok(db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })) },
    async forgotPassword(email) { await ok(db.auth.resetPasswordForEmail(email, { redirectTo: location.origin })) },
    async setPassword(password) { await ok(db.auth.updateUser({ password })) },
    async signOut() {
      const { error } = await db.auth.signOut({ scope: 'local' })
      if (error) throw error
    },

    async me(userId) {
      const [profile, rows] = await Promise.all([
        ok(db.from('profiles').select('user_id, display_name, nickname, avatar_key, photo_path').eq('user_id', userId).single()),
        ok(db.from('classroom_members').select('role, classroom:classrooms(id, name, default_layout_id)').eq('user_id', userId).order('created_at')),
      ])
      return { profile, classrooms: rows.map((r) => ({ ...(r.classroom as never as object), role: r.role }) as never) }
    },
    async saveProfile({ user_id, ...p }) { await ok(db.from('profiles').update(p).eq('user_id', user_id)) },

    async createClassroom(name, plan) {
      const id = crypto.randomUUID()
      await ok(db.from('classrooms').insert({ id, name }))
      await this.saveLayout({ id, name, default_layout_id: null, role: 'teacher' }, { name: 'ผังที่ 1', plan })
      return id
    },
    async renameClassroom(id, name) { await ok(db.from('classrooms').update({ name }).eq('id', id)) },
    async members(classroom) {
      const rows = await ok(db.from('classroom_members')
        .select('user_id, role, profile:profiles(user_id, display_name, nickname, avatar_key, photo_path)')
        .eq('classroom_id', classroom).order('created_at'))
      return rows as never as Member[]
    },
    async removeMember(classroom, user) {
      await ok(db.from('classroom_members').delete().eq('classroom_id', classroom).eq('user_id', user))
    },
    async invites(classroom) {
      return ok(db.from('classroom_invites').select('code, role, expires_at').eq('classroom_id', classroom)
        .is('used_at', null).gt('expires_at', new Date().toISOString()).order('expires_at'))
    },
    async createInvite(classroom, role) { await ok(db.from('classroom_invites').insert({ classroom_id: classroom, role })) },
    async revokeInvite(code) { await ok(db.from('classroom_invites').delete().eq('code', code)) },
    async acceptInvite(code) { return ok(db.rpc('accept_invite', { p_code: code })) },

    async students(classroom) {
      return ok(db.from('students')
        .select('id, display_name, nickname, avatar_key, photo_path, photo_consent_at, uses_wheelchair, active')
        .eq('classroom_id', classroom).order('display_name'))
    },
    async saveStudent(classroom, { id, ...s }) {
      await ok(id ? db.from('students').update(s).eq('id', id) : db.from('students').insert({ ...s, classroom_id: classroom }))
    },
    async addStudents(classroom, list) {
      await ok(db.from('students').insert(list.map(({ id: _, ...s }) => ({ ...s, classroom_id: classroom }))))
    },

    async layouts(classroom) {
      const rows = await ok(db.from('layouts').select('id, name, versions:layout_versions(id, version, plan)')
        .eq('classroom_id', classroom).is('archived_at', null).order('created_at')
        .order('version', { referencedTable: 'layout_versions', ascending: false }).limit(1, { referencedTable: 'layout_versions' }))
      return rows.filter((r) => r.versions.length).map((r): Layout => ({
        id: r.id, name: r.name, version_id: r.versions[0].id, version: r.versions[0].version, plan: r.versions[0].plan as Plan,
      }))
    },
    async saveLayout(classroom, l) {
      const id = l.id ?? crypto.randomUUID()
      if (l.id) await ok(db.from('layouts').update({ name: l.name }).eq('id', id))
      else await ok(db.from('layouts').insert({ id, classroom_id: classroom.id, name: l.name }))
      await ok(db.from('layout_versions').insert({ layout_id: id, plan: l.plan }))
      if (!classroom.default_layout_id) await this.setDefaultLayout(classroom.id, id)
    },
    async archiveLayout(id) { await ok(db.from('layouts').update({ archived_at: new Date().toISOString() }).eq('id', id)) },
    async setDefaultLayout(classroom, layout) {
      await ok(db.from('classrooms').update({ default_layout_id: layout }).eq('id', classroom))
    },

    async periods(classroom) {
      const rows = await ok(db.from('periods')
        .select('id, name, weekday, start_time, end_time, alert_after_min, layout_id, teacher_id')
        .eq('classroom_id', classroom).is('archived_at', null).order('start_time'))
      return rows.map((p): Period => ({ ...p, start_time: hhmm(p.start_time), end_time: hhmm(p.end_time) }))
    },
    async savePeriod(classroom, { id, ...p }) {
      await ok(id ? db.from('periods').update(p).eq('id', id) : db.from('periods').insert({ ...p, classroom_id: classroom }))
    },
    async archivePeriod(id) { await ok(db.from('periods').update({ archived_at: new Date().toISOString() }).eq('id', id)) },

    async openSession(period) { return ok(db.rpc('open_session', { p_period: period })) },
    async sessions(classroom, date) {
      const rows = await ok(db.from('sessions').select(SESSION).eq('classroom_id', classroom)
        .or(`date.eq.${date},is_open.eq.true`).order('date').order('planned_start'))
      return (rows as Session[]).map(times)
    },
    async session(id) {
      const row = await ok(db.from('sessions')
        .select(`${SESSION}, layout_version_id, version:layout_versions(layout_id, plan), staff:session_staff(user_id, role)`)
        .eq('id', id).single())
      const { version, ...s } = row as never as Session & { version: { layout_id: string; plan: Plan } }
      return times({ ...s, ...version } as never)
    },
    async check(session, a, isNew) {
      if (isNew) { await ok(db.from('attendance').insert({ session_id: session, ...a })); return }
      const { student_id, ...change } = a as Attendance
      const rows = await ok(db.from('attendance').update(change).eq('session_id', session).eq('student_id', student_id).select('id'))
      if (!rows.length) throw new Error('record_changed')
    },
    async uncheck(session, student) {
      await ok(db.from('attendance').delete().eq('session_id', session).eq('student_id', student))
    },
    async setSessionOpen(session, open) { await ok(db.from('sessions').update({ is_open: open }).eq('id', session)) },
    async useLayoutVersion(session, version) { await ok(db.from('sessions').update({ layout_version_id: version }).eq('id', session)) },
    async setTaught(session, user, taught) {
      await ok(taught
        ? db.from('session_staff').insert({ session_id: session, user_id: user })
        : db.from('session_staff').delete().eq('session_id', session).eq('user_id', user))
    },

    async hours(classroom, from, to) {
      const args = { p_classroom: classroom, p_from: from, p_to: to }
      const [students, staff] = await Promise.all([ok(db.rpc('student_hours', args)), ok(db.rpc('staff_hours', args))])
      return { students, staff }
    },

    async uploadPhoto(folder, jpeg) {
      const path = `${folder}/${crypto.randomUUID()}.jpg`
      await ok(db.storage.from('photos').upload(path, jpeg, { contentType: 'image/jpeg' }))
      return path
    },
    async removePhoto(path) { await ok(db.storage.from('photos').remove([path])) },
    async photoUrl(path) {
      const hit = urls.get(path)
      if (hit && hit.until > Date.now()) return hit.url
      const { data } = await db.storage.from('photos').createSignedUrl(path, 3600)
      if (!data) return null
      urls.set(path, { url: data.signedUrl, until: Date.now() + 3000_000 })
      return data.signedUrl
    },
  }
}
