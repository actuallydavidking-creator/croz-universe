import type { Kind, Rec } from '../types'
import { APP_NAME } from '../config'
import { getState, KINDS, list, normalize, putImage } from './store'
import { dataUrlToBlob, imgSrc, refsIn } from './images'
import { isHosted, useCap } from './backend'
import { today } from '../lib/util'

export async function saveFile(filename: string, data: string): Promise<boolean> {
  if (isHosted()) {
    const d = await useCap('downloads')
    if (!d) throw new Error('Saving files isn’t available in this view. Open the page in a browser on claude.ai and try again.')
    try { await d.save({ filename, data }); return true } catch (e: any) { if (e?.code === 'declined') return false; throw new Error(e?.code === 'rate_limited' ? 'Another save is still waiting. Finish it, then try again.' : 'The file could not be saved here. Try from a browser on a computer.') }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type: filename.endsWith('csv') ? 'text/csv' : 'application/json' }))
  a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); return true
}
const slug = APP_NAME.toLowerCase().replace(/\W+/g, '-')
export const snapshot = (records: Record<string, Rec[]>, images: Record<string, string> = {}) => JSON.stringify({ app: 'croz-universe', version: 1, exported: new Date().toISOString(), records, images })
export async function exportAll() {
  const s = getState(), records: Record<string, Rec[]> = {}, images: Record<string, string> = {}; let missing = 0
  for (const k of KINDS) if (k !== 'timer' && k !== 'focus') records[k] = list(s, k)
  for (const r of new Set(refsIn(records))) try {
    const res = await fetch(imgSrc(r)); if (!res.ok) throw 0
    const b = await res.blob(); images[r] = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = no; f.readAsDataURL(b) })
  } catch { missing++ }
  const saved = await saveFile(`${slug}-backup-${today()}.json`, snapshot(records, images))
  return { saved, missing }
}
const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export function exportCsv(kind: 'task' | 'time' | 'journal') {
  const s = getState(), pn = (id: string) => s.data.project[id]?.name || ''
  const rows: unknown[][] = kind === 'task' ? [['Title', 'Project', 'Status', 'Priority', 'Start', 'Due', 'Completed', 'Tags', 'Description', 'Notes'], ...list(s, 'task').map(t => [t.title, pn(t.projectId), t.status, t.priority, t.start, t.due, t.completedAt, t.tags.join('; '), t.description, t.notes])]
    : kind === 'time' ? [['Date', 'Minutes', 'Hours', 'Project', 'Task', 'Description'], ...list(s, 'time').sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, t.minutes, (t.minutes / 60).toFixed(2), pn(t.projectId), s.data.task[t.taskId]?.title || '', t.desc])]
    : [['Date', 'Project', 'What I did', 'What I learned', 'Challenges', 'To improve', 'Tomorrow', 'Notes'], ...list(s, 'journal').sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, pn(t.projectId), t.did, t.learned, t.challenges, t.improve, t.tomorrow, t.notes])]
  return saveFile(`${slug}-${kind === 'time' ? 'time-log' : kind === 'task' ? 'tasks' : 'journal'}-${today()}.csv`, '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'))
}
export interface Parsed { recs: { kind: Kind; rec: Rec }[]; images: Record<string, string>; skipped: number; exported: string; /** one project rather than a whole workspace */ partial?: boolean }
/** Reads and checks a backup without changing anything. */
export function readBackup(text: string): Parsed {
  let j: any; try { j = JSON.parse(text) } catch { throw new Error('This file isn’t valid JSON, so it can’t be a backup.') }
  if (j?.app !== 'croz-universe' || !j.records || typeof j.records !== 'object') throw new Error(`This file isn’t a ${APP_NAME} backup.`)
  if (j.version > 1) throw new Error('This backup comes from a newer version of the app.')
  const recs: Parsed['recs'] = []; let skipped = 0
  for (const k of KINDS) for (const r of Array.isArray(j.records[k]) ? j.records[k] : []) {
    if (k === 'timer' || k === 'focus') continue
    if (!r || typeof r !== 'object' || !/^[\w-]{1,60}$/.test(r.id) || (k === 'settings') !== (r.id === 'settings')) { skipped++; continue }
    recs.push({ kind: k, rec: normalize(k, r.id, r) })
  }
  if (!recs.length) throw new Error('This backup has no records in it.')
  return { recs, images: j.images && typeof j.images === 'object' ? j.images : {}, skipped, exported: typeof j.exported === 'string' ? j.exported.slice(0, 10) : '' }
}
/** Uploads the backup's images again and points the records at the new copies. */
export async function restoreImages(p: Parsed) {
  const map = new Map<string, string>(), here = new Set(refsIn(Object.values(getState().data))); let lost = 0
  for (const r of new Set(refsIn(p.recs))) { if (here.has(r)) continue; const u = p.images[r]; if (typeof u === 'string' && /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(u)) try { map.set(r, await putImage(dataUrlToBlob(u))) } catch { lost++ } else lost++ }
  // hosted storage keeps images as files, so images embedded by a standalone copy are uploaded too
  const move = async (x: any): Promise<any> => {
    if (typeof x === 'string') { if (map.has(x)) return map.get(x); if (x.startsWith('data:image/') && getState().mode === 'cloud') { if (!map.has(x)) try { map.set(x, await putImage(dataUrlToBlob(x))) } catch { lost++; return '' } return map.get(x) } return x }
    if (Array.isArray(x)) { const o = []; for (const v of x) o.push(await move(v)); return o }
    if (x && typeof x === 'object') { const o: any = {}; for (const [k, v] of Object.entries(x)) o[k] = await move(v); return o }
    return x
  }
  return { recs: await move(p.recs) as Parsed['recs'], lost }
}
