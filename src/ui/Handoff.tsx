import { useState } from 'react'
import { ListPlus } from 'lucide-react'
import type { Check } from '../types'
import { Bar, Button, Checks, Item, Menu } from './kit'
import { uid } from '../lib/util'

const SETS: Record<string, string[]> = {
  Print: ['Bleed added on every side', 'Colour mode is CMYK or the agreed spot colours', 'Images are 300 dpi at final size', 'Fonts outlined or packaged', 'Small black text is 100% black only', 'Crop marks included in the PDF'],
  'Social and web': ['Exact pixel size for each placement', 'Colour profile is sRGB', 'Key content inside the safe area', 'Text checked for contrast and size on a phone', 'Files compressed without visible damage', 'Alt text written'],
  'Logo and brand': ['SVG, PDF and PNG versions exported', 'One-colour and reversed versions included', 'Text converted to outlines', 'Clear space and minimum size noted', 'Colour codes listed for print and screen'],
  'Video and motion': ['Resolution and frame rate match the brief', 'Titles inside the safe area', 'Audio levels checked', 'Music and footage licences saved', 'Captions included'],
  'Every project': ['Spelling and names checked by a second person', 'File names follow the agreed pattern', 'Hidden and unused layers removed', 'Font and image licences confirmed', 'Final approval received in writing', 'Working files backed up'],
}
export default function Handoff({ value, onChange }: { value: Check[]; onChange: (v: Check[]) => void }) {
  const done = value.filter(c => c.done).length, [last, setLast] = useState('')
  const add = (n: string) => { const have = new Set(value.map(c => c.text)); onChange([...value, ...SETS[n].filter(t => !have.has(t)).map(text => ({ id: uid(), text, done: false }))]); setLast(n) }
  return <section className="handoff"><div className="row wrap"><h2>Handoff checklist</h2>{value.length > 0 && <span className="muted">{done === value.length ? 'Ready to deliver' : `${value.length - done} left`}</span>}<span className="grow" /><Menu button={p => <Button icon={<ListPlus size={16} />} {...p}>Add a set</Button>}>{Object.keys(SETS).map(n => <Item key={n} onClick={() => add(n)}>{n}</Item>)}</Menu></div>
    {value.length > 0 ? <Bar v={Math.round(100 * done / value.length)} /> : <p className="muted">Add a ready-made set, then edit it to match how your studio delivers. You tick these off yourself. The app doesn’t open or inspect your design files.</p>}
    <Checks key={last} value={value} add="Add your own check" onChange={onChange} /></section>
}
