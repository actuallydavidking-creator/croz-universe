import { list, type State } from '../store/store'
import type { Task } from '../types'
import { addDays, diff, dur, endOfMonth, fmt, isDone, isOverdue, PRI_RANK, progressOf, startOfMonth, startOfWeek, sumMin, today } from '../lib/util'
import { edit } from './forms'
import { go } from './bus'
import { index, type Hit } from './Search'

/* The chat helper. It answers from the work saved here with plain rules: no outside AI service is called and nothing leaves
   the browser. (Gemini, in brain.ts, is separate and optional.) It understands everyday Indonesian and English, small typos, and doubled words such as "donut donut". */
export interface Item { id: string; type: Hit['type']; title: string; sub: string; open: () => void }
export interface Answer { text: string; items?: Item[]; chips?: string[]; found: boolean; ai?: boolean; /** why Gemini didn't answer */ note?: string }

const NOISE = new Set('ga gak nggak ngga engga enggak tidak jalan berjalan aktif active running going ongoing masih nih lg lagi bro kak min coba tolong dong deh sih ya yah nih tuh kan aja saja lah kah kok cari carikan cariin nyari carilah temukan temuin tampilkan tampilin lihat liat lihatkan kasih kasi tau tahu tunjukin yang yg ada apa apaan aku saya gue gw kamu lo lu ku mu kita di ke dari dan atau untuk buat dengan sama ini itu semua semuanya siapa mana dimana berapa gimana bagaimana apakah pernah udah sudah belum lagi mau pengen ingin bisa boleh punya tentang soal kayak kyk seperti isi isinya the a an of in on for to and or my me i is are was do does did have has any all some what which where who how find search show look please can could you about with that this there get list give tell related containing contains named called hey hi halo hai'.split(' '))
const KINDS: [RegExp, Hit['type'], string, string][] = [[/^(tugas|task|tasks|todo|kerjaan)$/, 'Tasks', 'tugas', 'task'], [/^(project|projects|proyek|projek)$/, 'Projects', 'project', 'project'], [/^(brief|briefs)$/, 'Briefs', 'brief', 'brief'], [/^(jurnal|journal|diary)$/, 'Journal', 'jurnal', 'journal entry'], [/^(meeting|meetings|rapat)$/, 'Meetings', 'meeting', 'meeting'], [/^(asset|assets|aset|referensi|reference|references)$/, 'Assets', 'asset', 'asset'], [/^(arsip|archive|portofolio|portfolio)$/, 'Archive', 'arsip', 'archived work'], [/^(ide|idea|ideas)$/, 'Ideas', 'ide', 'idea']]
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const stem = (w: string) => w.length > 5 ? w.replace(/(nya|kah|lah)$/, '') : w
function apart(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return true
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next }
  return row[b.length] > max
}
/** 3 for a word that starts the same, 2 for one found inside, 1 for a near miss, 0 for none. */
function near(w: string, tokens: string[]): number {
  let best = 0
  for (const t of tokens) { if (t.startsWith(w)) return 3; if (w.length > 2 && t.includes(w)) best = Math.max(best, 2); else if (!best && w.length > 3 && t.length > 3 && !apart(w, t, w.length > 7 ? 2 : 1)) best = 1 }
  return best
}
function look(s: State, words: string[], type?: Hit['type']) {
  const pn = (id: string) => plain(s.data.project[id]?.name || '')
  const score = (h: Hit, every: boolean) => {
    const title = plain(h.title).split(' '), body = plain(h.text + ' ' + h.sub).split(' '), project = pn(h.pid).split(' '); let n = 0, hit = 0
    for (const w of words) { const x = near(w, title) * 4 || near(w, body) * 2 || near(w, project); if (x) hit++; else if (every) return 0; n += x }
    return hit ? n + hit * 3 : 0
  }
  const all = index(s).filter(h => !type || h.type === type), rank = (every: boolean) => all.map(h => ({ h, n: score(h, every) })).filter(x => x.n).sort((a, b) => b.n - a.n || b.h.at - a.h.at).map(x => x.h)
  const exact = rank(true); return exact.length ? { hits: exact, exact: true } : { hits: words.length > 1 ? rank(false) : [], exact: false }
}

/** Records that fit a question, for Gemini to read more of. */
export const related = (s: State, raw: string) => { const w = [...new Set(plain(raw).split(' ').filter(x => x && !NOISE.has(x)).map(stem))].slice(0, 8); return w.length ? look(s, w).hits : [] }

export function answer(s: State, raw: string, name: string): Answer {
  const q = plain(raw), words = q.split(' '), has = (r: RegExp) => r.test(q)
  const en = has(/\b(the|what|which|find|show|my|is|are|do|have|today|tomorrow|how|search|summary|summarize|hours|week|hello|help|thanks|who|overdue)\b/) && !has(/\b(apa|yang|yg|cari\w*|ada|aku|hari|minggu|besok|tugas|\w*kerj\w*|rangkum\w*|gimana|coba|dong|berapa|mana|dulu|telat|tolong|kasih)\b/)
  const L = (id: string, e: string) => en ? e : id, t0 = today(), f = s.settings.dateFormat
  const chips = en ? ['What’s due today?', 'What should I do first?', 'Hours this week'] : ['Rangkum hari ini', 'Kerjain apa dulu?', 'Berapa jam minggu ini?']
  const when = (d: string) => { const n = diff(d, t0); return n < 0 ? L(`telat ${-n} hari`, `${-n} day${n === -1 ? '' : 's'} late`) : n === 0 ? L('hari ini', 'today') : n === 1 ? L('besok', 'tomorrow') : n < 8 ? L(`${n} hari lagi`, `in ${n} days`) : fmt(d, f) }
  const pn = (id: string) => s.data.project[id]?.name || '', tasks = list(s, 'task'), open = tasks.filter(t => !isDone(t)), live = open.filter(t => t.status !== 'On Hold')
  const urgent = (a: Task, b: Task) => (a.due || '9').localeCompare(b.due || '9') || (PRI_RANK[a.priority] ?? 9) - (PRI_RANK[b.priority] ?? 9)
  const tItem = (t: Task): Item => ({ id: t.id, type: 'Tasks', title: t.title, sub: [pn(t.projectId), t.due && !isDone(t) ? when(t.due) : isDone(t) ? L('selesai', 'done') : ''].filter(Boolean).join(', '), open: () => edit('task', t) })
  const say = (text: string, items: Item[] = [], more: string[] = []): Answer => ({ text, items, chips: more, found: true })
  const n = (x: number, id: string, one: string) => en ? `${x} ${one}${x === 1 ? '' : /(s|sh|ch)$/.test(one) ? 'es' : 's'}` : `${x} ${id}`

  // small talk
  if (words.length <= 4 && has(/^(halo+|hai+|hi|hey|hello|helo|p|pagi|siang|sore|malam|assalamualaikum)\b/)) return say(L(`Halo${s.settings.name ? ', ' + s.settings.name.split(' ')[0] : ''}! Mau cari apa, atau aku rangkumin kerjaan hari ini?`, `Hi${s.settings.name ? ', ' + s.settings.name.split(' ')[0] : ''}! Looking for something, or shall I sum up your day?`), [], chips)
  if (has(/\b(makasih|terima kasih|thanks|thank you|thx|tengkyu)\b/)) return say(L('Sama-sama! Semangat ya.', 'Any time. Good luck!'))
  if (has(/\b(siapa kamu|kamu siapa|nama ?mu|nama kamu|who are you|your name)\b/)) return say(L(`Aku ${name}. Aku bantu cari dan rangkum semua yang kamu simpan di sini.`, `I’m ${name}. I find and sum up what you’ve saved here.`), [], chips)
  if (has(/^(help|bantu|bantuan|tolong)$/) || has(/\b(bisa apa|what can you)\b/)) return say(L('Aku bisa cari apa pun di tugas, project, brief, asset, jurnal, meeting, ide, dan arsip. Aku juga bisa rangkum tugas, project, dan jam kerja. Contoh: “cari yang donut”, “rangkum minggu ini”, “kerjain apa dulu?”', 'I can search your tasks, projects, briefs, assets, journal, meetings, ideas and archive, and sum up tasks, projects and hours. Try “find donut”, “sum up this week” or “what should I do first?”'), [], chips)

  const seeking = has(/\b(cari\w*|nyari|temuk\w*|temuin|find|search|look for|dimana|di mana|where)\b/), kind = KINDS.find(k => words.some(w => k[0].test(w)))
  const span: [string, string, string] | null = has(/\b(besok|tomorrow)\b/) ? [addDays(t0, 1), addDays(t0, 1), L('Besok', 'Tomorrow')] : has(/\b(minggu depan|next week)\b/) ? [addDays(startOfWeek(t0, s.settings.weekStart), 7), addDays(startOfWeek(t0, s.settings.weekStart), 13), L('Minggu depan', 'Next week')] : has(/\b(minggu|seminggu|week)\b/) ? [startOfWeek(t0, s.settings.weekStart), addDays(startOfWeek(t0, s.settings.weekStart), 6), L('Minggu ini', 'This week')] : has(/\b(bulan|sebulan|month)\b/) ? [startOfMonth(t0), endOfMonth(t0), L('Bulan ini', 'This month')] : has(/\b(hari ini|today|sekarang|now)\b/) ? [t0, t0, L('Hari ini', 'Today')] : null
  const search = [...new Set(words.filter(w => w && !NOISE.has(w) && !KINDS.some(k => k[0].test(w))).map(stem))]

  // a project mentioned by name, when a summary is wanted
  const recap = has(/\b(rangkum\w*|ringkas\w*|summar\w*|sum up|progres+|progress|status|gimana|perkembangan|how is|how s)\b/)
  const named = list(s, 'project').map(p => { const pt = plain(p.name).split(' '); return { p, n: search.filter(w => w.length > 2 && near(w, pt)).length } }).filter(x => x.n).sort((a, b) => b.n - a.n)[0]?.p
  if (named && !seeking && (recap || kind?.[1] === 'Projects')) {
    const mine = open.filter(t => t.projectId === named.id).sort(urgent), late = mine.filter(isOverdue).length, fb = named.feedback.filter(x => !x.done).length, mins = sumMin(list(s, 'time').filter(e => e.projectId === named.id))
    const bits = [L(`${named.name} sudah ${progressOf(named, tasks)}%`, `${named.name} is ${progressOf(named, tasks)}% done`) + (named.deadline && named.status !== 'Completed' ? L(`, deadline ${when(named.deadline)}`, `, due ${when(named.deadline)}`) : '') + '.', mine.length ? L(`Sisa ${mine.length} tugas${late ? `, ${late} telat` : ''}.`, `${n(mine.length, '', 'task')} left${late ? `, ${late} overdue` : ''}.`) : L('Nggak ada tugas tersisa.', 'No tasks left.'), fb ? L(`${fb} masukan belum dibereskan.`, `${n(fb, '', 'comment')} still open.`) : '', mins ? L(`Total ${dur(mins)} dikerjain.`, `${dur(mins)} logged.`) : '']
    return say(bits.filter(Boolean).join(' '), [{ id: named.id, type: 'Projects', title: named.name, sub: L('Buka project', 'Open project'), open: () => go('project-' + named.id) }, ...mine.slice(0, 5).map(tItem)])
  }
  // anything asked for by content wins over the built-in summaries
  const topical = search.filter(w => !/^(rangkum\w*|ringkas\w*|summar\w*|sum|up|hari|today|besok|tomorrow|minggu|seminggu|week|bulan|month|depan|next|sekarang|now|kerj\w*|dikerj\w*|ngerj\w*|harus|perlu|deadline|due|telat|terlambat|lewat|overdue|late|selesai|beres|kelar|done|finished|completed|jam|hours|hour|waktu|duluan|dulu|first|prioritas|priority|penting|mulai|start|jadwal|agenda|schedule|progres+|progress|status|total|should|need|work|working|worked|plan|rencana|sisa|left|banyak|lama|time|yesterday|kemarin|many|much|pending)$/.test(w))
  if (topical.length && !(recap && !seeking && span)) {
    const { hits, exact } = look(s, topical, seeking || topical.length ? kind?.[1] === 'Projects' ? undefined : kind?.[1] : undefined), what = topical.join(' ')
    if (!hits.length) return { text: L(`Aku nggak nemu apa pun soal “${what}”. Coba kata lain, atau cek ejaannya.`, `I couldn’t find anything about “${what}”. Try another word, or check the spelling.`), chips, found: false }
    const where = new Map<string, number>(); hits.forEach(h => { if (h.pid) where.set(h.pid, (where.get(h.pid) || 0) + 1) })
    const top = [...where].sort((a, b) => b[1] - a[1]), names = top.slice(0, 4).map(([id, c]) => `${pn(id)} (${c})`).join(', ')
    const head = exact ? L(`Ketemu ${hits.length} yang nyambung sama “${what}”.`, `Found ${n(hits.length, '', 'match')} for “${what}”.`) : L(`Nggak ada yang persis “${what}”, tapi ini yang paling mendekati.`, `Nothing matches “${what}” exactly. These are the closest.`)
    return say(head + (top.length ? L(` Ada di ${top.length} project: ${names}${top.length > 4 ? ', dan lainnya' : ''}.`, ` In ${n(top.length, '', 'project')}: ${names}${top.length > 4 ? ' and more' : ''}.`) : ''), hits.map(h => ({ id: h.id, type: h.type, title: h.title, sub: h.type === 'Projects' ? L('Project', 'Project') : [pn(h.pid), h.type].filter(Boolean).join(', '), open: h.open })))
  }

  if (has(/\b(berapa jam|jam kerja|jam|hours?|waktu kerja|berapa lama)\b/)) {
    const [a, b, l] = span || [startOfWeek(t0, s.settings.weekStart), addDays(startOfWeek(t0, s.settings.weekStart), 6), L('Minggu ini', 'This week')], es = list(s, 'time').filter(e => e.date >= a && e.date <= b), by = new Map<string, number>(); es.forEach(e => by.set(e.projectId, (by.get(e.projectId) || 0) + e.minutes))
    if (!es.length) return say(L(`${l} belum ada jam kerja yang dicatat.`, `${l}: no hours logged yet.`), [], chips)
    return say(`${l}: ${dur(sumMin(es))}. ` + [...by].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([id, m]) => `${pn(id) || L('Tanpa project', 'No project')} ${dur(m)}`).join(', ') + '.')
  }
  if (has(/\b(telat|terlambat|lewat|overdue|late)\b/)) { const x = open.filter(isOverdue).sort(urgent); return x.length ? say(L(`Ada ${x.length} tugas yang telat.`, `${n(x.length, '', 'task')} overdue.`), x.map(tItem)) : say(L('Nggak ada yang telat. Mantap!', 'Nothing is overdue. Nice!')) }
  if (has(/\b(selesai|beres|kelar|done|finished|completed)\b/) && !has(/\b(belum|not|harus)\b/)) { const [a, b, l] = span || [startOfWeek(t0, s.settings.weekStart), t0, L('Minggu ini', 'This week')], x = tasks.filter(t => isDone(t) && t.completedAt >= a && t.completedAt <= b).sort((p, r) => r.completedAt.localeCompare(p.completedAt)); return x.length ? say(L(`${l} kamu sudah beresin ${x.length} tugas.`, `${l} you finished ${n(x.length, '', 'task')}.`), x.map(tItem)) : say(L(`${l} belum ada tugas yang selesai.`, `${l}: nothing finished yet.`), [], chips) }
  if (has(/\b(meeting|meetings|rapat)\b/)) { const [a, b] = span || [t0, '9999'], x = list(s, 'meeting').filter(m => m.date >= a && m.date <= b).sort((p, r) => (p.date + p.time).localeCompare(r.date + r.time)); return x.length ? say(L(`Ada ${x.length} meeting.`, `${n(x.length, '', 'meeting')} coming up.`), x.map(m => ({ id: m.id, type: 'Meetings', title: m.title, sub: `${when(m.date)}${m.time ? ', ' + m.time : ''}`, open: () => go('meetings-' + m.id) }))) : say(L('Nggak ada meeting di waktu itu.', 'No meetings then.')) }
  if (has(/\b(duluan|dulu|prioritas|priority|penting|mulai dari|first|start with)\b/)) { const x = [...live].sort(urgent).slice(0, 3); return x.length ? say(L(`Mulai dari “${x[0].title}”${x[0].due ? isOverdue(x[0]) ? `, sudah ${when(x[0].due)}` : `, deadline-nya ${when(x[0].due)}` : ''}.${x.length > 1 ? ' Habis itu lanjut ke yang lain.' : ''}`, `Start with “${x[0].title}”${x[0].due ? `, ${isOverdue(x[0]) ? '' : 'due '}${when(x[0].due)}` : ''}.${x.length > 1 ? ' Then move on to the others.' : ''}`), x.map(tItem)) : say(L('Nggak ada tugas yang nunggu. Istirahat dulu!', 'Nothing is waiting. Take a break!')) }
  if (kind?.[1] === 'Projects' && !span) { const x = list(s, 'project').filter(p => !p.archived && p.status !== 'Completed').sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9')); return x.length ? say(L(`Ada ${x.length} project yang jalan.`, `${n(x.length, '', 'project')} on the go.`), x.map(p => ({ id: p.id, type: 'Projects', title: p.name, sub: `${progressOf(p, tasks)}%${p.deadline ? ', ' + when(p.deadline) : ''}`, open: () => go('project-' + p.id) }))) : say(L('Belum ada project yang jalan.', 'No projects on the go.')) }
  if (kind && !['Tasks', 'Projects'].includes(kind[1])) { const x = index(s).filter(h => h.type === kind[1]).sort((a, b) => b.at - a.at); return x.length ? say(L(`Ada ${x.length} ${kind[2]}. Ini yang terbaru.`, `Newest first, ${x.length} in all.`), x.map(h => ({ id: h.id, type: h.type, title: h.title, sub: pn(h.pid), open: h.open }))) : say(L(`Belum ada ${kind[2]}.`, `Nothing there yet.`)) }
  if (recap || span || kind?.[1] === 'Tasks' || has(/\b(\w*kerj\w*|deadline|agenda|jadwal|schedule|due|harus|todo|to do|work|sisa|pending)\b/)) {
    const [a, b, l] = span || [t0, addDays(t0, 7), L('Seminggu ke depan', 'Next 7 days')], late = open.filter(isOverdue).sort(urgent), x = live.filter(t => t.due >= (a < t0 ? t0 : a) && t.due <= b && !isOverdue(t)).sort(urgent), ms = list(s, 'meeting').filter(m => m.date >= (a < t0 ? t0 : a) && m.date <= b).sort((p, r) => (p.date + p.time).localeCompare(r.date + r.time)), undated = live.filter(t => !t.due)
    if (!late.length && !x.length && !ms.length) return say(L(`${l} kosong, nggak ada deadline.${undated.length ? ` Tapi ada ${undated.length} tugas tanpa tanggal.` : ' Santai dulu!'}`, `${l}: nothing due.${undated.length ? ` There are ${n(undated.length, '', 'task')} without a date, though.` : ' Relax!'}`), undated.slice(0, 5).map(tItem))
    const first = late[0] || x[0]
    return say([`${l}: ${[x.length ? n(x.length, 'tugas', 'task') : '', ms.length ? n(ms.length, 'meeting', 'meeting') : ''].filter(Boolean).join(L(' dan ', ' and ')) || L('nggak ada tugas baru', 'no new tasks')}.`, late.length ? L(`Ada ${late.length} yang telat.`, `${late.length} overdue.`) : '', first ? L(`Mulai dari “${first.title}”.`, `Start with “${first.title}”.`) : ''].filter(Boolean).join(' '), [...late.map(tItem), ...ms.map((m): Item => ({ id: m.id, type: 'Meetings', title: m.title, sub: `${when(m.date)}${m.time ? ', ' + m.time : ''}`, open: () => go('meetings-' + m.id) })), ...x.map(tItem)])
  }
  return { text: L('Aku belum ngerti maksudnya. Coba tulis kata yang mau dicari, atau pilih salah satu ini.', 'I didn’t get that. Type a word to search for, or pick one of these.'), chips, found: false }
}
