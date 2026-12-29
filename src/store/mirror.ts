import { LOOSE_FOLDER, PROJECT_FOLDERS } from '../config'
import type { Rec } from '../types'
import { DriveError, gMirror, gMkdir, gPatch, gUpload, label, type Mirrored } from './google'
import { EXT } from './drive'
import { getState, list } from './store'

/* Readable copies in Drive: CroZ Universe / <project> / Assets, Hasil Design and so on, with the names used in the app.
   One way only, from the app to Drive. Something is moved to Drive's trash only when its record was deliberately deleted,
   or still exists without that picture. A record that is merely unknown to this browser is left alone. */
type Lift = (r: Rec) => Promise<{ rec: any; images: Map<string, Blob> }>
type Part = keyof typeof PROJECT_FOLDERS
interface Want { key: string; project: string; part: Part; name: string; hash: string; blob?: Blob }
const LOOSE = '_', clean = (s: string) => s.replace(/[\p{Cc}/\\]+/gu, ' ').trim().slice(0, 120)

export async function mirror(root: string, tombs: Record<string, number>, lifting: Lift, done = ''): Promise<string> {
  const s = getState(), want: Want[] = [], here = new Set(list(s, 'project').map(p => p.id)), kept = new Set(s.settings.kept.filter(id => !here.has(id)))
  const add = (key: string, project: string, part: Part, title: string, ref: string, images: Map<string, Blob>) => { if (!ref?.startsWith('asset:')) return; const blob = images.get(ref); want.push({ key, project: here.has(project) ? project : LOOSE, part, hash: ref.slice(6), name: (clean(title) || 'Tanpa judul') + (blob && EXT[blob.type] ? '.' + EXT[blob.type] : ''), blob }) }
  for (const a of list(s, 'asset')) { const l = await lifting(a); add(`asset.${a.id}`, a.projectId, 'assets', a.title, l.rec.image, l.images) }
  for (const p of list(s, 'project')) { const l = await lifting(p); for (const g of l.rec.gallery) add(`project.${p.id}.g${g.id}`, p.id, 'designs', g.title, g.image, l.images); for (const r of l.rec.revisions) add(`project.${p.id}.r${r.id}`, p.id, 'revisions', `Revisi ${r.number}`, r.image, l.images) }
  for (const b of list(s, 'brief')) { const l = await lifting(b); for (const i of l.rec.images) add(`brief.${b.id}.${String(i).slice(6, 18)}`, b.projectId, 'briefs', b.title, i, l.images); for (const r of l.rec.revisions) add(`brief.${b.id}.r${r.id}`, b.projectId, 'revisions', `${b.title} revisi ${r.number}`, r.image, l.images) }
  const projects = list(s, 'project').filter(p => !p.sample || want.some(w => w.project === p.id)).map(p => ({ id: p.id, name: clean(p.name) || 'Tanpa nama' }))
  if (want.some(w => w.project === LOOSE)) projects.push({ id: LOOSE, name: LOOSE_FOLDER })
  const gone = Object.keys(tombs).filter(k => /^(project|asset|brief)\./.test(k) && !(s.data as any)[k.split('.')[0]][k.split('.')[1]])
  const sig = JSON.stringify([projects, want.map(w => [w.key, w.project, w.part, w.name, w.hash]), gone.length, [...kept]])
  if (sig === done) return sig

  let made = 0
  const all = await gMirror(), at = new Map<string, Mirrored>(), extra: Mirrored[] = []
  for (const f of all) at.has(f.key) ? extra.push(f) : at.set(f.key, f)
  const folder = async (key: string, project: string, name: string, inside: string) => {
    const f = at.get(key)
    if (!f) { made++; const id = await gMkdir(name, inside, label(key, project)); at.set(key, { id, name, parent: inside, key, project, hash: '', at: '' }); return id }
    if (f.name !== name || f.parent !== inside) { await gPatch(f.id, { name }, inside, f.parent); f.name = name; f.parent = inside }
    return f.id
  }
  const dirs = new Map<string, string>()
  for (const p of projects) {
    const top = await folder(`dir.${p.id}`, p.id, p.name, root)
    for (const part of Object.keys(PROJECT_FOLDERS) as Part[]) if (want.some(w => w.project === p.id && w.part === part) || (p.id !== LOOSE && (part === 'assets' || part === 'designs'))) dirs.set(p.id + part, await folder(`dir.${p.id}.${part}`, p.id, PROJECT_FOLDERS[part], top))
  }
  for (const w of want) {
    const f = at.get(w.key), dir = dirs.get(w.project + w.part)!, props = label(w.key, w.project, w.hash)
    if (f && w.project === LOOSE && kept.has(f.project)) continue
    if (!f || f.hash !== w.hash) {
      if (!w.blob) continue
      made += f ? 0 : 1
      const up = await gUpload(dir, w.name, w.blob, f?.id, { name: w.name, appProperties: props })
      if (up.size !== w.blob.size) throw new DriveError('Google Drive received an incomplete file. It will be sent again.')
      if (f && f.parent !== dir) await gPatch(f.id, {}, dir, f.parent)
      if (f) f.project = w.project
    } else if (f.parent !== dir || f.name !== w.name || f.project !== w.project) { await gPatch(f.id, { name: w.name, appProperties: props }, dir, f.parent); f.project = w.project }
  }
  // clean up last, once everything that stays has been moved out of the folders that go
  const wanted = new Set(want.map(w => w.key)), dead = new Set(gone), binned = new Set<string>()
  for (const f of at.values()) if (/^dir\.[^.]+$/.test(f.key) && dead.has('project.' + f.project) && !kept.has(f.project)) { await gPatch(f.id, { trashed: true }); binned.add(f.project) }
  for (const f of at.values()) {
    if (f.key.startsWith('dir.') || wanted.has(f.key) || binned.has(f.project) || kept.has(f.project)) continue
    const [kind, id] = f.key.split('.')
    if (dead.has(`${kind}.${id}`) || (s.data as any)[kind]?.[id]) await gPatch(f.id, { trashed: true })
  }
  // two devices can create the same thing at the same moment: the older one stays
  const twice = made ? (await gMirror()).filter((f, i, a) => a.findIndex(x => x.key === f.key) !== i) : extra
  for (const f of twice) if (!f.key.startsWith('dir.') || Date.now() - Date.parse(f.at) < 36e5) await gPatch(f.id, { trashed: true })
  return twice.length ? '' : sig
}
