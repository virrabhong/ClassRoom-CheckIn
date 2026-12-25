import { useState } from 'react'
import { useApp } from '../app'
import { LookPicker, saveLook, type LookDraft } from '../components/LookPicker'
import { ErrorLine, useAction } from '../components/ui'
import { api } from '../data'

export function ProfilePage() {
  const { profile, refresh } = useApp()
  const [name, setName] = useState(profile.display_name)
  const [nick, setNick] = useState(profile.nickname ?? '')
  const [look, setLook] = useState<LookDraft>({ avatar_key: profile.avatar_key, photo_path: profile.photo_path })
  const [saved, setSaved] = useState(false)
  const { busy, error, act } = useAction()
  const edit = <T,>(f: (v: T) => void) => (v: T) => { setSaved(false); f(v) }
  return (
    <main className="content narrow">
      <header className="top"><div><h1>โปรไฟล์ของฉัน</h1><p>คนที่ดูแลห้องเดียวกันจะเห็นชื่อและรูปนี้</p></div>
        <button className="btn" onClick={() => act(api.signOut)}>ออกจากระบบ</button></header>
      <form className="card stack" onSubmit={async (e) => {
        e.preventDefault()
        setSaved(await act(async () => {
          let path = look.photo_path
          await saveLook(profile.photo_path, look, `staff/${profile.user_id}`, (l) => {
            path = l.photo_path
            return api.saveProfile({ user_id: profile.user_id, display_name: name.trim(), nickname: nick.trim() || null, ...l })
          })
          setLook({ avatar_key: look.avatar_key, photo_path: path })
          await refresh()
        }))
      }}>
        <label>ชื่อ<input value={name} onChange={(e) => edit(setName)(e.target.value)} required pattern=".*\S.*" maxLength={80} /></label>
        <label>ชื่อที่ใช้เรียก<input value={nick} onChange={(e) => edit(setNick)(e.target.value)} maxLength={40} placeholder="เช่น ครูนภา" /></label>
        <LookPicker name={{ display_name: name, nickname: nick || null }} value={look} onChange={edit(setLook)} />
        <ErrorLine text={error} />
        {saved && <p className="note" role="status">บันทึกแล้ว</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button>
      </form>
    </main>
  )
}
