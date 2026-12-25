import { useMemo, useState } from 'react'
import { Thumb } from '../components/Room'
import { ErrorLine, useAction } from '../components/ui'
import { api } from '../data'
import { TEMPLATES } from '../lib/plan'
import type { Profile } from '../lib/types'

export function TemplatePicker({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  const plans = useMemo(() => TEMPLATES.map((t) => t.make()), [])
  return (
    <fieldset className="templates">
      <legend>แบบผังเริ่มต้น</legend>
      {TEMPLATES.map((t, i) => (
        <button key={t.key} type="button" aria-pressed={value === i} onClick={() => onChange(i)}><Thumb plan={plans[i]} />{t.name}</button>
      ))}
    </fieldset>
  )
}

export function NewClassroom({ done }: { done: (id: string) => Promise<void> }) {
  const [name, setName] = useState(''), [tpl, setTpl] = useState(0)
  const { busy, error, act } = useAction()
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); act(async () => done(await api.createClassroom(name.trim(), TEMPLATES[tpl].make()))) }}>
      <label>ชื่อห้อง<input value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" maxLength={60} placeholder="เช่น ป.2/1" /></label>
      <TemplatePicker value={tpl} onChange={setTpl} />
      <p className="hint">แก้โต๊ะและที่นั่งได้ภายหลังในเมนูผังห้อง</p>
      <ErrorLine text={error} />
      <button className="btn primary" disabled={busy}>สร้างห้องเรียน</button>
    </form>
  )
}

export function JoinClassroom({ done }: { done: (id: string) => Promise<void> }) {
  const [code, setCode] = useState('')
  const { busy, error, act } = useAction()
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); act(async () => done(await api.acceptInvite(code))) }}>
      <label>รหัสเข้าห้อง<input value={code} onChange={(e) => setCode(e.target.value)} required maxLength={20} autoCapitalize="characters" autoComplete="off" /></label>
      <p className="hint">ขอรหัสจากครูประจำห้อง</p>
      <ErrorLine text={error} />
      <button className="btn" disabled={busy}>เข้าร่วมห้อง</button>
    </form>
  )
}

export function Welcome({ profile, done }: { profile: Profile; done: (id: string) => Promise<void> }) {
  return (
    <main className="content narrow">
      <header className="top"><div><h1>สวัสดี {profile.nickname || profile.display_name}</h1><p>เริ่มจากสร้างห้องเรียน หรือเข้าร่วมห้องที่มีอยู่แล้ว</p></div>
        <button className="btn" onClick={() => api.signOut()}>ออกจากระบบ</button></header>
      <section className="card"><h2>สร้างห้องเรียน</h2><NewClassroom done={done} /></section>
      <section className="card"><h2>เข้าร่วมห้องด้วยรหัส</h2><JoinClassroom done={done} /></section>
    </main>
  )
}
