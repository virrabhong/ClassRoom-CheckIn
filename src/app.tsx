import { createContext, use, useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Avatar } from './components/Avatar'
import { Icon } from './components/icons'
import { Loading, Modal } from './components/ui'
import { api, DEMO } from './data'
import { errorText } from './lib/errors'
import type { Classroom, Profile } from './lib/types'
import { Login, NewPassword } from './pages/Login'
import { Welcome } from './pages/Welcome'

type Ctx = {
  profile: Profile
  classrooms: Classroom[]
  room: Classroom
  teacher: boolean
  pickRoom: (id: string) => void
  refresh: () => Promise<void>
}
const AppContext = createContext<Ctx>(null as never)
export const useApp = () => use(AppContext)

const remembered = () => { try { return localStorage.getItem('classroom') } catch { return null } }

const NAV = [
  ['/', 'home', 'ภาพรวม'], ['/attendance', 'check', 'เช็คชื่อ'], ['/layouts', 'layout', 'ผังห้อง'], ['/students', 'people', 'นักเรียน'],
  ['/schedule', 'calendar', 'ตารางคาบ'], ['/hours', 'clock', 'ชั่วโมง'], ['/classroom', 'room', 'ห้องเรียน'],
] as const

export function Shell() {
  const [user, setUser] = useState<{ id: string | null; recovery: boolean }>()
  const [data, setData] = useState<{ profile: Profile; classrooms: Classroom[] }>()
  const [error, setError] = useState<string>()
  const [roomId, setRoomId] = useState(remembered)
  const [more, setMore] = useState(false)
  useEffect(() => api.onUser((id, recovery) => setUser((u) => (u?.id === id && u.recovery === recovery ? u : { id, recovery }))), [])
  const id = user?.id
  const refresh = useCallback(async () => {
    if (!id) return
    setError(undefined)
    try { setData(await api.me(id)) } catch (e) { setError(errorText(e)) }
  }, [id])
  useEffect(() => { setData(undefined); refresh() }, [refresh])

  if (!user) return <Loading retry={() => {}} />
  if (!user.id) return <Login />
  if (user.recovery) return <NewPassword />
  if (!data) return <Loading error={error} retry={refresh} />
  const pickRoom = (r: string) => { try { localStorage.setItem('classroom', r) } catch { /* private mode */ } setRoomId(r) }
  const { profile, classrooms } = data
  if (!classrooms.length) return <Welcome profile={profile} done={async (r) => { pickRoom(r); await refresh() }} />
  const room = classrooms.find((c) => c.id === roomId) ?? classrooms[0]

  const link = ([to, icon, text]: (typeof NAV)[number]) => (
    <NavLink key={to} to={to} end={to === '/'} onClick={() => setMore(false)}><Icon name={icon} />{text}</NavLink>
  )
  return (
    <AppContext value={{ profile, classrooms, room, teacher: room.role === 'teacher', pickRoom, refresh }}>
      <div className="shell">
        <nav className="rail" aria-label="เมนูหลัก">
          {NAV.map(link)}
          <NavLink to="/profile" className="me"><Avatar who={profile} size={36} />โปรไฟล์</NavLink>
        </nav>
        <div className="page">
          {DEMO && <p className="demo">ตัวอย่างทดลอง ใช้ชื่อสมมติ และไม่บันทึกข้อมูล</p>}
          <Outlet key={room.id} />
        </div>
        <nav className="tabs" aria-label="เมนูหลัก">
          {NAV.slice(0, 4).map(link)}
          <button type="button" onClick={() => setMore(true)}><Icon name="more" />เพิ่มเติม</button>
        </nav>
        {more && (
          <Modal title="เพิ่มเติม" onClose={() => setMore(false)}>
            <div className="more">{NAV.slice(4).map(link)}
              <NavLink to="/profile" onClick={() => setMore(false)}><Avatar who={profile} size={28} />โปรไฟล์</NavLink></div>
          </Modal>
        )}
      </div>
    </AppContext>
  )
}
