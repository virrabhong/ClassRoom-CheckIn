import { useState, type FormEvent } from 'react'
import { Icon } from '../components/icons'
import { ErrorLine, useAction } from '../components/ui'
import { api } from '../data'

const Brand = ({ text }: { text: string }) => (
  <header className="brand"><span><Icon name="check" size={32} /></span><h1>Check in Class</h1><p>{text}</p></header>
)
type Mode = 'in' | 'up' | 'forgot'
const TITLE = { in: 'เข้าสู่ระบบเพื่อเช็คชื่อนักเรียน', up: 'สร้างบัญชีครู', forgot: 'ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมล' }
const BUTTON = { in: 'เข้าสู่ระบบ', up: 'สร้างบัญชี', forgot: 'ส่งลิงก์' }

export function Login() {
  const [mode, setMode] = useState<Mode>('in')
  const [note, setNote] = useState('')
  const { busy, error, setError, act } = useAction()
  const go = (m: Mode) => { setMode(m); setNote(''); setError(null) }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? '').trim()
    act(async () => {
      if (mode === 'in') await api.signIn(v('email'), String(f.get('password')))
      else if (mode === 'up') {
        if ((await api.signUp(v('name'), v('email'), String(f.get('password')))) === 'confirm') setNote('ส่งอีเมลยืนยันให้แล้ว เปิดลิงก์ในอีเมลเพื่อเริ่มใช้งาน')
      } else { await api.forgotPassword(v('email')); setNote('ถ้าอีเมลนี้มีบัญชี จะได้รับลิงก์ตั้งรหัสผ่านใหม่') }
    })
  }
  return (
    <main className="login">
      <Brand text={TITLE[mode]} />
      <form className="stack" onSubmit={submit}>
        {mode === 'in' && <><button type="button" className="btn" disabled={busy} onClick={() => act(api.signInWithGoogle)}>เข้าสู่ระบบด้วย Google</button><p className="or">หรือใช้อีเมล</p></>}
        {mode === 'up' && <label>ชื่อที่ใช้แสดง<input name="name" required maxLength={80} autoComplete="name" /></label>}
        <label>อีเมล<input name="email" type="email" required autoComplete="email" /></label>
        {mode !== 'forgot' && <label>รหัสผ่าน<input name="password" type="password" required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />
          {mode === 'up' && <small>อย่างน้อย 8 ตัวอักษร</small>}</label>}
        <ErrorLine text={error} />
        {note && <p className="note" role="status">{note}</p>}
        <button className="btn primary big" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : BUTTON[mode]}</button>
        <div className="login-links">
          {mode === 'in' ? <><button type="button" className="link" onClick={() => go('forgot')}>ลืมรหัสผ่าน</button><button type="button" className="link" onClick={() => go('up')}>สร้างบัญชี</button></>
            : <button type="button" className="link" onClick={() => go('in')}>กลับไปเข้าสู่ระบบ</button>}
        </div>
      </form>
    </main>
  )
}

export function NewPassword() {
  const { busy, error, act } = useAction()
  return (
    <main className="login">
      <Brand text="ตั้งรหัสผ่านใหม่" />
      <form className="stack" onSubmit={(e) => { e.preventDefault(); const p = String(new FormData(e.currentTarget).get('password')); act(() => api.setPassword(p)) }}>
        <label>รหัสผ่านใหม่<input name="password" type="password" required minLength={8} autoComplete="new-password" /><small>อย่างน้อย 8 ตัวอักษร</small></label>
        <ErrorLine text={error} />
        <button className="btn primary big" disabled={busy}>บันทึกรหัสผ่าน</button>
      </form>
    </main>
  )
}
