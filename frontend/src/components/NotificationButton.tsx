import { Link } from 'react-router-dom'
import { Bell, CheckCircle2 } from 'lucide-react'
import type { FollowUp } from '../api/types'
import { dueLabel } from '../lib/format'
import { FollowUpBadge } from './ui'
import { Popover } from './Popover'

/**
 * Bell backed by real data: open follow-ups that are overdue or due today
 * (loaded once per navigation by AppShell). There is no separate notification system.
 */
export function NotificationButton({ items }: { items: FollowUp[] }) {
  const overdue = items.filter((f) => f.status === 'OVERDUE').length
  const count = items.length
  return (
    <Popover
      label={count ? `Notifications: ${count} follow-ups need attention` : 'Notifications: none'}
      className="header-icon-btn"
      panelClassName="notif-panel"
      trigger={
        <>
          <Bell size={18} aria-hidden />
          {count > 0 && <span className="header-badge" aria-hidden>{count > 9 ? '9+' : count}</span>}
        </>
      }
    >
      {(close) => (
        <>
          <div className="notif-head">
            <strong>Follow-ups needing attention</strong>
            {count > 0 && <span>{overdue} overdue · {count - overdue} due today</span>}
          </div>
          {count === 0 ? (
            <div className="notif-empty">
              <CheckCircle2 size={18} aria-hidden /> You’re all caught up.
            </div>
          ) : (
            items.slice(0, 6).map((f) => (
              <Link key={f.id} to={`/leads/${f.leadId}`} className="notif-item" onClick={close}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="notif-title">{f.title}</div>
                  <div className="notif-meta">{f.leadName} · {dueLabel(f.dueDate)}</div>
                </div>
                <FollowUpBadge status={f.status} />
              </Link>
            ))
          )}
          <div className="menu-sep" />
          <Link to="/follow-ups" className="menu-item" onClick={close}>View all follow-ups</Link>
        </>
      )}
    </Popover>
  )
}
