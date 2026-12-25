import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApp } from '../app'
import { Thumb } from '../components/Room'
import { Confirm, ErrorLine, Loading, Modal, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import type { Layout } from '../lib/types'
import { TemplatePicker } from './Welcome'

export function Layouts() {
  const { room, teacher, refresh } = useApp()
  const go = useNavigate()
  const { data, error, reload } = useLoad(async () => {
    const [layouts, periods] = await Promise.all([api.layouts(room.id), api.periods(room.id)])
    return { layouts, periods }
  }, [room.id])
  const { busy, error: actError, act } = useAction()
  const [adding, setAdding] = useState(false)
  const [tpl, setTpl] = useState(0)
  const [removing, setRemoving] = useState<Layout | null>(null)
  if (!data) return <Loading error={error} retry={reload} />
  return (
    <main className="content">
      <header className="top"><div><h1>ผังห้อง {room.name}</h1><p>ผังหลักใช้กับทุกคาบที่ไม่ได้เลือกผังเอง</p></div>
        {teacher && <button className="btn primary" onClick={() => setAdding(true)}>เพิ่มผัง</button>}</header>
      <ErrorLine text={actError ?? error} />
      <ul className="layouts">
        {data.layouts.map((l) => {
          const main = l.id === room.default_layout_id, used = data.periods.filter((p) => p.layout_id === l.id).length
          const on = l.plan.seats.filter((s) => s.type !== 'off')
          return (
            <li key={l.id} className="card">
              <Thumb plan={l.plan} />
              <h2>{l.name}{main && <span className="badge sage">ผังหลัก</span>}</h2>
              <p>{on.length} ที่นั่ง · วีลแชร์ {on.filter((s) => s.type === 'wheelchair').length} · นั่งพื้น {on.filter((s) => s.type === 'floor').length}</p>
              {teacher && <div className="actions start">
                <Link className="btn primary" to={`/layouts/${l.id}`}>จัดห้อง</Link>
                {!main && <button className="btn" disabled={busy} onClick={() => act(async () => { await api.setDefaultLayout(room.id, l.id); await refresh() })}>ตั้งเป็นผังหลัก</button>}
                {!main && !used && <button className="link" onClick={() => setRemoving(l)}>ลบ</button>}
                {!main && used > 0 && <span className="hint">ใช้อยู่ใน {used} คาบ</span>}
              </div>}
            </li>
          )
        })}
      </ul>
      {!data.layouts.length && <p className="empty">ห้องนี้ยังไม่มีผัง</p>}
      {adding && <Modal title="เพิ่มผัง" onClose={() => setAdding(false)} wide>
        <div className="stack"><TemplatePicker value={tpl} onChange={setTpl} />
          <button className="btn primary" onClick={() => go(`/layouts/new?t=${tpl}`)}>ไปจัดห้อง</button></div></Modal>}
      {removing && <Confirm title={`ลบ ${removing.name}`} yes="ลบผัง" danger onClose={() => setRemoving(null)}
        onYes={async () => { await api.archiveLayout(removing.id); await reload() }}>ผังนี้จะไม่แสดงให้เลือกอีก ประวัติคาบที่เคยใช้ผังนี้ยังอยู่ครบ</Confirm>}
    </main>
  )
}
