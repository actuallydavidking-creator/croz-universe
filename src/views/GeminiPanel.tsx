import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { dropGemini, linkGemini, setGemini, useGemini } from '../store/gemini'
import { Button } from '../ui/kit'
import { Toggle } from '../ui/forms'
import { toast } from '../ui/bus'

export default function GeminiPanel() {
  const g = useGemini(), [key, setKey] = useState(''), [busy, setBusy] = useState(false)
  const link = async () => { setBusy(true); try { await linkGemini(key); setKey(''); toast('Gemini connected') } catch (e: any) { toast(e?.message || 'That didn’t work. Try again.', 'bad') } setBusy(false) }
  return <section className="panel"><header><h2>AI chat with Gemini</h2></header>
    <p className="muted">Without this, the chat answers with built-in rules and nothing leaves your browser. With your own Gemini key, it can talk freely, remember the conversation and help with ideas.</p>
    <p><b>What Google gets:</b> your question, recent chat messages, your name, and short details from your projects, tasks, briefs, assets, ideas, archive and hours. That includes client names, deadlines and open feedback. Pictures are never sent. On Gemini’s free plan, Google may use this to improve its products and people may read it, so leave it off for confidential client work. <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Google’s terms</a></p>
    {g.key ? <><Toggle label="Use Gemini in the chat" hint="You can also switch it at the top of the chat" on={g.on} onChange={on => setGemini({ on })} /><Toggle label="Include journal and meeting notes" hint="Off means only meeting titles and dates are sent" on={g.notes} onChange={notes => setGemini({ notes })} /><div className="row wrap"><Button onClick={() => { dropGemini(); toast('Key removed from this browser') }}>Remove key</Button><small className="muted">Key ending in {g.key.slice(-4)}, saved in this browser only.</small></div></>
      : <form className="row wrap" onSubmit={e => { e.preventDefault(); link() }}><input type="password" aria-label="Gemini API key" placeholder="Paste your Gemini API key" autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} style={{ flex: '1 1 230px' }} /><Button type="submit" kind="main" disabled={busy || !key.trim()}>{busy ? 'Checking…' : 'Connect'}</Button><a className="btn ghost" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer"><ExternalLink size={15} />Get a free key</a><small className="muted">The key stays in this browser. It isn’t synced, backed up or saved to Drive, so add it on each device.</small></form>}</section>
}
