import { AlertTriangle, CalendarClock, CheckCircle2, Clock3, Inbox, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import type { FollowUpStatus, LeadStage, User } from '../api/types'
import { FOLLOW_UP_LABEL, STAGE_LABEL, initials } from '../lib/format'

/**
 * Base pill for any status. `tone` is a CSS class that sets colours (stage-*, fu-*).
 * Always pairs colour with text, plus an icon or dot, so status never relies on colour alone.
 */
export function StatusBadge({ tone, icon, large, children }: {
  tone: string; icon?: ReactNode; large?: boolean; children: ReactNode
}) {
  return (
    <span className={`badge ${tone}${large ? ' badge-lg' : ''}`}>
      {icon ?? <span className="badge-dot" aria-hidden />}
      {children}
    </span>
  )
}

export function StageBadge({ stage, large }: { stage: LeadStage; large?: boolean }) {
  return <StatusBadge tone={`stage-${stage}`} large={large}>{STAGE_LABEL[stage]}</StatusBadge>
}

const FU_ICON: Record<FollowUpStatus, ReactNode> = {
  OVERDUE: <AlertTriangle size={12} aria-hidden />,
  DUE_TODAY: <Clock3 size={12} aria-hidden />,
  UPCOMING: <CalendarClock size={12} aria-hidden />,
  COMPLETED: <CheckCircle2 size={12} aria-hidden />,
}

/** Status is conveyed by icon + text, not colour alone. */
export function FollowUpBadge({ status }: { status: FollowUpStatus }) {
  return <StatusBadge tone={`fu-${status}`} icon={FU_ICON[status]}>{FOLLOW_UP_LABEL[status]}</StatusBadge>
}

const AVATAR_TONES = [
  ['#3249bf', '#e0e7ff'],
  ['#067647', '#dcfae6'],
  ['#b54708', '#fef0c7'],
  ['#6941c6', '#ebe9fe'],
  ['#c11574', '#fce7f6'],
  ['#026aa2', '#e0f2fe'],
]

export function Avatar({ name, size }: { name: string; size?: 'sm' | 'lg' }) {
  const hash = [...name].reduce((h, c) => h + c.charCodeAt(0), 0)
  const [fg, bg] = AVATAR_TONES[hash % AVATAR_TONES.length]
  return (
    <span className={`avatar${size ? ` avatar-${size}` : ''}`} style={{ ['--av-fg' as string]: fg, ['--av-bg' as string]: bg }} aria-hidden>
      {initials(name)}
    </span>
  )
}

export function Person({ user, size = 'sm' }: { user: Pick<User, 'name'>; size?: 'sm' }) {
  return (
    <span className="person">
      <Avatar name={user.name} size={size} />
      <span>{user.name}</span>
    </span>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label} />
}

export function Skeleton({ w = '100%', h = 14, style }: { w?: number | string; h?: number; style?: React.CSSProperties }) {
  return <span className="skeleton" style={{ width: w, height: h, ...style }} aria-hidden />
}

export function EmptyState({ icon, title, children, action }: {
  icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode
}) {
  return (
    <div className="state">
      <div className="state-icon">{icon ?? <Inbox size={20} />}</div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="state" role="alert">
      <div className="state-icon danger"><AlertTriangle size={20} /></div>
      <h3>Couldn’t load this</h3>
      <p>{error.message}</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}><RotateCw size={14} /> Try again</button>
      )}
    </div>
  )
}
