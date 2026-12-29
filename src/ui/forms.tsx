import { account } from '../store/google'
import { isHosted } from '../store/backend'
import { useMemo, useRef, useState, useEffect } from 'react'
import { Trash2, Copy, Play, Square, X, Plus } from 'lucide-react'
import { ASSET_CATEGORIES, CATEGORIES, DEFAULTS, IDEA_TYPES, PRIORITIES, PROJECT_COLORS, PROJECT_STATUSES, STATUSES, type ID, type Kind, type Kinds, type Task } from '../types'
import { create, getState, list, patch, remove, startTimer, stopTimer, timerOf, useStore } from '../store/store'
import { confirm, openForm, closeForm, toast, go, type FieldDef, type FormSpec } from './bus'
import { Area, Button, Checks, Colors, Dialog, DurInput, IconBtn, ImagePick, TagInput, CheckBox, useDate } from './kit'
import { ago, dur, fixUrl, plural, sumMin, today, uid, cx } from '../lib/util'

const title = (label: string, k = 'title', ph = ''): FieldDef => ({ k, label, t: 'text', req: true, ph })
const area = (k: string, label: string, ph = '', rows = 3): FieldDef => ({ k, label, t: 'area', ph, rows })
export const SKILL_CATS = ['Design skills', 'Professional skills']

type FormKind = 'task' | 'project' | 'asset' | 'collection' | 'journal' | 'skill' | 'work' | 'meeting' | 'idea' | 'time'
export const NAMES: Record<FormKind, string> = { task: 'task', project: 'project', asset: 'asset', collection: 'collection', journal: 'journal entry', skill: 'skill', work: 'archived work', meeting: 'meeting', idea: 'idea', time: 'time entry' }
export const FIELDS: Record<FormKind, FieldDef[]> = {
  task: [title('Task title', 'title', 'Resize hero banner for Stories'), area('description', 'Description'),
    { k: 'status', label: 'Status', t: 'select', opts: STATUSES, half: true }, { k: 'priority', label: 'Priority', t: 'select', opts: PRIORITIES, half: true },
    { k: 'projectId', label: 'Project', t: 'project' }, { k: 'start', label: 'Start date', t: 'date', half: true }, { k: 'due', label: 'Due date', t: 'date', half: true },
    { k: 'checklist', label: 'Checklist', t: 'checks' }, { k: 'tags', label: 'Tags', t: 'tags' }, area('notes', 'Personal notes')],
  project: [title('Project name', 'name'), area('description', 'Description'), { k: 'client', label: 'Client, company or department', t: 'text', half: true }, { k: 'category', label: 'Category', t: 'select', opts: CATEGORIES, half: true },
    { k: 'status', label: 'Status', t: 'select', opts: PROJECT_STATUSES, half: true }, { k: 'color', label: 'Colour', t: 'color', half: true }, { k: 'start', label: 'Start date', t: 'date', half: true }, { k: 'deadline', label: 'Deadline', t: 'date', half: true },
    { k: 'progressMode', label: 'Progress', t: 'select', opts: ['auto', 'manual'], half: true, hint: 'Auto counts completed tasks' }, { k: 'progress', label: 'Progress (%)', t: 'range', min: 0, max: 100, half: true, show: v => v.progressMode === 'manual' },
    { k: 'deliverables', label: 'Deliverables', t: 'checks' }, { k: 'tags', label: 'Tags', t: 'tags' }, { k: 'cover', label: 'Thumbnail', t: 'image' }, area('notes', 'Notes')],
  asset: [{ k: 'image', label: 'Image', t: 'image' }, title('Title'), { k: 'category', label: 'Category', t: 'select', opts: ASSET_CATEGORIES, half: true }, { k: 'collectionId', label: 'Collection', t: 'collection', half: true }, area('description', 'Description', '', 2),
    { k: 'url', label: 'Source URL', t: 'text', ph: 'https://' }, { k: 'colors', label: 'Colours', t: 'colors' }, { k: 'projectId', label: 'Project', t: 'project' }, { k: 'tags', label: 'Tags', t: 'tags' }, area('notes', 'Notes', '', 2)],
  collection: [title('Collection name', 'name')],
  journal: [{ k: 'date', label: 'Date', t: 'date', req: true, half: true }, { k: 'projectId', label: 'Related project', t: 'project', half: true }, area('did', 'What did I do today?'), area('learned', 'What did I learn?'), area('challenges', 'What challenges did I encounter?'), area('improve', 'What could I improve?'), area('tomorrow', 'What should I do tomorrow?'), area('notes', 'Personal notes', '', 2), { k: 'taskIds', label: 'Related tasks', t: 'tasks' }],
  skill: [title('Skill', 'name'), { k: 'category', label: 'Category', t: 'text', req: true, half: true, list: SKILL_CATS, hint: 'Pick one or type your own' }, { k: 'target', label: 'Goal score (1–10)', t: 'range', min: 1, max: 10, half: true }, { k: 'milestones', label: 'Goals and milestones', t: 'checks' }, area('notes', 'Learning notes')],
  work: [title('Title'), { k: 'images', label: 'Images', t: 'images' }, { k: 'category', label: 'Category', t: 'select', opts: CATEGORIES, half: true }, { k: 'completed', label: 'Completion date', t: 'date', half: true }, area('description', 'Description'), area('process', 'Creative process'), { k: 'tools', label: 'Tools used', t: 'tags' }, area('contribution', 'Personal contribution', '', 2), area('outcome', 'Final outcome', '', 2), area('reflection', 'Personal reflection', '', 2), { k: 'tags', label: 'Tags', t: 'tags' }, { k: 'portfolio', label: 'Portfolio-worthy', t: 'toggle' }],
  meeting: [title('Meeting title'), { k: 'date', label: 'Date', t: 'date', req: true, half: true }, { k: 'time', label: 'Time', t: 'time', half: true }, { k: 'participants', label: 'Participants', t: 'tags' }, { k: 'projectId', label: 'Related project', t: 'project' }, area('agenda', 'Agenda'), area('discussion', 'Discussion notes'), area('feedback', 'Feedback received'), area('decisions', 'Decisions made'), { k: 'actions', label: 'Action items', t: 'checks', hint: 'After saving, turn any action item into a task from the meeting page.' }],
  idea: [{ k: 'text', label: 'Idea', t: 'area', req: true }, { k: 'type', label: 'Type', t: 'select', opts: IDEA_TYPES, half: true }, { k: 'tags', label: 'Tags', t: 'tags', half: true }, area('notes', 'Notes')],
  time: [{ k: 'date', label: 'Date', t: 'date', req: true, half: true }, { k: 'minutes', label: 'Time spent', t: 'duration', req: true, half: true }, { k: 'projectId', label: 'Project', t: 'project', half: true }, { k: 'taskId', label: 'Task', t: 'task', half: true }, { k: 'desc', label: 'What did you work on?', t: 'text' }],
}

const recName = (r: any): string => r?.title || r?.name || r?.text?.slice(0, 60) || 'this entry'
/** Asks first, then deletes. Resolves true if the item was deleted. */
const driveCopy = (kind: Kind, r: any) => !isHosted() && !!account() && (kind === 'project' || (kind === 'asset' && r.image.startsWith('data:')) || (kind === 'brief' && r.images.length > 0))
export async function askDelete(kind: Kind, id: ID, after?: () => void) {
  const s = getState(), r = s.data[kind][id] as any; if (!r) return false
  const linked = kind === 'project' ? list(s, 'task').filter(t => t.projectId === id).length : 0
  const named = recName(r) === 'this entry' ? 'this entry' : `“${recName(r)}”`
  const text = kind === 'project' ? 'Its briefs, references, meetings, journal entries and time are kept but no longer linked to it. Its gallery and revisions are deleted.' : kind === 'collection' ? 'The assets inside are kept.' : 'This can’t be undone.'
  const drive = driveCopy(kind, r) ? ' Its copy in Google Drive moves to Drive’s trash, where you can restore it for 30 days.' : ''
  const a = await confirm({ title: `Delete ${named}?`, text: text + drive, action: 'Delete', danger: true, option: linked ? `Also delete its ${plural(linked, 'task')}` : undefined })
  if (!a.ok) return false
  remove(kind, id, a.option); toast('Deleted'); after?.(); return true
}
export function duplicate(kind: Kind, id: ID) {
  const r = getState().data[kind][id] as any; if (!r) return
  const { id: _i, sample: _s, ...rest } = structuredClone(r)
  if ('title' in rest) rest.title += ' (copy)'; else if ('name' in rest) rest.name += ' (copy)'
  if (kind === 'task') { rest.checklist = rest.checklist.map((c: any) => ({ ...c, id: uid(), done: false })); rest.status = 'To Do' }
  if (kind === 'project') Object.assign(rest, { gallery: [], revisions: [], feedback: [], handoff: rest.handoff.map((c: any) => ({ ...c, id: uid(), done: false })), archived: false, deliverables: rest.deliverables.map((c: any) => ({ ...c, id: uid(), done: false })) })
  const made = create(kind, rest)
  if (kind === 'project') list(getState(), 'task').filter(t => t.projectId === id).forEach(t => { const { id: _x, sample: _y, ...tr } = structuredClone(t); create('task', { ...tr, projectId: made.id, status: 'To Do', checklist: tr.checklist.map(c => ({ ...c, id: uid(), done: false })) }) })
  toast(kind === 'project' ? 'Project duplicated with its tasks reset to To Do' : 'Duplicated')
  return made
}

const check = (kind: FormKind) => (v: any) => {
  if (kind === 'task' && v.start && v.due && v.due < v.start) return 'The due date is before the start date.'
  if (kind === 'project' && v.start && v.deadline && v.deadline < v.start) return 'The deadline is before the start date.'
  if (kind === 'journal' && !['did', 'learned', 'challenges', 'improve', 'tomorrow', 'notes'].some(k => v[k].trim())) return 'Write something in at least one box.'
  if (kind === 'asset' && v.url && !fixUrl(v.url)) return 'The source URL should start with https://'
  return ''
}
/** Opens the form for a new item (no id) or an existing one. */
export function edit<K extends FormKind>(kind: K, value: Partial<Kinds[K]> = {}, after?: (r: Kinds[K]) => void, draft?: any) {
  const id = value.id, seed: any = { ...structuredClone(DEFAULTS[kind]), ...structuredClone(value) }
  if (!id) { if ('date' in seed && !seed.date) seed.date = today(); if (kind === 'work' && !seed.completed) seed.completed = today() }
  openForm({
    key: kind + (id || ''), title: (id ? 'Edit ' : 'New ') + NAMES[kind], fields: FIELDS[kind], value: draft || seed, save: id ? 'Save changes' : `Create ${NAMES[kind]}`, check: check(kind), re: { kind, id },
    onSave: v => {
      if (kind === 'asset') v.url = fixUrl(v.url)
      if (kind === 'time' && v.taskId && !v.projectId) v.projectId = getState().data.task[v.taskId]?.projectId || ''
      if (id) {
        // write only what changed here, so edits made elsewhere meanwhile survive
        const ch: any = {}; for (const f of FIELDS[kind]) if (JSON.stringify(v[f.k]) !== JSON.stringify(seed[f.k])) ch[f.k] = v[f.k]
        if (v.projectId !== seed.projectId) ch.projectId = v.projectId
        if (Object.keys(ch).length) patch(kind, id, ch)
        toast('Saved'); after?.(getState().data[kind][id] as Kinds[K])
      } else { const r = create(kind, v); toast(`${NAMES[kind][0].toUpperCase() + NAMES[kind].slice(1)} created`); after?.(r) }
    },
    extra: kind === 'task' && id ? () => <TaskExtra id={id} /> : undefined,
    onDelete: id ? () => askDelete(kind, id, closeForm) : undefined,
    onDuplicate: id && (kind === 'task' || kind === 'project' || kind === 'asset') ? () => { duplicate(kind, id); closeForm() } : undefined,
  })
}
function TaskExtra({ id }: { id: ID }) {
  const s = useStore(), t = s.data.task[id], d = useDate(); if (!t) return null
  const e = list(s, 'time').filter(x => x.taskId === id).sort((a, b) => b.date.localeCompare(a.date)), on = timerOf(s)?.taskId === id
  return <section className="task-extra"><div className="row"><h3>Time tracked: {dur(sumMin(e))}</h3><span className="grow" />
    {on ? <Button icon={<Square size={14} />} onClick={() => stopTimer()}>Stop timer</Button> : <Button icon={<Play size={14} />} onClick={() => startTimer({ taskId: id })}>Start timer</Button>}
    <Button kind="ghost" icon={<Plus size={14} />} onClick={() => edit('time', { taskId: id, projectId: t.projectId })}>Log time</Button></div>
    {e.slice(0, 4).map(x => <button type="button" className="line-btn" key={x.id} onClick={() => edit('time', x)}><span>{x.desc || 'No description'}</span><small>{d(x.date)}</small><b>{dur(x.minutes)}</b></button>)}
    <small className="muted">Created {ago(t.created)}. Last updated {ago(t.updated)}.</small></section>
}

function TaskPicker({ value, onChange, projectId }: { value: ID[]; onChange: (v: ID[]) => void; projectId?: ID }) {
  const s = useStore(), [q, setQ] = useState('')
  const all = list(s, 'task').filter(t => value.includes(t.id) || t.title.toLowerCase().includes(q.toLowerCase())).sort((a, b) => +value.includes(b.id) - +value.includes(a.id) || +(b.projectId === projectId && !!projectId) - +(a.projectId === projectId && !!projectId) || b.updated - a.updated)
  return <div className="task-picker"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a task" aria-label="Find a task" /><div>{all.slice(0, 30).map(t => <label key={t.id}><CheckBox on={value.includes(t.id)} label={t.title} onChange={on => onChange(on ? [...value, t.id] : value.filter(x => x !== t.id))} /><span>{t.title}</span></label>)}{!all.length && <p className="muted">No matching tasks</p>}</div></div>
}
function LinksInput({ value, onChange }: { value: { id: ID; label: string; url: string }[]; onChange: (v: any) => void }) {
  return <div className="links-input">{value.map(l => <div key={l.id}><input aria-label="Link name" placeholder="Name" value={l.label} onChange={e => onChange(value.map(x => x.id === l.id ? { ...x, label: e.target.value } : x))} /><input aria-label="Link address" placeholder="https://" value={l.url} onChange={e => onChange(value.map(x => x.id === l.id ? { ...x, url: e.target.value } : x))} /><IconBtn label="Remove link" onClick={() => onChange(value.filter(x => x.id !== l.id))}><X size={14} /></IconBtn></div>)}<Button kind="ghost" icon={<Plus size={14} />} onClick={() => onChange([...value, { id: uid(), label: '', url: '' }])}>Add link</Button></div>
}

export function Field({ f, v, set }: { f: FieldDef; v: any; set: (k: string, x: any) => void }) {
  const s = useStore(), id = 'f-' + f.k, val = v[f.k], ch = (x: any) => set(f.k, x)
  const projects = list(s, 'project').filter(p => !p.archived || p.id === val).sort((a, b) => a.name.localeCompare(b.name))
  const input = () => {
    switch (f.t) {
      case 'area': return <Area id={id} value={val} rows={f.rows} placeholder={f.ph} onChange={ch} />
      case 'date': case 'time': return <input id={id} type={f.t} value={val} onChange={e => ch(e.target.value)} />
      case 'select': return <select id={id} value={val} onChange={e => ch(e.target.value)}>{f.opts!.map(o => <option key={o} value={o}>{o === 'auto' ? 'Automatic, from tasks' : o === 'manual' ? 'Set by hand' : o}</option>)}</select>
      case 'project': return <select id={id} value={val} onChange={e => { ch(e.target.value); if ('taskId' in v && e.target.value && s.data.task[v.taskId]?.projectId !== e.target.value) set('taskId', '') }}><option value="">No project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      case 'task': return <select id={id} value={val} onChange={e => ch(e.target.value)}><option value="">No task</option>{list(s, 'task').filter(t => !v.projectId || t.projectId === v.projectId).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
      case 'collection': return <select id={id} value={val} onChange={e => ch(e.target.value)}><option value="">No collection</option>{list(s, 'collection').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      case 'tasks': return <TaskPicker value={val} onChange={ch} projectId={v.projectId} />
      case 'tags': return <TagInput id={id} value={val} onChange={ch} />
      case 'checks': return <Checks value={val} onChange={ch} />
      case 'image': return <ImagePick value={val ? [val] : []} onChange={x => ch(x[0] || '')} />
      case 'images': return <ImagePick many value={val} onChange={ch} />
      case 'links': return <LinksInput value={val} onChange={ch} />
      case 'colors': return <Colors value={val} onChange={ch} images={v.image ? [v.image] : []} />
      case 'color': return <div className="color-row" role="group" aria-label={f.label}>{PROJECT_COLORS.map(c => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={c === val} onClick={() => ch(c)} />)}</div>
      case 'number': return <input id={id} type="number" min={f.min} max={f.max} value={val} onChange={e => ch(+e.target.value)} />
      case 'range': return <div className="range"><input id={id} type="range" min={f.min} max={f.max} value={val} onChange={e => ch(+e.target.value)} /><output>{val}</output></div>
      case 'duration': return <DurInput id={id} value={val} onChange={ch} />
      case 'toggle': return <Toggle label={f.label} on={val} onChange={ch} />
      default: return <input id={id} value={val} placeholder={f.ph} list={f.list ? id + '-l' : undefined} onChange={e => ch(e.target.value)} />
    }
  }
  return <div className={cx('field', f.half && 'half')}>{f.t !== 'toggle' && <label htmlFor={id}>{f.label}{f.req && <span className="muted"> (required)</span>}</label>}{input()}{f.list && <datalist id={id + '-l'}>{f.list.map(x => <option key={x} value={x} />)}</datalist>}{f.hint && <small className="muted">{f.hint}</small>}</div>
}
export const Toggle = ({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) => <button type="button" role="switch" aria-checked={on} className="toggle" onClick={() => onChange(!on)}><span>{label}{hint && <small className="muted">{hint}</small>}</span><i /></button>

/** Unsaved values of the open form, kept so an app update doesn't lose typing. */
export const drafts: { current: { re: FormSpec['re']; value: any } | null } = { current: null }
export function FormDialog({ f }: { f: FormSpec }) {
  const [v, setV] = useState(() => structuredClone(f.value)), [err, setErr] = useState(''), first = useRef(JSON.stringify(f.value))
  const set = (k: string, x: any) => { setErr(''); setV((o: any) => ({ ...o, [k]: x })) }
  const fields = useMemo(() => f.fields.filter(x => !x.show || x.show(v)), [f, v])
  const dirty = JSON.stringify(v) !== first.current
  useEffect(() => { drafts.current = f.re && dirty ? { re: f.re, value: v } : null; return () => { drafts.current = null } })
  const close = async () => { if (!dirty || (await confirm({ title: 'Discard your changes?', text: 'What you typed here hasn’t been saved.', action: 'Discard', danger: true })).ok) closeForm() }
  const save = () => {
    const miss = fields.find(x => x.req && (typeof v[x.k] === 'string' ? !v[x.k].trim() : !v[x.k]))
    const e = miss ? (miss.t === 'duration' ? 'Enter a time like 1h 30m.' : `Add ${/^[aeiou]/i.test(miss.label) ? 'an' : 'a'} ${miss.label.toLowerCase()} to continue.`) : f.check?.(v) || ''
    if (e) { setErr(e); if (miss) document.getElementById('f-' + miss.k)?.focus(); return }
    closeForm(); f.onSave(structuredClone(v))
  }
  return <Dialog title={f.title} onClose={close} side className="form" foot={<>
    {f.onDelete && <IconBtn label="Delete" className="danger" onClick={f.onDelete}><Trash2 size={18} /></IconBtn>}
    {f.onDuplicate && <IconBtn label="Duplicate" onClick={f.onDuplicate}><Copy size={18} /></IconBtn>}
    <span className="grow" role="alert">{err && <span className="bad">{err}</span>}</span><Button onClick={close}>Cancel</Button><Button kind="main" onClick={save}>{f.save}</Button></>}>
    <form className="fields" onSubmit={e => { e.preventDefault(); save() }} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save() } }}>
      {fields.map(x => <Field key={x.k} f={x} v={v} set={set} />)}<button type="submit" hidden /></form>
    {f.extra?.(v)}
  </Dialog>
}
/** Turns an idea into a task or a project and links the two. */
export function convertIdea(id: ID, to: 'task' | 'project') {
  const i = getState().data.idea[id]; if (!i) return
  const [head, ...rest] = i.text.split('\n'), short = head.length > 80 ? head.slice(0, 77) + '…' : head
  const description = [head.length > 80 ? head : '', ...rest, i.notes].filter(Boolean).join('\n')
  const done = (r: { id: ID }) => { patch('idea', id, { convertedKind: to, convertedId: r.id }); if (to === 'project') go('project-' + r.id) }
  to === 'task' ? edit('task', { title: short, description, tags: i.tags }, done) : edit('project', { name: short, description, tags: i.tags }, done)
}
/** Copies a finished project into My Archive as a draft to complete. The project itself stays. */
export function sendToArchive(id: ID) {
  const p = getState().data.project[id]; if (!p) return
  const ts = list(getState(), 'task').filter(t => t.projectId === id).map(t => t.completedAt).filter(Boolean).sort()
  edit('work', { title: p.name, description: p.description, category: p.category, tags: [...p.tags], images: (p.gallery.length ? p.gallery.map(g => g.image) : [p.cover]).filter(Boolean), completed: ts.at(-1) || today(), outcome: p.deliverables.filter(d => d.done).map(d => d.text).join('\n'), process: [...p.revisions].sort((a, b) => a.number - b.number).map(r => `Revision ${r.number}: ${r.description}`).join('\n') }, () => go('archive'))
}
export const toggleTask = (t: Task) => patch('task', t.id, { status: t.status === 'Completed' ? 'To Do' : 'Completed' })
