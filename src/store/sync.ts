import { useSyncExternalStore } from 'react'
import { DEFAULTS, type Kind, type Rec } from '../types'
import { uid } from '../lib/util'
import { isHosted } from './backend'
import { account, DriveError, fresh, gDownload, gHome, gList, googleReady, gSyncFiles, gUpload, onAccount, signIn } from './google'
import { EXT, imageName, lift, refData } from './drive'
import { refsIn } from './images'
import { mirror } from './mirror'
import { applyRemote, getState, isDirty, keepSync, KINDS, normalize, reread, subscribe, whenSaved } from './store'

/* Automatic sync through Google Drive, on the app's own website.
   Each browser writes only its own file, holding everything it knows, and reads the others. Merging is per record: the
   newest edit wins, and a deletion only beats versions that existed when it was made. No browser can overwrite another's file,
   so two devices saving at the same moment lose nothing. */
export type SyncState = 'off' | 'syncing' | 'synced' | 'pending' | 'click' | 'offline' | 'error'
interface Kept { folder: string; device: string; file: string; seen: Record<string, number>; tombs: Record<string, number>; sig: string; mir?: string }
interface Doc { records: Record<string, any>; tombs: Record<string, number> }

let status: { state: SyncState; at: number; msg: string } = { state: 'off', at: 0, msg: '' }
const subs = new Set<() => void>()
const say = (state: SyncState, msg = '') => { status = { state, msg, at: state === 'synced' ? Date.now() : status.at }; subs.forEach(f => f()) }
export const useSync = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => status)
const able = () => !isHosted() && googleReady() && getState().mode === 'local' && getState().phase === 'ready'

const LOCAL_ONLY = ['timer', 'focus']
const kinds = KINDS.filter(k => !LOCAL_ONLY.includes(k))
const locals = () => { const m = new Map<string, Rec>(); for (const k of kinds) for (const r of Object.values(getState().data[k]) as Rec[]) m.set(`${k}.${r.id}`, r); return m }
const stamp = (m: Map<string, Rec>) => [...m].map(([k, r]) => k + r.updated).sort().join()
const parts = (key: string): [Kind, string] | null => { const i = key.indexOf('.'), k = key.slice(0, i), id = key.slice(i + 1); return kinds.includes(k as Kind) && Object.hasOwn(DEFAULTS, k) && /^[\w-]{1,60}$/.test(id) && id !== '__proto__' ? [k as Kind, id] : null }

let dir = '', uploaded: Set<string> | null = null
const docs = new Map<string, { sum: string; doc: Doc }>(), lifted = new WeakMap<Rec, { rec: any; images: Map<string, Blob> }>()
async function readDoc(id: string, sum: string): Promise<Doc> {
  const had = docs.get(id); if (had && had.sum === sum) return had.doc
  let j: any; try { j = JSON.parse(await (await gDownload(id)).text()) } catch (e) { if (e instanceof DriveError) throw e }
  if (j?.app !== 'croz-universe' || j.type !== 'sync' || !j.records || !j.tombs) throw new DriveError('A sync file in Drive can’t be read, so nothing was changed.')
  if (j.version > 1) throw new DriveError('Another device uses a newer version of the app. Reload this page to update.')
  docs.set(id, { sum, doc: j }); return j
}
async function imagesIn() {
  if (!uploaded) { const s = new Set<string>(); let page: string | undefined; do { const r = await gList(dir, page); r.files.forEach(f => { if (/^image-/.test(f.name) && +f.size) s.add(f.name + '|' + f.id) }); page = r.next } while (page); uploaded = s }
  return uploaded
}
/** Puts downloaded pictures back inside a record, the way browser storage keeps them. */
async function lower(x: any): Promise<any> {
  if (typeof x === 'string') {
    if (!/^asset:h[0-9a-f]+$/.test(x)) return x
    if (!refData.has(x)) {
      const f = [...await imagesIn()].find(n => n.startsWith(imageName(x))); if (!f) { uploaded = null; return x }
      const [name, id] = f.split('|'), type = Object.keys(EXT).find(t => name.endsWith('.' + EXT[t])); if (!type) return x
      const b = new Blob([await gDownload(id)], { type })
      refData.set(x, await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) }))
    }
    return refData.get(x)
  }
  if (Array.isArray(x)) { const o = []; for (const v of x) o.push(await lower(v)); return o }
  if (x && typeof x === 'object') { const o: any = {}; for (const [k, v] of Object.entries(x)) o[k] = await lower(v); return o }
  return x
}

async function lifting(r: Rec) { let l = lifted.get(r); if (!l) { const images = new Map<string, Blob>(); l = { rec: await lift(r, images), images }; lifted.set(r, l) } return l }

async function run() {
  const { root, data } = await gHome(); dir = data
  // records and what was last synced are read in one go, so another tab's work is never mistaken for a deletion
  const raw = await reread() as Kept | undefined, first = !raw || (raw.folder !== dir && raw.folder !== root)
  const st: Kept = first ? { folder: dir, device: uid(), file: '', seen: {}, tombs: {}, sig: '' } : { ...structuredClone(raw!), folder: dir }
  let mine = locals()
  for (const [k, at] of Object.entries(st.seen)) if (!mine.has(k) && !isDirty(k) && k !== 'settings.settings') st.tombs[k] = Math.max(st.tombs[k] || 0, at + 1)

  const list = await gSyncFiles(dir), best = new Map<string, any>()
  if (!list.some(f => f.id === st.file)) st.file = ''
  for (const f of list) {
    if (f.id === st.file) continue
    const d = await readDoc(f.id, f.sum)
    for (const [k, at] of Object.entries(d.tombs)) if (parts(k) && +at > (st.tombs[k] || 0)) st.tombs[k] = +at
    for (const [k, r] of Object.entries(d.records)) if (parts(k) && +r?.updated > (best.get(k)?.updated || 0)) best.set(k, r)
  }
  const incoming: { kind: Kind; id: string; rec: Rec | null; at: number; force?: boolean }[] = []
  for (const [k, r] of best) {
    const [kind, id] = parts(k)!, cur = mine.get(k), force = first && kind === 'settings'
    if ((st.tombs[k] || 0) >= r.updated && kind !== 'settings') continue
    if (cur && cur.updated >= r.updated && !force) continue
    incoming.push({ kind, id, rec: normalize(kind, id, await lower(r)) as Rec, at: r.updated, force })
  }
  const coming = new Set(incoming.map(i => `${i.kind}.${i.id}`))
  for (const [k, r] of mine) if (r.updated <= (st.tombs[k] || 0) && !coming.has(k) && !k.startsWith('settings.')) { const [kind, id] = parts(k)!; incoming.push({ kind, id, rec: null, at: st.tombs[k] }) }
  for (const [k, r] of mine) if (refsIn(r).length && !incoming.some(i => `${i.kind}.${i.id}` === k)) { const [kind, id] = parts(k)!, rec = await lower(r); if (refsIn(rec).length < refsIn(r).length) incoming.push({ kind, id, rec, at: r.updated, force: true }) }
  applyRemote(incoming)

  mine = locals()
  const tombs = Object.keys(st.tombs).sort().map(k => k + st.tombs[k]).join(), sig = stamp(mine) + '|' + tombs
  if (sig !== st.sig || !st.file) {
    const records: Record<string, any> = {}
    for (const [k, r] of mine) {
      const l = await lifting(r)
      records[k] = l.rec
      for (const [ref, b] of l.images) { const have = await imagesIn(), name = imageName(ref); if (EXT[b.type] && ![...have].some(n => n.startsWith(name))) { const f = name + EXT[b.type]; have.add(f + '|' + (await gUpload(dir, f, b)).id) } }
    }
    const body = new Blob([JSON.stringify({ app: 'croz-universe', type: 'sync', version: 1, device: st.device, saved: new Date().toISOString(), records, tombs: st.tombs })], { type: 'application/json' })
    const up = await gUpload(dir, `Sync ${st.device}.json`, body, st.file || undefined)
    if (up.size !== body.size) throw new DriveError('Google Drive received an incomplete file. It will be sent again.')
    st.file = up.id; st.sig = sig
  }
  // only count records as synced once this browser has really stored them
  await whenSaved()
  const seen: Record<string, number> = {}
  for (const [k, r] of mine) if (!isDirty(k)) seen[k] = r.updated; else if (st.seen[k]) seen[k] = st.seen[k]
  st.seen = seen; await keepSync(st); last = stamp(mine)
  const mir = await mirror(root, st.tombs, lifting, st.mir); if (mir !== st.mir) { st.mir = mir; await keepSync(st) }
  return best.size
}

let busy: Promise<number> | null = null, last = '', timer = 0
const locked = <T,>(fn: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request('croz-sync', fn) as Promise<T> : fn()
/** Runs one sync. With `click`, Google may open its window; without it, sync waits for a click instead. */
export async function syncNow(click = false): Promise<number> {
  if (!able()) return 0
  if (click) { try { await signIn() } catch (e: any) { if (account()) say('click', e.message); throw e } }
  if (!account()) { say('off'); return 0 }
  if (!fresh()) { say('click'); return 0 }
  if (busy) return busy
  say('syncing')
  busy = locked(run)
  try { const n = await busy; stamp(locals()) === last ? say('synced') : (say('pending'), soon()); return n }
  catch (e: any) { say(!account() ? 'off' : !fresh() ? 'click' : navigator.onLine ? 'error' : 'offline', e instanceof DriveError ? e.message : 'Sync didn’t finish. It will try again by itself.'); throw e }
  finally { busy = null }
}
const quiet = () => { syncNow().catch(() => {}) }
const soon = () => { clearTimeout(timer); timer = window.setTimeout(quiet, 4000) }
let started = false
export function startSync() {
  if (started || isHosted() || !googleReady()) return; started = true
  let seenData = getState().data
  subscribe(() => { const d = getState().data; if (d === seenData || !able() || !account()) return; seenData = d; if (busy || stamp(locals()) === last) return; say(fresh() ? 'pending' : 'click'); soon() })
  onAccount(() => { if (!account()) { dir = ''; uploaded = null; docs.clear(); last = ''; clearTimeout(timer); say('off') } })
  const wake = () => { if (document.visibilityState === 'visible') quiet() }
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake); setInterval(wake, 60000)
  quiet()
}
