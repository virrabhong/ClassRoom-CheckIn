import { useState } from 'react'
import { useApp } from '../app'
import { Avatar } from '../components/Avatar'
import { Confirm, ErrorLine, Loading, Modal, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import { thaiDate } from '../lib/time'
import type { Member } from '../lib/types'
import { JoinClassroom, NewClassroom } from './Welcome'

export function ClassroomPage() {
  const { room, teacher, classrooms, profile, pickRoom, refresh } = useApp()
  const { data, error, reload } = useLoad(async () => {
    const [members, invites] = await Promise.all([api.members(room.id), teacher ? api.invites(room.id) : []])
    return { members, invites }
  }, [room.id, teacher])
  const { busy, error: actError, act } = useAction()
  const [name, setName] = useState(room.name)
  const [modal, setModal] = useState<'new' | 'join' | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  if (!data) return <Loading error={error} retry={reload} />
  const enter = async (id: string) => { await refresh(); setModal(null); pickRoom(id) }
  const mine = removing?.user_id === profile.user_id
  return (
    <main className="content narrow">
      <header className="top"><div><h1>ห้องเรียน {room.name}</h1><p>{data.members.length} คนดูแลห้องนี้</p></div></header>
      <ErrorLine text={actError ?? error} />
      {teacher && <form className="card row" onSubmit={(e) => { e.preventDefault(); act(async () => { await api.renameClassroom(room.id, name.trim()); await refresh() }) }}>
        <label>ชื่อห้อง<input value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" maxLength={60} /></label>
        <button className="btn" disabled={busy || name.trim() === room.name}>บันทึกชื่อ</button></form>}
      <section className="card">
        <h2>ครูและครูพี่เลี้ยง</h2>
        <ul className="plain">{data.members.map((m) => (
          <li key={m.user_id} className="person"><Avatar who={m.profile} size={48} /><span><b>{m.profile.nickname || m.profile.display_name}</b><small>{m.role === 'teacher' ? 'ครู' : 'ครูพี่เลี้ยง'}{m.user_id === profile.user_id && ' · คุณ'}</small></span>
            {(teacher || m.user_id === profile.user_id) && <button className="link" onClick={() => setRemoving(m)}>{m.user_id === profile.user_id ? 'ออกจากห้อง' : 'นำออก'}</button>}</li>))}</ul>
      </section>
      {teacher && <section className="card">
        <h2>เชิญเข้าห้อง</h2>
        <p className="hint">ส่งรหัสให้คนที่จะเชิญ แล้วให้เขากรอกหลังสร้างบัญชี หนึ่งรหัสใช้ได้หนึ่งคน อายุ 7 วัน ครูแก้ข้อมูลห้องได้ทั้งหมด ครูพี่เลี้ยงเช็คชื่อได้อย่างเดียว</p>
        <div className="actions start"><button className="btn" disabled={busy} onClick={() => act(async () => { await api.createInvite(room.id, 'assistant'); await reload() })}>สร้างรหัสครูพี่เลี้ยง</button>
          <button className="btn" disabled={busy} onClick={() => act(async () => { await api.createInvite(room.id, 'teacher'); await reload() })}>สร้างรหัสครู</button></div>
        <ul className="plain">{data.invites.map((i) => (
          <li key={i.code} className="person"><span><b className="code">{i.code}</b><small>{i.role === 'teacher' ? 'ครู' : 'ครูพี่เลี้ยง'} · ใช้ได้ถึง {thaiDate(i.expires_at.slice(0, 10))}</small></span>
            <button className="link" disabled={busy} onClick={() => act(async () => { await api.revokeInvite(i.code); await reload() })}>ยกเลิกรหัส</button></li>))}</ul>
      </section>}
      <section className="card">
        <h2>ห้องของฉัน</h2>
        <ul className="plain">{classrooms.map((c) => <li key={c.id} className="person"><span><b>{c.name}</b><small>{c.role === 'teacher' ? 'ครู' : 'ครูพี่เลี้ยง'}</small></span>
          {c.id === room.id ? <span className="badge sage">กำลังดู</span> : <button className="link" onClick={() => pickRoom(c.id)}>เปิดห้องนี้</button>}</li>)}</ul>
        <div className="actions start"><button className="btn" onClick={() => setModal('new')}>สร้างห้องใหม่</button><button className="btn" onClick={() => setModal('join')}>ใส่รหัสเข้าห้อง</button></div>
      </section>
      {modal === 'new' && <Modal title="สร้างห้องใหม่" wide onClose={() => setModal(null)}><NewClassroom done={enter} /></Modal>}
      {modal === 'join' && <Modal title="เข้าร่วมห้อง" onClose={() => setModal(null)}><JoinClassroom done={enter} /></Modal>}
      {removing && <Confirm title={mine ? 'ออกจากห้อง' : `นำ ${removing.profile.nickname || removing.profile.display_name} ออก`} yes={mine ? 'ออกจากห้อง' : 'นำออก'} danger onClose={() => setRemoving(null)}
        onYes={async () => { await api.removeMember(room.id, removing.user_id); await (mine ? refresh() : reload()) }}>จะเข้าดูข้อมูลห้องนี้ไม่ได้อีก ชั่วโมงสอนที่ผ่านมายังอยู่ครบ</Confirm>}
    </main>
  )
}
