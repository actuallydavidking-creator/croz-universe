import type { Kind, Rec } from '../types'

export type Change = { kind: Kind; id: string; data: Rec | null }
export interface Backend {
  mode: 'cloud' | 'local' | 'memory'
  /** Delivers every stored record first, then later changes. `sure` is false while the data is only a cached copy. */
  start(next: (all: Change[], sure: boolean) => void, fail: (msg: string) => void): void
  put(kind: Kind, id: string, data: Rec): Promise<void>
  del(kind: Kind, id: string): Promise<void>
  putImage(b: Blob): Promise<string>
  delImage(ref: string): Promise<void>
}

const key = (k: string, id: string) => `${k}.${id}`
const split = (s: string): [Kind, string] => { const i = s.indexOf('.'); return [s.slice(0, i) as Kind, s.slice(i + 1)] }
const claude = () => (window as any).claude
export const isHosted = () => typeof claude()?.use === 'function'
const within = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p, new Promise<null>(r => setTimeout(() => r(null), ms))])
export const useCap = async (name: string, ms = 8000): Promise<any> => isHosted() ? within(claude().use(name), ms).catch(() => null) : null

/** Hosted: private per-person records in the page's database, images as uploaded files. */
export async function cloudBackend(): Promise<Backend | null> {
  const [db, user] = await Promise.all([useCap('db', 20000), useCap('user', 20000)])
  const me = await user?.id()
  if (!db || !me) return null
  const col = db.collection('data/users/' + me)
  const retry = async (fn: () => Promise<void>) => {
    for (let i = 0; ; i++) try { return await fn() } catch (e: any) {
      if (i >= 3 || !['unavailable', 'resource_exhausted'].includes(e?.code)) throw e
      await new Promise(r => setTimeout(r, 600 * 2 ** i + Math.random() * 400))
    }
  }
  return {
    mode: 'cloud',
    start(next, fail) {
      col.onSnapshot((s: any) => {
        next(s.docs.map((d: any) => { const [kind, id] = split(d.id); return { kind, id, data: structuredClone(d.data()) } }), !s.metadata.fromCache)
      }, (e: any) => fail(e?.message || 'The connection to your workspace was lost.'))
    },
    put: (k, id, data) => retry(() => col.doc(key(k, id)).set(JSON.parse(JSON.stringify(data)))),
    del: (k, id) => retry(() => col.doc(key(k, id)).delete()),
    async putImage(b) {
      const assets = await useCap('assets')
      if (!assets) throw new Error('Image uploads are not available in this view.')
      return 'asset:' + (await assets.upload(b)).id
    },
    async delImage(ref) { if (ref.startsWith('asset:')) await (await useCap('assets'))?.delete(ref.slice(6)) },
  }
}

const toDataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) })

/** Standalone: IndexedDB in this browser. Falls back to memory if the browser blocks storage. */
export async function localBackend(): Promise<Backend> {
  let db: IDBDatabase | null = null
  try {
    db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open('croz-universe', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('records')
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
    })
  } catch { /* memory only */ }
  const run = (mode: IDBTransactionMode, fn: (s: IDBObjectStore) => void) => new Promise<void>((ok, no) => {
    if (!db) return ok()
    const t = db.transaction('records', mode); fn(t.objectStore('records'))
    t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('This browser is out of storage space.'))
  })
  return {
    mode: db ? 'local' : 'memory',
    start(next, fail) {
      const out: Change[] = []
      run('readonly', s => { s.openCursor().onsuccess = e => { const c = (e.target as IDBRequest<IDBCursorWithValue>).result; if (c) { const [kind, id] = split(String(c.key)); out.push({ kind, id, data: c.value }); c.continue() } } })
        .then(() => next(out, true), e => fail(e?.message || 'Could not read saved data.'))
    },
    put: (k, id, data) => run('readwrite', s => s.put(data, key(k, id))),
    del: (k, id) => run('readwrite', s => s.delete(key(k, id))),
    putImage: toDataUrl,
    async delImage() { /* stored inside the record */ },
  }
}
