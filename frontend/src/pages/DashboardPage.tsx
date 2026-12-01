import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, ArrowUpRight, CalendarCheck2, CircleDollarSign, Clock3, FileText, Hourglass, Trophy, Users,
} from 'lucide-react'
import { api } from '../api/client'
import type { PipelineColumn } from '../api/types'
import { useApi } from '../lib/useApi'
import { useAuth } from '../auth/AuthContext'
import { STAGE_BAR, STAGE_LABEL, dueLabel, money, moneyCompact } from '../lib/format'
import { ActivityTimeline } from '../components/ActivityTimeline'
import { Card } from '../components/Card'
import { PageHeader } from '../components/PageHeader'
import { SalesTrendChart, type TrendPoint } from '../components/SalesTrendChart'
import { EmptyState, ErrorState, FollowUpBadge, Skeleton } from '../components/ui'

const IDLE_DAYS = 7
const WEEKS = 8

export function DashboardPage() {
  const { user } = useAuth()
  const dash = useApi(() => api.dashboard(), [])
  // The pipeline endpoint returns every visible lead; reused here for the trend and idle-lead count.
  const pipe = useApi(() => api.pipeline(), [])
  const data = dash.data
  const loading = dash.loading && !data

  const greeting = (() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })()

  const insights = useMemo(() => (pipe.data ? deriveInsights(pipe.data) : null), [pipe.data])

  return (
    <>
      <PageHeader
        title={<>{greeting}, {user?.name.split(' ')[0]} <span aria-hidden>👋</span></>}
        subtitle="Here’s what’s happening with your sales pipeline."
        actions={<Link to="/pipeline" className="btn">Open pipeline <ArrowRight size={15} /></Link>}
      />

      {dash.error ? (
        <div className="card"><ErrorState error={dash.error} onRetry={dash.reload} /></div>
      ) : (
        <>
          <section className="kpis" aria-label="Key metrics">
            <Kpi loading={loading} icon={<Users size={20} />} label="Total Leads" to="/leads"
              value={data?.totalLeads.toLocaleString('en-IN')} meta={data && `${data.openLeads} open in pipeline`} />
            <Kpi loading={loading} icon={<CircleDollarSign size={20} />} label="Open Pipeline" to="/pipeline"
              value={data && money(data.openPipelineValue)} meta="New through Proposal Sent" />
            <Kpi loading={loading} icon={<Trophy size={20} />} tone="green" label="Won This Month" to="/leads?stage=WON"
              value={data && money(data.wonValueThisMonth)}
              meta={data && `${data.wonCountThisMonth} deal${data.wonCountThisMonth === 1 ? '' : 's'} closed`} />
            <Kpi loading={loading} icon={<AlertTriangle size={20} />} tone={data && data.overdueFollowUps > 0 ? 'red' : 'amber'}
              label="Overdue Follow-ups" to="/follow-ups?tab=OVERDUE"
              value={data?.overdueFollowUps.toLocaleString('en-IN')} meta={data && `${data.dueTodayFollowUps} due today`}
              alert={!!data && data.overdueFollowUps > 0} />
          </section>

          <div className="dash-split">
            <Card id="pipeline-overview" title="Pipeline Overview" subtitle="Leads and value in each stage"
              action={<Link to="/pipeline" className="card-link">View board <ArrowRight size={14} /></Link>}>
              {loading || !data
                ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={20} style={{ margin: '10px 0' }} />)
                : <StageBars stages={data.stages} />}
            </Card>

            <Card id="sales-trend" title="Sales Trend" subtitle={`New pipeline value added per week · last ${WEEKS} weeks`}>
              {pipe.error ? <ErrorState error={pipe.error} onRetry={pipe.reload} />
                : !insights ? <Skeleton h={230} />
                : (
                  <>
                    <div className="trend-head">
                      <span className="trend-total">{money(insights.trendTotal)}</span>
                      <TrendDelta pct={insights.trendDeltaPct} />
                      <span className="muted" style={{ fontSize: 12.5 }}>last 4 weeks vs previous 4</span>
                    </div>
                    <SalesTrendChart points={insights.trend} />
                  </>
                )}
            </Card>
          </div>

          <h2 className="section-title">Today’s Focus</h2>
          <div className="focus-grid">
            <FocusCard to="/follow-ups?tab=DUE_TODAY" tone="amber" icon={<Clock3 size={20} />}
              count={data?.dueTodayFollowUps} label="Follow-ups due today"
              hint={data ? (data.overdueFollowUps ? `Plus ${data.overdueFollowUps} overdue` : 'Nothing overdue') : undefined} />
            <FocusCard to="/pipeline" tone="red" icon={<Hourglass size={20} />}
              count={insights?.idleLeads} label="Idle leads"
              hint={`Open, no activity for ${IDLE_DAYS}+ days`} />
            <FocusCard to="/leads?stage=PROPOSAL_SENT" icon={<FileText size={20} />}
              count={insights?.proposals.count} label="Proposals pending"
              hint={insights ? `${moneyCompact(insights.proposals.value)} awaiting a decision` : undefined} />
          </div>

          <div className="dash-grid">
            <Card id="recent-activity" title="Recent Activity" subtitle="Latest changes across your leads">
              {loading || !data
                ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={34} style={{ marginBottom: 12 }} />)
                : data.recentActivity.length === 0
                  ? <EmptyState title="No activity yet">Changes to leads will show up here.</EmptyState>
                  : <ActivityTimeline items={data.recentActivity} showLead />}
            </Card>

            <Card id="upcoming" title="Upcoming Follow-ups" subtitle="Overdue first, then by due date"
              action={<Link to="/follow-ups" className="card-link">All <ArrowRight size={14} /></Link>}>
              {loading || !data
                ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={40} style={{ margin: '10px 0' }} />)
                : data.upcomingFollowUps.length === 0
                  ? <EmptyState icon={<CalendarCheck2 size={20} />} title="Nothing scheduled">Schedule follow-ups from a lead’s page.</EmptyState>
                  : (
                    <ul className="fu-list">
                      {data.upcomingFollowUps.map((f) => (
                        <li key={f.id} className={`fu-row ${f.status === 'OVERDUE' ? 'overdue' : f.status === 'DUE_TODAY' ? 'today' : ''}`}>
                          <div className="fu-main">
                            <div className="fu-title">{f.title}</div>
                            <div className="fu-meta">
                              <Link to={`/leads/${f.leadId}`}>{f.leadName}</Link>
                              <span aria-hidden>·</span>
                              <span>{dueLabel(f.dueDate)}</span>
                            </div>
                          </div>
                          <FollowUpBadge status={f.status} />
                        </li>
                      ))}
                    </ul>
                  )}
            </Card>
          </div>
        </>
      )}
    </>
  )
}

/** Derives dashboard insights from the visible leads, client-side, without new API endpoints. */
function deriveInsights(columns: PipelineColumn[]) {
  const leads = columns.flatMap((c) => c.leads)
  const now = Date.now()
  const open = leads.filter((l) => l.stage !== 'WON' && l.stage !== 'LOST')

  const idleLeads = open.filter((l) => now - new Date(l.updatedAt).getTime() > IDLE_DAYS * 86_400_000).length
  const proposalCol = columns.find((c) => c.stage === 'PROPOSAL_SENT')

  // Weekly buckets (Monday start) of value for leads created in that week.
  const startOfWeek = (d: Date) => {
    const s = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    s.setDate(s.getDate() - ((s.getDay() + 6) % 7))
    return s
  }
  const thisWeek = startOfWeek(new Date())
  const trend: TrendPoint[] = Array.from({ length: WEEKS }, (_, i) => {
    const start = new Date(thisWeek)
    start.setDate(start.getDate() - (WEEKS - 1 - i) * 7)
    return { label: start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: 0 }
  })
  const firstWeek = new Date(thisWeek)
  firstWeek.setDate(firstWeek.getDate() - (WEEKS - 1) * 7)
  for (const l of leads) {
    const idx = Math.floor((startOfWeek(new Date(l.createdAt)).getTime() - firstWeek.getTime()) / (7 * 86_400_000))
    if (idx >= 0 && idx < WEEKS) trend[idx].value += l.expectedValue
  }
  const sum = (pts: TrendPoint[]) => pts.reduce((s, p) => s + p.value, 0)
  const recent = sum(trend.slice(-4))
  const previous = sum(trend.slice(0, 4))

  return {
    idleLeads,
    proposals: { count: proposalCol?.count ?? 0, value: proposalCol?.totalValue ?? 0 },
    trend,
    trendTotal: sum(trend),
    trendDeltaPct: previous === 0 ? null : Math.round(((recent - previous) / previous) * 100),
  }
}

function TrendDelta({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="trend-delta flat">New</span>
  const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'
  return (
    <span className={`trend-delta ${dir}`}>
      {pct > 0 ? '▲' : pct < 0 ? '▼' : '–'} {Math.abs(pct)}%
      <span className="sr-only">{pct > 0 ? ' increase' : pct < 0 ? ' decrease' : ' no change'}</span>
    </span>
  )
}

function Kpi({ icon, label, value, meta, loading, alert, to, tone }: {
  icon: React.ReactNode; label: string; value?: string | null; meta?: string | null | false
  loading: boolean; alert?: boolean; to: string; tone?: 'green' | 'amber' | 'red'
}) {
  return (
    <Link to={to} className={`card card-interactive kpi${alert ? ' alert-state' : ''}`}>
      <span className="kpi-top">
        <span className={`kpi-icon${tone ? ` tone-${tone}` : ''}`} aria-hidden>{icon}</span>
        <ArrowUpRight size={18} className="kpi-arrow" aria-hidden />
      </span>
      <span className="kpi-label">{label}</span>
      {loading ? <Skeleton h={32} w="65%" /> : <span className="kpi-value">{value}</span>}
      {loading ? <Skeleton h={12} w="45%" /> : <span className="kpi-meta">{meta}</span>}
    </Link>
  )
}

function FocusCard({ to, icon, count, label, hint, tone }: {
  to: string; icon: React.ReactNode; count?: number; label: string; hint?: string; tone?: 'amber' | 'red'
}) {
  return (
    <Link to={to} className="card card-interactive focus-card">
      <span className={`kpi-icon${tone ? ` tone-${tone}` : ''}`} aria-hidden>{icon}</span>
      <span className="focus-text">
        <strong>{count === undefined ? '–' : count} {label}</strong>
        <span>{hint ?? ' '}</span>
      </span>
      <ArrowRight size={16} className="kpi-arrow" aria-hidden />
    </Link>
  )
}

function StageBars({ stages }: { stages: { stage: keyof typeof STAGE_LABEL; count: number; totalValue: number }[] }) {
  const max = Math.max(1, ...stages.map((s) => s.count))
  return (
    <div className="stage-bars">
      {stages.map((s) => (
        <Link key={s.stage} to={`/leads?stage=${s.stage}`} className="stage-row"
          aria-label={`${STAGE_LABEL[s.stage]}: ${s.count} leads, ${money(s.totalValue)}`}>
          <span className="name"><span className="swatch" style={{ background: STAGE_BAR[s.stage] }} />{STAGE_LABEL[s.stage]}</span>
          <span className="bar-track"><span className="bar-fill" style={{ display: 'block', width: `${(s.count / max) * 100}%`, background: STAGE_BAR[s.stage] }} /></span>
          <span className="count">{s.count}</span>
          <span className="value">{moneyCompact(s.totalValue)}</span>
        </Link>
      ))}
    </div>
  )
}
