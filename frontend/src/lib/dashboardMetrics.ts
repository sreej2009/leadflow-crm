import type { FollowUp, Lead, LeadStage, User } from '../api/types'
import type { TrendPoint } from '../components/SalesTrendChart'
import { money, moneyCompact, parseLocalDate, todayIso } from './format'

/*
 * Dashboard figures derived from existing API data (GET /pipeline leads, GET /follow-ups, users).
 * Nothing here is estimated: every number is a count or sum over real records, and labels say
 * exactly what is measured (e.g. "value of leads added", never "revenue").
 */

const DAY = 86_400_000
const OPEN: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT']
export const isOpen = (l: Lead) => OPEN.includes(l.stage)

// ---------------------------------------------------------------- header period

export type Period = 'this_month' | 'last_month' | 'last_3_months'
export const PERIOD_LABEL: Record<Period, string> = {
  this_month: 'This month', last_month: 'Last month', last_3_months: 'Last 3 months',
}

export function periodRange(p: Period, now = new Date()) {
  const y = now.getFullYear()
  const m = now.getMonth()
  if (p === 'last_month') return { start: new Date(y, m - 1, 1), end: new Date(y, m, 1) }
  if (p === 'last_3_months') return { start: new Date(y, m - 2, 1), end: new Date(y, m + 1, 1) }
  return { start: new Date(y, m, 1), end: new Date(y, m + 1, 1) }
}

const within = (iso: string | null, r: { start: Date; end: Date }) => {
  if (!iso) return false
  const t = new Date(iso).getTime()
  return t >= r.start.getTime() && t < r.end.getTime()
}

/** Leads added and deals won inside the selected period. */
export function periodStats(leads: Lead[], p: Period) {
  const r = periodRange(p)
  const won = leads.filter((l) => l.stage === 'WON' && within(l.closedAt, r))
  return {
    added: leads.filter((l) => within(l.createdAt, r)).length,
    wonCount: won.length,
    wonValue: won.reduce((s, l) => s + l.expectedValue, 0),
  }
}

// ---------------------------------------------------------------- performance chart

export type Metric = 'pipeline' | 'new' | 'won'
export type Range = '7d' | '30d' | '3m' | '6m'
export const RANGE_LABEL: Record<Range, string> = { '7d': '7 Days', '30d': '30 Days', '3m': '3 Months', '6m': '6 Months' }
export const METRIC_LABEL: Record<Metric, string> = { pipeline: 'Pipeline value', new: 'New leads', won: 'Won value' }
export const METRIC_CAPTION: Record<Metric, string> = {
  pipeline: 'Deal value of leads added',
  new: 'Number of leads added',
  won: 'Deal value of leads closed as Won',
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const startOfWeek = (d: Date) => {
  const s = startOfDay(d)
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7)) // Monday
  return s
}

/**
 * Buckets (daily for 7/30 days, weekly for 3/6 months) plus the total for this window and for the
 * equally long window before it, so a change % can be shown honestly (both windows are complete).
 */
export function performanceSeries(leads: Lead[], metric: Metric, range: Range) {
  const daily = range === '7d' || range === '30d'
  const count = range === '7d' ? 7 : range === '30d' ? 30 : range === '3m' ? 13 : 26
  const step = daily ? DAY : 7 * DAY
  const anchor = daily ? startOfDay(new Date()) : startOfWeek(new Date())
  const first = new Date(anchor.getTime() - (count - 1) * step)
  const prevFirst = new Date(first.getTime() - count * step)

  const points: TrendPoint[] = Array.from({ length: count }, (_, i) => {
    const d = new Date(first.getTime() + i * step)
    const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    return { label, tooltipLabel: daily ? label : `Week of ${label}`, value: 0 }
  })

  let previous = 0
  for (const l of leads) {
    const iso = metric === 'won' ? (l.stage === 'WON' ? l.closedAt : null) : l.createdAt
    if (!iso) continue
    const d = new Date(iso)
    const bucketStart = daily ? startOfDay(d) : startOfWeek(d)
    const idx = Math.round((bucketStart.getTime() - first.getTime()) / step)
    const amount = metric === 'new' ? 1 : l.expectedValue
    if (idx >= 0 && idx < count) points[idx].value += amount
    else if (d >= prevFirst && d < first) previous += amount
  }
  const total = points.reduce((s, p) => s + p.value, 0)
  return {
    points,
    total,
    previous,
    changePct: previous > 0 ? Math.round(((total - previous) / previous) * 100) : null,
  }
}

export const formatMetric = (m: Metric) => (m === 'new' ? (v: number) => `${v} lead${v === 1 ? '' : 's'}` : money)
export const formatMetricAxis = (m: Metric) => (m === 'new' ? (v: number) => String(Math.round(v)) : moneyCompact)

// ---------------------------------------------------------------- pipeline overview

/** Win rate over closed deals only (Won ÷ (Won + Lost)); null when nothing has closed yet. */
export function winRate(stages: { stage: LeadStage; count: number }[]) {
  const won = stages.find((s) => s.stage === 'WON')?.count ?? 0
  const lost = stages.find((s) => s.stage === 'LOST')?.count ?? 0
  return won + lost > 0 ? { pct: Math.round((won / (won + lost)) * 100), won, closed: won + lost } : null
}

// ---------------------------------------------------------------- today's focus

export type FocusKind = 'overdue' | 'today' | 'proposal' | 'idle'
export interface FocusItem {
  key: string
  kind: FocusKind
  title: string
  name: string
  company: string
  meta: string
  to: string
}

export const IDLE_DAYS = 7
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY)
const daysFromToday = (iso: string) => Math.round((parseLocalDate(iso).getTime() - parseLocalDate(todayIso()).getTime()) / DAY)

/** Actionable items, most urgent first; a lead appears at most once. */
export function focusItems(leads: Lead[], openFollowUps: FollowUp[]) {
  const overdue = openFollowUps.filter((f) => f.status === 'OVERDUE').sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const today = openFollowUps.filter((f) => f.status === 'DUE_TODAY')
  const proposals = leads.filter((l) => l.stage === 'PROPOSAL_SENT').sort((a, b) => b.expectedValue - a.expectedValue)
  const idle = leads.filter((l) => isOpen(l) && daysSince(l.updatedAt) >= IDLE_DAYS)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))

  const seen = new Set<number>()
  const items: FocusItem[] = []
  for (const f of overdue) {
    const d = -daysFromToday(f.dueDate)
    items.push({ key: `fo${f.id}`, kind: 'overdue', title: f.title, name: f.leadName, company: f.leadCompany,
      meta: `${d} day${d === 1 ? '' : 's'} overdue`, to: `/leads/${f.leadId}` })
    seen.add(f.leadId)
  }
  for (const f of today) {
    items.push({ key: `ft${f.id}`, kind: 'today', title: f.title, name: f.leadName, company: f.leadCompany,
      meta: 'Today', to: `/leads/${f.leadId}` })
    seen.add(f.leadId)
  }
  for (const l of proposals) {
    if (seen.has(l.id)) continue
    items.push({ key: `p${l.id}`, kind: 'proposal', title: `Proposal awaiting decision · ${money(l.expectedValue)}`,
      name: l.name, company: l.company, meta: 'Proposal Sent', to: `/leads/${l.id}` })
    seen.add(l.id)
  }
  for (const l of idle) {
    if (seen.has(l.id)) continue
    const d = daysSince(l.updatedAt)
    items.push({ key: `i${l.id}`, kind: 'idle', title: 'Open lead with no updates', name: l.name, company: l.company,
      meta: `${d} days idle`, to: `/leads/${l.id}` })
  }

  return {
    items,
    counts: {
      overdue: overdue.length,
      today: today.length,
      proposals: proposals.length,
      proposalValue: proposals.reduce((s, l) => s + l.expectedValue, 0),
      idle: idle.length,
    },
  }
}

// ---------------------------------------------------------------- team / my performance

export interface MemberStats {
  user: Pick<User, 'id' | 'name' | 'role'>
  leads: number
  openCount: number
  openValue: number
  wonCount: number
  wonValue: number
  overdue: number
  dueToday: number
}

/** Per-person totals: every sales rep (even with zero leads), plus anyone who owns leads or has follow-ups assigned. */
export function teamStats(leads: Lead[], openFollowUps: FollowUp[], users: User[]): MemberStats[] {
  const rows = new Map<number, MemberStats>()
  const row = (u: Pick<User, 'id' | 'name' | 'role'>) => {
    if (!rows.has(u.id)) rows.set(u.id, { user: u, leads: 0, openCount: 0, openValue: 0, wonCount: 0, wonValue: 0, overdue: 0, dueToday: 0 })
    return rows.get(u.id)!
  }
  users.filter((u) => u.role === 'SALES_REP').forEach(row)
  for (const l of leads) {
    const r = row(l.owner)
    r.leads++
    if (isOpen(l)) { r.openCount++; r.openValue += l.expectedValue }
    if (l.stage === 'WON') { r.wonCount++; r.wonValue += l.expectedValue }
  }
  for (const f of openFollowUps) {
    if (f.status !== 'OVERDUE' && f.status !== 'DUE_TODAY') continue
    const r = row(f.assignee) // anyone with follow-ups to action gets a row (e.g. an admin assignee)
    if (f.status === 'OVERDUE') r.overdue++
    else r.dueToday++
  }
  return [...rows.values()].sort((a, b) => b.openValue - a.openValue || b.leads - a.leads)
}
