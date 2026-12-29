import { useEffect, useState } from 'react'
import { Play, Plus, Square, Trash2 } from 'lucide-react'
import { focusOf, list, patch, startTimer, stopTimer, timerOf, useStore } from '../store/store'
import { addDays, addMonths, dayName, dayShort, diff, dur, endOfMonth, fmt, monthName, range, relDay, startOfMonth, startOfWeek, sumMin, today } from '../lib/util'
import { AutoText, Button, Chip, Empty, IconBtn, Segment, Select, Stepper } from '../ui/kit'
import { Bars, Rows } from '../ui/charts'
import { askDelete, edit } from '../ui/forms'
import { confirm, go } from '../ui/bus'
import FocusBox from './Focus'

export function useClock(on: boolean) { const [, t] = useState(0); useEffect(() => { if (!on) return; const i = setInterval(() => t(x => x + 1), 1000); return () => clearInterval(i) }, [on]) }
export const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':') }
export const discardTimer = async () => { if ((await confirm({ title: 'Discard this timer?', text: 'The time counted so far won’t be saved.', action: 'Discard', danger: true })).ok) stopTimer(true) }

export function TimerBox() {
  const s = useStore(), t = timerOf(s); useClock(!!t)
  const [proj, setProj] = useState(''), [task, setTask] = useState(''), [desc, setDesc] = useState('')
  const pid = t ? t.projectId : proj, tid = t ? t.taskId : task
  const setP = (x: string) => t ? patch('timer', 'timer', { projectId: x, taskId: s.data.task[t.taskId]?.projectId === x ? t.taskId : '' }) : (setProj(x), setTask(''))
  const setK = (x: string) => { const p = s.data.task[x]?.projectId || pid; t ? patch('timer', 'timer', { taskId: x, projectId: p }) : (setTask(x), setProj(p)) }
  return <div className="timer-box"><output className={t ? 'on' : ''}>{clock(t ? Date.now() - t.startedAt : 0)}</output><div className="timer-fields">{t ? <AutoText line aria-label="What are you working on?" placeholder="What are you working on?" value={t.desc} onSave={desc => patch('timer', 'timer', { desc })} /> : <input aria-label="What are you working on?" placeholder="What are you working on?" value={desc} onChange={e => setDesc(e.target.value)} />}<Select label="Project" value={pid} onChange={setP} all="No project" options={list(s, 'project').filter(p => !p.archived).map(p => [p.id, p.name])} /><Select label="Task" value={tid} onChange={setK} all="No task" options={list(s, 'task').filter(x => (!pid || x.projectId === pid) && (x.status !== 'Completed' || x.id === tid)).map(x => [x.id, x.title])} /></div>
    <div className="row">{t ? <><Button kind="main" icon={<Square size={15} fill="currentColor" />} onClick={() => stopTimer()}>Stop and save</Button><Button kind="ghost" onClick={discardTimer}>Discard</Button></> : <Button kind="main" icon={<Play size={15} fill="currentColor" />} onClick={() => { startTimer({ projectId: proj, taskId: task, desc }); setDesc('') }}>Start timer</Button>}</div></div>
}
export default function Time() {
  const s = useStore(), [per, setPer] = useState<'Day' | 'Week' | 'Month'>('Week'), [at, setAt] = useState(today()), [mode, setMode] = useState<'Timer' | 'Focus session'>(focusOf(s) ? 'Focus session' : 'Timer'), [scope, setScope] = useState<'This period' | 'All time'>('This period'), f = s.settings.dateFormat
  const a = per === 'Day' ? at : per === 'Week' ? startOfWeek(at, s.settings.weekStart) : startOfMonth(at), b = per === 'Day' ? at : per === 'Week' ? addDays(a, 6) : endOfMonth(a)
  const all = list(s, 'time'), es = all.filter(e => e.date >= a && e.date <= b).sort((x, y) => y.date.localeCompare(x.date) || y.created - x.created), days = range(a, diff(b, a) + 1)
  const move = (n: number) => setAt(per === 'Day' ? addDays(at, n) : per === 'Week' ? addDays(a, 7 * n) : addMonths(a, n))
  const src = scope === 'All time' ? all : es, by = new Map<string, number>(); src.forEach(e => by.set(e.projectId, (by.get(e.projectId) || 0) + e.minutes))
  const worked = new Set(es.map(e => e.date)).size
  return <div className="page"><header className="page-head"><h1>Time tracker</h1><Segment label="Mode" value={mode} options={['Timer', 'Focus session']} onChange={setMode} /><Button icon={<Plus size={16} />} onClick={() => edit('time', { date: per === 'Day' ? at : today() })}>Log time</Button></header>{mode === 'Timer' ? <TimerBox /> : <FocusBox />}
    <div className="row wrap"><Segment label="Period" value={per} options={['Day', 'Week', 'Month']} onChange={setPer} /><Stepper label={per === 'Day' ? relDay(at, f) : per === 'Week' ? `${fmt(a, f)} to ${fmt(b, f)}` : monthName(a)} onPrev={() => move(-1)} onNext={() => move(1)} onNow={() => setAt(today())} /></div>
    <div className="split"><section className="panel"><header><h2>{per === 'Day' ? 'Day total' : 'Hours per day'}</h2></header><p className="figure"><b>{dur(sumMin(es))}</b> {per === 'Day' ? 'logged' : worked ? `over ${worked} ${worked === 1 ? 'day' : 'days'}, ${dur(sumMin(es) / worked)} on average` : 'logged'}</p>{per !== 'Day' && <Bars label="Hours per day" show={dur} data={days.map(d => ({ k: d, label: per === 'Week' ? dayShort(d) : String(+d.slice(8)), sub: `${dayName(d)}, ${fmt(d, f)}`, v: sumMin(es.filter(e => e.date === d)), now: d === today() }))} />}</section>
      <section className="panel"><header><h2>Time per project</h2><span className="grow" /><Segment label="Scope" value={scope} options={['This period', 'All time']} onChange={setScope} /></header>{by.size ? <Rows show={dur} data={[...by].sort((x, y) => y[1] - x[1]).map(([id, v]) => ({ k: id || 'none', label: s.data.project[id]?.name || 'No project', v, color: s.data.project[id]?.color || 'var(--muted)', onClick: s.data.project[id] ? () => go('project-' + id) : undefined }))} /> : <p className="muted">No time logged here yet.</p>}</section></div>
    <section className="panel"><header><h2>Entries</h2></header>{es.length ? es.map(e => <div className="time-row" key={e.id}><button onClick={() => edit('time', e)}><span>{e.desc || s.data.task[e.taskId]?.title || 'No description'}</span><Chip p={s.data.project[e.projectId]} />{e.desc && s.data.task[e.taskId] && <small className="muted">{s.data.task[e.taskId].title}</small>}</button><small>{relDay(e.date, f)}</small><b>{dur(e.minutes)}</b><IconBtn label="Delete entry" onClick={() => askDelete('time', e.id)}><Trash2 size={15} /></IconBtn></div>) : <Empty title="No time in this period" text="Start the timer above or log hours by hand." critter="curlo" />}</section></div>
}
