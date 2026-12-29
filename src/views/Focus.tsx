import { useState } from 'react'
import { Play, Square } from 'lucide-react'
import { focusOf, list, phaseMs, startFocus, stopFocus, useStore } from '../store/store'
import { Button, Select } from '../ui/kit'
import { cx } from '../lib/util'
import { useClock } from './Time'

export const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
export default function FocusBox() {
  const s = useStore(), f = focusOf(s); useClock(!!f)
  const old = s.data.focus.focus, [work, setWork] = useState(String(old?.work || 25)), [rest, setRest] = useState(String(old?.rest || 5)), [rounds, setRounds] = useState(String(old?.rounds || 4)), [proj, setProj] = useState(''), [task, setTask] = useState('')
  const rem = f ? f.startedAt + phaseMs(f) - Date.now() : +work * 6e4, k = f ? Math.min(1, Math.max(0, 1 - rem / phaseMs(f))) : 0, C = 2 * Math.PI * 70, n = f ? f.rounds : +rounds
  return <div className={cx('timer-box focus-box', f?.phase === 'rest' && 'rest')}><div className="ring" role="timer" aria-label={f ? (f.phase === 'work' ? 'Focus' : 'Break') : 'Ready'}><svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="70" /><circle cx="80" cy="80" r="70" className="go" strokeDasharray={C} strokeDashoffset={C * (1 - k)} /></svg><div><output>{left(rem)}</output><small>{f ? (f.phase === 'work' ? 'Focus' : 'Break') : 'Ready'}</small></div></div>
    <div className="focus-side"><div className="rounds" aria-label={f ? `Round ${f.round} of ${f.rounds}` : `${rounds} rounds`}>{Array.from({ length: n }, (_, i) => <i key={i} className={f ? (i < f.round - 1 || (i === f.round - 1 && f.phase === 'rest') ? 'done' : i === f.round - 1 ? 'now' : '') : ''} />)}<span>{f ? `Round ${f.round} of ${f.rounds}` : `${rounds} rounds`}</span></div>
      {f ? <p>{s.data.task[f.taskId]?.title || s.data.project[f.projectId]?.name || 'No task linked'}</p> : <div className="timer-fields"><Select label="Focus length" value={work} onChange={setWork} options={['15', '20', '25', '30', '45', '50', '60', '90'].map(x => [x, `${x} min focus`])} /><Select label="Break length" value={rest} onChange={setRest} options={['3', '5', '10', '15', '20'].map(x => [x, `${x} min break`])} /><Select label="Rounds" value={rounds} onChange={setRounds} options={['1', '2', '3', '4', '5', '6'].map(x => [x, x === '1' ? '1 round' : `${x} rounds`])} /><Select label="Project" value={proj} onChange={x => { setProj(x); setTask('') }} all="No project" options={list(s, 'project').filter(p => !p.archived).map(p => [p.id, p.name])} /><Select label="Task" value={task} onChange={x => { setTask(x); if (s.data.task[x]) setProj(s.data.task[x].projectId) }} all="No task" options={list(s, 'task').filter(t => t.status !== 'Completed' && (!proj || t.projectId === proj)).map(t => [t.id, t.title])} /></div>}
      <div className="row wrap">{f ? <Button kind="main" icon={<Square size={15} fill="currentColor" />} onClick={stopFocus}>End session</Button> : <Button kind="main" icon={<Play size={15} fill="currentColor" />} onClick={() => startFocus({ work: +work, rest: +rest, rounds: +rounds, projectId: proj, taskId: task })}>Start focusing</Button>}<small className="muted">Each finished round is saved to your time log. Keep the page open to see when breaks start.</small></div></div></div>
}
