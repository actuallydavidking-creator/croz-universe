import { useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '../store/store'
import { addMonths, cx, dayShort, monthName, range, startOfMonth, startOfWeek, today, relDay } from '../lib/util'
import { Button, Stepper, useDate } from './kit'

export interface Ev { id: string; date: string; label: string; color?: string; tone?: string; onClick: () => void }
/** Month grid. Picking a day lists everything on it below, which is also how phones read it. */
export default function Month({ events, onAdd, addLabel, render }: { events: Ev[]; onAdd: (d: string) => void; addLabel: string; render?: (day: string) => ReactNode }) {
  const s = useStore(), d = useDate(), [m, setM] = useState(startOfMonth(today())), [day, setDay] = useState(today())
  const cells = range(startOfWeek(m, s.settings.weekStart), 42), by = events.reduce((a, e) => a.set(e.date, [...a.get(e.date) || [], e]), new Map<string, Ev[]>())
  const rows = cells.slice(35)[0].slice(0, 7) === m.slice(0, 7) ? 42 : 35
  return <div className="month"><Stepper label={monthName(m)} onPrev={() => setM(addMonths(m, -1))} onNext={() => setM(addMonths(m, 1))} onNow={() => { setM(startOfMonth(today())); setDay(today()) }} />
    <div className="month-grid">{cells.slice(0, 7).map(c => <span key={c} className="dow">{dayShort(c)}</span>)}
      {cells.slice(0, rows).map(c => { const ev = by.get(c) || []; return <div key={c} className={cx('cell', c.slice(0, 7) !== m.slice(0, 7) && 'out', c === today() && 'today', c === day && 'sel')} onClick={() => setDay(c)}>
        <button type="button" className="num" aria-pressed={c === day} aria-label={`${d(c)}, ${ev.length} items`} onClick={() => setDay(c)}>{+c.slice(8)}</button>
        {ev.slice(0, 3).map(e => <button type="button" key={e.id} className={cx('ev', e.tone)} style={{ '--c': e.color } as any} onClick={x => { x.stopPropagation(); e.onClick() }}>{e.label}</button>)}{ev.length > 3 && <small>{ev.length - 3} more</small>}</div> })}</div>
    <section className="day-list"><div className="row"><h3>{relDay(day, s.settings.dateFormat)}</h3><small className="muted">{d(day)}</small><span className="grow" /><Button icon={<Plus size={15} />} onClick={() => onAdd(day)}>{addLabel}</Button></div>
      {render ? render(day) : (by.get(day) || []).map(e => <button type="button" key={e.id} className="line-btn" onClick={e.onClick}><i className="dot" style={{ background: e.color }} /><span>{e.label}</span></button>)}
      {!(by.get(day) || []).length && <p className="muted">Nothing on this day.</p>}</section></div>
}
