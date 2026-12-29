import { DATA_FOLDER, DRIVE_FOLDER, GOOGLE_CLIENT_ID } from '../config'

/* Google Drive on the app's own web address. Google's sign-in window gives a short-lived pass that can only reach
   files this app created. The account and the pass, which lasts about an hour, are remembered in this browser, so a later
   visit only needs a brief Google window that usually closes by itself. Disconnect forgets both. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file', API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files'
export class DriveError extends Error { constructor(m: string, readonly code = '') { super(m) } }
export const googleReady = () => !!GOOGLE_CLIENT_ID && (location.protocol === 'https:' || location.hostname === 'localhost')

const KEY = 'croz-google'
const kept = (() => { try { const k = JSON.parse(localStorage.getItem(KEY) || '{}'); return { token: String(k.token || ''), until: +k.until || 0, email: String(k.email || ''), linked: !!k.linked } } catch { return { token: '', until: 0, email: '', linked: false } } })()
let { token, until, email, linked } = kept, script: Promise<void> | null = null
const subs = new Set<() => void>(), tell = () => { try { linked ? localStorage.setItem(KEY, JSON.stringify({ token, until, email, linked })) : localStorage.removeItem(KEY) } catch { /* private browsing: remembered for this visit only */ } subs.forEach(f => f()) }
export const onAccount = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
/** The account linked on this device, whether or not its pass is still fresh. */
export const account = () => linked ? email || 'Google Drive' : ''
export const fresh = () => !!token && until - Date.now() > 5 * 6e4
const g = () => (window as any).google?.accounts?.oauth2
/** Loaded ahead of the click, because browsers block a sign-in window that opens too long after one. */
export const loadGoogle = () => script ||= new Promise<void>((ok, no) => {
  const s = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true })
  s.onload = () => ok(); s.onerror = () => { script = null; s.remove(); no(new DriveError('Google’s sign-in couldn’t load. Check your connection or ad blocker, then try again.')) }
  document.head.append(s)
})
/** Call this first in any action, straight from the person's click. */
export async function signIn(): Promise<void> {
  if (fresh()) return
  if (!g()) await loadGoogle()
  const r = await new Promise<any>((ok, no) => g().initTokenClient({
    client_id: GOOGLE_CLIENT_ID, ...(email ? { login_hint: email } : {}), scope: SCOPE, callback: ok,
    error_callback: (e: any) => no(new DriveError(e?.type === 'popup_failed_to_open' ? 'Your browser blocked Google’s sign-in window. Allow pop-ups for this site, then try again.' : 'Google sign-in was closed before it finished. Nothing was saved.')),
  }).requestAccessToken({ prompt: '' }))
  if (r.error || !r.access_token) throw new DriveError(r.error === 'access_denied' ? 'Google didn’t give access. Sign in with the account you added as a test user, then choose Continue.' : 'Google sign-in didn’t work. Try again.')
  if (!g().hasGrantedAllScopes(r, SCOPE)) throw new DriveError('Drive access wasn’t ticked on Google’s screen. Try again and tick it.')
  token = r.access_token; until = Date.now() + (+r.expires_in || 3600) * 1000; linked = true
  try { email = (await json('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).user?.emailAddress || email } catch (e: any) { if (e.code === 'off') { signOut(); throw e } }
  tell()
}
export function signOut() { if (token) g()?.revoke(token, () => {}); token = ''; until = 0; email = ''; linked = false; home = null; tell() }

async function ask(url: string, init: RequestInit = {}, writing = false): Promise<Response> {
  let r: Response
  try { r = await fetch(url, { ...init, headers: { ...(init.headers as any), Authorization: 'Bearer ' + token } }) } catch { throw new DriveError(writing ? 'The connection dropped while saving. The file may still have been saved, so check the list before trying again.' : 'Google Drive can’t be reached. Check your connection and try again.') }
  if (r.ok) return r
  const e = (await r.json().catch(() => null))?.error, why = String(e?.errors?.[0]?.reason || e?.status || '')
  if (r.status === 401) { token = ''; tell(); throw new DriveError('Your Google sign-in needs a quick refresh. Try again.') }
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(why)) throw new DriveError('The Google Drive API isn’t turned on for this app yet. Turn it on in Google Cloud, wait a few minutes, then try again.', 'off')
  if (/storageQuota/i.test(why)) throw new DriveError('Your Google Drive is full. Free some space, then try again.')
  if (r.status === 429 || /rateLimit/i.test(why)) throw new DriveError('Too many requests to Google Drive. Wait a minute, then try again.')
  throw new DriveError(writing && r.status >= 500 ? 'Google Drive had a problem. The file may still have been saved, so check the list before trying again.' : `Google Drive refused the request (${r.status}${/^\w+$/.test(why) ? ', ' + why : ''}).`)
}
const json = async (url: string, init?: RequestInit, writing?: boolean): Promise<any> => (await ask(url, init, writing)).json()
const query = (o: Record<string, string>) => '?' + new URLSearchParams(o)

const TAG = 'croz', FOLDER = 'application/vnd.google-apps.folder'
async function gFolder(name: string, inside = ''): Promise<string> {
  const r = await json(API + query({ q: `name = '${name}' and mimeType = '${FOLDER}' and trashed = false and not appProperties has { key = '${TAG}' and value = '1' }${inside ? ` and '${inside}' in parents` : ''}`, fields: 'files(id)', orderBy: 'createdTime', pageSize: '1' }))
  return r.files?.[0]?.id || (await json(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, ...(inside ? { parents: [inside] } : {}) }) }, true)).id
}
let home: Promise<{ root: string; data: string }> | null = null
/** The app's folder, and the folder inside it for sync files, backups and shared images. Files from before that split are moved in. */
export const gHome = () => home ||= (async () => {
  const root = await gFolder(DRIVE_FOLDER), data = await gFolder(DATA_FOLDER, root); let page: string | undefined; const old: string[] = []
  do { const r = await gList(root, page); for (const f of r.files) if (/^(Sync [\w-]+\.json|image-[\w-]+\.\w+|(Backup|Project) .*\.json)$/.test(f.name)) old.push(f.id); page = r.next } while (page)
  for (const id of old) await gPatch(id, {}, data, root)
  return { root, data }
})().catch(e => { home = null; throw e })

export interface Mirrored { id: string; name: string; parent: string; key: string; project: string; hash: string; at: string }
/** Everything in the readable folders, recognised by a private label rather than by name. */
export async function gMirror(): Promise<Mirrored[]> {
  const out: Mirrored[] = []; let page: string | undefined
  do { const r = await json(API + query({ q: `appProperties has { key = '${TAG}' and value = '1' } and trashed = false`, fields: 'nextPageToken,files(id,name,parents,createdTime,appProperties)', pageSize: '500', ...(page ? { pageToken: page } : {}) })); for (const f of r.files || []) out.push({ id: f.id, name: f.name, parent: f.parents?.[0] || '', key: f.appProperties?.k || '', project: f.appProperties?.p || '', hash: f.appProperties?.h || '', at: f.createdTime || '' }); page = r.nextPageToken } while (page)
  return out.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
}
export const label = (k: string, p: string, h = '') => ({ [TAG]: '1', k, p, h })
export const gMkdir = async (name: string, inside: string, appProperties: object): Promise<string> => (await json(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [inside], appProperties }) }, true)).id
/** Renames, relabels, moves or (with trashed) puts something in Drive's trash, where it stays for 30 days. */
export const gPatch = async (id: string, change: object, to = '', from = '') => { await json(`${API}/${encodeURIComponent(id)}${query({ fields: 'id', ...(to && to !== from ? { addParents: to, ...(from ? { removeParents: from } : {}) } : {}) })}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }, true) }
export async function gList(dir: string, page?: string): Promise<{ files: any[]; next?: string }> {
  const r = await json(API + query({ q: `'${dir}' in parents and trashed = false`, fields: 'nextPageToken,files(id,name,size,createdTime,webViewLink)', orderBy: 'createdTime desc', pageSize: '200', ...(page ? { pageToken: page } : {}) }))
  return { files: r.files || [], next: r.nextPageToken }
}
/** The files browsers use to stay in step, one per browser. */
export async function gSyncFiles(dir: string): Promise<{ id: string; sum: string }[]> {
  const out: { id: string; sum: string }[] = []; let page: string | undefined
  do { const r = await json(API + query({ q: `'${dir}' in parents and name contains 'Sync' and trashed = false`, fields: 'nextPageToken,files(id,name,md5Checksum)', pageSize: '200', ...(page ? { pageToken: page } : {}) })); for (const f of r.files || []) if (/^Sync [\w-]+\.json$/.test(f.name)) out.push({ id: f.id, sum: f.md5Checksum || '' }); page = r.nextPageToken } while (page)
  return out
}
/** With `over`, replaces the contents of that file. */
export async function gUpload(dir: string, name: string, b: Blob, over?: string, meta: object = {}): Promise<{ id: string; size: number }> {
  const start = await ask(`${UP}${over ? '/' + encodeURIComponent(over) : ''}?uploadType=resumable&fields=id,size`, { method: over ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': b.type }, body: JSON.stringify(over ? meta : { name, parents: [dir], mimeType: b.type, ...meta }) })
  const to = start.headers.get('Location'); if (!to?.startsWith('https://www.googleapis.com/')) throw new DriveError('Google Drive didn’t accept the file. Try again.')
  const r = await json(to, { method: 'PUT', body: b }, true); return { id: r.id, size: +r.size }
}
export const gDownload = async (id: string) => (await ask(`${API}/${encodeURIComponent(id)}?alt=media`)).blob()
