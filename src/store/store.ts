import { useSyncExternalStore } from 'react'
import { DEFAULTS, STATUSES, type Focus, type ID, type Kind, type Kinds, type Rec, type Settings, type Task, type Timer } from '../types'
import { cloudBackend, isHosted, localBackend, type Backend, type Change } from './backend'
import { refsIn } from './images'
import { today, toKey, uid } from '../lib/util'
import { toast, celebrate } from '../ui/bus'
import { CRITTERS } from '../ui/critters-data'

type Data = { [K in Kind]: Record<ID, Kinds[K]> }
export interface State {
  phase: 'loading' | 'unavailable' | 'ready'
  /** true once storage has confirmed what it holds, so first-run setup can be offered safely */
  sure: boolean
  mode: Backend['mode']
  saving: number
  unsaved: number
  lost: string
  data: Data
  settings: Settings
}

export const KINDS = Object.keys(DEFAULTS) as Kind[]
const blank = () => Object.fromEntries(KINDS.map(k => [k, {}])) as Data

/** Returns a complete record, replacing any missing or wrongly typed field with its default. */
export function normalize<K extends Kind>(kind: K, id: ID, raw: any): Kinds[K] {
  const out: any = { id, created: +raw?.created || Date.now(), updated: +raw?.updated || Date.now() }
  if (raw?.sample) out.sample = true
  for (const [k, d] of Object.entries(DEFAULTS[kind])) {
    const v = raw?.[k]
    out[k] = Array.isArray(d) ? (Array.isArray(v) ? v : [...d]) : typeof v === typeof d && !(typeof v === 'number' && !isFinite(v)) ? v : d
  }
  const strings = { task: ['tags'], project: ['tags'], brief: ['palette', 'images'], template: ['palette'], asset: ['tags', 'colors'], journal: ['taskIds'], work: ['images', 'tools', 'tags'], meeting: ['participants'], idea: ['tags'], settings: ['dismissed', 'unlocked', 'kept'] } as Record<string, string[]>
  for (const k of strings[kind] || []) out[k] = out[k].filter((x: unknown) => typeof x === 'string')
  const rows = { task: ['checklist'], project: ['deliverables', 'gallery', 'revisions', 'feedback', 'handoff'], brief: ['links', 'custom', 'revisions', 'handoff'], template: ['custom'], skill: ['history', 'milestones'], meeting: ['actions'], settings: ['widgets'] } as Record<string, string[]>
  for (const k of rows[kind] || []) out[k] = out[k].filter((x: any) => x && typeof x === 'object').map((x: any) => ({ ...x, id: String(x.id || uid()) }))
  if (kind === 'task' && !STATUSES.includes(out.status)) out.status = 'To Do'
  if (kind === 'settings') {
    const known = DEFAULTS.settings.widgets.map(w => w.id)
    out.widgets = out.widgets.filter((w: any) => known.includes(w.id))
    for (const w of known) if (!out.widgets.some((x: any) => x.id === w)) w === 'internship' ? out.widgets.unshift({ id: w, on: true }) : out.widgets.push({ id: w, on: true })
    if (!['dark', 'light', 'inkwild'].includes(out.theme)) out.theme = 'dark'
  }
  return out
}

const cachedTheme = () => { try { return localStorage.getItem('croz-theme') || '' } catch { return '' } }
let state: State = { phase: 'loading', sure: false, mode: 'local', saving: 0, unsaved: 0, lost: '', data: blank(), settings: normalize('settings', 'settings', { theme: cachedTheme() || 'dark' }) }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const getState = () => state
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state)
export const list = <K extends Kind>(s: State, k: K): Kinds[K][] => Object.values(s.data[k])

/* ---- loading ---- */
let backend: Backend
export async function boot(forceLocal = false) {
  set({ phase: 'loading', lost: '' })
  if (isHosted() && !forceLocal) {
    const b = await cloudBackend().catch(() => null)
    if (!b) return set({ phase: 'unavailable' })
    backend = b
  } else backend = await localBackend()
  set({ mode: backend.mode })
  const slow = setTimeout(() => { if (state.phase === 'loading') set({ phase: 'unavailable' }) }, 15000)
  backend.start((all, sure) => { clearTimeout(slow); absorb(all, sure) }, msg => { clearTimeout(slow); state.phase === 'ready' ? set({ lost: msg }) : set({ phase: 'unavailable', lost: msg }) })
}
function absorb(all: Change[], sure: boolean) {
  const data = blank()
  for (const c of all) if (c.data && c.kind in DEFAULTS && !dirty.has(c.kind + '.' + c.id)) {
    const old = state.data[c.kind][c.id] as Rec | undefined
    ;(data[c.kind] as any)[c.id] = old && old.updated === (c.data as any).updated ? old : normalize(c.kind, c.id, c.data)
  }
  // edits still on their way to storage win over what storage last reported
  for (const k of dirty.keys()) { const i = k.indexOf('.'), kind = k.slice(0, i) as Kind, id = k.slice(i + 1); const r = state.data[kind][id]; if (r) (data[kind] as any)[id] = r }
  if (!sure && !all.length) return
  set({ phase: 'ready', sure: sure || state.sure, data, settings: data.settings.settings || state.settings })
}

/* ---- saving: one write at a time per record, newest value wins ---- */
const dirty = new Map<string, 'queued' | 'writing' | 'again' | 'failed'>()
const count = () => set({ saving: [...dirty.values()].filter(v => v !== 'failed').length, unsaved: [...dirty.values()].filter(v => v === 'failed').length })
let active = 0; const waiting: string[] = []
function flush(k: string) {
  const s = dirty.get(k)
  if (s === 'writing' || s === 'again') { dirty.set(k, 'again'); return }
  if (s !== 'queued') { dirty.set(k, 'queued'); waiting.push(k) }
  count(); pump()
}
function pump() { while (active < 4 && waiting.length) { active++; write(waiting.shift()!).finally(() => { active--; count(); pump() }) } }
async function write(k: string) {
  dirty.set(k, 'writing')
  const i = k.indexOf('.'), kind = k.slice(0, i) as Kind, id = k.slice(i + 1)
  const rec = state.data[kind][id] as Rec | undefined
  try {
    await (rec ? backend.put(kind, id, rec) : backend.del(kind, id))
    if (dirty.get(k) === 'again') { dirty.delete(k); flush(k) } else dirty.delete(k)
  } catch (e: any) {
    dirty.set(k, 'failed')
    toast(e?.code === 'quota_exceeded' ? 'Your workspace storage is full. Delete some items, then retry.' : 'A change could not be saved. Use Retry at the top of the page.', 'bad')
  }
}
export const retryUnsaved = () => { for (const [k, v] of [...dirty]) if (v === 'failed') { dirty.delete(k); flush(k) } }
export const hasUnsaved = () => dirty.size > 0

/* ---- what sync.ts needs from browser storage ---- */
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const isDirty = (key: string) => dirty.has(key)
/** Reads this browser's records again, including other tabs' changes, and returns the sync notes stored beside them. */
export const reread = () => new Promise<unknown>((ok, no) => backend.start(all => { absorb(all, true); ok(all.find(c => (c.kind as string) === 'sync')?.data) }, m => no(new Error(m))))
export const keepSync = (v: object) => backend.put('sync' as Kind, 'state', v as Rec)
export const whenSaved = async () => { for (let i = 0; i < 200 && [...dirty.values()].some(v => v !== 'failed'); i++) await new Promise(r => setTimeout(r, 50)) }
/** Takes in changes from other devices, unless this one has something newer by now. */
export function applyRemote(all: { kind: Kind; id: ID; rec: Rec | null; at: number; force?: boolean }[]) {
  const take = all.filter(c => { const cur = state.data[c.kind][c.id] as Rec | undefined; return c.force || (c.rec ? !cur || cur.updated < c.at : !!cur && cur.updated <= c.at) })
  if (!take.length) return
  const look = take.find(c => c.kind === 'settings')?.rec as Settings | undefined
  if (look) try { localStorage.setItem('croz-theme', look.theme) } catch { /* private browsing */ }
  put(take)
}

function put(recs: { kind: Kind; rec: Rec | null; id: ID }[]) {
  const data: any = { ...state.data }
  for (const { kind, rec, id } of recs) { data[kind] = { ...data[kind] }; if (rec) data[kind][id] = rec; else delete data[kind][id] }
  set({ data, settings: data.settings.settings || state.settings })
  recs.forEach(r => flush(r.kind + '.' + r.id))
}

/* ---- public actions ---- */
export function create<K extends Kind>(kind: K, v: Partial<Kinds[K]>): Kinds[K] {
  const now = Date.now(), id = (v as any).id || uid()
  const rec = normalize(kind, id, { ...v, created: now, updated: now })
  if (kind === 'task') stampTask(rec as Task, undefined)
  put([{ kind, id, rec }])
  if (kind === 'task' && (rec as Task).status === 'Completed') onComplete(rec as Task)
  return rec
}
export function patch<K extends Kind>(kind: K, id: ID, v: Partial<Kinds[K]>) {
  const old = state.data[kind][id] as Kinds[K] | undefined
  if (!old) return
  const rec = { ...old, ...v, id, updated: Math.max(Date.now(), old.updated + 1) } as Kinds[K]
  if (kind === 'task') stampTask(rec as Task, old as Task)
  if (kind === 'asset' || kind === 'project' || kind === 'work' || kind === 'brief' || kind === 'settings') dropImages(old, rec)
  put([{ kind, id, rec }])
  if (kind === 'task' && (rec as Task).status === 'Completed' && (old as Task).status !== 'Completed') onComplete(rec as Task)
}
export const saveSettings = (v: Partial<Settings>) => {
  const rec = { ...state.settings, ...v, id: 'settings', updated: Math.max(Date.now(), state.settings.updated + 1) }
  if (v.theme) try { localStorage.setItem('croz-theme', v.theme) } catch { /* private browsing */ }
  put([{ kind: 'settings', id: 'settings', rec }])
}
const stampTask = (t: Task, old?: Task) => { if (t.status !== 'Completed') t.completedAt = ''; else if (!old || old.status !== 'Completed' || !t.completedAt) t.completedAt = t.completedAt && !old ? t.completedAt : today() }
function onComplete(t: Task) {
  const done = list(state, 'task').filter(x => x.status === 'Completed').length
  const fresh = CRITTERS.filter(c => done >= c.at && !state.settings.unlocked.includes(c.id))
  if (fresh.length) saveSettings({ unlocked: [...state.settings.unlocked, ...fresh.map(c => c.id)] })
  celebrate(t.title, fresh[0]?.id)
}

/** Deletes a record and clears every link that pointed to it. */
export function remove(kind: Kind, id: ID, withTasks = false) {
  const s = state, out: { kind: Kind; id: ID; rec: Rec | null }[] = []
  const edit = <K extends Kind>(k: K, r: Kinds[K], v: Partial<Kinds[K]>) => {
    const at = out.findIndex(o => o.kind === k && o.id === r.id)
    if (at >= 0 && !out[at].rec) return
    const base = at >= 0 ? out[at].rec : r
    const rec = { ...base, ...v, updated: r.updated + 1 } as Rec
    at >= 0 ? out[at].rec = rec : out.push({ kind: k, id: r.id, rec })
  }
  const gone = [s.data[kind][id]] as unknown[]
  const dropTask = (tid: ID) => {
    list(s, 'journal').filter(j => j.taskIds.includes(tid)).forEach(j => { const cur = out.find(o => o.kind === 'journal' && o.id === j.id)?.rec as typeof j | undefined; edit('journal', j, { taskIds: (cur || j).taskIds.filter(x => x !== tid) }) })
    list(s, 'meeting').filter(m => m.actions.some(a => a.taskId === tid)).forEach(m => { const cur = out.find(o => o.kind === 'meeting' && o.id === m.id)?.rec as typeof m | undefined; edit('meeting', m, { actions: (cur || m).actions.map(a => a.taskId === tid ? { ...a, taskId: '', done: s.data.task[tid]?.status === 'Completed' } : a) }) })
    list(s, 'time').filter(t => t.taskId === tid).forEach(t => edit('time', t, { taskId: '' }))
    list(s, 'timer').filter(t => t.taskId === tid).forEach(t => edit('timer', t, { taskId: '' }))
    list(s, 'focus').filter(t => t.taskId === tid).forEach(t => edit('focus', t, { taskId: '' }))
  }
  out.push({ kind, id, rec: null })
  if (kind === 'task') dropTask(id)
  if (kind === 'project') {
    for (const t of list(s, 'task').filter(t => t.projectId === id)) if (withTasks) { out.push({ kind: 'task', id: t.id, rec: null }); dropTask(t.id) } else edit('task', t, { projectId: '' })
    for (const k of ['brief', 'asset', 'journal', 'meeting', 'time', 'timer', 'focus'] as const) for (const r of list(s, k)) if (r.projectId === id) edit(k, r as any, { projectId: '' } as any)
  }
  if (kind === 'collection') list(s, 'asset').filter(a => a.collectionId === id).forEach(a => edit('asset', a, { collectionId: '' }))
  if (kind === 'task' || kind === 'project') list(s, 'idea').filter(i => i.convertedId === id).forEach(i => edit('idea', i, { convertedId: '', convertedKind: '' }))
  put(out)
  dropImages(gone, null)
}
/** Removes uploaded files that no record uses any more. */
function dropImages(before: unknown, after: unknown) {
  const was = refsIn(before); if (!was.length) return
  const keep = new Set([...refsIn(after)])
  setTimeout(() => { const used = new Set(refsIn(Object.values(state.data))); was.filter(r => !keep.has(r) && !used.has(r)).forEach(r => backend.delImage(r).catch(() => {})) }, 0)
}
export const putImage = (b: Blob) => backend.putImage(b)

export function bulk(recs: { kind: Kind; rec: Rec }[], wipe = false) {
  const out: { kind: Kind; id: ID; rec: Rec | null }[] = []
  if (wipe) for (const k of KINDS) for (const r of list(state, k)) if (!recs.some(x => x.kind === k && x.rec.id === r.id)) out.push({ kind: k, id: r.id, rec: null })
  const before = wipe ? structuredClone(refsIn(Object.values(state.data))) : []
  put([...out, ...recs.map(r => ({ ...r, id: r.rec.id }))])
  if (before.length) dropImages(before, null)
}
export function removeSample() {
  const all = KINDS.flatMap(k => list(state, k).filter(r => r.sample).map(r => [k, r.id] as const))
  all.forEach(([k, id]) => { if (state.data[k][id]) remove(k, id) })
  return all.length
}

/* ---- timer ---- */
export const timerOf = (s: State): Timer | undefined => s.data.timer.timer?.running ? s.data.timer.timer : undefined
export function startTimer(v: { projectId?: ID; taskId?: ID; desc?: string } = {}) {
  if (timerOf(state)) stopTimer()
  if (focusOf(state)) stopFocus()
  if (v.taskId && !v.projectId) v.projectId = state.data.task[v.taskId]?.projectId || ''
  put([{ kind: 'timer', id: 'timer', rec: normalize('timer', 'timer', { ...v, running: true, startedAt: Date.now() }) }])
  toast('Timer started')
}
export function stopTimer(discard = false) {
  const t = timerOf(state); if (!t) return
  if (!discard) {
    const minutes = Math.max(1, Math.round((Date.now() - t.startedAt) / 6e4))
    create('time', { projectId: t.projectId, taskId: t.taskId, desc: t.desc, date: toKey(new Date(t.startedAt)), minutes })
    toast('Time entry saved')
  }
  patch('timer', 'timer', { running: false })
}

/* ---- focus sessions ---- */
export const focusOf = (s: State): Focus | undefined => s.data.focus.focus?.running ? s.data.focus.focus : undefined
export const phaseMs = (f: Focus) => (f.phase === 'work' ? f.work : f.rest) * 6e4
export function startFocus(v: Partial<Focus>) {
  if (timerOf(state)) stopTimer()
  if (v.taskId && !v.projectId) v.projectId = state.data.task[v.taskId]?.projectId || ''
  put([{ kind: 'focus', id: 'focus', rec: normalize('focus', 'focus', { ...v, running: true, phase: 'work', round: 1, startedAt: Date.now() }) }])
  toast('Focus session started')
}
/** The entry's id comes from the round's start time, so two open tabs can't log the same round twice. */
const logRound = (f: Focus, minutes: number) => create('time', { id: 'f' + f.startedAt.toString(36), projectId: f.projectId, taskId: f.taskId, desc: f.desc || 'Focus session', date: toKey(new Date(f.startedAt)), minutes })
export function stopFocus() {
  const f = focusOf(state); if (!f) return
  const m = Math.min(f.work, Math.floor((Date.now() - f.startedAt) / 6e4))
  if (f.phase === 'work' && m >= 1) logRound(f, m)
  patch('focus', 'focus', { running: false })
  toast(f.phase === 'work' && m >= 1 ? 'Session ended, time saved' : 'Session ended')
}
/** Moves to the next phase when the current one runs out. Called once a second while a session runs. */
export function tickFocus() {
  const f = focusOf(state); if (!f) return
  const over = Date.now() - f.startedAt - phaseMs(f); if (over < 0) return
  if (f.phase === 'work') logRound(f, f.work)
  if (over > 12e4) { patch('focus', 'focus', { running: false }); toast('Your focus session ended while you were away'); return }
  if (f.phase === 'work' && f.round >= f.rounds) { patch('focus', 'focus', { running: false }); celebrate(`${f.rounds} focus rounds finished`); toast('Focus session complete'); return }
  patch('focus', 'focus', f.phase === 'work' ? { phase: 'rest', startedAt: Date.now() } : { phase: 'work', round: f.round + 1, startedAt: Date.now() })
  toast(f.phase === 'work' ? 'Round done. Take a break.' : 'Break over. Back to it.')
}
