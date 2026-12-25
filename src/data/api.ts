import type {
  Attendance, Classroom, Invite, Layout, Member, Period, PeriodInput, Plan, Profile, Role,
  Session, SessionDetail, StaffHours, Student, StudentHours, StudentInput,
} from '../lib/types'

export interface Api {
  /** Calls back now and on every change; `recovery` is true after a password-reset link. */
  onUser(cb: (userId: string | null, recovery: boolean) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signUp(name: string, email: string, password: string): Promise<'ok' | 'confirm'>
  signInWithGoogle(): Promise<void>
  forgotPassword(email: string): Promise<void>
  setPassword(password: string): Promise<void>
  signOut(): Promise<void>

  me(userId: string): Promise<{ profile: Profile; classrooms: Classroom[] }>
  saveProfile(p: Profile): Promise<void>

  createClassroom(name: string, plan: Plan): Promise<string>
  renameClassroom(id: string, name: string): Promise<void>
  members(classroom: string): Promise<Member[]>
  removeMember(classroom: string, user: string): Promise<void>
  invites(classroom: string): Promise<Invite[]>
  createInvite(classroom: string, role: Role): Promise<void>
  revokeInvite(code: string): Promise<void>
  acceptInvite(code: string): Promise<string>

  students(classroom: string): Promise<Student[]>
  saveStudent(classroom: string, s: StudentInput): Promise<void>
  addStudents(classroom: string, list: StudentInput[]): Promise<void>

  layouts(classroom: string): Promise<Layout[]>
  saveLayout(classroom: Classroom, l: { id?: string; name: string; plan: Plan }): Promise<void>
  archiveLayout(id: string): Promise<void>
  setDefaultLayout(classroom: string, layout: string): Promise<void>

  periods(classroom: string): Promise<Period[]>
  savePeriod(classroom: string, p: PeriodInput): Promise<void>
  archivePeriod(id: string): Promise<void>

  openSession(period: string): Promise<string>
  /** Sessions on a date, plus any left open. */
  sessions(classroom: string, date: string): Promise<Session[]>
  session(id: string): Promise<SessionDetail>
  /** `isNew` = the student had no record; the server refuses if that is no longer true. */
  check(session: string, a: Attendance, isNew: boolean): Promise<void>
  uncheck(session: string, student: string): Promise<void>
  setSessionOpen(session: string, open: boolean): Promise<void>
  useLayoutVersion(session: string, version: string): Promise<void>
  setTaught(session: string, user: string, taught: boolean): Promise<void>

  hours(classroom: string, from: string, to: string): Promise<{ students: StudentHours[]; staff: StaffHours[] }>

  uploadPhoto(folder: string, jpeg: Blob): Promise<string>
  removePhoto(path: string): Promise<void>
  photoUrl(path: string): Promise<string | null>
}
