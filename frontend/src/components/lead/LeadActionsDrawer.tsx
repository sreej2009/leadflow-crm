import { CalendarPlus, ChevronRight, History, Trash2, UserRoundCog, X, type LucideIcon } from 'lucide-react'
import type { Lead } from '../../api/types'
import { Drawer } from '../Drawer'
import { Person, StageBadge } from '../ui'

interface Action {
  id: string
  icon: LucideIcon
  title: string
  description: string
  onSelect: () => void
}

/**
 * Secondary lead actions in a right-side panel. Each action reuses an existing flow
 * (reassign modal, follow-up modal, timeline tab, delete confirmation). Edit lives in the page header;
 * this component only lists them.
 */
export function LeadActionsDrawer({ open, lead, isAdmin, onClose, onReassign, onFollowUp, onTimeline, onDelete }: {
  open: boolean
  lead: Lead
  isAdmin: boolean
  onClose: () => void
  onReassign: () => void
  onFollowUp: () => void
  onTimeline: () => void
  onDelete: () => void
}) {
  const actions: Action[] = [
    // Reassign is admin-only, matching the backend rule (PATCH /owner requires ADMIN).
    ...(isAdmin ? [{ id: 'reassign', icon: UserRoundCog, title: 'Reassign', description: 'Change the lead owner', onSelect: onReassign }] : []),
    { id: 'follow-up', icon: CalendarPlus, title: 'Reminder / Follow-up', description: 'Schedule the next action', onSelect: onFollowUp },
    { id: 'timeline', icon: History, title: 'Timeline', description: 'View the complete lead activity', onSelect: onTimeline },
  ]

  return (
    <Drawer open={open} onClose={onClose} labelledBy="lead-actions-title" className="drawer-actions">
      <div className="la">
        <header className="la-head">
          <div style={{ minWidth: 0 }}>
            <span className="la-eyebrow" id="lead-actions-title">Lead Actions</span>
            <h2 className="la-company">{lead.company}</h2>
            <div className="la-contact">
              <span>{lead.name}</span>
              <StageBadge stage={lead.stage} />
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close lead actions">
            <X size={18} />
          </button>
        </header>

        <div className="la-owner">
          <span className="la-owner-label">Owner</span>
          <Person user={lead.owner} />
        </div>

        <nav className="la-body" aria-label="Lead actions">
          <ul className="la-list">
            {actions.map(({ id, icon: Icon, title, description, onSelect }) => (
              <li key={id}>
                <button type="button" className="la-row" onClick={onSelect}>
                  <span className="la-icon" aria-hidden><Icon size={18} /></span>
                  <span className="la-text">
                    <span className="la-title">{title}</span>
                    <span className="la-desc">{description}</span>
                  </span>
                  <ChevronRight size={17} className="la-chevron" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section className="la-danger" aria-labelledby="danger-title">
          <h3 id="danger-title" className="la-danger-title">Danger zone</h3>
          <div className="la-danger-row">
            <div>
              <div className="la-title">Delete lead</div>
              <p className="la-desc">Permanently delete this lead, its follow-ups and its history.</p>
            </div>
            <button type="button" className="btn btn-danger-ghost btn-sm" onClick={onDelete}>
              <Trash2 size={14} /> Delete Lead
            </button>
          </div>
        </section>
      </div>
    </Drawer>
  )
}
