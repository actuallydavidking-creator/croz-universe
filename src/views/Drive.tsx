import { useEffect, useReducer, useState } from 'react'
import { CloudDownload, CloudUpload, ExternalLink, RefreshCw } from 'lucide-react'
import { getState, saveSettings, useStore } from '../store/store'
import { backupToDrive, driveHere, DRIVE_NOTE, driveList, freeProject, openFromDrive, projectToDrive, type DriveFile } from '../store/drive'
import { account, loadGoogle, onAccount, signIn, signOut } from '../store/google'
import { syncNow, useSync } from '../store/sync'
import { isHosted } from '../store/backend'
import type { Parsed } from '../store/backup'
import { ago, plural } from '../lib/util'
import { Button, Dialog } from '../ui/kit'
import { Toggle } from '../ui/forms'
import { confirm, toast } from '../ui/bus'

const lost = (n: number) => `${plural(n, 'image')} could not be included`
const size = (n: number) => n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`

export const syncText = (x: ReturnType<typeof useSync>) => ({ off: '', syncing: 'Syncing', synced: `Everything is in Drive. Last synced ${ago(x.at)}`, pending: 'Changes waiting to sync', click: x.msg || 'Google needs a click to continue syncing. Your changes are safe in this browser.', offline: 'You’re offline. Changes will sync when you’re back.', error: x.msg })[x.state]

export default function DrivePanel({ onOpen }: { onOpen: (p: Parsed) => void }) {
  const s = useStore(), p = s.settings, [busy, setBusy] = useState(''), [found, setFound] = useState<DriveFile[] | null>(null), on = driveHere() && (s.mode === 'cloud' || !isHosted()), own = on && !isHosted(), [, again] = useReducer((n: number) => n + 1, 0), who = account(), sy = useSync()
  useEffect(() => { if (own) { loadGoogle().catch(() => {}); return onAccount(again) } }, [own])
  const run = async (n: string, fn: () => Promise<unknown>) => { setBusy(n); try { await fn() } catch (e: any) { toast(e?.message || 'That didn’t work. Try again.', 'bad') } setBusy('') }
  return <section className="panel"><header><h2>Google Drive</h2></header>
    {!on ? <p className="muted">Saving to Google Drive isn’t available in this copy of the app. Export a backup file below instead.</p> : <>
      {who && own && <div className="row wrap"><Button icon={<RefreshCw size={16} />} disabled={!!busy || sy.state === 'syncing'} onClick={() => run('sync', () => syncNow(true))}>{sy.state === 'syncing' ? 'Syncing…' : 'Sync now'}</Button><span className={sy.state === 'error' ? 'bad' : 'muted'} role="status">{syncText(sy)}</span></div>}
      <p className="muted">{own ? 'Backups are separate dated copies you can go back to.' : 'What you’re working on stays in the app. Long-term copies go to Drive.'} {DRIVE_NOTE()}</p>
      {own && <div className="row wrap">{who ? <><span>Connected: <b>{who}</b></span><Button kind="ghost" onClick={() => { signOut(); toast('Disconnected. Your work is still in this browser, but no longer syncs.') }}>Disconnect</Button></> : <><Button disabled={!!busy} onClick={() => run('in', async () => { await signIn(); toast('Google Drive connected'); await syncNow() })}>{busy === 'in' ? 'Waiting for Google…' : 'Connect Google Drive'}</Button><small className="muted">Connect to sync your work between browsers and devices. Sign in once on each one.</small></>}</div>}
      <div className="row wrap"><Button kind="main" icon={<CloudUpload size={16} />} disabled={!!busy} onClick={() => run('save', async () => { const r = await backupToDrive(); toast(r.missing ? `Saved to Drive, but ${lost(r.missing)}` : 'Backup saved to Drive', r.missing ? 'bad' : 'ok') })}>{busy === 'save' ? 'Saving to Drive…' : 'Save backup to Drive'}</Button><Button icon={<CloudDownload size={16} />} disabled={!!busy} onClick={() => run('list', async () => setFound(await driveList()))}>{busy === 'list' ? 'Looking in Drive…' : 'Restore from Drive'}</Button><span className="muted">{p.driveAt ? `Last backup ${ago(p.driveAt)}` : 'No backup yet'}</span></div>
      {(!own || who) && <Toggle label="Back up once a day" hint={own ? 'When you open the app and something has changed. If Google needs a click first, it appears under the bell.' : 'When you open the app and something has changed'} on={p.driveAuto} onChange={driveAuto => saveSettings({ driveAuto, driveDay: '' })} />}
      <p className="muted">To store one finished project, open its menu in Project hub and choose Save to Google Drive.</p></>}
    {found && <Dialog title="Restore from Google Drive" onClose={() => setFound(null)}>{found.length ? <div className="drive-list">{found.map(f => <div key={f.id}><span><b>{f.title.replace(/\.json$/, '')}</b><small className="muted">{size(f.size)}</small></span>{f.url && <a className="btn ghost" href={f.url} target="_blank" rel="noreferrer"><ExternalLink size={15} />View in Drive</a>}<Button disabled={!!busy} onClick={() => run(f.id, async () => { const x = await openFromDrive(f); setFound(null); onOpen(x) })}>{busy === f.id ? 'Opening…' : 'Restore'}</Button></div>)}</div> : <p className="muted">Nothing saved there yet.</p>}</Dialog>}</section>
}

export async function saveProjectToDrive(id: string, after?: () => void) {
  const name = getState().data.project[id]?.name; if (!name) return
  toast('Saving to Google Drive. Keep this page open.')
  try {
    const r = await projectToDrive(id)
    if (!r.verified) return toast(r.missing ? `Saved to Drive, but ${lost(r.missing)}. The project stays in the app.` : 'Saved to Drive, but the copy couldn’t be confirmed. The project stays in the app.', 'bad')
    const a = await confirm({ title: 'Saved to Google Drive', text: `“${name}” is safely in Drive, and the copy was checked. Do you want to remove the project, its tasks and its briefs from the app? Its assets, hours, journal entries and meetings stay. You can bring it back from Settings.`, action: 'Remove from app', danger: true, cancel: 'Keep in app' })
    if (!a.ok) return
    if (freeProject(id, r.records)) { toast('Removed from the app. The copy is in Drive.'); after?.() } else toast('The project changed after it was saved, so it was kept. Save it again first.', 'bad')
  } catch (e: any) { toast(e?.message || 'That didn’t work. Try again.', 'bad') }
}
