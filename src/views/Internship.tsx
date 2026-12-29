import { list, useStore } from '../store/store'
import { addDays, diff, dur, fmt, parse, plural, sumMin, today } from '../lib/util'
import { Bar, Button } from '../ui/kit'
import { go } from '../ui/bus'

const weekdays = (a: string, b: string) => { let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) { const w = parse(d).getDay(); if (w && w < 6) n++ } return n }
/** Dates and hours against the plan set in Settings. Pace compares hours logged with weekdays passed. */
export default function Internship() {
  const s = useStore(), p = s.settings, t = today(), a = p.internStart, b = p.internEnd
  if (!a || !b || b < a) return <div className="row wrap"><p className="muted grow">Add your start date, end date and required hours to see how far along you are.</p><Button onClick={() => go('preferences')}>Set up in Settings</Button></div>
  const total = diff(b, a) + 1, gone = Math.max(0, Math.min(total, diff(t, a) + 1)), pct = Math.round(100 * gone / total), logged = sumMin(list(s, 'time').filter(e => e.date >= a && e.date <= b)), goal = p.internHours * 60
  const long = total > 1500, all = long ? total : weekdays(a, b), past = t < a ? 0 : long ? gone : weekdays(a, t < b ? t : b), left = t > b ? 0 : long ? total - gone : weekdays(t < a ? a : addDays(t, 1), b), gap = goal && all ? logged - goal * past / all : 0, need = Math.max(0, goal - logged)
  return <div className="intern"><div><p className="figure"><b>{pct}%</b> {t < a ? `starts in ${plural(diff(a, t), 'day')}` : t > b ? 'complete' : `of the way, ${plural(diff(b, t), 'day')} left`}</p><Bar v={pct} /><small className="muted">{fmt(a, p.dateFormat)} to {fmt(b, p.dateFormat)}</small></div>
    {goal > 0 ? <div><p className="figure"><b>{dur(logged)}</b> of {p.internHours} hours logged</p><Bar v={Math.min(100, Math.round(100 * logged / goal))} /><small className="muted">{!need ? 'You’ve reached your required hours.' : t < a ? 'Hours count from your start date.' : t > b ? `${dur(need)} short of the target.` : `${Math.abs(gap) < 60 ? 'Right on pace' : `${dur(Math.abs(gap))} ${gap > 0 ? 'ahead of' : 'behind'} pace`}${left ? `. About ${dur(Math.ceil(need / left))} per weekday from here` : ''}.`}</small></div> : <div><p className="figure"><b>{dur(logged)}</b> logged</p><small className="muted">Add required hours in Settings to track your pace.</small></div>}</div>
}
