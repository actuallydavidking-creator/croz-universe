import { useSyncExternalStore, type ReactNode } from 'react'
import type { ID } from '../types'

/** Everything that floats above the page: toasts, dialogs, forms, celebrations. */
export interface Toast { id: number; text: string; tone: 'ok' | 'bad' }
export interface FieldDef {
  k: string; label: string
  t: 'text' | 'area' | 'date' | 'time' | 'select' | 'project' | 'task' | 'tasks' | 'collection' | 'tags' | 'checks' | 'image' | 'images' | 'links' | 'colors' | 'color' | 'number' | 'range' | 'duration' | 'toggle' | 'custom'
  opts?: readonly string[]; half?: boolean; ph?: string; hint?: string; rows?: number; min?: number; max?: number; req?: boolean; list?: string[]
  show?: (v: any) => boolean
}
export interface FormSpec {
  key: string; title: string; fields: FieldDef[]; value: any; save: string
  onSave: (v: any) => void; check?: (v: any) => string
  extra?: (v: any) => ReactNode; onDelete?: () => void; onDuplicate?: () => void
  /** for restoring an open form after the page is updated */
  re?: { kind: string; id?: ID }
}
export interface ConfirmSpec { title: string; text: string; action: string; danger?: boolean; cancel?: string; option?: string; done: (r: { ok: boolean; option: boolean }) => void }
export interface Party { id: number; text: string; unlock?: string }
interface Bus { toasts: Toast[]; forms: FormSpec[]; confirm: ConfirmSpec | null; search: boolean; party: Party | null; lightbox: { images: { src: string; title: string }[]; at: number } | null }

let b: Bus = { toasts: [], forms: [], confirm: null, search: false, party: null, lightbox: null }
const subs = new Set<() => void>()
export const setBus = (p: Partial<Bus>) => { b = { ...b, ...p }; subs.forEach(f => f()) }
export const useBus = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => b)
export const getBus = () => b
let n = 0
export function toast(text: string, tone: Toast['tone'] = 'ok') {
  if (b.toasts.some(t => t.text === text)) return
  const id = ++n
  setBus({ toasts: [...b.toasts.slice(-2), { id, text, tone }] })
  setTimeout(() => setBus({ toasts: b.toasts.filter(t => t.id !== id) }), tone === 'bad' ? 7000 : 3200)
}
export const celebrate = (text: string, unlock?: string) => { const id = ++n; setBus({ party: { id, text, unlock } }); setTimeout(() => b.party?.id === id && setBus({ party: null }), unlock ? 6000 : 3400) }
export const confirm = (o: Omit<ConfirmSpec, 'done'>) => new Promise<{ ok: boolean; option: boolean }>(done => setBus({ confirm: { ...o, done } }))
export const openForm = (f: FormSpec) => setBus({ forms: [...b.forms, f] })
export const closeForm = () => setBus({ forms: b.forms.slice(0, -1) })

/* ---- hash routing: #page or #page-id-tab ---- */
const read = () => decodeURIComponent(location.hash.slice(1)) || 'overview'
export const go = (to: string) => { if (read() !== to) location.hash = to }
export const useRoute = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, read)
