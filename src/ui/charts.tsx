import { useEffect, useRef, useState } from 'react'
import { useDate } from './kit'

/** One series, one axis. Values sit on the bars, so the chart also reads as a table. */
export function Bars({ data, show = String, label }: { data: { k: string; label: string; sub?: string; v: number; now?: boolean }[]; show?: (n: number) => string; label: string }) {
  const max = Math.max(1, ...data.map(d => d.v)), dense = data.length > 12
  return <div className={dense ? 'bars dense' : 'bars'} role="list" aria-label={label}>{data.map(d => <div key={d.k} role="listitem" className={d.now ? 'now' : ''} data-tip={`${d.sub || d.label}: ${show(d.v)}`} aria-label={`${d.sub || d.label}: ${show(d.v)}`}>
    <b>{d.v && !dense ? show(d.v) : ''}</b><span><i style={{ height: d.v ? Math.max(3, 100 * d.v / max) + '%' : 0 }} /></span><small>{d.label}</small></div>)}</div>
}
export function Rows({ data, show = String }: { data: { k: string; label: string; v: number; color?: string; onClick?: () => void }[]; show?: (n: number) => string }) {
  const max = Math.max(1, ...data.map(d => d.v))
  return <div className="hrows">{data.map(d => { const T = d.onClick ? 'button' : 'div'; return <T key={d.k} onClick={d.onClick} type={d.onClick ? 'button' : undefined}><span>{d.color && <i className="dot" style={{ background: d.color }} />}{d.label}</span><b>{show(d.v)}</b><em><i style={{ width: 100 * d.v / max + '%', background: d.color }} /></em></T> })}</div>
}
/** Score over time, 0 to 10, with a goal line, crosshair and tooltip. */
export function ScoreLine({ points, target }: { points: { date: string; v: number; note?: string }[]; target: number }) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(560), [at, setAt] = useState<number | null>(null), d = useDate()
  useEffect(() => { const o = new ResizeObserver(e => setW(Math.max(260, e[0].contentRect.width))); o.observe(ref.current!); return () => o.disconnect() }, [])
  const H = 230, L = 28, R = 18, T = 14, B = 28, t = points.map(p => new Date(p.date).getTime()), t0 = t[0], span = Math.max(1, t[t.length - 1] - t0)
  const x = (i: number) => points.length === 1 ? (L + w - R) / 2 : L + (w - L - R) * (t[i] - t0) / span, y = (v: number) => T + (H - T - B) * (1 - v / 10)
  const pick = (cx: number) => { const r = ref.current!.getBoundingClientRect(), px = cx - r.left; let b = 0; points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(b) - px)) b = i }); setAt(b) }
  const p = at !== null ? points[at] : null, last = points.length - 1
  return <div className="score-line" ref={ref} onPointerMove={e => pick(e.clientX)} onPointerDown={e => pick(e.clientX)} onPointerLeave={() => setAt(null)}>
    <svg width={w} height={H} role="img" aria-label={`Self-assessed score from ${points[0].v} on ${d(points[0].date)} to ${points[last].v} on ${d(points[last].date)}, goal ${target}`}>
      {[0, 5, 10].map(v => <g key={v}><path d={`M${L} ${y(v)}H${w - R}`} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
      <path d={`M${L} ${y(target)}H${w - R}`} className="goal" /><text x={w - R} y={y(target) - 6} textAnchor="end">Goal {target}</text>
      {p && <path d={`M${x(at!)} ${T}V${H - B}`} className="cross" />}
      <polyline points={points.map((q, i) => `${x(i)},${y(q.v)}`).join(' ')} className="line" />
      {points.map((q, i) => <circle key={i} cx={x(i)} cy={y(q.v)} r={i === at ? 6 : 4.5} className="pt" />)}
      <text x={L} y={H - 6}>{d(points[0].date)}</text>{last > 0 && <text x={w - R} y={H - 6} textAnchor="end">{d(points[last].date)}</text>}
    </svg>{p && <div className="tooltip" style={{ left: Math.min(Math.max(x(at!), 80), w - 80), top: Math.max(0, y(p.v) - 58) }}><b>{p.v} / 10</b> {d(p.date)}</div>}</div>
}
