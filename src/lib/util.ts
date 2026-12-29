import type { Task, Project, TimeEntry } from '../types'

export const uid = () => 'x' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4)
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/* ---- dates: always local 'YYYY-MM-DD' strings ---- */
const p2 = (n: number) => String(n).padStart(2, '0')
export const toKey = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const today = () => toKey(new Date())
export const isKey = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s)
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return toKey(d) }
export const addMonths = (s: string, n: number) => { const d = parse(s); d.setDate(1); d.setMonth(d.getMonth() + n); return toKey(d) }
export const diff = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 864e5)
export const startOfWeek = (s: string, ws: number) => addDays(s, -((parse(s).getDay() - ws + 7) % 7))
export const startOfMonth = (s: string) => s.slice(0, 8) + '01'
export const endOfMonth = (s: string) => addDays(addMonths(s, 1), -1)
export const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i))
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const dayName = (s: string) => DAYS[parse(s).getDay()]
export const dayShort = (s: string) => dayName(s).slice(0, 3)
export const monthName = (s: string) => parse(s).toLocaleDateString('en', { month: 'long', year: 'numeric' })
export const DATE_FORMATS = ['D MMM YYYY', 'MMM D, YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']
export function fmt(s: string, f = 'D MMM YYYY') {
  if (!isKey(s)) return ''
  const [y, m, d] = s.split('-')
  switch (f) {
    case 'MMM D, YYYY': return `${MON[+m - 1]} ${+d}, ${y}`
    case 'DD/MM/YYYY': return `${d}/${m}/${y}`
    case 'MM/DD/YYYY': return `${m}/${d}/${y}`
    case 'YYYY-MM-DD': return s
    default: return `${+d} ${MON[+m - 1]} ${y}`
  }
}
export function relDay(s: string, f?: string) {
  const n = diff(s, today())
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n < 0 && n > -14) return `${-n} days ago`
  if (n > 0 && n < 7) return dayName(s)
  return fmt(s, f)
}
export function ago(t: number) {
  const m = Math.floor((Date.now() - t) / 6e4)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.floor(m / 60)} h ago`
  return relDay(toKey(new Date(t)))
}

/* ---- durations ---- */
export const dur = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m` }
/** Accepts "1h 30m", "1:30", "1.5h", "90m" or "90" (minutes). Returns 0 if unreadable. */
export function parseDur(s: string) {
  s = s.trim().toLowerCase()
  let m = s.match(/^(\d+):(\d{1,2})$/); if (m) return +m[1] * 60 + +m[2]
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes)?$/); if (m) return Math.round(+m[1])
  m = s.match(/^(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(?:(\d+)\s*m?(?:in)?)?$/); if (m) return Math.round(+m[1] * 60 + +(m[2] || 0))
  return 0
}

/* ---- derived values ---- */
export const isDone = (t: Task) => t.status === 'Completed'
export const isOverdue = (t: Task) => !isDone(t) && !!t.due && t.due < today()
export const PRI_RANK: Record<string, number> = { Urgent: 0, High: 1, Medium: 2, Low: 3 }
export function progressOf(p: Project, tasks: Task[]) {
  if (p.progressMode === 'manual') return Math.max(0, Math.min(100, Math.round(p.progress)))
  const mine = tasks.filter(t => t.projectId === p.id)
  if (!mine.length) return p.status === 'Completed' ? 100 : 0
  return Math.round(100 * mine.filter(isDone).length / mine.length)
}
export const sumMin = (e: TimeEntry[]) => e.reduce((a, x) => a + x.minutes, 0)
export const safeUrl = (u: string) => /^https?:\/\//i.test(u) ? u : ''
export const fixUrl = (u: string) => { u = u.trim(); return !u || /^https?:\/\//i.test(u) ? u : /^[a-z][a-z0-9+.-]*:/i.test(u) ? '' : 'https://' + u }
export const isHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s)
/** Black or white, whichever reads better on the colour. */
export const inkOn = (hex: string) => {
  if (!isHex(hex)) return '#111'
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 })
  return .2126 * r + .7152 * g + .0722 * b > .18 ? '#16181b' : '#fff'
}
export const byUpdated = (a: { updated: number }, b: { updated: number }) => b.updated - a.updated
