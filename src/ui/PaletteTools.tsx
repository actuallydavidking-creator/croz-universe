import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Check, ImagePlus, X } from 'lucide-react'
import { colorsFrom, contrast } from '../lib/color'
import { isHex } from '../lib/util'
import { imgSrc } from '../store/images'
import { Button, Dialog, Select } from './kit'
import { toast } from './bus'

const NEED: [string, number][] = [['Body text', 4.5], ['Large text and icons', 3], ['Body text, strict (AAA)', 7]]
/** Pull colours out of a picture and check how readable any pair is. */
export default function PaletteTools({ start, images = [], onClose, onUse, useLabel }: { start: string[]; images?: string[]; onClose: () => void; onUse: (c: string[], image?: File) => void; useLabel: string }) {
  const [src, setSrc] = useState(images[0] ? imgSrc(images[0]) : ''), [n, setN] = useState('5'), [got, setGot] = useState<string[]>([]), [off, setOff] = useState<string[]>([]), [busy, setBusy] = useState(false)
  const base = start.filter(isHex), all = [...new Set([...base, ...got])], [fg, setFg] = useState(base[0] || '#25282b'), [bg, setBg] = useState(base[1] || '#fffefa'), file = useRef<HTMLInputElement>(null), url = useRef('')
  useEffect(() => () => URL.revokeObjectURL(url.current), [])
  useEffect(() => {
    if (!src) return
    let live = true; setBusy(true)
    colorsFrom(src, +n).then(c => { if (live) { setGot(c); setOff([]); if (!c.length) toast('That image has no solid colours to read', 'bad') } }, () => live && toast('That image couldn’t be read. Choose it from your device instead.', 'bad')).finally(() => live && setBusy(false))
    return () => { live = false }
  }, [src, n])
  const take = (f?: File) => { if (!f) return; if (!f.type.startsWith('image/')) return toast('Choose an image file', 'bad'); URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(f); setSrc(url.current) }
  const ok = isHex(fg) && isHex(bg), r = ok ? contrast(fg, bg) : 0, picked = got.filter(c => !off.includes(c))
  const pick = (l: string, v: string, set: (x: string) => void) => <div className="field half"><label>{l}</label><div className="row"><input type="color" aria-label={l} value={isHex(v) ? v : '#000000'} onChange={e => set(e.target.value)} /><input aria-label={l + ' hex'} value={v} maxLength={7} onChange={e => set(e.target.value)} /></div><div className="mini">{all.map(c => <button key={c} type="button" style={{ background: c }} aria-label={`Use ${c} as ${l.toLowerCase()}`} onClick={() => set(c)} />)}</div></div>
  return <Dialog title="Palette tools" onClose={onClose} foot={<><span className="grow muted">{picked.length ? `${picked.length} selected` : ''}</span><Button onClick={onClose}>Close</Button><Button kind="main" disabled={!picked.length} onClick={() => { onUse(picked); onClose() }}>{useLabel}</Button></>}>
    <h3>Colours from an image</h3><div className="extract" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take(e.dataTransfer.files[0]) }}><button type="button" className="drop" onClick={() => file.current!.click()}>{src ? <img src={src} alt="Source" /> : <><ImagePlus size={20} />Choose or drop an image</>}</button><div><div className="row wrap"><Select label="How many colours" value={n} onChange={setN} options={['3', '4', '5', '6', '8'].map(x => [x, `${x} colours`])} />{src && <Button kind="ghost" onClick={() => file.current!.click()}>Change image</Button>}</div>
      {images.length > 1 && <div className="mini big">{images.map(i => <button key={i} type="button" aria-label="Use this image" onClick={() => setSrc(imgSrc(i))}><img src={imgSrc(i)} alt="" /></button>)}</div>}
      {busy ? <p className="muted">Reading colours…</p> : <div className="got">{got.map(c => <button key={c} type="button" aria-pressed={!off.includes(c)} onClick={() => setOff(off.includes(c) ? off.filter(x => x !== c) : [...off, c])}><i style={{ background: c }} />{c}</button>)}</div>}</div><input ref={file} hidden type="file" accept="image/*" onChange={e => { take(e.target.files?.[0]); e.target.value = '' }} /></div>
    <h3>Contrast check</h3><div className="fields">{pick('Text', fg, setFg)}{pick('Background', bg, setBg)}</div>
    {ok && <div className="contrast" style={{ background: bg, color: fg }}><b>{r.toFixed(2)} : 1</b><span>The quick brown fox jumps over the lazy dog</span><button type="button" aria-label="Swap colours" onClick={() => { setFg(bg); setBg(fg) }}><ArrowLeftRight size={17} /></button></div>}
    <div className="verdict">{ok && NEED.map(([l, m]) => <span key={l} className={r >= m ? 'pass' : 'bad'}>{r >= m ? <Check size={15} /> : <X size={15} />}{l}: {r >= m ? 'passes' : 'fails'} <small className="muted">needs {m}</small></span>)}</div></Dialog>
}
