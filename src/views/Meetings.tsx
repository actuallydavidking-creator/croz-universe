import { useState } from 'react'
import { ArrowLeft, ListPlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Check, Meeting } from '../types'
import { getState, list, patch, useStore } from '../store/store'
import { cx, isDone, plural, today } from '../lib/util'
import { Button, CheckBox, Chip, Empty, IconBtn, Prose, SearchBox, Select, useDate } from '../ui/kit'
import { askDelete, edit, toggleTask } from '../ui/forms'
import { go } from '../ui/bus'

export default function Meetings({ id }: { id?: string }) {
  const s = useStore(), d = useDate(), [q, setQ] = useState(''), [p, setP] = useState('')
  const all = list(s, 'meeting').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)), show = all.filter(m => (!p || m.projectId === p) && [m.title, m.agenda, m.discussion, m.feedback, m.decisions, ...m.participants, ...m.actions.map(a => a.text)].join(' ').toLowerCase().includes(q.toLowerCase()))
  const m = id ? s.data.meeting[id] : undefined, shown = m || show[0], add = () => edit('meeting', { projectId: p }, r => go('meetings-' + r.id))
  const item = (x: Meeting) => <button key={x.id} className={cx('mitem', shown?.id === x.id && 'on')} onClick={() => go('meetings-' + x.id)}><b>{x.title}</b><small>{d(x.date)}{x.time && ` at ${x.time}`}</small><Chip p={s.data.project[x.projectId]} /></button>
  const next = show.filter(x => x.date >= today()).reverse(), past = show.filter(x => x.date < today())
  return <div className="page"><header className="page-head"><h1>Meeting notes</h1><Button kind="main" icon={<Plus size={17} />} onClick={add}>New meeting</Button></header>
    {!all.length ? <Empty title="No meetings yet" text="Capture feedback while it’s fresh and turn action items into tasks." critter="curlo"><Button kind="main" onClick={add}>New meeting</Button></Empty> : <><div className="filters"><SearchBox value={q} onChange={setQ} label="Search meetings" /><Select label="Project" value={p} onChange={setP} all="All projects" options={list(s, 'project').map(x => [x.id, x.name])} /></div>
      <div className={cx('master', m && 'has')}><nav aria-label="Meetings">{next.length > 0 && <h3>Today and ahead</h3>}{next.map(item)}{past.length > 0 && <h3>Past</h3>}{past.map(item)}{!show.length && <p className="muted">No matches.</p>}</nav>{shown && <Detail m={shown} />}</div></>}</div>
}
function Detail({ m }: { m: Meeting }) {
  const s = useStore(), d = useDate(), up = (id: string, v: Partial<Check> | null) => { const cur = getState().data.meeting[m.id]; if (cur) patch('meeting', m.id, { actions: v ? cur.actions.map(a => a.id === id ? { ...a, ...v } : a) : cur.actions.filter(a => a.id !== id) }) }
  const open = list(s, 'task').filter(t => !isDone(t)).sort((a, b) => +(b.projectId === m.projectId) - +(a.projectId === m.projectId))
  return <article className="sheet meeting"><button className="back only-narrow" onClick={() => go('meetings')}><ArrowLeft size={16} />All meetings</button><div className="row"><h1>{m.title}</h1><span className="grow" /><IconBtn label="Edit meeting" onClick={() => edit('meeting', m)}><Pencil size={17} /></IconBtn><IconBtn label="Delete meeting" onClick={() => askDelete('meeting', m.id, () => go('meetings'))}><Trash2 size={17} /></IconBtn></div>
    <div className="doc-meta"><span>{d(m.date)}{m.time && ` at ${m.time}`}</span><Chip p={s.data.project[m.projectId]} /></div>{m.participants.length > 0 && <p className="muted">With {m.participants.join(', ')}</p>}
    {([['agenda', 'Agenda'], ['discussion', 'Discussion'], ['feedback', 'Feedback received'], ['decisions', 'Decisions']] as [keyof Meeting, string][]).map(([k, l]) => (m[k] as string).trim() && <section key={k}><h2>{l}</h2><Prose text={m[k] as string} /></section>)}
    <section><h2>Action items</h2>{m.actions.map(a => { const t = a.taskId ? s.data.task[a.taskId] : undefined, done = t ? isDone(t) : a.done; return <div key={a.id} className={cx('action', done && 'done')}><CheckBox on={done} label={a.text} onChange={v => t ? toggleTask(t) : up(a.id, { done: v })} /><span>{a.text}</span>{t ? <span className="linked"><button className="link" onClick={() => edit('task', t)}>{t.title === a.text ? 'Open task' : t.title}</button><IconBtn label="Unlink task" onClick={() => up(a.id, { taskId: '', done })}><X size={13} /></IconBtn></span> : <span className="linked"><Button icon={<ListPlus size={15} />} onClick={() => edit('task', { title: a.text, projectId: m.projectId, status: a.done ? 'Completed' : 'To Do' }, r => up(a.id, { taskId: r.id }))}>Make task</Button>{open.length > 0 && <Select label={`Link “${a.text}” to a task`} value="" all="Link existing…" options={open.map(x => [x.id, x.title])} onChange={id => id && up(a.id, { taskId: id })} />}</span>}</div> })}{!m.actions.length && <p className="muted">No action items. Add them by editing the meeting.</p>}{m.actions.length > 0 && <small className="muted">{plural(m.actions.filter(a => a.taskId).length, 'item')} linked to tasks. Linked items stay in step with the task.</small>}</section></article>
}
