import { useEffect, useRef, useState } from 'react'
import { ArrowUp, BookOpen, CheckSquare, FileText, FolderKanban, Images, Lightbulb, MessageCircle, Sparkles, Trophy, Users, X } from 'lucide-react'
import { getState, useStore } from '../store/store'
import face from '../assets/camel/face.webp'
import { cx } from '../lib/util'
import { imgSrc } from '../store/images'
import { IconBtn } from './kit'
import Buddy, { buddyName } from './Buddy'
import Camel, { type Perch } from './Camel'
import { answer, type Answer } from './assist'
import { think } from './brain'
import { geminiHere, setGemini, useGemini } from '../store/gemini'

const ICON = { Tasks: CheckSquare, Projects: FolderKanban, Briefs: FileText, Journal: BookOpen, Meetings: Users, Assets: Images, Archive: Trophy, Ideas: Lightbulb }
interface Line { id: number; me?: boolean; text: string; a?: Answer; all?: boolean }
let kept: Line[] = [], n = 0
const HELLO = 'Halo! Ada yang bisa aku bantu?', STARTERS = ['Rangkum hari ini', 'Kerjain apa dulu?', 'Berapa jam minggu ini?']

/** The round button at the bottom right, and the chat it opens. */
export default function Chat() {
  const s = useStore(), p = s.settings, [open, setOpen] = useState(false), [lines, setLines] = useState<Line[]>(kept), [text, setText] = useState(''), [busy, setBusy] = useState(false), [quiet, setQuiet] = useState(false)
  const log = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), fab = useRef<HTMLButtonElement>(null), timer = useRef(0), name = buddyName(p), camel = !['custom', 'blot', 'smudge', 'nibbin', 'fanwick', 'curlo', 'layer'].includes(p.buddy), last = lines.at(-1)
  const gem = useGemini(), ai = geminiHere() && !!gem.key && gem.on
  kept = lines
  useEffect(() => { if (open) input.current?.focus({ preventScroll: true }) }, [open])
  useEffect(() => { const l = log.current; if (!l) return; const m = l.querySelectorAll<HTMLElement>('.msg'), end = m[m.length - 1], tall = !busy && end && !end.classList.contains('me') && end.offsetHeight > l.clientHeight - 30; l.scrollTo({ top: tall ? end.offsetTop - 10 : l.scrollHeight, behavior: p.reduceMotion ? 'auto' : 'smooth' }) }, [lines, busy, open])
  useEffect(() => { setQuiet(false); if (!open) return; const t = setTimeout(() => setQuiet(true), 20000); return () => clearTimeout(t) }, [lines, busy, open, text])
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!p.chatOn) return null
  const close = () => { setOpen(false); fab.current?.focus({ preventScroll: true }) }
  const ask = (q: string, quick = false) => {
    q = q.trim(); if (!q || busy) return
    setText(''); setBusy(true); setLines(l => [...l, { id: ++n, me: true, text: q }])
    const done = (a: Answer) => { setLines(l => [...l.slice(-40), { id: ++n, text: a.text, a }]); setBusy(false) }
    const own = (note?: string): Answer => { try { return { ...answer(getState(), q, name), note } } catch { return { text: 'Ada yang salah waktu aku cari. Coba tanya dengan kata lain.', found: false, note } } }
    // the ready-made buttons never use up Gemini's daily allowance
    if (ai && !quick) think(getState(), [...lines.map(l => ({ me: !!l.me, text: l.text })), { me: true, text: q }], name, gem.notes).then(done, e => done(own(`${e?.message || 'Gemini lagi bermasalah.'} Ini jawaban otomatisnya.`)))
    else timer.current = window.setTimeout(() => done(own()), 650)
  }
  const pose: Perch = busy ? 'peek' : !lines.length ? 'wave' : quiet ? 'lean' : last?.a && !last.a.found ? 'stand' : 'lie'
  const Face = () => <span className="face">{camel ? <img src={face} alt="" /> : p.buddy === 'custom' ? <img src={imgSrc(p.buddyImage)} alt="" /> : <Buddy id={p.buddy} size={30} />}</span>
  return <div className={cx('chat', open && 'open')}>
    {open && <section className="chat-box" aria-label={`Chat with ${name}`} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
      {p.companionOn && <div className={cx('perch', pose)}>{camel ? <Camel pose={pose} /> : <Buddy id={p.buddy} image={p.buddyImage} mood={busy ? 'happy' : last?.a?.found ? 'cheer' : 'happy'} size={112} />}</div>}
      <div className="chat-in"><header><Face /><div><b>{name}</b><small>{busy ? (ai ? 'Lagi mikir…' : 'Lagi nyari…') : 'Siap bantu kamu'}</small></div>{geminiHere() && gem.key && <button className="ai-switch" aria-pressed={gem.on} disabled={busy} onClick={() => setGemini({ on: !gem.on })}><Sparkles size={14} />Gemini</button>}<IconBtn label="Close chat" onClick={close}><X size={18} /></IconBtn></header>
        <div className="log" ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Messages"><div className="msg"><Face /><p>{HELLO}</p></div>{!lines.length && <div className="chips">{STARTERS.map(c => <button key={c} onClick={() => ask(c, true)}>{c}</button>)}</div>}
          {lines.map(l => l.me ? <div key={l.id} className="msg me"><p>{l.text}</p></div> : <div key={l.id} className="msg"><Face /><div>{l.a?.note && <small className="why">{l.a.note}</small>}<p>{l.text}</p>{l.a?.ai && <small className="by">Dijawab oleh AI (Gemini), bisa salah</small>}
            {!!l.a?.items?.length && <div className="finds">{l.a.items.slice(0, l.all ? 60 : 5).map(i => { const I = ICON[i.type]; return <button key={i.type + i.id} onClick={() => { if (innerWidth < 700) setOpen(false); i.open() }}><I size={16} /><span><b>{i.title}</b>{i.sub && <small>{i.sub}</small>}</span></button> })}{!l.all && l.a.items.length > 5 && <button className="more" onClick={() => setLines(x => x.map(y => y.id === l.id ? { ...y, all: true } : y))}>Lihat {l.a.items.length - 5} lagi</button>}</div>}
            {l === last && !!l.a?.chips?.length && <div className="chips">{l.a.chips.map(c => <button key={c} onClick={() => ask(c, true)}>{c}</button>)}</div>}</div></div>)}
          {busy && <div className="msg"><Face /><p className="dots" aria-label="Typing"><i /><i /><i /></p></div>}</div>
        <small className="note">{ai ? 'Pertanyaan dan data terkait dikirim ke Google' : 'Dijawab otomatis dari data kamu di sini'}</small>
        <form onSubmit={e => { e.preventDefault(); ask(text) }}><input ref={input} value={text} maxLength={600} placeholder="Tulis pesan" aria-label="Message" autoComplete="off" onChange={e => setText(e.target.value)} /><button aria-label="Send" disabled={!text.trim() || busy}><ArrowUp size={20} /></button></form></div></section>}
    <button ref={fab} className="fab" aria-label={open ? 'Close chat' : `Chat with ${name}`} aria-expanded={open} onClick={() => setOpen(!open)}>{!open && camel && p.companionOn && <span className="hi"><Camel pose="peek" scale={.42} /></span>}<span className="disc">{open ? <X size={24} /> : <MessageCircle size={25} />}</span></button></div>
}
