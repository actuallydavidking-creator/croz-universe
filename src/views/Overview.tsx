import { useEffect, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Check, Clock, Eye, EyeOff, FolderPlus, Lightbulb, ListPlus, Plus, SlidersHorizontal, Users } from 'lucide-react'
import { STATUSES, WIDGETS, type Task } from '../types'
import { list, saveSettings, useStore } from '../store/store'
import { addDays, cx, dayName, dayShort, diff, dur, fmt, isDone, isOverdue, plural, PRI_RANK, progressOf, range, relDay, startOfWeek, sumMin, today, ago } from '../lib/util'
import { Bar, Button, CheckBox, Chip, Cover, IconBtn, Priority, Segment, Stepper, Empty } from '../ui/kit'
import { edit, toggleTask } from '../ui/forms'
import { Bars, Rows } from '../ui/charts'
import { reminders } from '../ui/reminders'
import Buddy, { buddyName } from '../ui/Buddy'
import Internship from './Internship'
import { go } from '../ui/bus'

const LINES: Record<string, string[]> = {
  mascot: ['Ready when you are. What are we making?', 'Pick the smallest task first. Momentum does the rest.', 'Looking good. One more pass and it’s there.', 'Remember to write down what you learned today.'],
  blot: ['Small marks add up. Pick one and start.', 'First drafts are allowed to be messy.', 'Shall we make something today?'],
  smudge: ['Wrong turns rub right out. Try the odd idea.', 'Take a breath, then take another pass.', 'Did you drink some water?'],
  nibbin: ['Steady lines come from slow hands.', 'Write down what you learned while it’s fresh.', 'One clean stroke at a time.'],
  fanwick: ['Try the colour you usually avoid.', 'Check it in greyscale before you send it.', 'You have good taste. Trust it.'],
  curlo: ['Slow and steady sticks.', 'No rush. We still get there.', 'Leave a little margin for rest.'],
  layer: ['Name your layers, future you says thanks.', 'Three small things beat one big worry.', 'Group it, tidy it, move on.'],
}
export function mascotLine(s: ReturnType<typeof useStore>, n: number) {
  const r = reminders(s), late = r.filter(x => x.key[0] === 'o').length, now = r.filter(x => x.key[0] === 'd')
  const doneToday = list(s, 'task').filter(t => t.completedAt === today()).length
  const ctx = [late && `${plural(late, 'task')} slipped past the date. Shall we rescue one?`, now[0] && `“${now[0].text}” is due today. You’ve got this.`, doneToday && `${plural(doneToday, 'task')} done today. I did a little dance.`].filter(Boolean) as string[]
  const all = [...ctx, ...(LINES[s.settings.buddy] || LINES.mascot)]
  return all[n % all.length]
}

function Ruler() {
  const s = useStore(), [off, setOff] = useState(0), t0 = today()
  const start = addDays(startOfWeek(t0, s.settings.weekStart), off * 7), days = range(start, 7)
  const tasks = list(s, 'task').filter(t => t.due), pj = list(s, 'project').filter(p => !p.archived && p.deadline), mt = list(s, 'meeting')
  const f = s.settings.dateFormat
  return <section className="ruler" aria-label="Week at a glance"><div className="row"><h2>{off === 0 ? 'This week' : off === 1 ? 'Next week' : off === -1 ? 'Last week' : `Week of ${fmt(start, f)}`}</h2><span className="grow" /><Stepper label={`${fmt(start, 'D MMM YYYY').slice(0, -5)} to ${fmt(days[6], 'D MMM YYYY').slice(0, -5)}`} onPrev={() => setOff(off - 1)} onNext={() => setOff(off + 1)} onNow={off ? () => setOff(0) : undefined} /></div>
    <div className="ruler-days">{days.map(d => {
      const ts = tasks.filter(t => t.due === d).sort((a, b) => +isDone(a) - +isDone(b) || PRI_RANK[a.priority] - PRI_RANK[b.priority]), ps = pj.filter(p => p.deadline === d), ms = mt.filter(m => m.date === d)
      return <div key={d} className={cx('rday', d === t0 && 'now', d < t0 && 'past')}><div className="ticks" aria-hidden="true" /><header><b>{+d.slice(8)}</b><span>{d === t0 ? 'Today' : dayShort(d)}</span><IconBtn label={`Add task due ${dayName(d)}`} onClick={() => edit('task', { due: d })}><Plus size={14} /></IconBtn></header>
        {ps.map(p => <button key={p.id} className="flag solid" style={{ '--c': p.color } as any} onClick={() => go('project-' + p.id)}>{p.name} deadline</button>)}
        {ms.map(m => <button key={m.id} className="flag meet" onClick={() => go('meetings-' + m.id)}>{m.time && m.time + ' '}{m.title}</button>)}
        {ts.slice(0, 4).map(t => <button key={t.id} className={cx('flag', isDone(t) && 'done')} style={{ '--c': s.data.project[t.projectId]?.color || 'var(--muted)' } as any} onClick={() => edit('task', t)}>{t.title}</button>)}
        {ts.length > 4 && <button className="more" onClick={() => go('tasks-calendar')}>{ts.length - 4} more</button>}</div>
    })}</div></section>
}

export const TaskLine = ({ t, note }: { t: Task; note?: ReactNode }) => {
  const s = useStore()
  return <div className={cx('task-line', isDone(t) && 'done')}><CheckBox on={isDone(t)} label={`Complete ${t.title}`} onChange={() => toggleTask(t)} /><button type="button" onClick={() => edit('task', t)}><span>{t.title}</span><small><Priority p={t.priority} /><Chip p={s.data.project[t.projectId]} /></small></button><time className={isOverdue(t) ? 'late' : ''}>{note ?? (t.due ? relDay(t.due, s.settings.dateFormat) : '')}</time></div>
}

const W: Record<string, () => ReactNode> = {
  internship: Internship,
  focus: function Focus() {
    const s = useStore(), t0 = today()
    const rank = (t: Task) => (t.due && t.due <= t0 ? 0 : t.priority === 'Urgent' ? 1 : t.status === 'In Progress' ? 2 : t.due && diff(t.due, t0) <= 3 ? 3 : 9)
    const f = list(s, 'task').filter(t => !isDone(t) && t.status !== 'On Hold' && rank(t) < 9).sort((a, b) => rank(a) - rank(b) || PRI_RANK[a.priority] - PRI_RANK[b.priority] || (a.due || '9').localeCompare(b.due || '9')).slice(0, 5)
    return f.length ? <>{f.map(t => <TaskLine key={t.id} t={t} />)}</> : <Empty title="Nothing pressing" text="Due, urgent and in-progress tasks show up here." critter="curlo"><Button onClick={() => edit('task', { due: t0 })}>Plan a task for today</Button></Empty>
  },
  deadlines: function Deadlines() {
    const s = useStore(), t0 = today()
    const all = [...list(s, 'task').filter(t => !isDone(t) && t.due > t0).map(t => ({ id: t.id, d: t.due, name: t.title, p: s.data.project[t.projectId], go: () => edit('task', t) })), ...list(s, 'project').filter(p => !p.archived && p.status !== 'Completed' && p.deadline > t0).map(p => ({ id: p.id, d: p.deadline, name: `${p.name} deadline`, p, go: () => go('project-' + p.id) }))].sort((a, b) => a.d.localeCompare(b.d)).slice(0, 6)
    return all.length ? <>{all.map(x => <button type="button" className="line-btn" key={x.id} onClick={x.go}><i className="dot" style={{ background: x.p?.color || 'var(--muted)' }} /><span>{x.name}</span><small>{diff(x.d, t0) < 7 ? dayName(x.d) : fmt(x.d, s.settings.dateFormat)}</small></button>)}</> : <p className="muted pad">No dates ahead. Give a task or project a deadline to see it here.</p>
  },
  recent: function Recent() {
    const s = useStore(), tasks = list(s, 'task')
    const at = (id: string) => Math.max(s.data.project[id].updated, ...tasks.filter(t => t.projectId === id).map(t => t.updated), ...list(s, 'time').filter(t => t.projectId === id).map(t => t.updated))
    const p = list(s, 'project').filter(p => !p.archived).map(p => ({ p, at: at(p.id) })).sort((a, b) => b.at - a.at).slice(0, 4)
    return p.length ? <div className="recent">{p.map(({ p, at }) => { const v = progressOf(p, tasks); return <button type="button" key={p.id} onClick={() => go('project-' + p.id)}><Cover p={p} /><span><b>{p.name}</b><small>{v}% done, {ago(at)}</small><Bar v={v} color={p.color} /></span></button> })}</div> : <p className="muted pad">Projects you work on will appear here.</p>
  },
  activity: function Activity() {
    const s = useStore(), [m, setM] = useState<'Tasks done' | 'Hours'>('Tasks done'), t0 = today(), days = range(startOfWeek(t0, s.settings.weekStart), 7)
    const v = (d: string) => m === 'Hours' ? sumMin(list(s, 'time').filter(e => e.date === d)) : list(s, 'task').filter(t => t.completedAt === d).length
    const data = days.map(d => ({ k: d, label: dayShort(d), sub: dayName(d), v: v(d), now: d === t0 })), sum = data.reduce((a, d) => a + d.v, 0)
    return <><div className="row"><p>{m === 'Hours' ? `${dur(sum)} logged this week` : `${plural(sum, 'task')} finished this week`}</p><span className="grow" /><Segment label="Measure" value={m} options={['Tasks done', 'Hours']} onChange={setM} /></div><Bars data={data} label={m + ' per day this week'} show={m === 'Hours' ? dur : String} /></>
  },
  completion: function Completion() {
    const s = useStore(), t = list(s, 'task'), done = t.filter(isDone).length
    return <><p className="figure"><b>{t.length ? Math.round(100 * done / t.length) : 0}%</b> {done} of {plural(t.length, 'task')} completed</p><Rows data={STATUSES.map(x => ({ k: x, label: x, v: t.filter(y => y.status === x).length }))} /></>
  },
  notes: function Notes() {
    const s = useStore(), d = (x: string) => fmt(x, s.settings.dateFormat)
    const all = [...list(s, 'journal').map(j => ({ id: j.id, u: j.updated, k: 'Journal', name: j.did || j.learned || j.notes || j.challenges || 'Entry', sub: d(j.date), go: () => go('journal') })), ...list(s, 'meeting').map(j => ({ id: j.id, u: j.updated, k: 'Meeting', name: j.title, sub: d(j.date), go: () => go('meetings-' + j.id) })), ...list(s, 'project').filter(p => p.notes && !p.archived).map(p => ({ id: p.id, u: p.updated, k: 'Project notes', name: p.name, sub: p.notes, go: () => go(`project-${p.id}-notes`) })), ...list(s, 'idea').map(i => ({ id: i.id, u: i.updated, k: 'Idea', name: i.text, sub: i.type, go: () => go('ideas') }))].sort((a, b) => b.u - a.u).slice(0, 5)
    return all.length ? <>{all.map(n => <button type="button" className="note-line" key={n.id} onClick={n.go}><b>{n.name}</b><small>{n.k}, {ago(n.u)}</small></button>)}</> : <p className="muted pad">Journal entries, meetings and ideas you touch will show here.</p>
  },
  actions: () => <div className="actions"><Button icon={<ListPlus size={17} />} onClick={() => edit('task')}>New task</Button><Button icon={<FolderPlus size={17} />} onClick={() => edit('project', {}, p => go('project-' + p.id))}>New project</Button><Button icon={<BookOpen size={17} />} onClick={() => edit('journal')}>Write journal</Button><Button icon={<Lightbulb size={17} />} onClick={() => edit('idea')}>Save an idea</Button><Button icon={<Users size={17} />} onClick={() => edit('meeting')}>Meeting notes</Button><Button icon={<Clock size={17} />} onClick={() => edit('time')}>Log time</Button></div>,
}
const MORE: Record<string, [string, string]> = { internship: ['Edit dates', 'preferences'], focus: ['All tasks', 'tasks'], recent: ['All projects', 'projects'], activity: ['Time tracker', 'time'], notes: ['Journal', 'journal'], deadlines: ['Calendar', 'tasks-calendar'] }

/** Counts up once when the page opens. */
function Count({ v }: { v: number }) {
  const still = useStore().settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches, [n, setN] = useState(still ? v : 0)
  useEffect(() => { if (still) return setN(v); let id = 0; const t0 = performance.now(), from = n, f = (t: number) => { const k = Math.min(1, (t - t0) / 500); setN(Math.round(from + (v - from) * (1 - (1 - k) ** 3))); if (k < 1) id = requestAnimationFrame(f) }; id = requestAnimationFrame(f); const end = setTimeout(() => setN(v), 700); return () => { cancelAnimationFrame(id); clearTimeout(end) } }, [v, still])
  return <>{n}</>
}
export default function Overview() {
  const s = useStore(), [custom, setCustom] = useState(false), [n, setN] = useState(0), t0 = today(), st = s.settings
  const tasks = list(s, 'task'), h = new Date().getHours(), hello = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  const due = tasks.filter(t => !isDone(t) && t.due === t0).length, late = tasks.filter(isOverdue).length
  const move = (i: number, by: number) => { const w = [...st.widgets]; [w[i], w[i + by]] = [w[i + by], w[i]]; saveSettings({ widgets: w }) }
  const flip = (id: string) => saveSettings({ widgets: st.widgets.map(w => w.id === id ? { ...w, on: !w.on } : w) })
  const play = st.companionOn, who = buddyName(st)
  return <div className="page overview"><div className="hero"><div><p className="date">{dayName(t0)}, {fmt(t0, st.dateFormat)}</p><h1>{hello}{st.name ? `, ${st.name.split(' ')[0]}` : ''}</h1><p className="lede">{late || due ? <>{due ? `${plural(due, 'task')} due today` : 'Nothing due today'}{late ? `, ${late} overdue` : ''}.</> : tasks.some(t => !isDone(t)) ? 'You’re on schedule. Nothing is due today.' : 'Your desk is clear. Add a task to get going.'}</p></div>
    {play && <button className="mascot" onClick={() => setN(n + 1)} aria-label={`${who}. Hear another message`}><span className="bubble" aria-live="polite">{mascotLine(s, n)}</span><Buddy id={st.buddy} image={st.buddyImage} size={168} key={n} /></button>}</div>
    <nav className="stats" aria-label="Summary">{([['Active projects', list(s, 'project').filter(p => !p.archived && ['Active', 'In Review'].includes(p.status)).length, 'projects'], ['Pending tasks', tasks.filter(t => !isDone(t)).length, 'tasks-open'], ['Due today', due, 'tasks-today'], ['Overdue', late, 'tasks-overdue'], ['Completed', tasks.filter(isDone).length, 'tasks-done']] as [string, number, string][]).map(([l, v, to]) => <button key={l} className={l === 'Overdue' && v ? 'late' : ''} onClick={() => go(to)}><b><Count v={v} /></b><span>{l}</span></button>)}</nav>
    <Ruler />
    <div className="row"><span className="grow" /><Button kind="ghost" icon={custom ? <Check size={16} /> : <SlidersHorizontal size={16} />} onClick={() => setCustom(!custom)}>{custom ? 'Done arranging' : 'Arrange widgets'}</Button></div>
    <div className="widgets">{st.widgets.map((w, i) => { const V = W[w.id]; return (w.on || custom) && <section key={w.id} className={cx('panel', 'w-' + w.id, !w.on && 'off')}><header><h2>{WIDGETS[w.id]}</h2><span className="grow" />
      {custom ? <><IconBtn label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></IconBtn><IconBtn label="Move later" disabled={i === st.widgets.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></IconBtn><IconBtn label={w.on ? 'Hide widget' : 'Show widget'} onClick={() => flip(w.id)}>{w.on ? <Eye size={16} /> : <EyeOff size={16} />}</IconBtn></> : MORE[w.id] && <button className="link" onClick={() => go(MORE[w.id][1])}>{MORE[w.id][0]}</button>}</header>{w.on && <V />}</section> })}</div>
  </div>
}
