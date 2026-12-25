import { useMemo, useState } from 'react'
import { useApp } from '../app'
import { Avatar } from '../components/Avatar'
import { LookPicker, saveLook, type LookDraft } from '../components/LookPicker'
import { ErrorLine, Loading, Modal, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import { decodeCsv, nameKey, studentsFromCsv, type ImportRow } from '../lib/csv'
import type { Student } from '../lib/types'

type Filter = 'active' | 'wheel' | 'off'
const FILTERS: [Filter, string][] = [['active', 'ใช้งาน'], ['wheel', 'ใช้วีลแชร์'], ['off', 'ปิดใช้งาน']]

export function Students() {
  const { room, teacher } = useApp()
  const { data, error, reload } = useLoad(() => api.students(room.id), [room.id])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('active')
  const [edit, setEdit] = useState<Student | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  if (!data) return <Loading error={error} retry={reload} />
  const by = (f: Filter) => data.filter((s) => (f === 'off' ? !s.active : s.active && (f === 'active' || s.uses_wheelchair)))
  const q = nameKey(query)
  const list = by(filter).filter((s) => nameKey(`${s.display_name} ${s.nickname ?? ''}`).includes(q))
  return (
    <main className="content">
      <header className="top"><div><h1>นักเรียน ห้อง {room.name}</h1><p>ใช้งานอยู่ {by('active').length} คน</p></div>
        {teacher && <div className="actions"><button className="btn" onClick={() => setImporting(true)}>นำเข้า CSV</button><button className="btn primary" onClick={() => setEdit('new')}>เพิ่มนักเรียน</button></div>}</header>
      <ErrorLine text={error} />
      <div className="filters">
        <input type="search" aria-label="ค้นหานักเรียน" placeholder="ค้นหาชื่อหรือชื่อเล่น" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="seg" role="group" aria-label="ตัวกรอง">{FILTERS.map(([f, t]) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{t} ({by(f).length})</button>)}</div>
      </div>
      <ul className="people">
        {list.map((s) => {
          const body = <><Avatar who={s} size={52} /><span><b>{s.nickname || s.display_name}</b>{s.nickname && <small>{s.display_name}</small>}{s.uses_wheelchair && <small className="wheel">ใช้วีลแชร์</small>}</span></>
          return <li key={s.id}>{teacher ? <button aria-label={`แก้ไข ${s.nickname || s.display_name}`} onClick={() => setEdit(s)}>{body}<em>แก้ไข</em></button> : <div>{body}</div>}</li>
        })}
      </ul>
      {!list.length && <p className="empty">{query ? 'ไม่พบชื่อที่ค้นหา' : filter === 'active' ? 'ยังไม่มีนักเรียน' : 'ไม่มีนักเรียนในกลุ่มนี้'}</p>}
      {edit && <StudentForm key={edit === 'new' ? 'new' : edit.id} student={edit === 'new' ? null : edit} all={data} onClose={() => setEdit(null)} reload={reload} />}
      {importing && <Import existing={data} onClose={() => setImporting(false)} reload={reload} />}
    </main>
  )
}

function StudentForm({ student, all, onClose, reload }: { student: Student | null; all: Student[]; onClose: () => void; reload: () => Promise<void> }) {
  const { room } = useApp()
  const [name, setName] = useState(student?.display_name ?? '')
  const [nick, setNick] = useState(student?.nickname ?? '')
  const [wheel, setWheel] = useState(student?.uses_wheelchair ?? false)
  const [active, setActive] = useState(student?.active ?? true)
  const [consent, setConsent] = useState(!!student?.photo_consent_at)
  const [look, setLook] = useState<LookDraft>({ avatar_key: student?.avatar_key ?? null, photo_path: student?.photo_path ?? null })
  const { busy, error, act } = useAction()
  const twin = all.find((s) => s.id !== student?.id && nameKey(s.display_name) === nameKey(name))
  const save = async () => {
    const id = student?.id
    // The photo is filed under the classroom; the database checks this and the consent.
    await saveLook(student?.photo_path ?? null, look, `students/${room.id}/${id ?? 'new'}`, (l) => api.saveStudent(room.id, {
      id, ...l, display_name: name.replace(/\s+/g, ' ').trim(), nickname: nick.trim() || null, uses_wheelchair: wheel, active,
      photo_consent_at: consent ? (student?.photo_consent_at ?? new Date().toISOString()) : null,
    }))
    await reload()
  }
  return (
    <Modal title={student ? 'แก้ไขนักเรียน' : 'เพิ่มนักเรียน'} onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await act(save)) onClose() }}>
        <label>ชื่อ<input value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" maxLength={80} /></label>
        {twin && <p className="note">มีชื่อนี้ในห้องแล้ว{!twin.active && ' (ปิดใช้งานอยู่)'} ตรวจว่าไม่ใช่คนเดียวกัน</p>}
        <label>ชื่อเล่น<input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={40} /></label>
        <label className="check"><input type="checkbox" checked={wheel} onChange={(e) => setWheel(e.target.checked)} />ใช้วีลแชร์ในห้องเรียน</label>
        <LookPicker name={{ display_name: name, nickname: nick || null }} value={look} onChange={setLook} photoAllowed={consent}>
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => {
            setConsent(e.target.checked)
            if (!e.target.checked) setLook({ avatar_key: look.avatar_key, photo_path: null })
          }} />ผู้ปกครองยินยอมให้ใช้รูปแล้ว</label>
        </LookPicker>
        {student && <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />ใช้งานอยู่ (ถ้าปิด จะไม่แสดงในการเช็คชื่อ)</label>}
        <ErrorLine text={error} />
        <div className="actions"><button type="button" className="btn" onClick={onClose}>ยกเลิก</button><button className="btn primary" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button></div>
      </form>
    </Modal>
  )
}

const SAMPLE = '\uFEFFชื่อ,ชื่อเล่น,ใช้วีลแชร์\r\nเด็กหญิง ตัวอย่าง หนึ่ง,หนึ่ง,\r\nเด็กชาย ตัวอย่าง สอง,สอง,ใช่\r\n'
function Import({ existing, onClose, reload }: { existing: Student[]; onClose: () => void; reload: () => Promise<void> }) {
  const { room } = useApp()
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const { busy, error, act } = useAction()
  const sample = useMemo(() => `data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`, [])
  const good = rows?.filter((r) => !r.problem) ?? []
  return (
    <Modal title="นำเข้านักเรียนจาก CSV" onClose={onClose} wide>
      <div className="stack">
        <p>คอลัมน์: ชื่อ, ชื่อเล่น, ใช้วีลแชร์ (ใส่ "ใช่" เมื่อใช้) <a href={sample} download="students-template.csv">ดาวน์โหลดไฟล์ตัวอย่าง</a></p>
        <label className="btn file">{rows ? 'เลือกไฟล์ใหม่' : 'เลือกไฟล์ CSV'}<input type="file" accept=".csv,text/csv" onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) act(async () => setRows(studentsFromCsv(decodeCsv(await f.arrayBuffer()), existing.map((s) => s.display_name))))
        }} /></label>
        {rows && (rows.length ? <>
          <p role="status"><b>นำเข้าได้ {good.length} คน</b>{rows.length > good.length && ` · ข้าม ${rows.length - good.length} แถว`}</p>
          <div className="table-box"><table><thead><tr><th>ชื่อ</th><th>ชื่อเล่น</th><th>วีลแชร์</th><th>ผลตรวจ</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} className={r.problem ? 'skip' : ''}><td>{r.display_name}</td><td>{r.nickname}</td><td>{r.uses_wheelchair ? 'ใช่' : ''}</td><td>{r.problem ? `ข้าม: ${r.problem}` : 'นำเข้า'}</td></tr>)}</tbody></table></div>
        </> : <p className="note">ไม่พบรายชื่อในไฟล์นี้</p>)}
        <ErrorLine text={error} />
        <div className="actions"><button className="btn" onClick={onClose}>ยกเลิก</button>
          <button className="btn primary" disabled={busy || !good.length} onClick={async () => {
            if (await act(async () => {
              await api.addStudents(room.id, good.map((r) => ({ display_name: r.display_name, nickname: r.nickname || null, uses_wheelchair: r.uses_wheelchair, active: true, avatar_key: null, photo_path: null, photo_consent_at: null })))
              await reload()
            })) onClose()
          }}>นำเข้า {good.length || ''} คน</button></div>
      </div>
    </Modal>
  )
}
