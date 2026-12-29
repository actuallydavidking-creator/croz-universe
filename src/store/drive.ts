import { APP_NAME, DATA_FOLDER, DRIVE_FOLDER, DRIVE_SERVER } from '../config'
import type { ID, Kind, Rec } from '../types'
import { today } from '../lib/util'
import { isHosted, useCap } from './backend'
import { DriveError, gDownload, gHome, gList, account, fresh, gUpload, googleReady, signIn } from './google'
import { readBackup, snapshot, type Parsed } from './backup'
import { dataUrlToBlob, imgSrc, refsIn } from './images'
import { getState, KINDS, list, remove, saveSettings, type State } from './store'

/* Long-term copies in Google Drive. On claude.ai they go through the viewer's own connector, and the page never sees a
   token. On the app's own website they go straight to Google (google.ts). Every save is a new dated file. */
export const driveHere = () => isHosted() || googleReady()
const ready = async () => { if (!isHosted()) await signIn() }
export interface DriveFile { id: string; title: string; size: number; at: string; url: string }
const SAY: Record<string, string> = {
  needs_reauth: 'Google Drive needs to be reconnected. Open claude.ai Settings, then Connectors.',
  server_not_connected: `The connector “${DRIVE_SERVER}” isn’t connected. Check claude.ai Settings, then Connectors.`,
  server_not_found: `The connector “${DRIVE_SERVER}” no longer exists. Check claude.ai Settings, then Connectors.`,
  selection_required: 'Choose which Google Drive to use when Claude asks, then try again.',
  approval_required: 'Google Drive needs your approval. Try again and choose Allow.',
  consent_required: 'Google Drive isn’t allowed for this page. Try again and choose Allow.',
  not_in_manifest: 'Google Drive isn’t allowed for this page. Reload it, then try again and choose Allow.',
  blocked_by_policy: 'Google Drive isn’t available to this page on your account.',
  response_too_large: 'That file is too large to bring back here. Download it from Drive, then use Import a backup.',
  rate_limited: 'Too many requests to Google Drive. Wait a minute, then try again.',
}
const UNSURE = 'Google Drive didn’t answer in time. The file may still have been saved, so check the list before trying again.'
const say = (e: any, writing: boolean) => e instanceof DriveError ? e : new DriveError(SAY[e?.code] || (e?.code === 'tool_error' ? `Google Drive refused: ${String(e.message || 'no reason given').slice(0, 160)}` : writing ? UNSURE : 'Google Drive can’t be reached right now. Try again in a moment.'), e?.code)

async function call(tool: string, input: unknown, writing = false): Promise<any> {
  const mcp = await useCap('mcp', 20000)
  if (!mcp) throw new DriveError('Google Drive isn’t available in this view. Open the page on claude.ai and try again.')
  try { return await mcp.callTool(DRIVE_SERVER, tool, input, { cache: false }) } catch (e) { throw say(e, writing) }
}
/** Only ever looks in the folder made for this app, so a wrong account is noticed instead of written to. */
async function folder(): Promise<string> {
  if (!isHosted()) return (await gHome()).data
  const r = await call('search_files', { query: `title = '${DRIVE_FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and owner = 'me'`, excludeContentSnippets: true, pageSize: 10 })
  const f = (r.payload?.files || []).filter((x: any) => x.title === DRIVE_FOLDER && !x.trashed)
  if (!f.length) throw new DriveError(`There’s no “${DRIVE_FOLDER}” folder in this Google Drive, so nothing was saved. Check that the right account is connected, or create that folder in My Drive.`)
  return f.sort((a: any, b: any) => String(a.createdTime).localeCompare(String(b.createdTime)))[0].id
}
async function files(dir: string): Promise<DriveFile[]> {
  const out: DriveFile[] = []; let pageToken: string | undefined
  if (!isHosted()) {
    for (let i = 0; i < 20; i++) { const r = await gList(dir, pageToken); for (const f of r.files) out.push({ id: f.id, title: f.name, size: +f.size || 0, at: f.createdTime || '', url: /^https:\/\//.test(f.webViewLink) ? f.webViewLink : '' }); pageToken = r.next; if (!pageToken) break }
    return out
  }
  for (let i = 0; i < 20; i++) {
    const r = await call('search_files', { query: `parentId = '${dir}'`, orderBy: 'modifiedTime desc', excludeContentSnippets: true, pageSize: 100, ...(pageToken ? { pageToken } : {}) })
    for (const f of r.payload?.files || []) if (!out.some(x => x.id === f.id)) out.push({ id: f.id, title: f.title, size: +f.fileSize || 0, at: f.createdTime || '', url: /^https:\/\//.test(f.viewUrl) ? f.viewUrl : '' })
    pageToken = r.payload?.nextPageToken; if (!pageToken) break
  }
  return out
}
const b64 = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
async function upload(dir: string, title: string, b: Blob): Promise<string> {
  if (!isHosted()) { const r = await gUpload(dir, title, b); if (r.size !== b.size) throw new DriveError('Google Drive received an incomplete file. Try again.'); return r.id }
  const mcp = await useCap('mcp'), big = await mcp?.listTools().then((x: any) => x.fileArgs === true, () => false)
  if (!big && b.size > 7e5) throw new DriveError(`“${title}” is too large to send from this view. Use Export full backup instead.`, 'too_big')
  const r = await call('create_file', { title, parentId: dir, contentMimeType: b.type, disableConversionToGoogleType: true, base64Content: big ? { $file: { data: b, name: title, type: b.type } } : await b64(b) }, true)
  if (!r.payload?.id) throw new DriveError(UNSURE)
  if (r.payload.fileSize !== undefined && +r.payload.fileSize !== b.size) throw new DriveError('Google Drive received an incomplete file. Try again.')
  return r.payload.id
}
async function download(id: string): Promise<{ data: string; type: string }> {
  if (!isHosted()) { const b = await gDownload(id); return { data: await b64(b), type: b.type } }
  const r = await call('download_file_content', { fileId: id }), blob = (r.content || []).find((c: any) => c.resource?.blob)?.resource
  const data = blob?.blob || r.payload?.content
  if (typeof data !== 'string' || !/^[A-Za-z0-9+/=\s]+$/.test(data)) throw new DriveError('Google Drive didn’t send the file’s contents. Download it from Drive, then use Import a backup.')
  return { data: data.replace(/\s/g, ''), type: blob?.mimeType || r.payload?.mimeType || '' }
}
const readText = async (id: string) => new TextDecoder().decode(Uint8Array.from(atob((await download(id)).data), c => c.charCodeAt(0)))
export const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' }
export const imageName = (ref: string) => `image-${ref.slice(6)}.`

/** Browser storage keeps images inside the records. Here each becomes a reference named after its contents. */
const named = new Map<string, string>()
export const refData = new Map<string, string>()
export async function lift(x: any, out: Map<string, Blob>): Promise<any> {
  if (typeof x === 'string') {
    if (!/^data:image\//.test(x)) return x
    try { const b = dataUrlToBlob(x); let ref = named.get(x); if (!ref) { ref = 'asset:h' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].slice(0, 20).map(n => n.toString(16).padStart(2, '0')).join(''); named.set(x, ref); refData.set(ref, x) } out.set(ref, b); return ref } catch { return x }
  }
  if (Array.isArray(x)) { const o = []; for (const v of x) o.push(await lift(v, out)); return o }
  if (x && typeof x === 'object') { const o: any = {}; for (const [k, v] of Object.entries(x)) o[k] = await lift(v, out); return o }
  return x
}
/** Images are uploaded once each and shared by later backups. */
async function send(name: string, raw: Record<string, Rec[]>) {
  const inline = new Map<string, Blob>(), records = await lift(raw, inline) as Record<string, Rec[]>
  const dir = await folder(), have = await files(dir); let missing = 0
  for (const ref of new Set(refsIn(records))) {
    if (have.some(f => f.title.startsWith(imageName(ref)) && f.size)) continue
    let b: Blob
    try { if (inline.has(ref)) b = inline.get(ref)!; else { const r = await fetch(imgSrc(ref)); if (!r.ok) throw 0; b = await r.blob() } if (!EXT[b.type]) throw 0 } catch { missing++; continue }
    try { await upload(dir, imageName(ref) + EXT[b.type], b) } catch (e: any) { if (e.code === 'too_big' || e.code === 'tool_error') missing++; else throw e }
  }
  const id = await upload(dir, name, new Blob([snapshot(records)], { type: 'application/json' }))
  return { id, missing }
}
let working = false
async function alone<T>(fn: () => Promise<T>): Promise<T> {
  if (working) throw new DriveError('A save to Drive is already running. Wait for it to finish.')
  working = true; try { return await fn() } finally { working = false }
}
const stamp = () => { const d = new Date(); return `${today()} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}` }

export const backupToDrive = () => alone(async () => {
  await ready()
  const at = Date.now(), s = getState(), records: Record<string, Rec[]> = {}
  for (const k of KINDS) if (k !== 'timer' && k !== 'focus') records[k] = list(s, k)
  const r = await send(`Backup ${stamp()}.json`, records)
  saveSettings({ driveAt: at, driveDay: today() }); return r
})
/** On the website Google may need a click first, so a backup that can't start by itself shows up under the bell. */
export const backupDue = (s: State) => {
  const p = s.settings
  return p.driveAuto && p.driveDay !== today() && (isHosted() ? s.mode === 'cloud' : !!account()) && KINDS.some(k => k !== 'settings' && k !== 'timer' && k !== 'focus' && list(s, k).some(r => r.updated > p.driveAt))
}
export const needsClick = () => !isHosted() && !fresh()
/** Once a day, when the page is open and something has changed. Tried once, never repeated in the background. */
export async function dailyBackup() {
  const s = getState()
  if (!backupDue(s) || working || (!isHosted() && !fresh())) return null
  saveSettings({ driveDay: today() })
  return backupToDrive()
}

const LINKED = ['task', 'brief', 'asset', 'journal', 'meeting', 'time'] as const
/** A project with everything linked to it, checked by reading it back. */
export const projectToDrive = (id: ID) => alone(async () => {
  await ready()
  const s = getState(), p = s.data.project[id]; if (!p) throw new DriveError('That project no longer exists.')
  const records: Record<string, Rec[]> = { project: [p] }
  for (const k of LINKED) records[k] = (list(s, k) as (Rec & { projectId: ID })[]).filter(r => r.projectId === id)
  const name = p.name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim().slice(0, 80) || 'Untitled'
  const r = await send(`Project ${name} ${stamp()}.json`, records)
  const back = readBackup(await readText(r.id)), want = Object.values(records).flat()
  const same = back.recs.length === want.length && want.every(w => back.recs.some(b => b.rec.id === w.id && b.rec.updated === w.updated))
  return { ...r, verified: same && !r.missing, records: want }
})
/** Takes a saved project out of the app. Hours, journal and meetings stay, so totals and reports don't change. */
export function freeProject(id: ID, saved: Rec[]) {
  const s = getState(), now = [s.data.project[id], ...list(s, 'task').filter(t => t.projectId === id), ...list(s, 'brief').filter(b => b.projectId === id)]
  if (now.some(r => !r || !saved.some(x => x.id === r.id && x.updated === r.updated))) return false
  for (const b of list(s, 'brief').filter(b => b.projectId === id)) remove('brief', b.id)
  remove('project', id, true); saveSettings({ kept: [...new Set([...getState().settings.kept, id])] }); return true
}

export async function driveList() { await ready(); return (await files(await folder())).filter(f => /^(Backup|Project) .*\.json$/.test(f.title)) }
export async function openFromDrive(f: DriveFile): Promise<Parsed> {
  await ready()
  const p = readBackup(await readText(f.id)), here = new Set(refsIn(Object.values(getState().data)))
  if (f.title.startsWith('Project ')) { p.partial = true; p.recs = p.recs.map(keepNewer) }
  const refs = new Set(refsIn(p.recs).filter(r => !here.has(r))), all = refs.size ? await files(await folder()) : []
  for (const ref of refs) { const im = all.find(x => x.title.startsWith(imageName(ref)) && x.size); if (im) try { const d = await download(im.id); const type = Object.keys(EXT).find(t => im.title.endsWith('.' + EXT[t])); if (type) p.images[ref] = `data:${type};base64,${d.data}` } catch { /* counted as missing when restored */ } }
  return p
}
/** Entries that stayed in the app keep their current text and only get their link back. */
function keepNewer(x: { kind: Kind; rec: Rec }) {
  const cur = (getState().data as any)[x.kind][x.rec.id], old = x.rec as any
  if (!cur || !['journal', 'meeting', 'time', 'asset'].includes(x.kind)) return x
  const rec = { ...cur, projectId: cur.projectId || old.projectId, updated: Math.max(Date.now(), cur.updated + 1) }
  if (x.kind === 'time') rec.taskId = cur.taskId || old.taskId
  if (x.kind === 'journal') rec.taskIds = [...new Set([...cur.taskIds, ...old.taskIds])]
  if (x.kind === 'meeting') rec.actions = cur.actions.map((a: any) => a.taskId ? a : { ...a, taskId: old.actions.find((o: any) => o.id === a.id)?.taskId || '' })
  return { kind: x.kind, rec }
}
export const DRIVE_NOTE = () => !isHosted() ? `Copies go to a “${DRIVE_FOLDER}” folder in your Google Drive. Each project gets its own folder with its assets and designs, and deleting something here moves it to Drive’s trash, where you can restore it for 30 days. Leave the “${DATA_FOLDER}” folder alone. ${APP_NAME} can only see files it created.` : `Copies go to the “${DRIVE_FOLDER}” folder in the Google Drive connected as “${DRIVE_SERVER}”. ${APP_NAME} never deletes anything there.`
