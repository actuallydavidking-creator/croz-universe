import { useState } from 'react'
import { ArrowLeft, Copy, ExternalLink, FileText, LayoutTemplate, Pencil, Plus, Trash2, X, BookOpenText } from 'lucide-react'
import type { Brief, BriefBody } from '../types'
import { create, getState, list, patch, useStore } from '../store/store'
import { ago, byUpdated, fixUrl, safeUrl, uid } from '../lib/util'
import { AutoText, Button, Chip, Colors, Dialog, Empty, IconBtn, ImagePick, Img, Prose, SearchBox, Segment, Select, useDate } from '../ui/kit'
import { askDelete, duplicate } from '../ui/forms'
import { confirm, go, openForm, setBus, toast } from '../ui/bus'
import { imgSrc } from '../store/images'
import { Revisions } from './Projects'
import Handoff from '../ui/Handoff'

const SECTIONS: [keyof BriefBody, string, string][] = [
  ['objective', 'Objective', 'What should this piece of work achieve?'], ['audience', 'Target audience', 'Who is it for, and what do they already know?'], ['direction', 'Creative direction', 'Mood, tone, what to lean into and what to avoid.'],
  ['visualRefs', 'Visual references', 'Describe the references. Links and images go below.'], ['content', 'Required content', 'Copy, logos, legal lines, anything that must appear.'], ['dimensions', 'Dimensions and formats', '1080 × 1350 px PNG, A3 PDF with 3 mm bleed…'],
  ['typography', 'Typography', 'Typefaces, weights and where they’re used.'], ['deliverables', 'Deliverables', 'The exact files to hand over.'], ['instructions', 'Additional instructions', 'File naming, approvals, print shop notes.'],
]
const BUILT: { name: string; what: string; v: Partial<BriefBody> }[] = [
  { name: 'Blank brief', what: 'Every heading, nothing filled in', v: {} },
  { name: 'Social media set', what: 'Feed, story and cover sizes ready to go', v: { dimensions: 'Feed post: 1080 × 1350 px\nStory: 1080 × 1920 px\nCarousel: 1080 × 1080 px per slide', deliverables: 'PNG exports at 1x\nEditable source file\nCaption-safe version with no text near the edges', instructions: 'Keep key content inside the central safe area on stories.', custom: [{ id: 'a', label: 'Posting date and channel', value: '' }, { id: 'b', label: 'Caption and hashtags', value: '' }] } },
  { name: 'Brand identity', what: 'Values, logo versions and applications', v: { deliverables: 'Primary logo, stacked and icon versions\nColour and type specification\nShort usage guide (PDF)', dimensions: 'Logo: SVG, PDF and PNG\nGuide: A4 landscape PDF', custom: [{ id: 'a', label: 'Brand values', value: '' }, { id: 'b', label: 'Competitors to stand apart from', value: '' }] } },
  { name: 'Print piece', what: 'Bleed, stock and finishing', v: { dimensions: 'Trim size:\nBleed: 3 mm on all sides\nColour: CMYK\nResolution: 300 dpi', deliverables: 'Print-ready PDF with crop marks\nLow-resolution proof', custom: [{ id: 'a', label: 'Paper stock and finish', value: '' }, { id: 'b', label: 'Quantity and printer', value: '' }] } },
]
const BODY = ['objective', 'audience', 'direction', 'visualRefs', 'content', 'dimensions', 'palette', 'typography', 'deliverables', 'instructions', 'custom'] as const
const bodyOf = (b: BriefBody) => { const o: any = structuredClone(Object.fromEntries(BODY.map(k => [k, b[k]]))); o.custom = o.custom.map((c: any) => ({ ...c, id: uid() })); return o as BriefBody }

/* The template chooser is opened from several pages, so it lives in a tiny signal. */
let chooser: ((p: string | null) => void) | null = null
export const newBrief = (projectId = '') => chooser?.(projectId)
export function BriefChooser() {
  const s = useStore(), [pid, setPid] = useState<string | null>(null); chooser = setPid
  if (pid === null) return null
  const make = (v: Partial<BriefBody>, name: string) => { const p = s.data.project[pid]; const b = create('brief', { ...bodyOf({ objective: '', audience: '', direction: '', visualRefs: '', content: '', dimensions: '', palette: [], typography: '', deliverables: '', instructions: '', custom: [], ...v }), title: p ? `${p.name} brief` : name === 'Blank brief' ? 'Untitled brief' : `Untitled ${name.toLowerCase()} brief`, projectId: pid, deadline: p?.deadline || '' }); setPid(null); go('brief-' + b.id) }
  return <Dialog title="Choose a template" onClose={() => setPid(null)}><div className="templates">{BUILT.map(t => <button key={t.name} onClick={() => make(t.v, t.name)}><FileText size={20} /><b>{t.name}</b><small>{t.what}</small></button>)}{list(s, 'template').map(t => <div key={t.id} className="own"><button onClick={() => make(t, t.name)}><LayoutTemplate size={20} /><b>{t.name}</b><small>Your template</small></button><span><IconBtn label="Rename template" onClick={() => openForm({ key: 'tpl', title: 'Rename template', save: 'Save changes', value: { name: t.name }, fields: [{ k: 'name', label: 'Template name', t: 'text', req: true }], onSave: v => patch('template', t.id, v) })}><Pencil size={14} /></IconBtn><IconBtn label="Delete template" onClick={() => askDelete('template', t.id)}><Trash2 size={14} /></IconBtn></span></div>)}</div><p className="muted">To customise a template, set up a brief the way you like and choose “Save as template”.</p></Dialog>
}

export default function Briefs() {
  const s = useStore(), d = useDate(), [q, setQ] = useState(''), [p, setP] = useState(''), all = list(s, 'brief')
  const show = all.filter(b => (!p || b.projectId === p) && Object.values(b).join(' ').toLowerCase().includes(q.toLowerCase())).sort(byUpdated)
  return <div className="page"><header className="page-head"><h1>Creative briefs</h1><Button kind="main" icon={<Plus size={17} />} onClick={() => newBrief(p)}>New brief</Button></header>
    {all.length > 0 && <div className="filters"><SearchBox value={q} onChange={setQ} label="Search briefs" /><Select label="Project" value={p} onChange={setP} all="All projects" options={list(s, 'project').map(x => [x.id, x.name])} /></div>}
    {show.length ? <div className="sheets">{show.map(b => <button key={b.id} onClick={() => go('brief-' + b.id)}><h3>{b.title || 'Untitled brief'}</h3><p>{b.objective || b.direction || 'Nothing written yet.'}</p>{b.palette.length > 0 && <span className="pal">{b.palette.slice(0, 6).map((c, i) => <i key={i} style={{ background: c }} />)}</span>}<footer><Chip p={s.data.project[b.projectId]} /><small>{b.deadline ? `Due ${d(b.deadline)}` : `Edited ${ago(b.updated)}`}</small></footer></button>)}</div> : all.length ? <Empty title="No matches" text="Try a different search or project." critter="nibbin" /> : <Empty title="No briefs yet" text="Start from a template, fill in what you know, and refine it after the kickoff." critter="nibbin"><Button kind="main" onClick={() => newBrief()}>New brief</Button></Empty>}</div>
}
export function BriefPage({ id }: { id: string }) {
  const b = useStore().data.brief[id]
  return <div className="page"><button className="back" onClick={() => go('briefs')}><ArrowLeft size={16} />Creative briefs</button>{b ? <BriefDoc b={b} /> : <Empty title="This brief isn’t here" text="It may have been deleted."><Button onClick={() => go('briefs')}>Back to briefs</Button></Empty>}</div>
}
export function BriefDoc({ b }: { b: Brief }) {
  const s = useStore(), d = useDate(), [mode, setMode] = useState<'Read' | 'Edit'>(b.objective ? 'Read' : 'Edit'), [link, setLink] = useState(''), ed = mode === 'Edit'
  const up = (v: Partial<Brief>) => patch('brief', b.id, v), cur = () => getState().data.brief[b.id] || b
  const addLink = () => { const url = fixUrl(link); if (!link.trim()) return; if (!url) return toast('Links should start with https://', 'bad'); up({ links: [...b.links, { id: uid(), label: '', url }] }); setLink('') }
  const asTemplate = () => openForm({ key: 'tpl', title: 'Save as template', save: 'Save template', value: { name: b.title.replace(/ brief$/i, '') }, fields: [{ k: 'name', label: 'Template name', t: 'text', req: true }], onSave: v => { create('template', { ...bodyOf(cur()), name: v.name }); toast('Template saved') } })
  return <div className="brief" key={b.id}><div className="row wrap tools"><Segment label="Mode" value={mode} onChange={setMode} options={[{ v: 'Read', l: <><BookOpenText size={15} />Read</> }, { v: 'Edit', l: <><Pencil size={15} />Edit</> }]} /><small className="muted">{ed ? 'Saves as you type' : `Edited ${ago(b.updated)}`}</small><span className="grow" /><Button kind="ghost" icon={<LayoutTemplate size={15} />} onClick={asTemplate}>Save as template</Button><IconBtn label="Duplicate brief" onClick={() => { const c = duplicate('brief', b.id); if (c) go('brief-' + c.id) }}><Copy size={16} /></IconBtn><IconBtn label="Delete brief" onClick={() => askDelete('brief', b.id, () => go('briefs'))}><Trash2 size={16} /></IconBtn></div>
    <article className="sheet">{ed ? <AutoText line className="doc-title" aria-label="Brief title" placeholder="Brief title" value={b.title} onSave={title => up({ title })} /> : <h1>{b.title || 'Untitled brief'}</h1>}
      <div className="doc-meta">{ed ? <><label>Project<Select label="Project" value={b.projectId} onChange={projectId => up({ projectId })} all="No project" options={list(s, 'project').map(p => [p.id, p.name])} /></label><label>Deadline<input type="date" value={b.deadline} onChange={e => up({ deadline: e.target.value })} /></label></> : <><Chip p={s.data.project[b.projectId]} />{b.deadline && <span>Due {d(b.deadline)}</span>}</>}</div>
      {SECTIONS.map(([k, l, ph]) => <div key={k} style={{ display: 'contents' }}>{(ed || (b[k] as string).trim()) && <section><h2>{l}</h2>{ed ? <AutoText aria-label={l} placeholder={ph} value={b[k] as string} onSave={v => up({ [k]: v })} /> : <Prose text={b[k] as string} />}</section>}
        {k === 'dimensions' && (ed || b.palette.length > 0) && <section><h2>Colour palette</h2><Colors value={b.palette} images={b.images} readOnly={!ed} onChange={palette => up({ palette })} /></section>}</div>)}
      {b.custom.map(c => (ed || c.value.trim()) && <section key={c.id}>{ed ? <div className="row"><AutoText line className="custom-h" aria-label="Section heading" placeholder="Section heading" value={c.label} onSave={label => up({ custom: cur().custom.map(x => x.id === c.id ? { ...x, label } : x) })} /><IconBtn label={`Remove section ${c.label}`} onClick={async () => { if (!c.value || (await confirm({ title: `Remove “${c.label}”?`, text: 'What’s written in this section will be deleted.', action: 'Remove', danger: true })).ok) up({ custom: cur().custom.filter(x => x.id !== c.id) }) }}><X size={15} /></IconBtn></div> : <h2>{c.label}</h2>}{ed ? <AutoText aria-label={c.label || 'Section text'} placeholder="Write here" value={c.value} onSave={value => up({ custom: cur().custom.map(x => x.id === c.id ? { ...x, value } : x) })} /> : <Prose text={c.value} />}</section>)}
      {ed && <Button kind="ghost" icon={<Plus size={15} />} onClick={() => up({ custom: [...b.custom, { id: uid(), label: 'New section', value: '' }] })}>Add your own section</Button>}
      {(ed || b.links.length > 0) && <section><h2>Reference links</h2><ul className="links">{b.links.map(l => <li key={l.id}>{ed ? <><AutoText line aria-label="Link name" placeholder="Name this link" value={l.label} onSave={label => up({ links: cur().links.map(x => x.id === l.id ? { ...x, label } : x) })} /><small>{l.url}</small><IconBtn label="Remove link" onClick={() => up({ links: b.links.filter(x => x.id !== l.id) })}><X size={14} /></IconBtn></> : <a href={safeUrl(l.url)} target="_blank" rel="noreferrer">{l.label || l.url}<ExternalLink size={13} /></a>}</li>)}</ul>{ed && <div className="row"><input aria-label="New link" placeholder="Paste a link" value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => e.key === 'Enter' && addLink()} /><Button onClick={addLink}>Add link</Button></div>}</section>}
      {(ed || b.images.length > 0) && <section><h2>Reference images</h2>{ed ? <ImagePick many value={b.images} onChange={images => up({ images })} /> : <div className="doc-images">{b.images.map((r, i) => <button key={i} aria-label="View image" onClick={() => setBus({ lightbox: { images: b.images.map(x => ({ src: imgSrc(x), title: b.title })), at: i } })}><Img src={r} /></button>)}</div>}</section>}
      <Revisions items={b.revisions} onChange={revisions => up({ revisions })} /><Handoff value={b.handoff} onChange={handoff => up({ handoff })} /></article></div>
}
