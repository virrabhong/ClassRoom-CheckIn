import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApp } from '../app'
import { ErrorLine, Loading, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import { bangkokNow, thaiDate } from '../lib/time'
import type { Session } from '../lib/types'

export function useNow(every = 30_000) {
  const [now, set] = useState(bangkokNow)
  useEffect(() => {
    const tick = () => set(bangkokNow())
    const t = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [every])
  return now
}

export function Overview() {
  const { room, profile, classrooms, pickRoom, teacher } = useApp()
  const { date, weekday, minutes } = useNow()
  const go = useNavigate()
  const { busy, error, act } = useAction()
  const { data, error: loadError, reload } = useLoad(async () => {
    const [periods, sessions, students] = await Promise.all([api.periods(room.id), api.sessions(room.id, date), api.students(room.id)])
    return { periods: periods.filter((p) => p.weekday === weekday), sessions, active: students.filter((s) => s.active) }
  }, [room.id, date])
  if (!data) return <Loading error={loadError} retry={reload} />

  const { active, sessions } = data
  const today = sessions.filter((s) => s.date === date), left = sessions.filter((s) => s.date < date)
  // A period removed from the timetable after it was opened today still shows.
  const rows = [
    ...data.periods.map((p) => ({ key: p.id, name: p.name, start: p.start_time, end: p.end_time, s: today.find((s) => s.period_id === p.id) })),
    ...today.filter((s) => !data.periods.some((p) => p.id === s.period_id)).map((s) => ({ key: s.id, name: s.period_name, start: s.planned_start, end: s.planned_end, s })),
  ].sort((a, b) => a.start.localeCompare(b.start))
  const done = today.filter((s) => !s.is_open).length
  const checked = (s?: Session) => (s ? (s.is_open ? active.filter((k) => s.attendance.some((a) => a.student_id === k.id)).length : s.attendance.length) : 0)
  const total = (s?: Session) => (s && !s.is_open ? s.attendance.length : active.length)

  return (
    <main className="content">
      <header className="top">
        <div><h1>สวัสดี {profile.nickname || profile.display_name}</h1><p>{thaiDate(date)}</p></div>
        {classrooms.length > 1
          ? <label className="inline">ห้อง<select value={room.id} onChange={(e) => pickRoom(e.target.value)}>{classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          : <p className="tag">ห้อง {room.name}</p>}
      </header>
      <dl className="stats">
        <div className="sage"><dd>{active.length}</dd><dt>นักเรียนทั้งหมด</dt></div>
        <div className="lav"><dd>{rows.length}</dd><dt>คาบวันนี้</dt></div>
        <div className="pink"><dd>{done}</dd><dt>เช็คเสร็จแล้ว</dt></div>
        <div className="butter"><dd>{rows.length - done}</dd><dt>ยังค้าง</dt></div>
      </dl>
      <ErrorLine text={error ?? loadError} />
      {!active.length && <p className="note">ห้องนี้ยังไม่มีนักเรียน {teacher && <Link to="/students">เพิ่มนักเรียน</Link>}</p>}
      <h2>คาบเรียนวันนี้</h2>
      {!rows.length && <p className="empty">วันนี้ไม่มีคาบเรียน {teacher && <Link to="/schedule">จัดตารางคาบ</Link>}</p>}
      <ul className="periods">
        {rows.map(({ key, name, start, end, s }) => {
          const n = checked(s), t = total(s), current = `${start}` <= clock(minutes) && clock(minutes) < end
          return (
            <li key={key} className={current ? 'now' : ''}>
              <div className="when"><b>{start}</b><span>ถึง {end}</span></div>
              <div className="what"><h3>{name}</h3>{current && <p>คาบปัจจุบัน</p>}</div>
              <div className="progress"><span>เช็คแล้ว {n} จาก {t} คน</span><i aria-hidden="true"><i style={{ width: `${t ? (n / t) * 100 : 0}%` }} /></i></div>
              <span className={`badge ${!s ? '' : s.is_open ? 'butter' : 'sage'}`}>{!s ? 'ยังไม่เริ่ม' : s.is_open ? 'กำลังเช็ค' : 'เสร็จแล้ว'}</span>
              {s ? <Link className={s.is_open ? 'btn primary' : 'btn'} to={`/attendance/${s.id}`}>{s.is_open ? 'เช็คชื่อต่อ' : 'ดูผล'}</Link>
                : <button className="btn" disabled={busy || !active.length} onClick={() => act(async () => go(`/attendance/${await api.openSession(key)}`))}>เปิดคาบ</button>}
            </li>
          )
        })}
      </ul>
      {left.length > 0 && <>
        <h2>คาบก่อนหน้าที่ยังไม่จบ</h2>
        <p className="hint">คาบเหล่านี้ยังไม่ถูกนับชั่วโมง จนกว่าจะกดจบการเช็คชื่อ</p>
        <ul className="periods">{left.map((s) => (
          <li key={s.id}><div className="when"><b>{s.planned_start}</b><span>ถึง {s.planned_end}</span></div>
            <div className="what"><h3>{s.period_name}</h3><p>{thaiDate(s.date)}</p></div>
            <Link className="btn" to={`/attendance/${s.id}`}>เปิดดู</Link></li>
        ))}</ul>
      </>}
    </main>
  )
}
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
