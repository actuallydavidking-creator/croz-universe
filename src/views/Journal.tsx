import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Journal as J } from '../types'
import { list, useStore } from '../store/store'
import { addDays, addMonths, dur, endOfMonth, fmt, isDone, monthName, plural, relDay, startOfMonth, startOfWeek, sumMin, today, dayName } from '../lib/util'
import { Button, Chip, Empty, IconBtn, Prose, SearchBox, Segment, Select, Stepper, useDate } from '../ui/kit'
import { askDelete, edit } from '../ui/forms'
import Month from '../ui/Month'
import Report from './Report'

const Q: [keyof J, string][] = [['did', 'What I did'], ['learned', 'What I learned'], ['challenges', 'Challenges'], ['improve', 'What I could improve'], ['tomorrow', 'For tomorrow'], ['notes', 'Notes']]
function Entry({ j }: { j: J }) {
  const s = useStore()
  return <article className="entry"><div className="row"><Chip p={s.data.project[j.projectId]} /><span className="grow" /><IconBtn label="Edit entry" onClick={() => edit('journal', j)}><Pencil size={15} /></IconBtn><IconBtn label="Delete entry" onClick={() => askDelete('journal', j.id)}><Trash2 size={15} /></IconBtn></div>
    {Q.map(([k, l]) => (j[k] as string).trim() && <section key={k}><h4>{l}</h4><Prose text={j[k] as string} /></section>)}
    {j.taskIds.some(t => s.data.task[t]) && <section><h4>Related tasks</h4>{j.taskIds.map(t => s.data.task[t] && <button key={t} className="line-btn" onClick={() => edit('task', s.data.task[t])}><span>{s.data.task[t].title}</span><small>{s.data.task[t].status}</small></button>)}</section>}</article>
}
export default function Journal() {
  const s = useStore(), d = useDate(), [v, setV] = useState<'Timeline' | 'Calendar' | 'Recap' | 'Report'>('Timeline'), [q, setQ] = useState(''), [p, setP] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState(''), [n, setN] = useState(20)
  const all = list(s, 'journal').sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created)
  const show = all.filter(j => (!p || j.projectId === p) && (!from || j.date >= from) && (!to || j.date <= to) && Q.map(([k]) => j[k]).join(' ').toLowerCase().includes(q.toLowerCase()))
  const days = [...new Set(show.slice(0, n).map(j => j.date))]
  return <div className="page"><header className="page-head"><h1>Daily journal</h1><Segment label="View" value={v} options={['Timeline', 'Calendar', 'Recap', 'Report']} onChange={setV} /><Button kind="main" icon={<Plus size={17} />} onClick={() => edit('journal')}>New entry</Button></header>
    {v === 'Report' ? <Report /> : !all.length ? <Empty title="How did today go?" text="A few lines a day makes your internship report almost write itself." critter="nibbin"><Button kind="main" onClick={() => edit('journal')}>Write today’s entry</Button></Empty> : v === 'Recap' ? <Recap /> : <>
      <div className="filters"><SearchBox value={q} onChange={setQ} label="Search journal" /><Select label="Project" value={p} onChange={setP} all="All projects" options={list(s, 'project').map(x => [x.id, x.name])} />{v === 'Timeline' && <><label className="inline">From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="inline">To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label></>}</div>
      {v === 'Calendar' ? <Month addLabel="Write entry" onAdd={date => edit('journal', { date })} events={show.map(j => ({ id: j.id, date: j.date, label: j.did || j.learned || j.notes || 'Entry', color: s.data.project[j.projectId]?.color || 'var(--accent)', onClick: () => edit('journal', j) }))} render={day => <>{show.filter(j => j.date === day).map(j => <Entry key={j.id} j={j} />)}</>} />
        : show.length ? <div className="timeline">{days.map(x => <section key={x}><header><h2>{relDay(x, s.settings.dateFormat)}</h2><small>{dayName(x)}, {d(x)}</small></header><div>{show.filter(j => j.date === x).map(j => <Entry key={j.id} j={j} />)}</div></section>)}{show.length > n && <Button onClick={() => setN(n + 20)}>Show older entries</Button>}</div> : <Empty title="No matches" text="Try a different search, project or date range." critter="nibbin" />}</>}</div>
}
function Recap() {
  const s = useStore(), [per, setPer] = useState<'Week' | 'Month'>('Week'), [at, setAt] = useState(today()), f = s.settings.dateFormat
  const a = per === 'Week' ? startOfWeek(at, s.settings.weekStart) : startOfMonth(at), b = per === 'Week' ? addDays(a, 6) : endOfMonth(a), inR = (x: string) => x >= a && x <= b
  const js = list(s, 'journal').filter(j => inR(j.date)).sort((x, y) => x.date.localeCompare(y.date)), done = list(s, 'task').filter(t => isDone(t) && inR(t.completedAt)), mins = sumMin(list(s, 'time').filter(t => inR(t.date)))
  const move = (n: number) => setAt(per === 'Week' ? addDays(a, 7 * n) : addMonths(a, n))
  const parts: [keyof J, string][] = [['did', 'What you worked on'], ['learned', 'What you learned'], ['challenges', 'What was hard'], ['improve', 'What to improve']]
  return <div className="recap"><div className="row wrap"><Segment label="Period" value={per} options={['Week', 'Month']} onChange={setPer} /><Stepper label={per === 'Week' ? `${fmt(a, f)} to ${fmt(b, f)}` : monthName(a)} onPrev={() => move(-1)} onNext={() => move(1)} onNow={() => setAt(today())} /></div>
    <p className="lede">{js.length ? `You wrote ${plural(js.length, 'entry', 'entries')} on ${plural(new Set(js.map(j => j.date)).size, 'day')}, finished ${plural(done.length, 'task')} and logged ${dur(mins)}.` : 'No journal entries in this period.'}</p>
    {js.length > 0 && <div className="recap-grid">{parts.map(([k, l]) => { const x = js.filter(j => (j[k] as string).trim()); return <section className="panel" key={k}><header><h2>{l}</h2></header>{x.map(j => <button key={j.id} className="quote" onClick={() => edit('journal', j)}><span>{j[k] as string}</span><small>{fmt(j.date, f)}</small></button>)}{!x.length && <p className="muted">Nothing noted.</p>}</section> })}</div>}
    {done.length > 0 && <section className="panel"><header><h2>Tasks finished</h2></header>{done.map(t => <button key={t.id} className="line-btn" onClick={() => edit('task', t)}><span>{t.title}</span><small>{fmt(t.completedAt, f)}</small></button>)}</section>}<p className="muted">Recaps are assembled from your own entries, tasks and time log. Nothing is added or rewritten.</p></div>
}
