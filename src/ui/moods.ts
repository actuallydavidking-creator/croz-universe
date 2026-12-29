import { list, type State } from '../store/store'
import { diff, isDone, isOverdue, plural, today } from '../lib/util'
import idle from '../assets/mascot.webp'
import shy from '../assets/mascot-shy.webp'
import surprised from '../assets/mascot-surprised.webp'
import angry from '../assets/mascot-angry.webp'
import smug from '../assets/mascot-smug.webp'
import confused from '../assets/mascot-confused.webp'
import crying from '../assets/mascot-crying.webp'
import joy from '../assets/mascot-joy.webp'
import sleepy from '../assets/mascot-sleepy.webp'
import thumbs from '../assets/mascot-thumbs.webp'
import thinking from '../assets/mascot-thinking.webp'

export const POSES = { idle, shy, surprised, angry, smug, confused, crying, joy, sleepy, thumbs, thinking }
export type Pose = keyof typeof POSES
/** What the mascot feels about the day, most pressing first. Clicking moves to the next one. */
export function feelings(s: State): [Pose, string][] {
  const t0 = today(), h = new Date().getHours(), out: [Pose, string][] = [], open = list(s, 'task').filter(t => !isDone(t) && t.status !== 'On Hold')
  const late = open.filter(isOverdue), soon = open.filter(t => t.due && diff(t.due, t0) >= 0 && diff(t.due, t0) <= 1).sort((a, b) => a.due.localeCompare(b.due)), done = list(s, 'task').filter(t => t.completedAt === t0).length
  const pj = list(s, 'project').filter(p => !p.archived && p.status !== 'Completed' && p.deadline && diff(p.deadline, t0) >= 0 && diff(p.deadline, t0) <= 1), when = (d: string) => d === t0 ? 'today' : 'tomorrow'
  if (late.length) out.push(['crying', late.length === 1 ? `“${late[0].title}” is overdue. Can we save it, please?` : `${plural(late.length, 'task')} are overdue. Can we save them, please?`])
  if (pj[0]) out.push(['angry', `“${pj[0].name}” is due ${when(pj[0].deadline)}! No more scrolling.`])
  if (soon[0]) out.push(['angry', soon.length === 1 ? `“${soon[0].title}” is due ${when(soon[0].due)}! Get moving.` : `${plural(soon.length, 'task')} due by tomorrow! Start with “${soon[0].title}”.`])
  if (done && !late.length && !soon.length) out.push(['joy', `${plural(done, 'task')} done today and nothing urgent left. Yay!`]); else if (done) out.push(['thumbs', `${plural(done, 'task')} done today. Keep going!`])
  const m = list(s, 'meeting').filter(x => x.date === t0)[0]; if (m) out.push(['surprised', `“${m.title}” is today${m.time ? ' at ' + m.time : ''}. Are you ready?`])
  if (!open.length && !done) out.push(['sleepy', 'Nothing on the list… yawn. Wake me when there’s a task.'], ['confused', 'No tasks at all. Day off, or did we forget something?'])
  else if ((h >= 23 || h < 5) && !late.length && !soon.length) out.push(['sleepy', 'It’s late and nothing is urgent. Go to sleep.'])
  out.push(['smug', 'Pick the smallest task first. Works every time.'], ['thinking', 'What did you learn today? Write it down.'], ['idle', 'Ready when you are. What are we making?'], ['shy', 'H-hey, stop poking me and get back to work!'])
  return out
}
