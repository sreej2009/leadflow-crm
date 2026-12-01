import { Link } from 'react-router-dom'
import { ArrowRightLeft, CalendarClock, CalendarPlus, FolderKanban, CheckCircle2, MessageCircle, Pencil, Plus, RotateCcw, Trash2, Trophy, UserRoundCog, XCircle } from 'lucide-react'
import type { Activity } from '../api/types'
import { dateTime, timeAgo } from '../lib/format'

function iconFor(a: Activity) {
  switch (a.type) {
    case 'LEAD_CREATED': return { icon: <Plus size={14} />, tone: '' }
    case 'LEAD_UPDATED': return { icon: <Pencil size={13} />, tone: '' }
    case 'OWNER_CHANGED': return { icon: <UserRoundCog size={14} />, tone: '' }
    case 'FOLLOW_UP_CREATED': return { icon: <CalendarPlus size={14} />, tone: '' }
    case 'FOLLOW_UP_COMPLETED': return { icon: <CheckCircle2 size={14} />, tone: 'won' }
    case 'FOLLOW_UP_REOPENED': return { icon: <RotateCcw size={14} />, tone: '' }
    case 'FOLLOW_UP_UPDATED': return { icon: <CalendarClock size={14} />, tone: '' }
    case 'FOLLOW_UP_DELETED': return { icon: <Trash2 size={13} />, tone: '' }
    case 'PROJECT_CREATED': return { icon: <FolderKanban size={14} />, tone: 'won' }
    case 'WHATSAPP_SENT':
    case 'WHATSAPP_RECEIVED': return { icon: <MessageCircle size={14} />, tone: 'wa' }
    case 'STAGE_CHANGED':
      if (a.message.includes('to Won')) return { icon: <Trophy size={14} />, tone: 'won' }
      if (a.message.includes('to Lost')) return { icon: <XCircle size={14} />, tone: 'lost' }
      return { icon: <ArrowRightLeft size={14} />, tone: 'stage' }
  }
}

export function ActivityTimeline({ items, showLead }: { items: Activity[]; showLead?: boolean }) {
  return (
    <ol className="timeline">
      {items.map((a) => {
        const { icon, tone } = iconFor(a)
        return (
          <li key={a.id}>
            <span className={`tl-icon ${tone}`} aria-hidden>{icon}</span>
            <div>
              <div className="tl-text">
                {showLead && <><Link to={`/leads/${a.leadId}`}>{a.leadName}</Link> · </>}
                {a.message}
              </div>
              <div className="tl-meta">
                {a.actorName} · <time dateTime={a.createdAt} title={dateTime(a.createdAt)}>{timeAgo(a.createdAt)}</time>
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
