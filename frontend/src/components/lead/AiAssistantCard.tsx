import { useState } from 'react'
import { Copy, Lightbulb, Mail, MessageCircle, RotateCcw, Send, Sparkles } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { AiResponse, Lead } from '../../api/types'
import { whatsappUrl } from '../../lib/whatsapp'
import { useToast } from '../Toast'
import { Skeleton } from '../ui'

type Task = 'next-step' | 'follow-up-email' | 'whatsapp-message'

const ACTIONS: { id: Task; label: string; icon: typeof Lightbulb }[] = [
  { id: 'next-step', label: 'Suggest next step', icon: Lightbulb },
  { id: 'follow-up-email', label: 'Draft email', icon: Mail },
  { id: 'whatsapp-message', label: 'Draft WhatsApp', icon: MessageCircle },
]

/**
 * AI assistant for one lead. Requests go to the backend (/api/leads/{id}/ai/...), which builds the
 * context from the lead, its follow-ups and history; no provider keys ever reach the browser.
 * When no AI provider is configured the backend answers in clearly labelled demo mode.
 */
export function AiAssistantCard({ lead, onSendWhatsApp }: {
  lead: Lead
  /** Opens the lead's WhatsApp conversation with this text in the composer. */
  onSendWhatsApp?: (text: string) => void
}) {
  const toast = useToast()
  const [task, setTask] = useState<Task | null>(null)
  const [result, setResult] = useState<AiResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function run(t: Task) {
    setTask(t)
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      setResult(await api.ai(lead.id, t))
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setLoading(false)
    }
  }

  function copy() {
    if (!result) return
    const text = result.subject ? `Subject: ${result.subject}\n\n${result.content}` : result.content
    navigator.clipboard?.writeText(text).then(() => toast.success('Copied to clipboard')).catch(() => toast.error('Could not copy'))
  }

  const wa = result?.task === 'WHATSAPP_MESSAGE' ? whatsappUrl(lead.phone, result.content) : null
  const mailto = result?.task === 'FOLLOW_UP_EMAIL'
    ? `mailto:${lead.email}?subject=${encodeURIComponent(result.subject ?? '')}&body=${encodeURIComponent(result.content)}`
    : null

  return (
    <section className="card ai-card" aria-labelledby="ai-title">
      <div className="card-header">
        <div>
          <h2 className="card-title ai-title" id="ai-title"><Sparkles size={16} aria-hidden /> AI Assistant</h2>
          <p className="card-subtitle">Uses this lead’s details, follow-ups and history</p>
        </div>
      </div>
      <div className="card-body">
        <div className="ai-actions" role="group" aria-label="Assistant actions">
          {ACTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`ai-action${task === id ? ' on' : ''}`} onClick={() => run(id)} disabled={loading}>
              <Icon size={15} aria-hidden /> {label}
            </button>
          ))}
        </div>

        <div className="ai-output" aria-live="polite" aria-busy={loading}>
          {loading ? (
            <div className="ai-loading"><Skeleton h={14} w="70%" /><Skeleton h={12} w="95%" /><Skeleton h={12} w="85%" /></div>
          ) : error ? (
            <div className="alert" role="alert">
              {error}
              {task && <button className="btn btn-ghost btn-sm" onClick={() => run(task)}><RotateCcw size={13} /> Retry</button>}
            </div>
          ) : result ? (
            <div className="ai-result">
              <div className="ai-result-head">
                <strong>{result.title}</strong>
                {result.mode === 'DEMO' && (
                  <span className="ai-demo" title="No AI provider is configured; this is the built-in rules-based demo assistant.">Demo mode</span>
                )}
              </div>
              {result.subject && <p className="ai-subject"><span>Subject</span> {result.subject}</p>}
              <pre className="ai-text">{result.content}</pre>
              <div className="ai-result-actions">
                <button className="btn btn-sm" onClick={copy}><Copy size={13} /> Copy</button>
                {mailto && <a className="btn btn-sm" href={mailto}><Mail size={13} /> Open in email</a>}
                {result.task === 'WHATSAPP_MESSAGE' && onSendWhatsApp && (
                  <button className="btn btn-sm btn-wa" onClick={() => onSendWhatsApp(result.content)}
                    title="Opens the WhatsApp conversation with this draft, ready to edit">
                    <Send size={13} /> Edit &amp; send via WhatsApp
                  </button>
                )}
                {result.task === 'WHATSAPP_MESSAGE' && (wa
                  ? <a className="btn btn-sm" href={wa} target="_blank" rel="noreferrer"
                    title="Opens WhatsApp on this device; you press Send there"><MessageCircle size={13} /> Open in WhatsApp</a>
                  : <span className="muted ai-note">Add a phone number with country code to use WhatsApp.</span>)}
              </div>
            </div>
          ) : (
            <p className="ai-empty">Pick an action to get a suggestion or a ready-to-edit draft.</p>
          )}
        </div>
      </div>
    </section>
  )
}
