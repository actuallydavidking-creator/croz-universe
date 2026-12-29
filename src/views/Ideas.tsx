import { useState } from 'react'
import { FolderPlus, ListPlus, MoreHorizontal, Pencil, Star, Trash2, ArrowUpRight } from 'lucide-react'
import { IDEA_TYPES, type Idea } from '../types'
import { create, list, patch, useStore } from '../store/store'
import { ago, cx } from '../lib/util'
import { Area, Button, Empty, IconBtn, Item, Menu, Prose, SearchBox, Select, Tags } from '../ui/kit'
import { askDelete, convertIdea, edit } from '../ui/forms'
import { go, toast } from '../ui/bus'

let draft = ''
export default function Ideas() {
  const s = useStore(), [t, setT0] = useState(draft), [type, setType] = useState(IDEA_TYPES[4]), [q, setQ] = useState(''), [ft, setFt] = useState(''), [tag, setTag] = useState(''), [fav, setFav] = useState(false), all = list(s, 'idea')
  const setT = (x: string) => { draft = x; setT0(x) }
  const save = () => { const tags = [...t.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)].map(m => m[1]), text = t.replace(/(^|\s)#[\p{L}\p{N}_-]+/gu, '$1').trim(); if (!text) return toast(tags.length ? 'Add a few words along with the tags' : 'Write the idea first', 'bad'); create('idea', { text, type, tags: [...new Set(tags)] }); setT(''); toast('Idea saved') }
  const show = all.filter(i => (!ft || i.type === ft) && (!tag || i.tags.includes(tag)) && (!fav || i.favorite) && [i.text, i.notes, ...i.tags].join(' ').toLowerCase().includes(q.toLowerCase())).sort((a, b) => +b.favorite - +a.favorite || b.created - a.created)
  const link = (i: Idea) => { const k = i.convertedKind as 'task' | 'project', r = s.data[k]?.[i.convertedId]; return r ? <button className="link" onClick={() => k === 'task' ? edit('task', s.data.task[i.convertedId]) : go('project-' + i.convertedId)}>Now a {k}<ArrowUpRight size={14} /></button> : null }
  return <div className="page"><header className="page-head"><h1>Idea dump</h1></header>
    <div className="capture" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && (e.target as HTMLElement).tagName === 'TEXTAREA') { e.preventDefault(); save() } }}><Area aria-label="New idea" value={t} onChange={setT} placeholder="What’s on your mind? Add #tags if you like." rows={2} /><div className="row wrap"><Select label="Type" value={type} onChange={setType} options={IDEA_TYPES} /><small className="muted">Enter saves, Shift + Enter adds a line</small><span className="grow" /><Button kind="main" onClick={save}>Save idea</Button></div></div>
    {all.length > 0 && <div className="filters"><SearchBox value={q} onChange={setQ} label="Search ideas" /><Select label="Type" value={ft} onChange={setFt} all="All types" options={IDEA_TYPES} /><Select label="Tag" value={tag} onChange={setTag} all="Any tag" options={[...new Set(all.flatMap(i => i.tags))].sort()} /><Button aria-pressed={fav} icon={<Star size={15} fill={fav ? 'currentColor' : 'none'} />} onClick={() => setFav(!fav)}>Favourites</Button></div>}
    {show.length ? <div className="ideas">{show.map(i => <article key={i.id} className={cx(i.favorite && 'fav-on')}><Prose text={i.text} />{i.notes && <p className="muted">{i.notes}</p>}<Tags items={i.tags} />{link(i)}<footer><small>{i.type}, {ago(i.created)}</small><span className="grow" /><IconBtn label={i.favorite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={i.favorite} onClick={() => patch('idea', i.id, { favorite: !i.favorite })}><Star size={16} fill={i.favorite ? 'currentColor' : 'none'} /></IconBtn><Menu button={b => <IconBtn label="Idea actions" {...b}><MoreHorizontal size={16} /></IconBtn>}><Item icon={<ListPlus size={15} />} onClick={() => convertIdea(i.id, 'task')}>Turn into a task</Item><Item icon={<FolderPlus size={15} />} onClick={() => convertIdea(i.id, 'project')}>Turn into a project</Item><Item icon={<Pencil size={15} />} onClick={() => edit('idea', i)}>Edit</Item><hr /><Item danger icon={<Trash2 size={15} />} onClick={() => askDelete('idea', i.id)}>Delete</Item></Menu></footer></article>)}</div> : all.length ? <Empty title="No matches" text="Try a different search or type." critter="blot" /> : <Empty title="Nothing captured yet" text="Half-formed is fine. Type it above and sort it out later." critter="blot" />}</div>
}
