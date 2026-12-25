import { useState } from 'react'
import { useApp } from '../app'
import { Confirm, ErrorLine, Loading, Modal, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import { DAYS, toMinutes } from '../lib/time'
import type { Layout, Member, Period, PeriodInput } from '../lib/types'

type Data = { periods: Period[]; layouts: Layout[]; members: Member[] }

export function Schedule() {
  const { room, teacher } = useApp()
  const { data, error, reload } = useLoad(async (): Promise<Data> => {
    const [periods, layouts, members] = await Promise.all([api.periods(room.id), api.layouts(room.id), api.members(room.id)])
    return { periods, layouts, members }
  }, [room.id])
  const [edit, setEdit] = useState<PeriodInput | null>(null)
  if (!data) return <Loading error={error} retry={reload} />
  const blank = (weekday: number): PeriodInput => ({ name: '', weekday, start_time: '09:00', end_time: '09:50', alert_after_min: 10, layout_id: null, teacher_id: null })
  const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d < 6 || data.periods.some((p) => p.weekday === d))
  const who = (id: string | null) => { const p = data.members.find((m) => m.user_id === id)?.profile; return p && (p.nickname || p.display_name) }
  return (
    <main className="content">
      <header className="top"><div><h1>ตารางคาบ ห้อง {room.name}</h1><p>ทั้งสัปดาห์ {data.periods.length} คาบ</p></div>
        {teacher && <button className="btn primary" onClick={() => setEdit(blank(1))}>เพิ่มคาบ</button>}</header>
      <ErrorLine text={error} />
      <div className="week" style={{ '--days': days.length } as never}>
        {days.map((d) => (
          <section key={d}>
            <h2>{DAYS[d]}</h2>
            {data.periods.filter((p) => p.weekday === d).map((p) => {
              const body = <><b>{p.start_time} ถึง {p.end_time}</b><span>{p.name}</span>{who(p.teacher_id) && <small>{who(p.teacher_id)}</small>}{p.layout_id && <small>ผัง: {data.layouts.find((l) => l.id === p.layout_id)?.name}</small>}</>
              return teacher ? <button key={p.id} className="slot" onClick={() => setEdit(p)}>{body}</button> : <div key={p.id} className="slot">{body}</div>
            })}
            {teacher && <button className="link" aria-label={`เพิ่มคาบวัน${DAYS[d]}`} onClick={() => setEdit(blank(d))}>เพิ่มคาบ</button>}
          </section>
        ))}
      </div>
      {edit && <PeriodForm key={edit.id ?? 'new'} start={edit} data={data} reload={reload} onClose={() => setEdit(null)} onCopy={(p) => setEdit({ ...p, id: undefined })} />}
    </main>
  )
}

function PeriodForm({ start, data, reload, onClose, onCopy }: { start: PeriodInput; data: Data; reload: () => Promise<void>; onClose: () => void; onCopy: (p: PeriodInput) => void }) {
  const { room } = useApp()
  const [p, set] = useState(start)
  const [removing, setRemoving] = useState(false)
  const { busy, error, act } = useAction()
  const put = (c: Partial<PeriodInput>) => set({ ...p, ...c })
  const length = p.start_time && p.end_time ? toMinutes(p.end_time) - toMinutes(p.start_time) : 0
  const problem = length <= 0 ? 'เวลาเริ่มต้องมาก่อนเวลาจบ' : p.alert_after_min > length ? 'เวลาแจ้งเตือนต้องไม่เกินความยาวคาบ' : null
  const clash = !problem && data.periods.find((q) => q.id !== p.id && q.weekday === p.weekday && q.start_time < p.end_time && p.start_time < q.end_time)
  if (removing) return <Confirm title={`ลบคาบ ${start.name}`} yes="ลบคาบ" danger onClose={onClose}
    onYes={async () => { await api.archivePeriod(p.id!); await reload() }}>คาบนี้จะหายจากตาราง การเช็คชื่อและชั่วโมงที่ผ่านมายังอยู่ครบ</Confirm>
  return (
    <Modal title={p.id ? 'แก้ไขคาบ' : 'เพิ่มคาบ'} onClose={onClose}>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault()
        if (!problem && await act(async () => { await api.savePeriod(room.id, { ...p, name: p.name.trim() }); await reload() })) onClose()
      }}>
        <label>ชื่อคาบหรือวิชา<input value={p.name} onChange={(e) => put({ name: e.target.value })} required pattern=".*\S.*" maxLength={80} /></label>
        <label>วัน<select value={p.weekday} onChange={(e) => put({ weekday: Number(e.target.value) })}>{DAYS.map((d, i) => i > 0 && <option key={d} value={i}>{d}</option>)}</select></label>
        <div className="pair"><label>เริ่ม<input type="time" value={p.start_time} onChange={(e) => put({ start_time: e.target.value })} required /></label>
          <label>จบ<input type="time" value={p.end_time} onChange={(e) => put({ end_time: e.target.value })} required /></label></div>
        <label>เตือนเมื่อยังเช็คไม่ครบ หลังเริ่มคาบ (นาที)<input type="number" inputMode="numeric" min={0} value={p.alert_after_min} onChange={(e) => put({ alert_after_min: Math.max(0, Math.round(Number(e.target.value))) })} required /></label>
        <label>ครูผู้สอน<select value={p.teacher_id ?? ''} onChange={(e) => put({ teacher_id: e.target.value || null })}><option value="">คนที่เปิดคาบ</option>
          {data.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile.nickname || m.profile.display_name}</option>)}</select></label>
        <label>ผังห้อง<select value={p.layout_id ?? ''} onChange={(e) => put({ layout_id: e.target.value || null })}><option value="">ผังหลักของห้อง</option>
          {data.layouts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <ErrorLine text={problem ?? error} />
        {clash && <p className="note">เวลาซ้อนกับ {clash.name} ({clash.start_time} ถึง {clash.end_time}) แต่ยังบันทึกได้</p>}
        <div className="actions">
          {p.id && <><button type="button" className="link" onClick={() => setRemoving(true)}>ลบ</button><button type="button" className="link" onClick={() => onCopy(p)}>ทำสำเนา</button></>}
          <button type="button" className="btn" onClick={onClose}>ยกเลิก</button><button className="btn primary" disabled={busy || !!problem}>บันทึก</button></div>
      </form>
    </Modal>
  )
}
