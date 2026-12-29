import { useState } from 'react'
import { CalendarDays, Columns3, Copy, List, MoreHorizontal, Pencil, Play, Plus, Trash2, ListChecks } from 'lucide-react'
import { PRIORITIES, STATUSES, type Task } from '../types'
import { list, patch, startTimer, useStore } from '../store/store'
import { cx, isDone, isOverdue, PRI_RANK, relDay, today } from '../lib/util'
import { Button, CheckBox, Chip, Empty, IconBtn, Item, Menu, Priority, SearchBox, Segment, Select, Status, Tags } from '../ui/kit'
import { askDelete, duplicate, edit, toggleTask } from '../ui/forms'
import Month from '../ui/Month'
import { go } from '../ui/bus'

const TaskMenu = ({ t }: { t: Task }) => <Menu button={p => <IconBtn label="Task actions" {...p}><MoreHorizontal size={17} /></IconBtn>}>
  <Item icon={<Pencil size={15} />} onClick={() => edit('task', t)}>Open</Item><Item icon={<Play size={15} />} onClick={() => startTimer({ taskId: t.id })}>Start timer</Item><Item icon={<Copy size={15} />} onClick={() => duplicate('task', t.id)}>Duplicate</Item>
  <hr />{STATUSES.filter(x => x !== t.status).map(x => <Item key={x} onClick={() => patch('task', t.id, { status: x })}>Move to {x}</Item>)}<hr /><Item danger icon={<Trash2 size={15} />} onClick={() => askDelete('task', t.id)}>Delete</Item></Menu>

export function sortTasks(ts: Task[], by: string, name: (id: string) => string) {
  const due = (a: Task, b: Task) => (a.due || '9999').localeCompare(b.due || '9999')
  const f: Record<string, (a: Task, b: Task) => number> = { Deadline: due, Priority: (a, b) => PRI_RANK[a.priority] - PRI_RANK[b.priority], Status: (a, b) => STATUSES.indexOf(a.status as any) - STATUSES.indexOf(b.status as any), Project: (a, b) => name(a.projectId).localeCompare(name(b.projectId)), Newest: (a, b) => b.created - a.created }
  return [...ts].sort((a, b) => f[by](a, b) || due(a, b) || a.created - b.created)
}
export function Board({ tasks, projectId = '' }: { tasks: Task[]; projectId?: string }) {
  const s = useStore(), [drag, setDrag] = useState(''), [over, setOver] = useState('')
  return <div className="board">{STATUSES.map(st => { const col = tasks.filter(t => t.status === st); return <section key={st} className={cx('col', over === st && 'over')} onDragOver={e => { if (drag) { e.preventDefault(); setOver(st) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver('') }} onDrop={e => { e.preventDefault(); if (drag && s.data.task[drag]?.status !== st) patch('task', drag, { status: st }); setDrag(''); setOver('') }}>
    <header><Status s={st} /><small>{col.length}</small><span className="grow" /><IconBtn label={`Add task to ${st}`} onClick={() => edit('task', { status: st, projectId })}><Plus size={16} /></IconBtn></header>
    <div className="cards">{col.map(t => { const n = t.checklist.length, d = t.checklist.filter(c => c.done).length; return <article key={t.id} draggable className={cx('tcard', drag === t.id && 'dragging', isOverdue(t) && 'late')} style={{ '--c': s.data.project[t.projectId]?.color || 'transparent' } as any} onDragStart={e => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; setDrag(t.id) }} onDragEnd={() => { setDrag(''); setOver('') }}>
      <div className="row top"><CheckBox on={isDone(t)} label={`Complete ${t.title}`} onChange={() => toggleTask(t)} /><button className="tt" onClick={() => edit('task', t)}>{t.title}</button><TaskMenu t={t} /></div>
      {!projectId && <Chip p={s.data.project[t.projectId]} />}<Tags items={t.tags.slice(0, 3)} />
      <footer><Priority p={t.priority} />{n > 0 && <span><ListChecks size={14} /> {d}/{n}</span>}<span className="grow" />{t.due && <time className={isOverdue(t) ? 'late' : ''}>{relDay(t.due, s.settings.dateFormat)}</time>}</footer></article> })}
      {!col.length && <p className="col-empty">{drag ? 'Drop here' : 'No tasks'}</p>}</div></section> })}</div>
}
export function TaskList({ tasks, hideProject }: { tasks: Task[]; hideProject?: boolean }) {
  const s = useStore()
  return <div className="tlist">{tasks.map(t => <div key={t.id} className={cx('trow', isDone(t) && 'done')}><CheckBox on={isDone(t)} label={`Complete ${t.title}`} onChange={() => toggleTask(t)} /><button className="tt" onClick={() => edit('task', t)}>{t.title}</button><span className="meta">{!hideProject && <Chip p={s.data.project[t.projectId]} />}<Status s={t.status} /><Priority p={t.priority} /><time className={isOverdue(t) ? 'late' : ''}>{t.due ? relDay(t.due, s.settings.dateFormat) : 'No date'}</time></span><TaskMenu t={t} /></div>)}</div>
}
type View = 'Board' | 'List' | 'Calendar'
let kept: { view: View; q: string; project: string; prio: string; tag: string; sort: string } = { view: 'Board', q: '', project: '', prio: '', tag: '', sort: 'Deadline' }
export default function Tasks({ preset }: { preset?: string }) {
  const s = useStore(), [f, setF] = useState(() => ({ ...kept, view: preset === 'calendar' ? 'Calendar' as View : preset ? 'List' as View : kept.view }))
  const up = (p: Partial<typeof f>) => { const n = { ...f, ...p }; setF(n); kept = n }
  const all = list(s, 'task'), pres = preset && preset !== 'calendar' ? preset : ''
  const tests: Record<string, [string, (t: Task) => boolean]> = { open: ['pending tasks', t => !isDone(t)], today: ['tasks due today', t => !isDone(t) && t.due === today()], overdue: ['overdue tasks', isOverdue], done: ['completed tasks', isDone] }
  const q = f.q.toLowerCase()
  const show = sortTasks(all.filter(t => (!q || [t.title, t.description, t.notes, ...t.tags].join(' ').toLowerCase().includes(q)) && (!f.project || (f.project === 'none' ? !t.projectId : t.projectId === f.project)) && (!f.prio || t.priority === f.prio) && (!f.tag || t.tags.includes(f.tag)) && (!pres || tests[pres]?.[1](t))), f.sort, id => s.data.project[id]?.name || '~')
  const tags = [...new Set(all.flatMap(t => t.tags))].sort(), active = f.q || f.project || f.prio || f.tag || pres
  const view = <Segment<View> label="View" value={f.view} onChange={v => up({ view: v })} options={[{ v: 'Board', l: <><Columns3 size={15} />Board</> }, { v: 'List', l: <><List size={15} />List</> }, { v: 'Calendar', l: <><CalendarDays size={15} />Calendar</> }]} />
  return <div className="page wide"><header className="page-head"><h1>My tasks</h1>{view}<Button kind="main" icon={<Plus size={17} />} onClick={() => edit('task', { projectId: f.project === 'none' ? '' : f.project })}>New task</Button></header>
    <div className="filters"><SearchBox value={f.q} onChange={q => up({ q })} label="Search tasks" /><Select label="Project" value={f.project} onChange={project => up({ project })} all="All projects" options={[['none', 'No project'], ...list(s, 'project').map(p => [p.id, p.name] as [string, string])]} /><Select label="Priority" value={f.prio} onChange={prio => up({ prio })} all="Any priority" options={PRIORITIES} />{tags.length > 0 && <Select label="Tag" value={f.tag} onChange={tag => up({ tag })} all="Any tag" options={tags} />}{f.view !== 'Calendar' && <Select label="Sort by" value={f.sort} onChange={sort => up({ sort })} options={['Deadline', 'Priority', 'Status', 'Project', 'Newest'].map(x => [x, 'Sort: ' + x])} />}
      {active && <Button kind="ghost" onClick={() => { up({ q: '', project: '', prio: '', tag: '' }); go('tasks') }}>{pres && tests[pres] ? `Showing ${tests[pres][0]}. Clear` : 'Clear filters'}</Button>}</div>
    {!all.length ? <Empty title="No tasks yet" text="Add the first thing on your plate. You can sort out dates and projects later."><Button kind="main" onClick={() => edit('task')}>New task</Button></Empty>
      : f.view === 'Calendar' ? <Month addLabel="Add task" onAdd={due => edit('task', { due })} render={day => <TaskList tasks={show.filter(t => t.due === day)} />} events={show.filter(t => t.due).map(t => ({ id: t.id, date: t.due, label: t.title, color: s.data.project[t.projectId]?.color || 'var(--muted)', tone: isDone(t) ? 'done' : isOverdue(t) ? 'late' : '', onClick: () => edit('task', t) }))} />
      : !show.length ? <Empty title="No matches" text="Try fewer filters or a different search." critter="nibbin" /> : f.view === 'Board' ? <Board tasks={show} /> : <TaskList tasks={show} />}</div>
}
