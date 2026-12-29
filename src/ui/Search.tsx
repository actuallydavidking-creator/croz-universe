import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, CheckSquare, FileText, FolderKanban, Images, Lightbulb, Search as Icon, Trophy, Users } from 'lucide-react'
import { list, useStore, type State } from '../store/store'
import { ago, cx, fmt } from '../lib/util'
import { Dialog } from './kit'
import { edit } from './forms'
import { go, setBus } from './bus'

const TYPES = ['Tasks', 'Projects', 'Briefs', 'Journal', 'Meetings', 'Assets', 'Archive', 'Ideas'] as const
const ICON = { Tasks: CheckSquare, Projects: FolderKanban, Briefs: FileText, Journal: BookOpen, Meetings: Users, Assets: Images, Archive: Trophy, Ideas: Lightbulb }
export interface Hit { id: string; pid: string; type: (typeof TYPES)[number]; title: string; sub: string; text: string; at: number; open: () => void }
export function index(s: State): Hit[] {
  const pn = (id: string) => s.data.project[id]?.name || '', f = s.settings.dateFormat, j = (...x: any[]) => x.flat().filter(Boolean).join('  ')
  return [
    ...list(s, 'task').map(t => ({ id: t.id, pid: t.projectId, type: 'Tasks' as const, title: t.title, sub: j(t.status, pn(t.projectId)), text: j(t.description, t.notes, t.tags, t.checklist.map(c => c.text)), at: t.updated, open: () => edit('task', t) })),
    ...list(s, 'project').map(p => ({ id: p.id, pid: p.id, type: 'Projects' as const, title: p.name, sub: j(p.client, p.archived ? 'Archived' : p.status), text: j(p.description, p.notes, p.tags, p.category, p.deliverables.map(d => d.text), p.revisions.map(r => r.description), p.feedback.map(r => r.text)), at: p.updated, open: () => go('project-' + p.id) })),
    ...list(s, 'brief').map(b => ({ id: b.id, pid: b.projectId, type: 'Briefs' as const, title: b.title, sub: pn(b.projectId), text: j(b.objective, b.audience, b.direction, b.visualRefs, b.content, b.dimensions, b.typography, b.deliverables, b.instructions, b.custom.map(c => c.label + ' ' + c.value)), at: b.updated, open: () => go('brief-' + b.id) })),
    ...list(s, 'journal').map(x => ({ id: x.id, pid: x.projectId, type: 'Journal' as const, title: 'Journal, ' + fmt(x.date, f), sub: pn(x.projectId), text: j(x.did, x.learned, x.challenges, x.improve, x.tomorrow, x.notes), at: x.updated, open: () => edit('journal', x) })),
    ...list(s, 'meeting').map(m => ({ id: m.id, pid: m.projectId, type: 'Meetings' as const, title: m.title, sub: fmt(m.date, f), text: j(m.agenda, m.discussion, m.feedback, m.decisions, m.participants, m.actions.map(a => a.text)), at: m.updated, open: () => go('meetings-' + m.id) })),
    ...list(s, 'asset').map(a => ({ id: a.id, pid: a.projectId, type: 'Assets' as const, title: a.title, sub: a.category, text: j(a.description, a.notes, a.tags, a.url), at: a.updated, open: () => edit('asset', a) })),
    ...list(s, 'work').map(w => ({ id: w.id, pid: '', type: 'Archive' as const, title: w.title, sub: w.category, text: j(w.description, w.process, w.tools, w.contribution, w.outcome, w.reflection, w.tags), at: w.updated, open: () => edit('work', w) })),
    ...list(s, 'idea').map(i => ({ id: i.id, pid: '', type: 'Ideas' as const, title: i.text, sub: i.type, text: j(i.notes, i.tags), at: i.updated, open: () => edit('idea', i) })),
  ]
}
export default function Search() {
  const s = useStore(), [q, setQ] = useState(''), [type, setType] = useState(''), [at, setAt] = useState(0), ref = useRef<HTMLDivElement>(null), all = useMemo(() => index(s), [s.data])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = useMemo(() => all.map(h => {
    const t = h.title.toLowerCase(), b = (h.text + ' ' + h.sub).toLowerCase(); let n = 0
    for (const w of words) { const x = t.startsWith(w) ? 6 : t.includes(' ' + w) ? 5 : t.includes(w) ? 3 : b.includes(w) ? 1 : 0; if (!x) return null; n += x }
    return { h, n }
  }).filter(x => x !== null).sort((a, b) => b.n - a.n || b.h.at - a.h.at).map(x => x.h), [all, q])
  const show = found.filter(h => !type || h.type === type).slice(0, 40), close = () => setBus({ search: false }), pick = (h: Hit) => { close(); h.open() }
  useEffect(() => setAt(0), [q, type]); useEffect(() => { ref.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [at])
  const snip = (h: Hit) => { if (!words.length) return h.sub; const i = h.text.toLowerCase().indexOf(words[0]); return i < 0 ? h.sub : (i > 30 ? '…' : '') + h.text.slice(Math.max(0, i - 30), i + 70) }
  return <Dialog title="Search everything" className="search" onClose={close}><input data-first className="big" type="search" role="combobox" aria-expanded aria-controls="hits" aria-activedescendant={show[at] ? 'h' + show[at].id : undefined} placeholder="Tasks, projects, briefs, notes, ideas" aria-label="Search everything" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(show.length - 1, at + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) } if (e.key === 'Enter' && show[at]) { e.preventDefault(); pick(show[at]) } }} />
    <div className="types"><button aria-pressed={!type} onClick={() => setType('')}>All</button>{TYPES.map(t => <button key={t} aria-pressed={type === t} onClick={() => setType(t)}>{t}{q && <small>{found.filter(h => h.type === t).length}</small>}</button>)}</div>
    <div className="hits" id="hits" role="listbox" aria-label="Results" ref={ref}>{!q && show.length > 0 && <p className="muted">Recently updated</p>}{(q ? show : [...show].sort((a, b) => b.at - a.at).slice(0, 8)).map((h, i) => { const I = ICON[h.type]; return <button key={h.id} id={'h' + h.id} role="option" tabIndex={-1} aria-selected={i === at} className={cx(i === at && 'on')} onPointerMove={() => at !== i && setAt(i)} onClick={() => pick(h)}><I size={17} /><span><b>{h.title}</b><small>{snip(h)}</small></span><small>{q ? h.type : ago(h.at)}</small></button> })}{q && !show.length && <p className="muted">Nothing matches “{q}”{type && ` in ${type.toLowerCase()}`}.</p>}</div></Dialog>
}
