import {
  ArrowRight, ArrowRightLeft, CalendarClock, CalendarPlus, FolderKanban, CheckCircle2, Pencil, Plus, Reply, RotateCcw, Send, Trash2, Trophy,
  UserRoundCog, XCircle,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Activity } from '../../api/types'
import { groupByDay, toTimelineEvent, type EventKind, type TimelineEvent } from '../../lib/timeline'
import { dateTime } from '../../lib/format'

const ICON: Record<EventKind, ReactNode> = {
  created: <Plus size={14} />,
  stage: <ArrowRightLeft size={14} />,
  won: <Trophy size={14} />,
  lost: <XCircle size={14} />,
  edit: <Pencil size={13} />,
  owner: <UserRoundCog size={14} />,
  'fu-created': <CalendarPlus size={14} />,
  'fu-completed': <CheckCircle2 size={14} />,
  'fu-reopened': <RotateCcw size={13} />,
  'fu-updated': <CalendarClock size={14} />,
  'fu-deleted': <Trash2 size={13} />,
  project: <FolderKanban size={14} />,
  'wa-out': <Send size={13} />,
  'wa-in': <Reply size={14} />,
}

/**
 * Vertical audit timeline for one lead: day headings, a connecting rail and a marker per event.
 * Newest first (the API's order). `limit` renders a compact preview (no day headings).
 */
export function LeadTimeline({ activities, limit }: { activities: Activity[]; limit?: number }) {
  const events = activities.map(toTimelineEvent)
  if (limit) {
    return <ol className="tl2 tl2-compact">{events.slice(0, limit).map((e) => <EventRow key={e.id} e={e} withDate />)}</ol>
  }
  return (
    <div className="tl2-days">
      {groupByDay(events).map((g) => (
        <section key={g.label} className="tl2-day" aria-label={g.label}>
          <h3 className="tl2-day-label">{g.label}</h3>
          <ol className="tl2">{g.events.map((e) => <EventRow key={e.id} e={e} />)}</ol>
        </section>
      ))}
    </div>
  )
}

function Value({ v, kind }: { v: string | null; kind: 'from' | 'to' }) {
  return v === null || v === ''
    ? <span className={`tl2-val ${kind} empty`}>empty</span>
    : <span className={`tl2-val ${kind}`}>{v}</span>
}

/** Under a day heading only the time is needed; the compact preview has no headings, so it shows the date too. */
function EventRow({ e, withDate }: { e: TimelineEvent; withDate?: boolean }) {
  const d = new Date(e.at)
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  const when = withDate ? `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${time}` : time
  return (
    <li className={`tl2-item tl2-${e.kind}`}>
      <span className="tl2-marker" aria-hidden>{ICON[e.kind]}</span>
      <div className="tl2-body">
        <div className="tl2-title">{e.title}</div>
        {e.change && (
          <div className="tl2-change">
            {e.change.label && <span className="tl2-change-label">{e.change.label}</span>}
            <span className="tl2-val from">{e.change.from}</span>
            <ArrowRight size={13} aria-label="to" />
            <span className="tl2-val to">{e.change.to}</span>
          </div>
        )}
        {e.changes && (
          <dl className="tl2-changes">
            {e.changes.map((c) => (
              <div key={c.field} className="tl2-change-row">
                <dt>{c.label}</dt>
                <dd>
                  <Value v={c.from} kind="from" />
                  <ArrowRight size={13} aria-label="changed to" className="tl2-arrow" />
                  <Value v={c.to} kind="to" />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {e.detail && <p className="tl2-detail">{e.detail}</p>}
        {e.notes.length > 0 && <p className="tl2-notes">{e.notes.join(' · ')}</p>}
        <p className="tl2-meta">
          by {e.actor} · <time dateTime={e.at} title={dateTime(e.at)}>{when}</time>
        </p>
      </div>
    </li>
  )
}
