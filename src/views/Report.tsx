import { useMemo, useState } from 'react'
import { FileDown, Printer } from 'lucide-react'
import { APP_NAME } from '../config'
import { getState, list, saveSettings, useStore, type State } from '../store/store'
import { isHosted } from '../store/backend'
import { saveFile } from '../store/backup'
import { addDays, addMonths, diff, dur, endOfMonth, fmt, isDone, isKey, startOfMonth, startOfWeek, sumMin, today } from '../lib/util'
import { AutoText, Button, Select } from '../ui/kit'
import { Toggle } from '../ui/forms'
import { toast } from '../ui/bus'
import { PRINT_LOGO } from '../ui/Logo'

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), para = (s: string) => esc(s.trim()).replace(/\n/g, '<br>')
const PARTS = { summary: 'Summary figures', projects: 'Projects and hours', tasks: 'Completed tasks', journal: 'Journal entries', learning: 'Learning and challenges', skills: 'Skill self-assessment', sign: 'Signature lines' }
type Parts = Record<keyof typeof PARTS, boolean>
/** Only the sheet's own rules, so the same markup works on screen, on paper and as a file. */
const CSS = `.rp{background:#fff;color:#1d2023;font:14px/1.55 "Spotify Mix","Albert Sans",Arial,sans-serif;padding:44px}.rp h1{font-size:30px;line-height:1.1;margin:0 0 6px}.rp h2{font-size:17px;margin:28px 0 8px;padding-bottom:5px;border-bottom:1px solid #c9ccd0}.rp h3{font-size:14px;margin:14px 0 2px}.rp p{margin:0 0 8px;max-width:75ch}.rp .m{color:#5b6066}.rp table{width:100%;border-collapse:collapse}.rp th{text-align:left;font-weight:600;color:#5b6066}.rp td,.rp th{padding:6px 10px 6px 0;border-bottom:1px solid #e4e6e8;vertical-align:top}.rp .n{text-align:right;white-space:nowrap;padding-right:0}.rp .figs{display:flex;flex-wrap:wrap;gap:12px 34px;margin-top:18px}.rp .figs b{display:block;font-size:24px;line-height:1.2}.rp .e{break-inside:avoid;margin-bottom:12px}.rp .sign{display:flex;gap:40px;margin-top:64px;break-inside:avoid}.rp .sign span{flex:1;border-top:1px solid #1d2023;padding-top:6px}`
function build(s: State, a: string, b: string, title: string, intro: string, on: Parts) {
  const p = s.settings, d = (x: string) => fmt(x, p.dateFormat), inR = (x: string) => x >= a && x <= b, pn = (id: string) => s.data.project[id]?.name || 'No project'
  const time = list(s, 'time').filter(t => inR(t.date)), tasks = list(s, 'task').filter(t => isDone(t) && inR(t.completedAt)).sort((x, y) => x.completedAt.localeCompare(y.completedAt)), js = list(s, 'journal').filter(j => inR(j.date)).sort((x, y) => x.date.localeCompare(y.date))
  const by = new Map<string, number>(); time.forEach(t => by.set(t.projectId, (by.get(t.projectId) || 0) + t.minutes)); tasks.forEach(t => by.has(t.projectId) || by.set(t.projectId, 0))
  const list2 = (k: 'learned' | 'challenges' | 'improve', h: string) => { const x = js.filter(j => j[k].trim()); return x.length ? `<h3>${h}</h3>${x.map(j => `<p>${para(j[k])} <span class="m">${d(j.date)}</span></p>`).join('')}` : '' }
  const sk = list(s, 'skill').map(k => { const h = k.history.filter(x => x.date <= b).sort((x, y) => x.date.localeCompare(y.date)), before = h.filter(x => x.date < a).at(-1) || h[0]; return { k, was: before?.score, now: h.at(-1)?.score } }).filter(x => x.now)
  const learn = list2('learned', 'What I learned') + list2('challenges', 'Challenges') + list2('improve', 'What I want to improve')
  return `<div class="rp"><img src="${PRINT_LOGO}" alt="" style="float:right;height:64px"><h1>${esc(title)}</h1><p class="m">${[p.name, p.role, p.company].filter(Boolean).map(esc).join(', ')}</p><p class="m">${d(a)} to ${d(b)}${p.supervisor ? `. Supervisor: ${esc(p.supervisor)}` : ''}</p>${intro.trim() ? `<p>${para(intro)}</p>` : ''}
${on.summary ? `<div class="figs"><span><b>${dur(sumMin(time))}</b>logged</span><span><b>${new Set(time.map(t => t.date)).size}</b>days worked</span><span><b>${tasks.length}</b>tasks completed</span><span><b>${js.length}</b>journal entries</span></div>` : ''}
${on.projects && by.size ? `<h2>Projects and hours</h2><table><tr><th>Project</th><th class="n">Tasks done</th><th class="n">Hours</th></tr>${[...by].sort((x, y) => y[1] - x[1]).map(([id, m]) => `<tr><td>${esc(pn(id))}</td><td class="n">${tasks.filter(t => t.projectId === id).length}</td><td class="n">${dur(m)}</td></tr>`).join('')}</table>` : ''}
${on.tasks && tasks.length ? `<h2>Completed tasks</h2><table>${tasks.map(t => `<tr><td>${esc(t.title)}</td><td class="m">${esc(pn(t.projectId))}</td><td class="n m">${d(t.completedAt)}</td></tr>`).join('')}</table>` : ''}
${on.journal && js.length ? `<h2>Journal</h2>${js.map(j => `<div class="e"><h3>${d(j.date)}${j.projectId && s.data.project[j.projectId] ? `, ${esc(pn(j.projectId))}` : ''}</h3>${[j.did, j.notes].filter(x => x.trim()).map(x => `<p>${para(x)}</p>`).join('') || '<p class="m">See learning and challenges.</p>'}</div>`).join('')}` : ''}
${on.learning && learn ? `<h2>Learning and challenges</h2>${learn}` : ''}
${on.skills && sk.length ? `<h2>Skill self-assessment</h2><p class="m">Scores out of 10, set by me. They are not a professional evaluation.</p><table><tr><th>Skill</th><th class="n">Start</th><th class="n">Now</th></tr>${sk.map(x => `<tr><td>${esc(x.k.name)}</td><td class="n">${x.was}</td><td class="n">${x.now}</td></tr>`).join('')}</table>` : ''}
${on.sign ? `<div class="sign"><span>${esc(p.name) || 'Intern'}</span><span>${esc(p.supervisor) || 'Supervisor'}</span></div>` : ''}</div>`
}
export default function Report() {
  const s = useStore(), p = s.settings, t = today(), [per, setPer] = useState('month'), [ca, setCa] = useState(addDays(t, -30)), [cb, setCb] = useState(t), [title, setTitle] = useState('Internship report'), [intro, setIntro] = useState('')
  const [on, setOn] = useState<Parts>({ summary: true, projects: true, tasks: true, journal: true, learning: true, skills: true, sign: true })
  const firsts = [...list(s, 'journal').map(j => j.date), ...list(s, 'time').map(j => j.date)].sort(), whole: [string, string] = [p.internStart || firsts[0] || t, p.internEnd && p.internEnd < t ? p.internEnd : t], lm = addMonths(t, -1), wk = startOfWeek(t, p.weekStart)
  const [a, b] = per === 'week' ? [wk, addDays(wk, 6)] : per === 'last' ? [startOfMonth(lm), endOfMonth(lm)] : per === 'all' ? whole : per === 'custom' ? [ca, cb] : [startOfMonth(t), endOfMonth(t)]
  const valid = isKey(a) && isKey(b) && diff(b, a) >= 0, html = useMemo(() => valid ? build(s, a, b, title, intro, on) : '', [s.data, p, a, b, title, intro, on])
  const file = async () => { try { if (await saveFile(`${title.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'report'}-${b}.html`, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{margin:0 auto;max-width:820px}@page{margin:16mm}@media print{.rp{padding:0!important}}${CSS}</style></head><body>${build(getState(), a, b, title, intro, on)}</body></html>`)) toast('Report saved. Open it and print to get a PDF.') } catch (e: any) { toast(e.message, 'bad') } }
  return <div className="report"><section className="panel"><header><h2>Build a report</h2></header><div className="field"><label htmlFor="r-t">Title</label><input id="r-t" value={title} onChange={e => setTitle(e.target.value)} /></div><div className="field"><label>Period</label><Select label="Period" value={per} onChange={setPer} options={[['week', 'This week'], ['month', 'This month'], ['last', 'Last month'], ['all', 'Whole internship'], ['custom', 'Choose dates']]} /></div>{per === 'custom' && <div className="row"><input type="date" aria-label="From" value={ca} onChange={e => setCa(e.target.value)} /><input type="date" aria-label="To" value={cb} onChange={e => setCb(e.target.value)} /></div>}
    <div className="field"><label>Supervisor</label><AutoText line aria-label="Supervisor" value={p.supervisor} onSave={supervisor => saveSettings({ supervisor })} /></div><div className="field"><label htmlFor="r-i">Introduction</label><textarea id="r-i" rows={3} value={intro} placeholder="Optional. A few words about this period." onChange={e => setIntro(e.target.value)} /></div>
    <div>{(Object.keys(PARTS) as (keyof Parts)[]).map(k => <Toggle key={k} label={PARTS[k]} on={on[k]} onChange={v => setOn({ ...on, [k]: v })} />)}</div>
    <Button kind="main" disabled={!valid} icon={<FileDown size={16} />} onClick={file}>Download report</Button>{!isHosted() && <Button icon={<Printer size={16} />} onClick={() => print()}>Print</Button>}<small className="muted">The file opens in any browser. Use its Print command to save a PDF or a paper copy. Everything comes from your own {APP_NAME} records.</small></section>
    {valid ? <div className="paper"><style>{CSS}</style><div dangerouslySetInnerHTML={{ __html: html }} /></div> : <p className="bad">The end date is before the start date.</p>}</div>
}
