import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useApp } from '../app'
import { Avatar } from '../components/Avatar'
import { RoomView, SeatArt, seatStyle, ZoomBar } from '../components/Room'
import { ErrorLine, Loading, Modal, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import { errorText } from '../lib/errors'
import { SEAT_NAME } from '../lib/plan'
import { duration, thaiDate, toMinutes } from '../lib/time'
import type { Attendance as Rec, Layout, Member, SeatType, SessionDetail, Status, Student } from '../lib/types'
import { useNow } from './Overview'

/** Menu entry: goes to the open session of the current period, else today's list. */
export function CurrentSession() {
  const { room } = useApp()
  const { date } = useNow()
  const { data, error, reload } = useLoad(() => api.sessions(room.id, date), [room.id, date])
  if (!data) return <Loading error={error} retry={reload} />
  const open = data.filter((s) => s.is_open && s.date === date).at(-1)
  return <Navigate to={open ? `/attendance/${open.id}` : '/'} replace />
}

type Data = { session: SessionDetail; students: Student[]; members: Member[]; layouts: Layout[] }

export function Attendance() {
  const { id } = useParams()
  const { room } = useApp()
  const load = useLoad(async (): Promise<Data> => {
    const [session, students, members, layouts] = await Promise.all([api.session(id!), api.students(room.id), api.members(room.id), api.layouts(room.id)])
    return { session, students, members, layouts }
  }, [id, room.id])
  if (!load.data) return <Loading error={load.error} retry={load.reload} />
  return <Live key={id} data={load.data} reload={load.reload} />
}

type Pick = { kind: 'student' | 'seat' | 'menu'; id: string } | null
const nickOf = (s: Student) => s.nickname || s.display_name

function Live({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const { teacher, room } = useApp()
  const { session, members, layouts } = data
  const { plan } = session
  const now = useNow()
  const [recs, setRecs] = useState(() => new Map(session.attendance.map((a) => [a.student_id, a])))
  const [pick, setPick] = useState<Pick>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [staffOpen, setStaffOpen] = useState(false)
  const action = useAction()
  const busy = useRef(new Set<string>())

  // Fresh server data replaces the screen, except while a tap is still being saved.
  useEffect(() => { if (!busy.current.size) setRecs(new Map(session.attendance.map((a) => [a.student_id, a]))) }, [session])
  const sync = useCallback(async () => {
    if (busy.current.size) return
    await reload()
  }, [reload])
  useEffect(() => {
    if (!session.is_open) return
    const t = setInterval(() => { if (!document.hidden) sync() }, 30_000)
    const wake = () => { if (!document.hidden) sync() }
    document.addEventListener('visibilitychange', wake)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake) }
  }, [sync, session.is_open])

  // Deactivated students stay visible only where they already have a record.
  const students = useMemo(() => data.students.filter((s) => (session.is_open && s.active) || recs.has(s.id)), [data.students, recs, session.is_open])
  const byId = new Map(students.map((s) => [s.id, s]))
  const bySeat = new Map([...recs.values()].filter((r) => r.seat_id).map((r) => [r.seat_id!, r.student_id]))
  const pending = students.filter((s) => !recs.has(s.id))
  const away = students.filter((s) => { const r = recs.get(s.id); return r && r.status !== 'present' })
  const present = students.length - pending.length - away.length
  const seatOf = (id: string) => plan.seats.find((s) => s.id === id)

  /** Shows the change at once, then saves it; puts the old state back if saving fails. */
  const put = async (student: string, next: { status: Status; seat_id: string | null } | null) => {
    if (busy.current.has(student)) return
    const before = recs.get(student)
    const show = (r?: Rec) => setRecs((m) => { const c = new Map(m); if (r) c.set(student, r); else c.delete(student); return c })
    busy.current.add(student)
    setPick(null); setMessage(null)
    show(next ? { student_id: student, ...next } : undefined)
    let failed: string | null = null
    try {
      if (next) await api.check(session.id, { student_id: student, ...next }, !before)
      else await api.uncheck(session.id, student)
    } catch (e) { failed = errorText(e); show(before) }
    busy.current.delete(student)
    if (failed) setMessage(failed)
    await sync() // also discards any older load still on its way
  }

  const tapSeat = (seat: string) => {
    if (!session.is_open) return
    const who = bySeat.get(seat)
    if (pick?.kind === 'student') {
      if (who && who !== pick.id) return setMessage(`${nickOf(byId.get(who)!)} นั่งที่นี่อยู่แล้ว เลือกที่นั่งอื่น`)
      if (who === pick.id) return setPick(null)
      return void put(pick.id, { status: 'present', seat_id: seat })
    }
    setMessage(null)
    const kind = who ? 'menu' : 'seat'
    setPick(pick?.kind === kind && pick.id === seat ? null : { kind, id: seat })
  }
  const tapStudent = (id: string) => {
    if (pick?.kind === 'seat') return void put(id, { status: 'present', seat_id: pick.id })
    setMessage(null)
    setPick(pick?.kind === 'student' && pick.id === id ? null : { kind: 'student', id })
  }
  const cancel = () => { setPick(null); setMessage(null) }

  const chosen = pick?.kind === 'student' ? byId.get(pick.id) : undefined
  const menuSeat = pick?.kind === 'menu' ? seatOf(pick.id) : undefined
  const menuKid = menuSeat && byId.get(bySeat.get(menuSeat.id) ?? '')
  const names = pending.map(nickOf).join(', ')
  const late = now.date > session.date || now.minutes >= toMinutes(session.planned_start) + session.alert_after_min
  const passed = now.minutes - toMinutes(session.planned_start)
  const timing = now.date !== session.date ? '' : passed < 0 ? ` · อีก ${duration(-passed)}จะเริ่ม`
    : now.minutes < toMinutes(session.planned_end) ? ` · ผ่านไป ${duration(passed)}` : ' · เลยเวลาจบคาบแล้ว'

  let tone = 'sage', title = '', text = ''
  if (message) { tone = 'pink'; title = message }
  else if (chosen) { title = nickOf(chosen); text = recs.has(chosen.id) ? 'แตะที่นั่งใหม่บนผัง' : chosen.uses_wheelchair ? 'แตะที่นั่ง ช่องวีลแชร์ที่ว่างมีกรอบเหลือง' : 'แตะที่นั่งว่างบนผัง' }
  else if (pick?.kind === 'seat') { title = seatOf(pick.id)?.label ?? ''; text = 'แตะชื่อนักเรียนในรายชื่อ' }
  else if (!session.is_open) { title = 'จบการเช็คชื่อแล้ว'; text = `มาเรียน ${present} คน ขาด / ลา ${away.length} คน` }
  else if (!pending.length) { title = 'เช็คครบทุกคนแล้ว'; text = 'กดจบการเช็คชื่อได้เลย' }
  else if (late) { tone = 'butter'; title = `เลยเวลาแจ้งเตือน ยังไม่เช็ค ${pending.length} คน:`; text = names }
  else { title = 'แตะชื่อนักเรียน แล้วแตะที่นั่ง'; text = 'หรือแตะที่นั่งก่อนก็ได้' }

  const newest = layouts.find((l) => l.id === session.layout_id)
  const stale = session.is_open && newest && newest.version_id !== session.layout_version_id
  const taught = session.staff.map((s) => members.find((m) => m.user_id === s.user_id)?.profile).filter((p) => !!p)

  return (
    <main className="attend">
      <header className="attend-head">
        <div>
          <h1>{session.period_name} · ห้อง {room.name}</h1>
          <p>{thaiDate(session.date)} · {session.planned_start} ถึง {session.planned_end}{timing}</p>
          <p className="taught">ผู้สอน: {taught.map((p) => p.nickname || p.display_name).join(', ') || 'ยังไม่ระบุ'}
            {session.is_open && <button className="link" onClick={() => setStaffOpen(true)}>แก้ผู้สอน</button>}</p>
        </div>
        <dl className="counts">
          <div className="solid"><dd>{present}</dd><dt>มาเรียน</dt></div>
          <div className="butter"><dd>{pending.length}</dd><dt>ยังไม่เช็ค</dt></div>
          <div className="plain"><dd>{away.length}</dd><dt>ขาด / ลา</dt></div>
        </dl>
      </header>
      <div className={`strip ${tone}`} role="status">
        <span><b>{title}</b> {text}</span>
        {chosen && !recs.has(chosen.id) && <>
          <button className="btn" onClick={() => put(chosen.id, { status: 'absent', seat_id: null })}>ขาด</button>
          <button className="btn" onClick={() => put(chosen.id, { status: 'leave', seat_id: null })}>ลา</button></>}
        {(chosen || pick?.kind === 'seat' || message) && <button className="link" onClick={cancel}>{message && !pick ? 'ปิด' : 'ยกเลิก'}</button>}
        {stale && !pick && !message && <button className="link" disabled={action.busy}
          onClick={async () => { if (await action.act(() => api.useLayoutVersion(session.id, newest.version_id))) await reload() }}>ผังถูกแก้แล้ว ใช้ผังล่าสุด</button>}
      </div>
      <ErrorLine text={action.error} />
      <div className="attend-body">
        <RoomView plan={plan} zoom={zoom} label="ผังห้องเรียน">
          {plan.seats.map((s) => {
            const who = byId.get(bySeat.get(s.id) ?? ''), off = s.type === 'off'
            const hot = pick && pick.kind !== 'student' && pick.id === s.id
            const fits = chosen && !who && !off && (!chosen.uses_wheelchair || s.type === 'wheelchair')
            return (
              <button key={s.id} type="button" className={`seat${hot ? ' hot' : fits ? ' fits' : ''}`} style={seatStyle(s)} disabled={off}
                onClick={() => tapSeat(s.id)} aria-label={`${s.label} ${SEAT_NAME[s.type]}${off ? '' : who ? ` ${nickOf(who)} มาเรียน` : ' ว่าง'}`}>
                <SeatArt type={s.type} r={s.r} busy={!!who} />
                {who && <><Avatar who={who} size={38} /><span className="who">{nickOf(who)}</span></>}
              </button>
            )
          })}
        </RoomView>
        <aside className="roster" aria-label="รายชื่อนักเรียน">
          <div className="panel-head"><h2>{session.is_open ? `ยังไม่เช็คชื่อ (${pending.length})` : `มาเรียน (${present})`}</h2><ZoomBar zoom={zoom} onZoom={setZoom} /></div>
          <div className="roster-list">
            <div className="kids">
              {session.is_open && pending.map((s) => (
                <button key={s.id} type="button" className="kid" aria-pressed={chosen?.id === s.id} onClick={() => tapStudent(s.id)}>
                  <Avatar who={s} size={40} />
                  <span><b>{nickOf(s)}</b>{s.nickname && <small>{s.display_name}</small>}{s.uses_wheelchair && <small className="wheel">ใช้วีลแชร์</small>}</span>
                </button>
              ))}
            </div>
            {away.length > 0 && <>
              <h2>ขาด / ลา ({away.length})</h2>
              {away.map((s) => (
                <div key={s.id} className="away"><Avatar who={s} size={32} /><span><b>{nickOf(s)}</b> · {recs.get(s.id)!.status === 'absent' ? 'ขาด' : 'ลา'}</span>
                  {session.is_open && <button className="link" aria-label={`คืนชื่อ ${nickOf(s)}`} onClick={() => put(s.id, null)}>คืนชื่อ</button>}</div>
              ))}</>}
          </div>
          <Legend />
          {session.is_open
            ? <button className="btn primary big" disabled={action.busy} onClick={async () => {
              if (pending.length) { setPick(null); return setMessage(`ยังจบไม่ได้ เหลือ ${pending.length} คนที่ยังไม่เช็ค`) }
              if (await action.act(() => api.setSessionOpen(session.id, false))) cancel()
              await reload()
            }}>จบการเช็คชื่อ</button>
            : <div className="stack tight">
              {teacher && <button className="btn" disabled={action.busy} onClick={async () => { if (await action.act(() => api.setSessionOpen(session.id, true))) await reload() }}>เปิดให้แก้ไข</button>}
              <Link className="btn primary" to="/">กลับภาพรวม</Link></div>}
        </aside>
      </div>
      {menuSeat && menuKid && (
        <Modal title={`${nickOf(menuKid)} · ${menuSeat.label}`} onClose={cancel}>
          <div className="choices">
            <button className="btn" onClick={() => setPick({ kind: 'student', id: menuKid.id })}>ย้ายที่นั่ง</button>
            <button className="btn" onClick={() => put(menuKid.id, null)}>คืนเข้ารายชื่อ</button>
            <button className="btn" onClick={() => put(menuKid.id, { status: 'absent', seat_id: null })}>ขาด</button>
            <button className="btn" onClick={() => put(menuKid.id, { status: 'leave', seat_id: null })}>ลา</button>
          </div>
        </Modal>
      )}
      {staffOpen && <Staff session={session} members={members} reload={reload} onClose={() => setStaffOpen(false)} />}
    </main>
  )
}

function Staff({ session, members, reload, onClose }: { session: SessionDetail; members: Member[]; reload: () => Promise<void>; onClose: () => void }) {
  const { busy, error, act } = useAction()
  return (
    <Modal title="ผู้สอนคาบนี้" onClose={onClose}>
      <div className="stack">
        <p className="hint">คนที่เลือกจะได้นับชั่วโมงสอนของคาบนี้</p>
        {members.map((m) => {
          const on = session.staff.some((s) => s.user_id === m.user_id)
          return (
            <label key={m.user_id} className="person"><input type="checkbox" checked={on} disabled={busy}
              onChange={() => act(async () => { await api.setTaught(session.id, m.user_id, !on); await reload() })} />
              <Avatar who={m.profile} /><span><b>{m.profile.nickname || m.profile.display_name}</b><small>{m.role === 'teacher' ? 'ครู' : 'ครูพี่เลี้ยง'}</small></span></label>
          )
        })}
        <ErrorLine text={error} />
        <button className="btn primary" onClick={onClose}>เสร็จ</button>
      </div>
    </Modal>
  )
}

const Legend = () => (
  <div className="legend" role="group" aria-label="ชนิดที่นั่ง">
    {(['chair', 'wheelchair', 'floor', 'off'] as SeatType[]).map((t) => <span key={t}><SeatArt type={t} />{{ chair: 'เก้าอี้', wheelchair: 'วีลแชร์', floor: 'นั่งพื้น', off: 'ปิด' }[t]}</span>)}
  </div>
)
