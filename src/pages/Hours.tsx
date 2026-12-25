import { useState } from 'react'
import { useApp } from '../app'
import { Avatar } from '../components/Avatar'
import { ErrorLine, Loading, useLoad } from '../components/ui'
import { api } from '../data'
import { bangkokNow, duration, monthRange } from '../lib/time'
import type { StaffHours, StudentHours } from '../lib/types'

/** The one place that decides which stored minutes count as an hour taught or attended. */
const counted = (h: StudentHours | StaffHours) => h.scheduled_min

export function Hours() {
  const { room } = useApp()
  const today = bangkokNow().date
  const [range, setRange] = useState(() => monthRange(today))
  const valid = !!range.from && !!range.to && range.from <= range.to
  const { data, error, reload } = useLoad(async () => {
    const [students, members, hours, sessions] = await Promise.all([api.students(room.id), api.members(room.id),
      valid ? api.hours(room.id, range.from, range.to) : { students: [], staff: [] }, api.sessions(room.id, today)])
    return { students, members, hours, open: sessions.filter((s) => s.is_open && s.date >= range.from && s.date <= range.to).length }
  }, [room.id, range.from, range.to])
  const isMonth = (back: number) => { const m = monthRange(today, back); return m.from === range.from && m.to === range.to }
  return (
    <main className="content">
      <header className="top"><div><h1>ชั่วโมงเรียนและชั่วโมงสอน</h1><p>ห้อง {room.name}</p></div></header>
      <div className="filters">
        <div className="seg" role="group" aria-label="ช่วงเวลา"><button aria-pressed={isMonth(0)} onClick={() => setRange(monthRange(today))}>เดือนนี้</button><button aria-pressed={isMonth(1)} onClick={() => setRange(monthRange(today, 1))}>เดือนก่อน</button></div>
        <label className="inline">ตั้งแต่<input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label className="inline">ถึง<input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
      </div>
      {!valid && <p className="error" role="alert">วันเริ่มต้องไม่เกินวันสิ้นสุด</p>}
      {!data ? <Loading error={error} retry={reload} /> : <Tables data={data} error={error} />}
    </main>
  )
}

function Tables({ data, error }: { error?: string; data: { students: Awaited<ReturnType<typeof api.students>>; members: Awaited<ReturnType<typeof api.members>>; hours: Awaited<ReturnType<typeof api.hours>>; open: number } }) {
  const { hours, open } = data
  const kids = data.students.map((s) => ({ s, h: hours.students.find((h) => h.student_id === s.id) })).filter((x) => x.s.active || x.h)
  const staff = [
    ...data.members.map((m) => ({ id: m.user_id, role: m.role, p: m.profile as { display_name: string; nickname: string | null; avatar_key: string | null; photo_path: string | null }, h: hours.staff.find((h) => h.user_id === m.user_id && h.role === m.role) })),
    ...hours.staff.filter((h) => !data.members.some((m) => m.user_id === h.user_id && m.role === h.role))
      .map((h) => ({ id: h.user_id, role: h.role, p: { display_name: 'ผู้ที่ออกจากห้องแล้ว', nickname: null, avatar_key: null, photo_path: null }, h })),
  ]
  return <>
    <ErrorLine text={error} />
    <p className="hint">นับตามความยาวคาบในตาราง เฉพาะคาบที่กดจบการเช็คชื่อแล้ว นักเรียนนับเมื่อมาเรียน ครูนับเมื่อถูกระบุเป็นผู้สอนของคาบ</p>
    {open > 0 && <p className="note">มี {open} คาบในช่วงนี้ที่ยังไม่จบการเช็คชื่อ จึงยังไม่ถูกนับ</p>}
    <h2>ครูและครูพี่เลี้ยง</h2>
    <div className="table-box"><table><thead><tr><th>ชื่อ</th><th className="n">คาบ</th><th className="n">ชั่วโมงสอน</th></tr></thead>
      <tbody>{staff.map(({ id, role, p, h }) => <tr key={id + role}><th scope="row"><span className="cell"><Avatar who={p} size={36} /><span>{p.nickname || p.display_name}<small>{role === 'teacher' ? 'ครู' : 'ครูพี่เลี้ยง'}</small></span></span></th>
        <td className="n">{h?.taught ?? 0}</td><td className="n"><b>{duration(h ? counted(h) : 0)}</b></td></tr>)}</tbody></table></div>
    <h2>นักเรียน</h2>
    <div className="table-box"><table><thead><tr><th>ชื่อ</th><th className="n">มา</th><th className="n">ขาด</th><th className="n">ลา</th><th className="n">ชั่วโมงเรียน</th></tr></thead>
      <tbody>{kids.map(({ s, h }) => <tr key={s.id}><th scope="row"><span className="cell"><Avatar who={s} size={36} /><span>{s.nickname || s.display_name}</span></span></th>
        <td className="n">{h?.present ?? 0}</td><td className="n">{h?.absent ?? 0}</td><td className="n">{h?.on_leave ?? 0}</td><td className="n"><b>{duration(h ? counted(h) : 0)}</b></td></tr>)}</tbody></table></div>
  </>
}
