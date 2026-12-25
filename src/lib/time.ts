// The school runs on Thai time whatever the device is set to.
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export function bangkokNow(now = new Date()) {
  const p = Object.fromEntries(parts.formatToParts(now).map((x) => [x.type, x.value]))
  const date = `${p.year}-${p.month}-${p.day}`
  return { date, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: weekdayOf(date) }
}
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7
export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
export const hhmm = (t: string) => t.slice(0, 5)

const thai = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric',
})
export const thaiDate = (date: string) => {
  const p = Object.fromEntries(thai.formatToParts(new Date(`${date}T00:00:00Z`)).map((x) => [x.type, x.value]))
  return `${p.weekday.replace(/^วัน/, '')} ${p.day} ${p.month} ${p.year}`
}
export const DAYS = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์']

export function duration(min: number) {
  const h = Math.floor(min / 60), m = min % 60
  return h && m ? `${h} ชม. ${m} นาที` : h ? `${h} ชม.` : `${m} นาที`
}
export function monthRange(date: string, back = 0) {
  const [y, m] = date.split('-').map(Number)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  return { from: iso(new Date(Date.UTC(y, m - 1 - back, 1))), to: iso(new Date(Date.UTC(y, m - back, 0))) }
}
