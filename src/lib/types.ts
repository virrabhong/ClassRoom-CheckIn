export type Role = 'teacher' | 'assistant'
export type SeatType = 'chair' | 'wheelchair' | 'floor' | 'off'
export type Status = 'present' | 'absent' | 'leave'

export type Look = { avatar_key: string | null; photo_path: string | null }
export type Profile = Look & { user_id: string; display_name: string; nickname: string | null }
export type Classroom = { id: string; name: string; default_layout_id: string | null; role: Role }
export type Member = { user_id: string; role: Role; profile: Profile }
export type Invite = { code: string; role: Role; expires_at: string }

export type Student = Look & {
  id: string
  display_name: string
  nickname: string | null
  photo_consent_at: string | null
  uses_wheelchair: boolean
  active: boolean
}
export type StudentInput = Omit<Student, 'id'> & { id?: string }

export type Seat = {
  id: string
  label: string
  x: number // centre
  y: number
  r: number
  type: SeatType
  table: string | null
}
export type ObjectKind =
  | 'table' | 'round' | 'kidney' | 'teacher' | 'board' | 'rug' | 'circle' | 'zone'
  | 'shelf' | 'books' | 'cart' | 'sink' | 'lockers' | 'door' | 'plant'
export type RoomObject = {
  id: string
  kind: ObjectKind
  label: string
  x: number // top left
  y: number
  w: number
  h: number
  r: number
}
export type Plan = { width: number; height: number; objects: RoomObject[]; seats: Seat[] }
export type Layout = { id: string; name: string; version_id: string; version: number; plan: Plan }

export type Period = {
  id: string
  name: string
  weekday: number
  start_time: string // HH:MM
  end_time: string
  alert_after_min: number
  layout_id: string | null
  teacher_id: string | null
}
export type PeriodInput = Omit<Period, 'id'> & { id?: string }

export type Attendance = { student_id: string; seat_id: string | null; status: Status }
export type Session = {
  id: string
  period_id: string
  date: string
  period_name: string
  planned_start: string
  planned_end: string
  alert_after_min: number
  is_open: boolean
  attendance: Attendance[]
}
export type SessionDetail = Session & {
  layout_id: string
  layout_version_id: string
  plan: Plan
  staff: { user_id: string; role: Role }[]
}

export type StudentHours = {
  student_id: string; present: number; absent: number; on_leave: number
  scheduled_min: number; actual_min: number
}
export type StaffHours = {
  user_id: string; role: Role; taught: number; scheduled_min: number; actual_min: number
}
