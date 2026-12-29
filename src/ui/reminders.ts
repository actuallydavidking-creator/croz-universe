import { list, type State } from '../store/store'
import { diff, isDone, isOverdue, plural, today } from '../lib/util'
import { edit } from './forms'
import { go, toast } from './bus'
import { backupDue, backupToDrive, needsClick } from '../store/drive'

export interface Reminder { key: string; tone: 'bad' | 'warn' | 'info'; text: string; sub: string; open: () => void }
/** Works out what needs attention right now. Dismissing hides an item for the current day. */
export function reminders(s: State): Reminder[] {
  const p = s.settings, t0 = today(), out: Reminder[] = [], tasks = list(s, 'task').filter(t => !isDone(t) && t.due && t.status !== 'On Hold')
  for (const t of tasks.sort((a, b) => a.due.localeCompare(b.due))) {
    const n = diff(t.due, t0), open = () => edit('task', t), sub = s.data.project[t.projectId]?.name || 'No project'
    if (isOverdue(t)) { if (p.notifyOverdue) out.push({ key: 'o' + t.id, tone: 'bad', text: t.title, sub: `${plural(-n, 'day')} overdue, ${sub}`, open }) }
    else if (n === 0) { if (p.notifyToday) out.push({ key: 'd' + t.id, tone: 'warn', text: t.title, sub: `Due today, ${sub}`, open }) }
    else if (n <= p.upcomingDays && p.notifyUpcoming) out.push({ key: 'u' + t.id, tone: 'info', text: t.title, sub: `Due in ${plural(n, 'day')}, ${sub}`, open })
  }
  if (p.notifyUpcoming) for (const r of list(s, 'project')) { const n = r.deadline ? diff(r.deadline, t0) : 99; if (!r.archived && r.status !== 'Completed' && n <= p.upcomingDays) out.push({ key: 'p' + r.id, tone: n < 0 ? 'bad' : 'warn', text: r.name, sub: n < 0 ? `Project deadline passed ${plural(-n, 'day')} ago` : n ? `Project deadline in ${plural(n, 'day')}` : 'Project deadline is today', open: () => go('project-' + r.id) }) }
  if (p.notifyMeetings) for (const m of list(s, 'meeting')) if (m.date === t0) out.push({ key: 'm' + m.id, tone: 'info', text: m.title, sub: `Meeting today${m.time ? ' at ' + m.time : ''}`, open: () => go('meetings-' + m.id) })
  if (p.notifyJournal && new Date().getHours() >= 15 && !list(s, 'journal').some(j => j.date === t0)) out.push({ key: 'journal', tone: 'info', text: 'Write today’s journal entry', sub: 'Nothing logged yet today', open: () => edit('journal') })
  if (needsClick() && backupDue(s)) out.push({ key: 'drive', tone: 'info', text: 'Back up to Google Drive', sub: 'Today’s backup is ready to go. Click to save it.', open: () => { backupToDrive().then(r => toast(r.missing ? 'Saved to Drive, but some images could not be included' : 'Backup saved to Drive', r.missing ? 'bad' : 'ok'), e => toast(e.message, 'bad')) } })
  return out.filter(r => !p.dismissed.includes(t0 + r.key))
}
