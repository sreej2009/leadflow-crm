import { useState } from 'react'
import { CalendarPlus, Check, Trash2 } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { FollowUp, FollowUpStatus } from '../../api/types'
import { dueLabel, shortDate } from '../../lib/format'
import { Card } from '../Card'
import { useToast } from '../Toast'
import { EmptyState, ErrorState, FollowUpBadge, Person, Skeleton } from '../ui'

const GROUPS: { status: FollowUpStatus; label: string }[] = [
  { status: 'OVERDUE', label: 'Overdue' },
  { status: 'DUE_TODAY', label: 'Due today' },
  { status: 'UPCOMING', label: 'Upcoming' },
  { status: 'COMPLETED', label: 'Completed' },
]

/**
 * Follow-ups for one lead, grouped by status on the same rail-and-marker layout as the Timeline.
 * The marker is the completion checkbox. Creating a follow-up goes through FollowUpModal
 * (via `onSchedule`), the single creation flow shared with the Lead Actions drawer.
 */
export function LeadFollowUps({ items, loading, error, onRetry, onChanged, onSchedule }: {
  items: FollowUp[] | null
  loading: boolean
  error: Error | null
  onRetry: () => void
  onChanged: () => void
  onSchedule?: () => void
}) {
  const toast = useToast()
  const [busyId, setBusyId] = useState<number | null>(null)

  async function toggle(f: FollowUp) {
    setBusyId(f.id)
    try {
      await api.setFollowUpCompleted(f.id, !f.completed)
      toast.success(f.completed ? 'Follow-up reopened' : 'Follow-up completed')
      onChanged()
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusyId(null)
    }
  }

  async function remove(f: FollowUp) {
    setBusyId(f.id)
    try {
      await api.deleteFollowUp(f.id)
      toast.success('Follow-up removed')
      onChanged()
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusyId(null)
    }
  }

  const open = items?.filter((f) => !f.completed).length ?? 0

  return (
    <Card id="lead-fu" title="Follow-ups"
      subtitle={items ? `${open} open · ${items.length - open} completed` : ' '}
      action={onSchedule && (
        <button className="btn btn-sm" onClick={onSchedule}>
          <CalendarPlus size={14} /> Schedule
        </button>
      )}>
      {error ? <ErrorState error={error} onRetry={onRetry} />
        : loading || !items ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={44} style={{ margin: '10px 0' }} />)
        : items.length === 0 ? (
          <EmptyState icon={<CalendarPlus size={20} />} title="No follow-ups scheduled"
            action={onSchedule && <button className="btn" onClick={onSchedule}>Schedule a follow-up</button>}>
            Keep this deal moving by planning the next touchpoint.
          </EmptyState>
        ) : (
          <div className="tl2-days">
            {GROUPS.map((g) => {
              const list = items.filter((f) => f.status === g.status)
              if (!list.length) return null
              return (
                <section key={g.status} className="tl2-day" aria-label={g.label}>
                  <h3 className="tl2-day-label">{g.label} <span className="num">· {list.length}</span></h3>
                  <ul className="tl2">
                    {list.map((f) => (
                      <li key={f.id} className={`tl2-item fu2 fu2-${f.status}`}>
                        <button className="tl2-marker fu2-check" role="checkbox" aria-checked={f.completed}
                          disabled={busyId === f.id} onClick={() => toggle(f)}
                          aria-label={`${f.completed ? 'Reopen' : 'Mark complete'}: ${f.title}`}
                          title={f.completed ? 'Reopen' : 'Mark complete'}>
                          {busyId === f.id ? <span className="spinner" aria-hidden /> : <Check size={14} strokeWidth={3} />}
                        </button>
                        <div className="tl2-body fu2-body">
                          <div className="fu2-main">
                            <div className="tl2-title fu2-title">{f.title}</div>
                            <div className="fu2-meta">
                              <FollowUpBadge status={f.status} />
                              <span className="num">
                                {f.completed && f.completedAt ? `Done ${shortDate(f.completedAt)}` : `${dueLabel(f.dueDate)}`}
                              </span>
                              <span aria-hidden>·</span>
                              <Person user={f.assignee} />
                            </div>
                          </div>
                          <button className="btn btn-ghost btn-icon btn-sm fu2-delete" aria-label={`Delete ${f.title}`}
                            title="Delete follow-up" disabled={busyId === f.id} onClick={() => remove(f)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}
    </Card>
  )
}
