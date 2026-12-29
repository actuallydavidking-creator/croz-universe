import { useSyncExternalStore } from 'react'
import { isHosted } from './backend'

/* Optional answers from Google's Gemini, with the person's own API key. The key stays in this browser: it is not part of
   settings, so it never reaches sync, backups or Google Drive. It is sent only to Google, in a header. */
const KEY = 'croz-gemini', API = 'https://generativelanguage.googleapis.com/v1beta/'
interface Kept { key: string; models: string[]; on: boolean; notes: boolean }
const none: Kept = { key: '', models: [], on: false, notes: false }
const read = (): Kept => { try { const k = JSON.parse(localStorage.getItem(KEY) || '{}'); return typeof k.key === 'string' && k.key && Array.isArray(k.models) ? { key: k.key, models: k.models.filter((m: unknown) => typeof m === 'string'), on: k.on !== false, notes: !!k.notes } : none } catch { return none } }
let kept = read()
const subs = new Set<() => void>()
const save = (v: Kept) => { kept = v; try { v.key ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY) } catch { /* private browsing: this visit only */ } subs.forEach(f => f()) }
export const useGemini = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => kept)
export const geminiHere = () => !isHosted()
export const setGemini = (v: Partial<Pick<Kept, 'on' | 'notes'>>) => save({ ...kept, ...v })
export const dropGemini = () => save(none)

export class GeminiError extends Error { constructor(m: string, readonly next = false) { super(m) } }
async function call(path: string, key: string, body?: unknown): Promise<any> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 40000); let r: Response
  try { r = await fetch(API + path, { method: body ? 'POST' : 'GET', signal: stop.signal, referrerPolicy: 'strict-origin-when-cross-origin', headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); if (r.ok) return await r.json() }
  catch { throw new GeminiError(stop.signal.aborted ? 'Gemini kelamaan menjawab.' : 'Gemini nggak bisa dihubungi. Cek koneksi internetmu.', stop.signal.aborted) }
  finally { clearTimeout(t) }
  const e = (await r.json().catch(() => null))?.error, why = String(e?.details?.find((d: any) => d.reason)?.reason || e?.status || '')
  if (/API_KEY_INVALID|UNAUTHENTICATED/.test(why) || r.status === 401) throw new GeminiError('API key Gemini-nya ditolak Google. Cek lagi di Settings.')
  if (r.status === 403) throw new GeminiError('API key ini nggak diizinkan memakai Gemini dari situs ini. Cek pembatasan key-nya di Google AI Studio.')
  if (r.status === 429) throw new GeminiError('Jatah Gemini-mu lagi habis. Coba lagi nanti.', true)
  if (r.status === 404 || r.status >= 500) throw new GeminiError('Gemini lagi sibuk.', true)
  throw new GeminiError('Gemini menolak pertanyaan ini.')
}
/** Checks a key by asking which models it can use, then keeps the quick, inexpensive ones in order of preference. */
export async function linkGemini(raw: string) {
  const key = raw.trim(); if (!/^[\x21-\x7e]{20,300}$/.test(key)) throw new GeminiError('That doesn’t look like an API key. Copy the whole key from Google AI Studio.')
  const r = await call('models?pageSize=1000', key).catch(e => { throw new GeminiError(/ditolak/.test(e.message) ? 'Google didn’t accept that key. Copy it again from Google AI Studio.' : /diizinkan/.test(e.message) ? 'That key isn’t allowed to use Gemini from this site. Check its restrictions in Google AI Studio.' : 'Google can’t be reached right now. Try again in a moment.') })
  const names: string[] = (r.models || []).filter((m: any) => m.supportedGenerationMethods?.includes('generateContent')).map((m: any) => String(m.name).replace(/^models\//, ''))
  const newest = (re: RegExp) => names.filter(n => re.test(n)).sort((a, b) => parseFloat(b.slice(7)) - parseFloat(a.slice(7)))
  const models = [...new Set([...names.filter(n => n === 'gemini-flash-latest'), ...newest(/^gemini-[\d.]+-flash$/).slice(0, 1), ...names.filter(n => n === 'gemini-flash-lite-latest'), ...newest(/^gemini-[\d.]+-flash-lite$/).slice(0, 1)])].slice(0, 4)
  if (!models.length) throw new GeminiError('This key can’t use any Gemini Flash model.')
  save({ key, models, on: true, notes: kept.notes })
}
export interface Turn { me: boolean; text: string }
export async function askGemini(system: string, turns: Turn[]): Promise<{ reply: string; refs: string[] }> {
  let last = new GeminiError('Gemini lagi sibuk.')
  const contents: { role: string; parts: { text: string }[] }[] = []
  for (const t of turns) { const role = t.me ? 'user' : 'model', p = contents.at(-1); if (p?.role === role) p.parts.push({ text: t.text }); else if (p || t.me) contents.push({ role, parts: [{ text: t.text }] }) }
  const body = { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { reply: { type: 'STRING' }, refs: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['reply', 'refs'] } } }
  for (const m of kept.models) {
    let r: any; try { r = await call(`models/${encodeURIComponent(m)}:generateContent`, kept.key, body) } catch (e: any) { last = e; if (e.next) continue; throw e }
    const c = r.candidates?.[0], text = (c?.content?.parts || []).filter((p: any) => !p.thought && typeof p.text === 'string').map((p: any) => p.text).join('')
    if (!text) { last = new GeminiError(r.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCK/.test(c?.finishReason || '') ? 'Gemini nggak mau menjawab yang ini.' : 'Jawaban Gemini kosong.', true); if (/nggak mau/.test(last.message)) throw last; continue }
    try { const j = JSON.parse(text); if (typeof j.reply === 'string' && j.reply.trim()) return { reply: j.reply.trim().slice(0, 4000), refs: Array.isArray(j.refs) ? j.refs.map(String) : [] } } catch { /* cut short or not JSON */ }
    last = new GeminiError('Jawaban Gemini terpotong.', true)
  }
  throw last
}
