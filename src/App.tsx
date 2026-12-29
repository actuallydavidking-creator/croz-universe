import { createElement, useEffect, useState } from 'react'
import { Archive as IArchive, Bell, BookOpen, CheckSquare, ChevronsLeft, ChevronsRight, Clock, FileText, FolderKanban, Images, LayoutDashboard, Lightbulb, Menu as IMenu, Moon, PawPrint, Play, Plus, Search as ISearch, Settings as ISettings, Square, Sun, TrendingUp, Users, X, ChevronLeft, ChevronRight, CloudAlert, CloudCheck, CloudDownload, CloudUpload, RefreshCw } from 'lucide-react'
import { APP_NAME, PLAY_THEME_NAME, TAGLINE } from './config'
import type { Theme } from './types'
import { getState, boot, bulk, hasUnsaved, focusOf, phaseMs, retryUnsaved, saveSettings, stopFocus, stopTimer, tickFocus, timerOf, useStore } from './store/store'
import { sampleData } from './store/seed'
import { cx, isDone, today } from './lib/util'
import { Button, Dialog, IconBtn, Img, Item, Menu } from './ui/kit'
import { edit, FormDialog } from './ui/forms'
import { getBus, go, setBus, toast, useBus, useRoute, type ConfirmSpec } from './ui/bus'
import { reminders } from './ui/reminders'
import Buddy from './ui/Buddy'
import { Logo } from './ui/Logo'
import Chat from './ui/Chat'
import { dailyBackup } from './store/drive'
import { account, googleReady, loadGoogle } from './store/google'
import { startSync, syncNow, useSync } from './store/sync'
import { syncText } from './views/Drive'
import { isHosted } from './store/backend'
import { left } from './views/Focus'
import { CRITTERS } from './ui/critters-data'
import Search from './ui/Search'
import Overview from './views/Overview'
import Tasks from './views/Tasks'
import Projects, { ProjectPage } from './views/Projects'
import Briefs, { BriefChooser, BriefPage, newBrief } from './views/Briefs'
import Assets from './views/Assets'
import Journal from './views/Journal'
import Skills from './views/Skills'
import Archive from './views/Archive'
import Meetings from './views/Meetings'
import Ideas from './views/Ideas'
import Time, { clock, useClock } from './views/Time'
import Settings, { ThemePicker } from './views/Settings'

const NAV: [string, string, any][] = [['overview', 'Overview', LayoutDashboard], ['tasks', 'My tasks', CheckSquare], ['projects', 'Project hub', FolderKanban], ['briefs', 'Creative briefs', FileText], ['assets', 'Asset library', Images], ['journal', 'Daily journal', BookOpen], ['skills', 'Skill tracker', TrendingUp], ['archive', 'My archive', IArchive], ['meetings', 'Meeting notes', Users], ['ideas', 'Idea dump', Lightbulb], ['time', 'Time tracker', Clock], ['preferences', 'Settings', ISettings]]
const PARENT: Record<string, string> = { project: 'projects', brief: 'briefs' }
function Page({ route }: { route: string }) {
  const [p, a, b] = route.split('-')
  switch (p) {
    case 'tasks': return <Tasks preset={a} />; case 'projects': return <Projects />; case 'project': return <ProjectPage key={a} id={a} tab={b} />
    case 'briefs': return <Briefs />; case 'brief': return <BriefPage key={a} id={a} />; case 'assets': return <Assets />; case 'journal': return <Journal />; case 'skills': return <Skills />
    case 'archive': return <Archive />; case 'meetings': return <Meetings id={a} />; case 'ideas': return <Ideas />; case 'time': return <Time />; case 'preferences': return <Settings />
    default: return <Overview />
  }
}

export default function App() {
  const s = useStore(), route = useRoute(), st = s.settings, [nav, setNav] = useState(false), page = route.split('-')[0]
  const [slim, setSlim] = useState(() => { try { return localStorage.getItem('croz-slim') === '1' } catch { return false } })
  const flipSlim = () => { setSlim(!slim); try { localStorage.setItem('croz-slim', slim ? '0' : '1') } catch { /* fine */ } }
  useEffect(() => { const h = document.documentElement; h.dataset.look = st.theme; h.classList.toggle('compact', st.compact); h.classList.toggle('still', st.reduceMotion) }, [st.theme, st.compact, st.reduceMotion])
  useEffect(() => { setNav(false); document.querySelector('.scroller')?.scrollTo(0, 0) }, [page, route.split('-')[1]])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName), ok = s.phase === 'ready' && st.onboarded
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && ok) { e.preventDefault(); setBus({ search: !getBus().search }) }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || !ok || document.querySelector('[role=dialog]')) return
      if (e.key === '/') { e.preventDefault(); setBus({ search: true }) } else if (e.key === 'n') { e.preventDefault(); edit('task') }
    }
    const leave = (e: BeforeUnloadEvent) => { if (hasUnsaved()) e.preventDefault() }
    addEventListener('keydown', k); addEventListener('beforeunload', leave); return () => { removeEventListener('keydown', k); removeEventListener('beforeunload', leave) }
  }, [s.phase, st.onboarded])
  useEffect(() => { if (s.phase !== 'ready' || !s.sure || !st.driveAuto) return; const t = setTimeout(() => dailyBackup().then(r => { if (r) toast(r.missing ? 'Daily backup saved to Drive, but some images could not be included' : 'Daily backup saved to Drive', r.missing ? 'bad' : 'ok') }, e => toast(`Daily backup didn’t run. ${e.message}`, 'bad')), 6000); return () => clearTimeout(t) }, [s.phase, s.sure, st.driveAuto])
  useEffect(() => { if (!isHosted() && googleReady() && account()) loadGoogle().catch(() => {}) }, [])
  useEffect(() => { if (s.phase === 'ready') startSync() }, [s.phase])
  if (s.phase === 'loading') return <div className="splash" role="status"><Logo theme={st.theme} size={84} /><p>Opening your workspace</p></div>
  if (s.phase === 'unavailable') return <div className="splash"><Logo theme={st.theme} /><h1>Your saved workspace can’t be reached</h1><p>Nothing is lost. Check that you’re signed in and online, then try again. You can also work in this browser only. That is a separate workspace and won’t sync.</p><div className="row wrap"><Button kind="main" onClick={() => boot()}>Try again</Button><Button onClick={() => boot(true)}>Use this browser only</Button></div></div>
  if (!st.onboarded) return s.sure ? <><Welcome /><Floating /></> : <div className="splash" role="status"><Logo theme={st.theme} /><p>Checking for your saved work</p></div>
  const cur = PARENT[page] || page
  return <div className={cx('shell', slim && 'slim', nav && 'nav-open')}><a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a><Aura />
    <aside><div className="brand"><Logo theme={st.theme} /><span>{APP_NAME}</span><IconBtn className="only-narrow" label="Close menu" onClick={() => setNav(false)}><X size={19} /></IconBtn></div><nav aria-label="Main">{NAV.map(([id, l, I]) => <button key={id} aria-current={cur === id ? 'page' : undefined} aria-label={l} data-tip={slim ? l : undefined} onClick={() => { go(id); setNav(false) }}><I size={18} /><span>{l}</span></button>)}</nav>{st.theme === 'inkwild' && !slim && <Hills />}<button className="slim-btn" aria-label={slim ? 'Expand sidebar' : 'Collapse sidebar'} onClick={flipSlim}>{slim ? <ChevronsRight size={18} /> : <><ChevronsLeft size={18} /><span>Collapse</span></>}</button></aside>
    {nav && <div className="nav-scrim" onClick={() => setNav(false)} />}
    <div className="stage-area"><Top onNav={() => setNav(true)} />{s.lost && <div className="alert">{s.lost} Reload the page to reconnect.</div>}{s.mode === 'memory' && <div className="alert">This browser is blocking storage, so nothing will be kept after you close the page.</div>}<main id="main" className="scroller" tabIndex={-1} key={page + (PARENT[page] ? route.split('-')[1] : '')}><Page route={route} /></main></div>
   <Chat /><Floating /></div>
}
/** Soft colour behind the glass. It stays still, so the blur above it is only painted once. */
const Aura = () => <div className="aura" aria-hidden="true"><i /><i /><i /></div>
const Hills = () => <svg className="hills" viewBox="0 0 230 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 50Q60 10 120 46T230 36V90H0Z" fill="#a9e3cb" /><path d="M0 70Q70 36 140 66T230 62V90H0Z" fill="#7dd0b0" /><path d="M120 62v-14M182 66v-14" stroke="#3b2d5e" strokeWidth="3" /><circle cx="120" cy="42" r="10" fill="#ff9fb8" /><circle cx="182" cy="46" r="11" fill="#ffd45e" /></svg>

function Top({ onNav }: { onNav: () => void }) {
  const s = useStore(), t = timerOf(s), st = s.settings, fo = focusOf(s), rs = reminders(s); useClock(!!t || !!fo); useEffect(() => { if (fo) tickFocus() })
  const theme = (id: Theme, l: string, I: any) => <Item icon={<I size={16} />} aria-pressed={st.theme === id} onClick={() => saveSettings({ theme: id })}>{l}</Item>
  const TI = st.theme === 'dark' ? Moon : st.theme === 'light' ? Sun : PawPrint
  return <header className="topbar"><IconBtn className="only-narrow" label="Open menu" onClick={onNav}><IMenu size={20} /></IconBtn><button className="find" onClick={() => setBus({ search: true })}><ISearch size={16} /><span>Search everything</span><kbd>/</kbd></button><span className="grow" />
    <SyncPill />{s.unsaved > 0 ? <Button kind="danger" onClick={retryUnsaved}>{s.unsaved} not saved. Retry</Button> : s.saving > 0 && <small className="muted saving" role="status">Saving</small>}
    {t ? <span className="pill on"><button onClick={() => go('time')} data-tip={t.desc || s.data.task[t.taskId]?.title || s.data.project[t.projectId]?.name || 'Timer running'}>{clock(Date.now() - t.startedAt)}</button><button aria-label="Stop timer and save" onClick={() => stopTimer()}><Square size={13} fill="currentColor" /></button></span> : fo ? <span className="pill on"><button onClick={() => go('time')} data-tip={`${fo.phase === 'work' ? 'Focus' : 'Break'}, round ${fo.round} of ${fo.rounds}`}>{fo.phase === 'work' ? '' : 'Break '}{left(fo.startedAt + phaseMs(fo) - Date.now())}</button><button aria-label="End focus session" onClick={stopFocus}><Square size={13} fill="currentColor" /></button></span> : <IconBtn label="Time tracker" onClick={() => go('time')}><Play size={18} /></IconBtn>}
    <Menu button={p => <Button kind="main" className="new" icon={<Plus size={17} />} aria-label="Create new" {...p}><span>New</span></Button>}><Item icon={<CheckSquare size={16} />} onClick={() => edit('task')}>Task</Item><Item icon={<FolderKanban size={16} />} onClick={() => edit('project', {}, p => go('project-' + p.id))}>Project</Item><Item icon={<FileText size={16} />} onClick={() => newBrief()}>Creative brief</Item><Item icon={<Images size={16} />} onClick={() => edit('asset')}>Asset</Item><Item icon={<BookOpen size={16} />} onClick={() => edit('journal')}>Journal entry</Item><Item icon={<Users size={16} />} onClick={() => edit('meeting', {}, m => go('meetings-' + m.id))}>Meeting</Item><Item icon={<Lightbulb size={16} />} onClick={() => edit('idea')}>Idea</Item><Item icon={<Clock size={16} />} onClick={() => edit('time')}>Time entry</Item></Menu>
    <Menu className="bell" button={p => <IconBtn label={rs.length ? `Reminders, ${rs.length}` : 'Reminders'} {...p}><Bell size={19} />{rs.length > 0 && <i className="badge">{rs.length}</i>}</IconBtn>}><div className="reminders"><div className="row"><h3>Reminders</h3><span className="grow" />{rs.length > 0 && <Button kind="ghost" onClick={() => dismiss(rs.map(r => r.key), st.dismissed)}>Clear for today</Button>}</div>{rs.map(r => <div key={r.key} className={'rem ' + r.tone}><button data-close onClick={r.open}><b>{r.text}</b><small>{r.sub}</small></button><IconBtn label="Dismiss for today" onClick={() => dismiss([r.key], st.dismissed)}><X size={14} /></IconBtn></div>)}{!rs.length && <p className="muted">You’re all caught up.</p>}</div></Menu>
    <Menu button={p => <IconBtn label="Theme" className="theme-btn" {...p}><TI size={18} /></IconBtn>}>{theme('dark', 'Dark', Moon)}{theme('light', 'Light', Sun)}{theme('inkwild', PLAY_THEME_NAME, PawPrint)}</Menu>
    {createElement('claude-share')}
    <button className="avatar" aria-label="Profile and settings" data-tip="Profile and settings" onClick={() => go('preferences')}>{st.avatar ? <Img src={st.avatar} /> : (st.name || 'C')[0].toUpperCase()}</button></header>
}
/** Shows at a glance whether work has reached Google Drive. */
function SyncPill() {
  const x = useSync(); if (x.state === 'off') return null
  const I = x.state === 'syncing' ? RefreshCw : x.state === 'synced' ? CloudCheck : x.state === 'pending' ? CloudUpload : CloudAlert
  const go1 = () => syncNow(true).then(() => toast('Synced with Google Drive'), e => toast(e.message, 'bad'))
  return x.state === 'click' || x.state === 'error' ? <Button className="sync-ask" icon={<I size={16} />} aria-label={syncText(x)} onClick={go1}><span>{x.state === 'click' ? 'Continue sync' : 'Sync again'}</span></Button> : <IconBtn className={'sync ' + x.state} label={syncText(x)} onClick={go1}><I size={18} /></IconBtn>
}
const dismiss = (keys: string[], old: string[]) => saveSettings({ dismissed: [...old.filter(k => k.startsWith(today())), ...keys.map(k => today() + k)] })

function Welcome() {
  const s = useStore(), [name, setName] = useState(''), [wait, setWait] = useState(false)
  useEffect(() => { if (!isHosted() && googleReady()) loadGoogle().catch(() => {}) }, [])
  const back = async () => { setWait(true); try { if (!await syncNow(true)) toast('No saved work in this Google Drive yet. Pick a way to start below.'); else if (!getState().settings.onboarded) saveSettings({ onboarded: true }) } catch (e: any) { toast(e?.message || 'That didn’t work. Try again.', 'bad') } setWait(false) }
  const start = (sample: boolean) => { if (sample) { const d = sampleData(); const done = d.filter(r => r.kind === 'task' && isDone(r.rec as any)).length; bulk(d); saveSettings({ onboarded: true, name: name.trim(), unlocked: CRITTERS.filter(c => done >= c.at).map(c => c.id) }) } else saveSettings({ onboarded: true, name: name.trim() }); go('overview') }
  const st = s.settings
  return <div className="welcome"><Aura /><div className="glass"><span className="greeter"><Buddy id={st.buddy} image={st.buddyImage} pose="surprised" size={190} /></span><div className="brand"><Logo theme={st.theme} /><span>{APP_NAME}</span></div><h1>{TAGLINE}</h1><p className="lede">Tasks, projects, briefs, references and your internship journal, together on one desk.</p>{!isHosted() && googleReady() && s.mode === 'local' && <div className="row wrap"><Button icon={<CloudDownload size={16} />} disabled={wait} onClick={back}>{wait ? 'Getting your work…' : 'I already have work in Google Drive'}</Button></div>}<div className="field"><label htmlFor="w-name">What should we call you?</label><input id="w-name" value={name} maxLength={60} autoComplete="given-name" onChange={e => setName(e.target.value)} /></div><h2>Pick a look</h2><ThemePicker /><div className="row wrap"><Button kind="main" onClick={() => start(true)}>Start with sample projects</Button><Button onClick={() => start(false)}>Start empty</Button></div><p className="muted">Samples can be edited, or removed in one go from Settings.{s.mode === 'cloud' ? ' Your work is saved privately to your account.' : ' Your work is saved in this browser.'}</p></div></div>
}

function Floating() {
  const b = useBus(), s = useStore()
  return <>{b.forms.map((f, i) => <FormDialog key={f.key + i} f={f} />)}<BriefChooser />{b.search && <Search />}{b.lightbox && <Lightbox />}{b.confirm && <Confirm c={b.confirm} />}
    <div className="toasts" role="status" aria-live="polite">{b.toasts.map(t => <div key={t.id} className={t.tone}>{t.text}</div>)}</div>
    {b.party && s.settings.celebrate && <div className="party" key={b.party.id} role="status"><span className="confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--i': i } as any} />)}</span><Buddy id={b.party.unlock || s.settings.buddy} image={s.settings.buddyImage} mood="cheer" pose={b.party.id % 2 ? 'joy' : 'thumbs'} size={104} /><div>{b.party.unlock ? <><b>{CRITTERS.find(c => c.id === b.party!.unlock)?.name} joined you!</b><span>Meet them in Settings</span></> : <><b>Nice work!</b><span>{b.party.text}</span></>}</div></div>}</>
}
function Confirm({ c }: { c: ConfirmSpec }) {
  const [opt, setOpt] = useState(false), end = (ok: boolean) => { setBus({ confirm: null }); c.done({ ok, option: opt }) }
  return <Dialog title={c.title} className="confirm" onClose={() => end(false)} foot={<><span className="grow" /><Button data-first onClick={() => end(false)}>{c.cancel || 'Cancel'}</Button><Button kind={c.danger ? 'danger' : 'main'} onClick={() => end(true)}>{c.action}</Button></>}><p>{c.text}</p>{c.option && <label className="opt"><input type="checkbox" checked={opt} onChange={e => setOpt(e.target.checked)} />{c.option}</label>}</Dialog>
}
function Lightbox() {
  const { images, at } = useBus().lightbox!, i = images[at], to = (n: number) => setBus({ lightbox: { images, at: (n + images.length) % images.length } })
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') to(at + 1); if (e.key === 'ArrowLeft') to(at - 1) }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) })
  return <Dialog title={i.title || 'Image'} className="lightbox" onClose={() => setBus({ lightbox: null })}><img src={i.src} alt={i.title} />{images.length > 1 && <div className="row"><IconBtn label="Previous image" onClick={() => to(at - 1)}><ChevronLeft size={20} /></IconBtn><span>{at + 1} of {images.length}</span><IconBtn label="Next image" onClick={() => to(at + 1)}><ChevronRight size={20} /></IconBtn></div>}</Dialog>
}
