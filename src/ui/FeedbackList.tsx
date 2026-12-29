import { useState } from 'react'
import { ListPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Feedback, Project } from '../types'
import { getState, patch } from '../store/store'
import { cx, today, uid } from '../lib/util'
import { Button, CheckBox, IconBtn, Segment, useDate } from './kit'
import { edit } from './forms'
import { confirm, openForm, toast } from './bus'

/** Every comment on a project, kept open until it has been dealt with. */
export default function FeedbackList({ p }: { p: Project }) {
  const d = useDate(), [v, setV] = useState<'Open' | 'Resolved' | 'All'>('Open'), open = p.feedback.filter(f => !f.done).length
  const put = (fn: (x: Feedback[]) => Feedback[]) => patch('project', p.id, { feedback: fn(getState().data.project[p.id].feedback) })
  const form = (f?: Feedback) => openForm({ key: 'fb', title: f ? 'Edit feedback' : 'Add feedback', save: f ? 'Save changes' : 'Add feedback', value: f || { id: uid(), text: '', from: '', date: today(), done: false, revision: Math.max(0, ...p.revisions.map(r => r.number)) }, fields: [{ k: 'text', label: 'Feedback', t: 'area', req: true, rows: 4 }, { k: 'from', label: 'Who said it', t: 'text', half: true }, { k: 'date', label: 'Date', t: 'date', req: true, half: true }, { k: 'revision', label: 'About revision number', t: 'number', min: 0, hint: 'Use 0 if it isn’t about a specific revision' }], onSave: x => { put(a => f ? a.map(y => y.id === f.id ? x : y) : [...a, x]); toast('Feedback saved') } })
  const del = async (f: Feedback) => { if ((await confirm({ title: 'Delete this feedback?', text: 'To keep a record of it, mark it resolved instead.', action: 'Delete', danger: true })).ok) put(a => a.filter(x => x.id !== f.id)) }
  const show = p.feedback.filter(f => v === 'All' || f.done === (v === 'Resolved')).sort((a, b) => +a.done - +b.done || b.date.localeCompare(a.date))
  return <><div className="row wrap"><h2>Feedback</h2><span className="muted">{open ? `${open} open` : p.feedback.length ? 'All resolved' : ''}</span><span className="grow" /><Button icon={<Plus size={15} />} onClick={() => form()}>Add feedback</Button></div>{p.feedback.length > 0 && <div><Segment label="Show" value={v} options={['Open', 'Resolved', 'All']} onChange={setV} /></div>}
    {show.map(f => <div key={f.id} className={cx('fb', f.done && 'done')}><CheckBox on={f.done} label={`Resolve: ${f.text}`} onChange={done => put(a => a.map(x => x.id === f.id ? { ...x, done } : x))} /><div><p>{f.text}</p><small className="muted">{[f.from, d(f.date), f.revision > 0 && `revision ${f.revision}`].filter(Boolean).join(', ')}</small></div><IconBtn label="Make a task" onClick={() => edit('task', { title: f.text.split('\n')[0].slice(0, 90), description: f.text, projectId: p.id, tags: ['feedback'] })}><ListPlus size={16} /></IconBtn><IconBtn label="Edit feedback" onClick={() => form(f)}><Pencil size={15} /></IconBtn><IconBtn label="Delete feedback" onClick={() => del(f)}><Trash2 size={15} /></IconBtn></div>)}
    {!show.length && <p className="muted">{p.feedback.length ? 'Nothing here.' : 'Log each client or supervisor comment, then tick it off once it’s handled.'}</p>}</>
}
