import { createPortal } from 'react-dom'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type KeyboardEvent } from 'react'
import { X, Pipette, Check as Tick, ChevronLeft, ChevronRight, Circle, CircleDot, CircleDashed, CirclePause, CircleCheck, Flag, Upload, Search } from 'lucide-react'
import type { Check, Project, Task } from '../types'
import { useStore, putImage } from '../store/store'
import { imgSrc, prepare } from '../store/images'
import { cx, fmt, isKey, parseDur, uid, isHex, safeUrl } from '../lib/util'
import { coverFor } from '../lib/art'
import { toast } from './bus'
import Buddy from './Buddy'
import PaletteTools from './PaletteTools'

export function Button({ kind = 'plain', icon, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'plain' | 'main' | 'ghost' | 'danger'; icon?: ReactNode }) {
  return <button type="button" {...p} className={cx('btn', kind, className)}>{icon}{children}</button>
}
export function IconBtn({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} data-tip={label} {...p} className={cx('icon-btn', className)}>{children}</button>
}
export const useDate = () => { const f = useStore().settings.dateFormat; return (s: string) => fmt(s, f) }

export function Segment<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (T | { v: T; l: ReactNode })[]; onChange: (v: T) => void; label: string }) {
  return <div className="segment" role="group" aria-label={label}>{options.map(o => { const v = typeof o === 'string' ? o : o.v; return <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{typeof o === 'string' ? o : o.l}</button> })}</div>
}
export function Select({ value, onChange, options, label, all, className }: { value: string; onChange: (v: string) => void; options: readonly (string | [string, string])[]; label: string; all?: string; className?: string }) {
  return <select className={className} aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{all !== undefined && <option value="">{all}</option>}{options.map(o => { const [v, l] = typeof o === 'string' ? [o, o] : o; return <option key={v} value={v}>{l}</option> })}</select>
}
export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <label className="search-box"><Search size={16} /><input type="search" value={value} placeholder={label} aria-label={label} onChange={e => onChange(e.target.value)} /></label>
}
export const Tags = ({ items }: { items: string[] }) => items.length ? <span className="tags">{items.map(t => <span key={t}>{t}</span>)}</span> : null

const SICON: Record<string, any> = { 'To Do': Circle, 'In Progress': CircleDot, 'In Review': CircleDashed, Completed: CircleCheck, 'On Hold': CirclePause, Planning: Circle, Active: CircleDot }
export const Status = ({ s }: { s: string }) => { const I = SICON[s] || Circle; return <span className="status" data-s={s}><I size={15} />{s}</span> }
export const Priority = ({ p, bare }: { p: string; bare?: boolean }) => <span className="prio" data-p={p} title={p + ' priority'}><Flag size={13} fill={p === 'Low' ? 'none' : 'currentColor'} />{bare ? <span className="sr">{p}</span> : p}</span>
export const Chip = ({ p }: { p?: Project }) => p ? <span className="chip"><i style={{ background: p.color }} /><b>{p.name}</b></span> : null
export const Bar = ({ v, color }: { v: number; color?: string }) => <div className="bar" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label="Progress"><i style={{ width: v + '%', background: color }} /></div>
export const Img = ({ src, alt = '', className }: { src: string; alt?: string; className?: string }) => {
  const [bad, setBad] = useState(false); useEffect(() => setBad(false), [src])
  return bad || !imgSrc(src) ? <div className={cx('img-bad', className)}>Image unavailable</div> : <img className={className} src={imgSrc(src)} alt={alt} loading="lazy" onError={() => setBad(true)} />
}
export const Cover = ({ p }: { p: Project }) => <Img src={coverFor(p)} className="cover" />

export function Empty({ title, text, children, critter = 'smudge' }: { title: string; text: string; children?: ReactNode; critter?: string }) {
  const p = useStore().settings, own = p.theme === 'inkwild' && p.buddy !== 'mascot' && p.buddy !== 'custom'
  return <div className="empty">{p.companionOn ? <Buddy id={own ? critter : p.buddy} image={p.buddyImage} mood="sleep" pose={/^No matches/.test(title) ? 'confused' : /isn’t here/.test(title) ? 'thinking' : 'sleepy'} size={116} /> : <svg width="72" height="56" viewBox="0 0 72 56" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 0V10M0 12H10M60 0V10M72 12H62M12 56V46M0 44H10M60 56V46M72 44H62" /><rect x="16" y="14" width="40" height="28" strokeDasharray="3 4" /></svg>}<h3>{title}</h3><p>{text}</p>{children}</div>
}
export const Stepper = ({ label, onPrev, onNext, onNow }: { label: string; onPrev: () => void; onNext: () => void; onNow?: () => void }) => <div className="stepper"><IconBtn label="Previous" onClick={onPrev}><ChevronLeft size={18} /></IconBtn><strong aria-live="polite">{label}</strong><IconBtn label="Next" onClick={onNext}><ChevronRight size={18} /></IconBtn>{onNow && <Button kind="ghost" onClick={onNow}>Today</Button>}</div>

/** Small dropdown. Closes on Escape, outside click or choice; arrow keys move between items. */
export function Menu({ button, children, align = 'end', className }: { button: (p: { onClick: () => void; 'aria-expanded': boolean }) => ReactNode; children: ReactNode; align?: 'start' | 'end'; className?: string }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', off); return () => removeEventListener('pointerdown', off)
  }, [open])
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); ref.current?.querySelector('button')?.focus() }
    if (open && /Arrow(Up|Down)/.test(e.key)) { const it = [...ref.current!.querySelectorAll<HTMLElement>('.pop button, .pop a')]; if (!it.length || /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return; e.preventDefault(); const i = it.indexOf(document.activeElement as HTMLElement); it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length].focus() }
  }
  return <div className={cx('menu', className)} ref={ref} onKeyDown={key}>{button({ onClick: () => setOpen(!open), 'aria-expanded': open })}{open && <div className={'pop ' + align} onClick={e => { if ((e.target as HTMLElement).closest('[data-close], .item')) setOpen(false) }}>{children}</div>}</div>
}
export const Item = ({ icon, children, danger, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: ReactNode; danger?: boolean }) => <button type="button" {...p} className={cx('item', danger && 'danger')}>{icon}{children}</button>

/** Traps focus while open, closes on Escape and gives focus back afterwards. */
export function Dialog({ title, onClose, children, className, foot, side }: { title: string; onClose: () => void; children: ReactNode; className?: string; foot?: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), id = useId(), close = useRef(onClose); close.current = onClose
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const el = ref.current!, f = el.querySelector<HTMLElement>('[data-first]') || el
    f.focus({ preventScroll: true })
    return () => back?.focus?.({ preventScroll: true })
  }, [])
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close.current() }
    if (e.key === 'Tab') {
      const f = [...ref.current!.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex="0"]')].filter(x => !(x as any).disabled && x.offsetParent)
      if (!f.length) return
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === ref.current)) { e.preventDefault(); f.at(-1)!.focus() }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus() }
    }
  }
  return createPortal(<div className={cx('scrim', side && 'side')} onPointerDown={e => e.target === e.currentTarget && close.current()}>
    <div className={cx('dialog', className)} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={ref} onKeyDown={key}>
      <header><h2 id={id}>{title}</h2><IconBtn label="Close" onClick={() => close.current()}><X size={19} /></IconBtn></header>
      <div className="dialog-body">{children}</div>{foot && <footer>{foot}</footer>}
    </div></div>, document.body)
}

/* ---- inputs ---- */
export function Area({ value, onChange, rows = 2, ...p }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; id?: string; className?: string; readOnly?: boolean; 'aria-label'?: string; onBlur?: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const e = ref.current!; e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px' }, [value])
  return <textarea {...p} ref={ref} rows={rows} value={value} onChange={e => onChange(e.target.value)} />
}
/** Text that saves itself shortly after typing stops, and when focus leaves. */
export function AutoText({ value, onSave, ...p }: { value: string; onSave: (v: string) => void; rows?: number; placeholder?: string; 'aria-label': string; className?: string; line?: boolean }) {
  const [v, setV] = useState(value), pending = useRef<string | null>(null), t = useRef(0), save = useRef(onSave); save.current = onSave
  useEffect(() => { if (pending.current === null) setV(value) }, [value])
  const commit = () => { clearTimeout(t.current); if (pending.current !== null) { const x = pending.current; pending.current = null; save.current(x) } }
  useEffect(() => { addEventListener('pagehide', commit); return () => { removeEventListener('pagehide', commit); commit() } }, [])
  const ch = (x: string) => { setV(x); pending.current = x; clearTimeout(t.current); t.current = window.setTimeout(commit, 700) }
  const { line, ...rest } = p
  return line ? <input {...rest} value={v} onChange={e => ch(e.target.value)} onBlur={commit} /> : <Area {...rest} value={v} onChange={ch} onBlur={commit} />
}
export function TagInput({ value, onChange, id, ph = 'Type and press Enter' }: { value: string[]; onChange: (v: string[]) => void; id?: string; ph?: string }) {
  const [t, setT] = useState('')
  const add = (s = t) => { const n = s.split(',').map(x => x.trim().replace(/^#/, '')).filter(x => x && !value.includes(x)); if (n.length) onChange([...value, ...new Set(n)]); setT('') }
  return <div className="tag-input">{value.map(x => <span key={x}>{x}<button type="button" aria-label={`Remove ${x}`} onClick={() => onChange(value.filter(y => y !== x))}><X size={12} /></button></span>)}
    <input id={id} value={t} placeholder={value.length ? '' : ph} onChange={e => e.target.value.includes(',') ? add(e.target.value) : setT(e.target.value)} onBlur={() => add()} onKeyDown={e => { if (e.key === 'Enter' && t.trim()) { e.preventDefault(); add() } if (e.key === 'Backspace' && !t) onChange(value.slice(0, -1)) }} /></div>
}
export function CheckBox({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="checkbox" aria-checked={on} aria-label={label} className="check" onClick={e => { e.stopPropagation(); onChange(!on) }}>{on && <Tick size={13} strokeWidth={3} />}</button>
}
export function Checks({ value, onChange, add = 'Add item', readOnlyText }: { value: Check[]; onChange: (v: Check[]) => void; add?: string; readOnlyText?: boolean }) {
  const [t, setT] = useState('')
  const push = () => { if (t.trim()) { onChange([...value, { id: uid(), text: t.trim(), done: false }]); setT('') } }
  return <div className="checks">{value.map(c => <div key={c.id} className={cx('check-row', c.done && 'done')}><CheckBox on={c.done} label={c.text} onChange={d => onChange(value.map(x => x.id === c.id ? { ...x, done: d } : x))} />
    {readOnlyText ? <span>{c.text}</span> : <input aria-label="Item text" value={c.text} onChange={e => onChange(value.map(x => x.id === c.id ? { ...x, text: e.target.value } : x))} />}
    <IconBtn label={`Remove ${c.text}`} onClick={() => onChange(value.filter(x => x.id !== c.id))}><X size={14} /></IconBtn></div>)}
    <input className="add-line" value={t} placeholder={add} aria-label={add} onChange={e => setT(e.target.value)} onBlur={push} onKeyDown={e => { if (e.key === 'Enter' && t.trim()) { e.preventDefault(); push() } }} /></div>
}
export function ImagePick({ value, onChange, many }: { value: string[]; onChange: (v: string[]) => void; many?: boolean }) {
  const [busy, setBusy] = useState(0), [over, setOver] = useState(false), ref = useRef<HTMLInputElement>(null), latest = useRef(value); latest.current = value
  const take = async (files: Iterable<File> | null) => {
    for (const f of [...files || []].slice(0, many ? 12 : 1)) {
      setBusy(b => b + 1)
      try { const r = await putImage(await prepare(f)); const next = many ? [...latest.current, r] : [r]; latest.current = next; onChange(next) }
      catch (e: any) { toast(e?.message || 'That image could not be saved.', 'bad') }
      setBusy(b => b - 1)
    }
  }
  return <div className="image-pick" onPaste={e => { const f = [...e.clipboardData.files].filter(x => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); take(f) } }}>
    {value.map((r, i) => <figure key={r + i}><Img src={r} /><IconBtn label="Remove image" onClick={() => onChange(value.filter((_, j) => j !== i))}><X size={14} /></IconBtn></figure>)}
    {(many || !value.length) && <button type="button" className={cx('drop', over && 'over')} disabled={busy > 0} onClick={() => ref.current!.click()} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}><Upload size={18} />{busy ? 'Saving image…' : <span>Choose, drop or paste {many ? 'images' : 'an image'}</span>}</button>}
    <input ref={ref} type="file" hidden multiple={many} accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={e => { take(e.target.files); e.target.value = '' }} /></div>
}
export function Colors({ value, onChange, readOnly, images }: { value: string[]; onChange?: (v: string[]) => void; readOnly?: boolean; images?: string[] }) {
  const [tools, setTools] = useState(false)
  const [t, setT] = useState('#4a7fe0')
  return <div className="colors">{value.filter(isHex).map((c, i) => <span key={c + i} className="swatch"><button type="button" style={{ background: c }} aria-label={`Copy ${c}`} data-tip="Copy hex" onClick={() => navigator.clipboard?.writeText(c).then(() => toast(`${c} copied`), () => toast('Copying is blocked in this view', 'bad'))} /><b>{c}</b>{!readOnly && <IconBtn label={`Remove ${c}`} onClick={() => onChange!(value.filter((_, j) => j !== i))}><X size={12} /></IconBtn>}</span>)}
    {!readOnly && <span className="swatch add"><input type="color" value={isHex(t) ? t : '#000000'} aria-label="Pick a colour" onChange={e => setT(e.target.value)} /><input aria-label="Hex code" value={t} maxLength={7} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && isHex(t)) { e.preventDefault(); onChange!([...value, t.toLowerCase()]) } }} /><Button onClick={() => isHex(t) ? onChange!([...value, t.toLowerCase()]) : toast('Use a six-digit hex code, like #4a7fe0', 'bad')}>Add</Button></span>}{!readOnly && <Button kind="ghost" icon={<Pipette size={15} />} onClick={() => setTools(true)}>From image, contrast</Button>}{tools && <PaletteTools start={value} images={images} useLabel="Add to palette" onClose={() => setTools(false)} onUse={c => onChange!([...value, ...c.filter(x => !value.includes(x))])} />}</div>
}
export function DurInput({ value, onChange, id }: { value: number; onChange: (v: number) => void; id?: string }) {
  const [t, setT] = useState(value ? `${Math.floor(value / 60)}h ${value % 60}m` : '')
  const bad = t.trim() && !parseDur(t)
  return <><input id={id} value={t} placeholder="1h 30m" aria-invalid={!!bad} onChange={e => { setT(e.target.value); onChange(parseDur(e.target.value)) }} />{bad ? <small className="bad">Try 1h 30m, 1:30 or 90</small> : null}</>
}
export const Prose = ({ text }: { text: string }) => <div className="prose">{text.split(/(https?:\/\/[^\s<>"')]+)/g).map((x, i) => i % 2 ? <a key={i} href={safeUrl(x)} target="_blank" rel="noreferrer">{x}</a> : x)}</div>
export const Due = ({ t }: { t: Task }) => { const d = useDate(); return isKey(t.due) ? <>{d(t.due)}</> : null }
