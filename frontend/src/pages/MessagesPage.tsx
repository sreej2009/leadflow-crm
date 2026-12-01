import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, FolderKanban, MessagesSquare, Search, Send, Users, X } from 'lucide-react'
import { api, type ApiError } from '../api/client'
import type { ChatCard, ChatConversation, ChatMessage } from '../api/types'
import { CHAT_READ_EVENT } from '../lib/chat'
import { money } from '../lib/format'
import { ROLE_TITLE } from '../lib/user'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { Avatar, EmptyState, ErrorState, Skeleton } from '../components/ui'

const LIST_POLL_MS = 10_000
const THREAD_POLL_MS = 4_000

/** Runs `fn` now and every `ms` while the tab is visible. */
function usePolling(fn: () => void, ms: number) {
  const ref = useRef(fn)
  useEffect(() => { ref.current = fn })
  useEffect(() => {
    ref.current()
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') ref.current() }, ms)
    return () => window.clearInterval(id)
  }, [ms])
}

/**
 * Internal team chat: LeadFlow users talking to each other (not customers — that's WhatsApp on a lead).
 * Desktop: conversation list + thread side by side. Mobile: the list, then the thread full-width with a
 * back button. REST + polling keeps it simple; the server scopes everything to the signed-in user.
 */
export function MessagesPage() {
  const { userId } = useParams()
  const selected = userId ? Number(userId) : null
  const [convs, setConvs] = useState<ChatConversation[] | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [q, setQ] = useState('')

  const loadList = useCallback(() => {
    api.chatConversations().then((c) => { setConvs(c); setError(null) }).catch(setError)
  }, [])
  usePolling(loadList, LIST_POLL_MS)

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (convs ?? []).filter((c) => !needle || c.user.name.toLowerCase().includes(needle) || c.user.email.includes(needle))
  }, [convs, q])
  const partner = convs?.find((c) => c.user.id === selected) ?? null

  return (
    <>
      <div className="messages-header">
        <PageHeader title="Messages" subtitle="Team chat with your LeadFlow colleagues. To message a customer, use WhatsApp on their lead." />
      </div>
      <div className={`chat-layout card${selected ? ' has-thread' : ''}`}>
        <aside className="chat-list" aria-label="Conversations">
          <div className="chat-search input-affix">
            <Search size={15} aria-hidden />
            <label htmlFor="chat-search" className="sr-only">Search teammates</label>
            <input id="chat-search" className="input" placeholder="Search teammates…" value={q} onChange={(e) => setQ(e.target.value)} />
            {q && <button type="button" className="search-clear" onClick={() => setQ('')} aria-label="Clear search"><X size={14} /></button>}
          </div>
          <div className="chat-list-scroll">
            {error && !convs ? <ErrorState error={error} onRetry={loadList} />
              : !convs ? Array.from({ length: 3 }, (_, i) => <div key={i} className="chat-item"><Skeleton h={40} /></div>)
              : visible.length === 0 ? <p className="chat-list-empty">{q ? 'No teammates match.' : 'No teammates yet.'}</p>
              : visible.map((c) => <ConversationItem key={c.user.id} c={c} active={c.user.id === selected} />)}
          </div>
        </aside>
        <section className="chat-thread" aria-label="Conversation">
          {selected === null ? (
            <div className="chat-placeholder">
              <EmptyState icon={<MessagesSquare size={20} />} title="Select a conversation">
                Chat with teammates and share leads or projects from their pages with “Share in Chat”.
              </EmptyState>
            </div>
          ) : convs && !partner ? (
            <div className="chat-placeholder">
              <EmptyState icon={<Users size={20} />} title="Conversation not found"
                action={<Link to="/messages" className="btn">All conversations</Link>}>
                That teammate doesn’t exist.
              </EmptyState>
            </div>
          ) : (
            <Thread key={selected} partnerId={selected} partner={partner} onActivity={loadList} />
          )}
        </section>
      </div>
    </>
  )
}

function ConversationItem({ c, active }: { c: ChatConversation; active: boolean }) {
  const last = c.lastMessage
  const preview = !last ? 'No messages yet'
    : `${last.mine ? 'You: ' : ''}${last.card ? `Shared ${last.card.type === 'LEAD' ? 'lead' : 'project'} · ${last.card.company}` : last.body}`
  return (
    <Link to={`/messages/${c.user.id}`} className={`chat-item${active ? ' active' : ''}${c.unread ? ' unread' : ''}`}
      aria-current={active ? 'page' : undefined}>
      <span className="chat-avatar"><Avatar name={c.user.name} />{c.active && <span className="presence" aria-label="Active now" />}</span>
      <span className="chat-item-main">
        <span className="chat-item-top">
          <strong>{c.user.name}</strong>
          {last && <time dateTime={last.createdAt}>{listTime(last.createdAt)}</time>}
        </span>
        <span className="chat-item-bottom">
          <span className="chat-preview">{preview}</span>
          {c.unread > 0 && <span className="chat-unread" aria-label={`${c.unread} unread`}>{c.unread}</span>}
        </span>
      </span>
    </Link>
  )
}

function Thread({ partnerId, partner, onActivity }: { partnerId: number; partner: ChatConversation | null; onActivity: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  const load = useCallback(() => {
    api.chatThread(partnerId).then((list) => {
      setMessages(list)
      setError(null)
      // Mark incoming messages read once they are on screen.
      if (list.some((m) => !m.mine && !m.readAt)) {
        api.chatMarkRead(partnerId).then(() => { onActivity(); window.dispatchEvent(new Event(CHAT_READ_EVENT)) }).catch(() => {})
      }
    }).catch(setError)
  }, [partnerId, onActivity])
  usePolling(load, THREAD_POLL_MS)

  // Follow new messages unless the user scrolled up to read older ones.
  useEffect(() => {
    const el = scrollRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages])

  async function send() {
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    try {
      const m = await api.chatSend(partnerId, body)
      setMessages((list) => [...(list ?? []), m])
      setText('')
      stick.current = true
      onActivity()
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setSending(false)
    }
  }

  const name = partner?.user.name ?? 'Teammate'
  return (
    <>
      <header className="chat-head">
        <button type="button" className="btn btn-ghost btn-icon chat-back" onClick={() => navigate('/messages')} aria-label="Back to conversations">
          <ArrowLeft size={18} />
        </button>
        <span className="chat-avatar"><Avatar name={name} />{partner?.active && <span className="presence" aria-hidden />}</span>
        <div className="chat-head-text">
          <h2>{name}</h2>
          <p>{partner ? <>{ROLE_TITLE[partner.user.role]} · {partner.active ? <span className="presence-text">Active now</span> : 'Team member'}</> : ' '}</p>
        </div>
        <span className="chat-scope" title="Only you and this teammate can see this conversation">Internal</span>
      </header>

      <div className="chat-scroll" ref={scrollRef} aria-live="polite"
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}>
        {error && !messages ? <ErrorState error={error} onRetry={load} />
          : !messages ? <div className="wa-loading"><Skeleton h={36} w="60%" /><Skeleton h={36} w="45%" style={{ marginLeft: 'auto' }} /></div>
          : messages.length === 0 ? (
            <div className="chat-empty">
              <Avatar name={name} size="lg" />
              <p>This is the start of your conversation with <strong>{name}</strong>.</p>
              <span>Messages here are only visible to the two of you.</span>
            </div>
          ) : messages.map((m, i) => {
            const prev = messages[i - 1]
            const showDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString()
            return (
              <div key={m.id}>
                {showDay && <div className="wa-day"><span>{dayLabel(m.createdAt)}</span></div>}
                <div className={`chat-msg ${m.mine ? 'mine' : 'theirs'}`}>
                  {m.card && <SharedCard card={m.card} />}
                  {m.body && <p className="chat-text">{m.body}</p>}
                  <span className="chat-meta">
                    {new Date(m.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                    {m.mine && i === messages.length - 1 && <span> · {m.readAt ? 'Seen' : 'Sent'}</span>}
                  </span>
                </div>
              </div>
            )
          })}
      </div>

      <form className="chat-compose" onSubmit={(e) => { e.preventDefault(); send() }}>
        <label htmlFor="chat-input" className="sr-only">Message {name}</label>
        <textarea id="chat-input" className="input chat-input" rows={1} maxLength={2000} placeholder={`Message ${name.split(' ')[0]}…`}
          value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
        <button type="submit" className="btn btn-primary chat-send" disabled={!text.trim() || sending} aria-label="Send message">
          <Send size={16} aria-hidden />
        </button>
      </form>
    </>
  )
}

/** A lead or project shared into the conversation. Opening it goes through the normal permission checks. */
function SharedCard({ card }: { card: ChatCard }) {
  const isLead = card.type === 'LEAD'
  const to = isLead ? `/leads/${card.leadId}` : `/projects#project-${card.refId}`
  const pct = card.total ? Math.round(((card.done ?? 0) / card.total) * 100) : 0
  return (
    <Link to={to} className="shared-card" aria-label={`Open ${isLead ? 'lead' : 'project'} ${card.company}`}>
      <span className="shared-card-kind">{isLead ? <Users size={12} aria-hidden /> : <FolderKanban size={12} aria-hidden />} {isLead ? 'Lead' : 'Project'}</span>
      <strong className="shared-card-title">{isLead ? card.company : card.title}</strong>
      {isLead && <span className="shared-card-sub">{card.title}</span>}
      <span className="shared-card-facts">
        <span className="shared-card-status">{card.status}</span>
        {card.value !== null && <span className="num">{money(card.value)}</span>}
      </span>
      {!isLead && card.total ? (
        <span className="shared-card-progress">
          <span className="mini-bar" aria-hidden><span style={{ width: `${pct}%` }} /></span> {card.done} of {card.total} tasks
        </span>
      ) : null}
      <span className="shared-card-foot">Owner: {card.ownerName} <ArrowRight size={13} aria-hidden /></span>
    </Link>
  )
}

function listTime(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  const diffDays = (now.getTime() - d.getTime()) / 86_400_000
  if (diffDays < 6) return d.toLocaleDateString('en-US', { weekday: 'short' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}
