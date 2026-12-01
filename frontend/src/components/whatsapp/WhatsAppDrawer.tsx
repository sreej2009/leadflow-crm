import { useEffect, useRef, useState } from 'react'
import { Check, CheckCheck, ExternalLink, MessageCircle, PhoneOff, Reply, Send, Sparkles, X } from 'lucide-react'
import { api, type AiTaskSlug, type ApiError } from '../../api/client'
import type { WhatsAppConversation, WhatsAppMessage } from '../../api/types'
import { WHATSAPP_TEMPLATES } from '../../lib/whatsappTemplates'
import { whatsappUrl } from '../../lib/whatsapp'
import { Drawer } from '../Drawer'
import { Popover } from '../Popover'
import { useToast } from '../Toast'
import { Avatar, ErrorState, Skeleton } from '../ui'

const AI_ACTIONS: { task: AiTaskSlug; label: string; needsDraft?: boolean }[] = [
  { task: 'whatsapp-message', label: 'Draft WhatsApp message' },
  { task: 'whatsapp-shorter', label: 'Make it shorter', needsDraft: true },
  { task: 'whatsapp-professional', label: 'Make it professional', needsDraft: true },
  { task: 'whatsapp-proposal', label: 'Follow up on proposal' },
  { task: 'whatsapp-overdue', label: 'Follow up on overdue response' },
]

/**
 * WhatsApp conversation with one external lead (not team chat). Everything goes through the LeadFlow
 * API, which checks access to the lead and takes the number from the lead record. In demo mode the
 * messages are only stored in LeadFlow and are labelled as not delivered; "Open in WhatsApp" is the
 * honest fallback that opens WhatsApp on this device.
 */
export function WhatsAppDrawer({ open, leadId, initialText, onClose, onChanged, onEditLead }: {
  open: boolean
  leadId: number | null
  /** Pre-filled message (e.g. an AI draft from the lead page). */
  initialText?: string
  onClose: () => void
  /** Called after a send/receive so the caller can refresh the timeline. */
  onChanged?: () => void
  /** Offered when the lead has no usable number. */
  onEditLead?: () => void
}) {
  return (
    <Drawer open={open && leadId !== null} onClose={onClose} labelledBy="wa-title" className="wa-drawer">
      {leadId !== null && (
        <WhatsAppPanel key={leadId} leadId={leadId} initialText={initialText} onClose={onClose}
          onChanged={onChanged} onEditLead={onEditLead} />
      )}
    </Drawer>
  )
}

function WhatsAppPanel({ leadId, initialText, onClose, onChanged, onEditLead }: {
  leadId: number
  initialText?: string
  onClose: () => void
  onChanged?: () => void
  onEditLead?: () => void
}) {
  const toast = useToast()
  const [conv, setConv] = useState<WhatsAppConversation | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [text, setText] = useState(initialText ?? '')
  const [sending, setSending] = useState(false)
  const [aiBusy, setAiBusy] = useState<AiTaskSlug | null>(null)
  const [aiNote, setAiNote] = useState<string | null>(null)
  const threadRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  function load() {
    setError(null)
    api.whatsApp(leadId).then(setConv).catch(setError)
  }
  useEffect(load, [leadId])

  // Keep the newest message in view.
  useEffect(() => {
    const el = threadRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [conv?.messages.length])

  function append(m: WhatsAppMessage) {
    setConv((c) => (c ? { ...c, messages: [...c.messages, m] } : c))
    onChanged?.()
  }

  async function send() {
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    try {
      const m = await api.whatsAppSend(leadId, body)
      append(m)
      setText('')
      setAiNote(null)
      if (m.status === 'FAILED') toast.error(m.error ?? 'WhatsApp could not send this message.')
      else if (m.status === 'DEMO') toast.success('Saved in demo mode — not delivered to WhatsApp')
      else toast.success('Sent via WhatsApp')
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setSending(false)
    }
  }

  async function simulateReply() {
    try {
      append(await api.whatsAppSimulateReply(leadId, 'Thanks for the message — let’s talk later this week.'))
    } catch (e) {
      toast.error((e as ApiError).message)
    }
  }

  async function runAi(task: AiTaskSlug) {
    setAiBusy(task)
    try {
      const r = await api.ai(leadId, task, text.trim() || undefined)
      setText(r.content)
      setAiNote(`${r.mode === 'DEMO' ? 'Demo AI' : 'AI'} · ${r.title}`)
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setAiBusy(null)
    }
  }

  function applyTemplate(id: string) {
    const t = WHATSAPP_TEMPLATES.find((x) => x.id === id)
    if (!t || !conv) return
    setText(t.render({ leadName: conv.leadName, company: conv.company, ownerName: conv.ownerName, value: conv.expectedValue }))
    setAiNote(`Template · ${t.label}`)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const fallback = conv?.phoneValid ? whatsappUrl(conv.phone, text.trim() || undefined) : null

  return (
    <div className="wa-panel">
      <header className="wa-head">
        <span className="wa-avatar">{conv ? <Avatar name={conv.leadName} /> : <MessageCircle size={18} />}</span>
        <div className="wa-head-text">
          <h2 className="wa-title" id="wa-title">{conv ? conv.leadName : 'WhatsApp'}</h2>
          <p className="wa-sub">
            {conv ? <>{conv.company}{conv.phone ? <> · <span className="num">{conv.phone}</span></> : null}</> : 'Loading conversation…'}
          </p>
        </div>
        {conv && (
          <span className={`wa-mode ${conv.mode === 'DEMO' ? 'demo' : 'live'}`}
            title={conv.mode === 'DEMO' ? 'No WhatsApp Business account is connected' : 'Connected to WhatsApp Business'}>
            {conv.mode === 'DEMO' ? 'Demo mode' : 'WhatsApp Business'}
          </span>
        )}
        <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close WhatsApp">
          <X size={18} />
        </button>
      </header>

      {conv?.mode === 'DEMO' && (
        <p className="wa-banner">
          <strong>WhatsApp Demo Mode.</strong> Messages are saved in LeadFlow only and are <strong>not delivered</strong>.
          To actually message {conv.leadName.split(' ')[0]}, use <em>Open in WhatsApp</em>.
        </p>
      )}

      <div className="wa-thread" ref={threadRef} aria-live="polite">
        {error ? <ErrorState error={error} onRetry={load} />
          : !conv ? <div className="wa-loading"><Skeleton h={38} w="70%" /><Skeleton h={38} w="55%" style={{ marginLeft: 'auto' }} /></div>
          : conv.messages.length === 0 ? (
            <div className="wa-empty">
              <MessageCircle size={20} aria-hidden />
              <p>No WhatsApp messages with {conv.leadName.split(' ')[0]} yet.</p>
              <span>Start with a template or let AI draft the first message.</span>
            </div>
          ) : conv.messages.map((m, i) => {
            const prev = conv.messages[i - 1]
            const day = new Date(m.createdAt).toDateString()
            const showDay = !prev || new Date(prev.createdAt).toDateString() !== day
            return (
              <div key={m.id} className="wa-row-wrap">
                {showDay && <div className="wa-day"><span>{dayLabel(m.createdAt)}</span></div>}
                <Bubble m={m} />
              </div>
            )
          })}
      </div>

      {conv && !conv.phoneValid ? (
        <footer className="wa-compose wa-nophone">
          <PhoneOff size={18} aria-hidden />
          <div>
            <strong>Phone number required</strong>
            <p>Add a WhatsApp number with country code (e.g. +91 98765 43210) to this lead to message them.</p>
          </div>
          {onEditLead && <button type="button" className="btn btn-sm" onClick={onEditLead}>Edit lead</button>}
        </footer>
      ) : conv && (
        <footer className="wa-compose">
          <div className="wa-tools">
            <label className="sr-only" htmlFor="wa-template">Insert a template</label>
            <select id="wa-template" className="select wa-template" value="" onChange={(e) => applyTemplate(e.target.value)}>
              <option value="" disabled>Templates</option>
              {WHATSAPP_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <Popover label="AI follow-up" haspopup="menu" placement="up" className="btn btn-sm wa-ai"
              trigger={<><Sparkles size={14} aria-hidden /> {aiBusy ? 'Writing…' : 'AI follow-up'}</>}>
              {(close) => (
                <div role="menu" aria-label="AI follow-up">
                  {AI_ACTIONS.map((a) => (
                    <button key={a.task} role="menuitem" type="button" className="menu-item"
                      disabled={!!aiBusy || (a.needsDraft && !text.trim())}
                      title={a.needsDraft && !text.trim() ? 'Write or generate a draft first' : undefined}
                      onClick={() => { close(); runAi(a.task) }}>
                      <Sparkles size={13} aria-hidden /> {a.label}
                    </button>
                  ))}
                </div>
              )}
            </Popover>
            <span className="wa-tools-spacer" />
            {fallback && (
              <a className="btn btn-ghost btn-sm wa-open" href={fallback} target="_blank" rel="noreferrer"
                title="Opens WhatsApp on this device with the text filled in. You press Send there.">
                <ExternalLink size={13} aria-hidden /> Open in WhatsApp
              </a>
            )}
          </div>
          {aiNote && <p className="wa-note"><Sparkles size={12} aria-hidden /> {aiNote} — review and edit before sending.</p>}
          <form className="wa-input-row" onSubmit={(e) => { e.preventDefault(); send() }}>
            <label className="sr-only" htmlFor="wa-text">Message</label>
            <textarea id="wa-text" ref={inputRef} className="input wa-input" rows={Math.min(6, Math.max(2, text.split('\n').length))}
              placeholder={`Message ${conv.leadName.split(' ')[0]}…`} value={text} maxLength={4096}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send() } }} />
            <button type="submit" className="btn btn-primary wa-send" disabled={!text.trim() || sending}
              aria-label={conv.mode === 'DEMO' ? 'Send (demo — not delivered)' : 'Send via WhatsApp'}>
              <Send size={16} aria-hidden />
            </button>
          </form>
          <div className="wa-foot-meta">
            <span>{conv.mode === 'DEMO' ? 'Demo: saved to the lead timeline, not delivered.' : 'Sent from your WhatsApp Business number.'} Ctrl+Enter to send.</span>
            {conv.mode === 'DEMO' && (
              <button type="button" className="link-btn" onClick={simulateReply} title="Demo only: adds a pretend reply from the lead">
                <Reply size={12} aria-hidden /> Simulate a reply
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}

function Bubble({ m }: { m: WhatsAppMessage }) {
  const out = m.direction === 'OUTBOUND'
  const time = new Date(m.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return (
    <div className={`wa-msg ${out ? 'out' : 'in'}${m.status === 'FAILED' ? ' failed' : ''}`}>
      <p className="wa-text">{m.body}</p>
      <span className="wa-meta">
        {out && m.sentBy && <span className="wa-by">{m.sentBy.name.split(' ')[0]} ·</span>}
        {time}
        {out && <StatusMark m={m} />}
      </span>
    </div>
  )
}

/** Honest delivery state: demo messages are never shown as delivered. */
function StatusMark({ m }: { m: WhatsAppMessage }) {
  switch (m.status) {
    case 'DEMO': return <span className="wa-status demo">Demo · not delivered</span>
    case 'FAILED': return <span className="wa-status failed" title={m.error ?? undefined}>Failed</span>
    case 'SENT': return <Check size={14} className="wa-tick" aria-label="Sent" />
    case 'DELIVERED': return <CheckCheck size={14} className="wa-tick" aria-label="Delivered" />
    case 'READ': return <CheckCheck size={14} className="wa-tick read" aria-label="Read" />
    default: return null
  }
}

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}
