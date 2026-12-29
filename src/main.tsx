import { createRoot } from 'react-dom/client'
import App from './App'
import { boot, getState, useStore } from './store/store'
import { drafts, edit } from './ui/forms'
import { useEffect, useRef } from 'react'
import './styles.css'
import { isHosted } from './store/backend'
import { LOGOS } from './ui/Logo'

/* On its own web address: a tab icon, and a request that the browser doesn't clear saved work when space runs low. */
if (!isHosted()) {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', href: LOGOS.dark }))
  navigator.storage?.persist?.().catch(() => {})
}

/* When the hosted page is updated while a form is open, put the unsaved text back. */
const hot = (window as any).claude?.hot
function Root({ draft }: { draft: any }) {
  const ready = useStore().phase === 'ready', used = useRef(false)
  useEffect(() => { if (ready && draft?.re && !used.current) { used.current = true; const { kind, id } = draft.re, rec = id ? (getState().data as any)[kind]?.[id] : {}; if (rec) edit(kind, rec, undefined, draft.value) } }, [ready])
  return <App />
}
let started = false
const start = (d: any) => { if (started) return; started = true; createRoot(document.getElementById('root')!).render(<Root draft={d?.draft} />); boot() }
hot?.snapshot?.(() => ({ draft: drafts.current }))
if (hot?.ready) { hot.ready(start); setTimeout(() => start({}), 3000) } else start(hot?.data ?? {})
