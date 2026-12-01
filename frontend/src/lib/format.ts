import type { LeadSource, LeadStage, FollowUpStatus } from '../api/types'

export const STAGES: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT', 'WON', 'LOST']

export const STAGE_LABEL: Record<LeadStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  PROPOSAL_SENT: 'Proposal Sent',
  WON: 'Won',
  LOST: 'Lost',
}

/** CSS variable for each stage's bar/accent colour (defined in index.css). */
export const STAGE_BAR: Record<LeadStage, string> = {
  NEW: 'var(--st-new-bar)',
  CONTACTED: 'var(--st-contacted-bar)',
  QUALIFIED: 'var(--st-qualified-bar)',
  PROPOSAL_SENT: 'var(--st-proposal-bar)',
  WON: 'var(--st-won-bar)',
  LOST: 'var(--st-lost-bar)',
}

export const SOURCES: LeadSource[] = ['WEBSITE', 'REFERRAL', 'COLD_CALL', 'OTHER']

export const SOURCE_LABEL: Record<LeadSource, string> = {
  WEBSITE: 'Website',
  REFERRAL: 'Referral',
  COLD_CALL: 'Cold Call',
  OTHER: 'Other',
}

export const FOLLOW_UP_LABEL: Record<FollowUpStatus, string> = {
  OVERDUE: 'Overdue',
  DUE_TODAY: 'Due today',
  UPCOMING: 'Upcoming',
  COMPLETED: 'Done',
}

// Indian rupees with Indian digit grouping (₹24,50,000) and compact lakh/crore (₹24.5L, ₹6.75Cr).
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const compactCurrency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', notation: 'compact', maximumSignificantDigits: 3,
})

export const money = (v: number) => currency.format(v ?? 0)
export const moneyCompact = (v: number) => (Math.abs(v) < 10000 ? currency.format(v) : compactCurrency.format(v))

/** Parses an ISO local date (yyyy-mm-dd) without timezone shifting. */
export function parseLocalDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayIso() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Today", "Tomorrow", "Yesterday", "3 days ago", "in 5 days" or a date. */
export function dueLabel(iso: string) {
  const due = parseLocalDate(iso)
  const today = parseLocalDate(todayIso())
  const diff = Math.round((due.getTime() - today.getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff < 0 && diff > -14) return `${-diff} days overdue`
  if (diff > 0 && diff < 7) return `In ${diff} days`
  return shortDate(due)
}

export function shortDate(d: Date | string) {
  const date = typeof d === 'string' ? new Date(d) : d
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

export function dateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function timeAgo(iso: string) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return shortDate(iso)
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
}
