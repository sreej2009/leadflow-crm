import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, ArrowUpRight, CalendarCheck2, Clock3, FileText, Hourglass,
  PartyPopper,
} from 'lucide-react'
import { api } from '../api/client'
import type { StageSummary } from '../api/types'
import { useApi } from '../lib/useApi'
import { useAuth } from '../auth/AuthContext'
import { useUsers } from '../lib/useUsers'
import { STAGE_BAR, STAGE_LABEL, dueLabel, money, moneyCompact } from '../lib/format'
import {
  IDLE_DAYS, METRIC_CAPTION, METRIC_LABEL, PERIOD_LABEL, RANGE_LABEL, focusItems, formatMetric, formatMetricAxis,
  performanceSeries, periodStats, teamStats, winRate, type FocusKind, type Metric, type Period, type Range,
} from '../lib/dashboardMetrics'
import { ActivityTimeline } from '../components/ActivityTimeline'
import { Card } from '../components/Card'
import { PageHeader } from '../components/PageHeader'
import { SalesTrendChart } from '../components/SalesTrendChart'
import { Avatar, EmptyState, ErrorState, FollowUpBadge, Skeleton } from '../components/ui'

const FOCUS_LIMIT = 7

export function DashboardPage() {
  const { user, isAdmin } = useAuth()
  const users = useUsers()
  const [period, setPeriod] = useState<Period>('this_month')
  const [range, setRange] = useState<Range>('30d')
  const [metric, setMetric] = useState<Metric>('pipeline')

  // Existing endpoints only: summary, every visible lead (with dates/values), open follow-ups.
  const dash = useApi(() => api.dashboard(), [])
  const pipe = useApi(() => api.pipeline(), [])
  const fus = useApi(() => api.followUps(), [])
  const data = dash.data
  const leads = useMemo(() => pipe.data?.flatMap((c) => c.leads) ?? null, [pipe.data])

  const greeting = (() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })()

  const stats = useMemo(() => (leads ? periodStats(leads, period) : null), [leads, period])
  const lastMonth = useMemo(() => (leads ? periodStats(leads, 'last_month') : null), [leads])
  const newPerDay = useMemo(() => (leads ? performanceSeries(leads, 'new', '30d').points.map((p) => p.value) : null), [leads])
  const hasWon = !!leads?.some((l) => l.stage === 'WON' && l.closedAt)
  const activeMetric: Metric = metric === 'won' && !hasWon ? 'pipeline' : metric
  const series = useMemo(() => (leads ? performanceSeries(leads, activeMetric, range) : null), [leads, activeMetric, range])
  const focus = useMemo(() => (leads && fus.data ? focusItems(leads, fus.data) : null), [leads, fus.data])
  const team = useMemo(() => (leads && fus.data ? teamStats(leads, fus.data, users) : null), [leads, fus.data, users])
  const mine = team?.find((r) => r.user.id === user?.id)

  const firstName = user?.name.split(' ')[0]

  return (
    <>
      <PageHeader
        title={<>{greeting}, {firstName} <span aria-hidden>👋</span></>}
        subtitle={isAdmin ? 'Here’s how the sales team is tracking.' : 'Here’s where your pipeline stands today.'}
        actions={<>
          <label className="sr-only" htmlFor="dash-period">Reporting period</label>
          <select id="dash-period" className="select dash-period" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => <option key={p} value={p}>{PERIOD_LABEL[p]}</option>)}
          </select>
          <Link to="/pipeline" className="btn">Open Pipeline <ArrowRight size={15} /></Link>
        </>}
      />

      {dash.error ? <div className="card"><ErrorState error={dash.error} onRetry={dash.reload} /></div> : (
        <>
          {/* 1. Current business position */}
          <section className="card metric-strip" aria-label="Key metrics">
            <Metric to="/leads" label="Total leads" value={data?.totalLeads.toLocaleString('en-IN')}
              foot={stats && (
                <>
                  <span><strong>+{stats.added}</strong> {PERIOD_LABEL[period].toLowerCase()}</span>
                  {newPerDay && <Sparkline values={newPerDay} label="Leads added per day, last 30 days" />}
                </>
              )} />
            <Metric to="/pipeline" label="Open pipeline" value={data && money(data.openPipelineValue)}
              foot={data && (
                <>
                  <span>{data.openLeads} open lead{data.openLeads === 1 ? '' : 's'}</span>
                  <StageMix stages={data.stages} />
                </>
              )} />
            <Metric to="/leads?stage=WON" label={`Won · ${PERIOD_LABEL[period].toLowerCase()}`} value={stats && money(stats.wonValue)}
              foot={stats && (
                <span>
                  {stats.wonCount} deal{stats.wonCount === 1 ? '' : 's'}
                  {period === 'this_month' && lastMonth && <span className="metric-vs"> · {money(lastMonth.wonValue)} last month</span>}
                </span>
              )} />
            <Metric to="/follow-ups?tab=OVERDUE" label="Overdue follow-ups" value={data?.overdueFollowUps.toLocaleString('en-IN')}
              danger={!!data && data.overdueFollowUps > 0}
              foot={data && <span>{data.dueTodayFollowUps} more due today</span>} />
          </section>

          {/* 2. What needs attention today  |  pipeline shape */}
          <div className="dash-row dash-row-focus">
            <section className="card focus-card2" aria-labelledby="focus-title">
              <div className="card-header">
                <div>
                  <h2 className="card-title" id="focus-title">Today’s Focus</h2>
                  <p className="card-subtitle">What needs your attention, most urgent first</p>
                </div>
                <Link to="/follow-ups" className="card-link">All follow-ups <ArrowRight size={14} /></Link>
              </div>
              <div className="focus-summary" aria-label="Focus summary">
                <FocusStat kind="overdue" label="Overdue" value={focus?.counts.overdue} to="/follow-ups?tab=OVERDUE" />
                <FocusStat kind="today" label="Due today" value={focus?.counts.today} to="/follow-ups?tab=DUE_TODAY" />
                <FocusStat kind="proposal" label="Proposals" value={focus?.counts.proposals}
                  hint={focus && focus.counts.proposals > 0 ? `${moneyCompact(focus.counts.proposalValue)} pending` : undefined}
                  to="/leads?stage=PROPOSAL_SENT" />
                <FocusStat kind="idle" label={`Idle ${IDLE_DAYS}+ days`} value={focus?.counts.idle} to="/pipeline" />
              </div>
              <div className="card-body focus-body">
                {fus.error || pipe.error ? <ErrorState error={(fus.error ?? pipe.error)!} onRetry={() => { fus.reload(); pipe.reload() }} />
                  : !focus ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={46} style={{ margin: '8px 0' }} />)
                  : focus.items.length === 0 ? (
                    <EmptyState icon={<PartyPopper size={20} />} title="You’re all caught up">
                      No overdue or due-today follow-ups, pending proposals or idle leads.
                    </EmptyState>
                  ) : (
                    <>
                      <ul className="focus-list">
                        {focus.items.slice(0, FOCUS_LIMIT).map((it) => (
                          <li key={it.key}>
                            <Link to={it.to} className={`focus-item fk-${it.kind}`}>
                              <span className="focus-icon" aria-hidden>{FOCUS_ICON[it.kind]}</span>
                              <span className="focus-main">
                                <span className="focus-kind">{FOCUS_KIND[it.kind]}</span>
                                <span className="focus-title">{it.title}</span>
                                <span className="focus-who">{it.name} · {it.company}</span>
                              </span>
                              <span className="focus-meta">{it.meta}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                      {focus.items.length > FOCUS_LIMIT && (
                        <p className="focus-more">+{focus.items.length - FOCUS_LIMIT} more · <Link to="/follow-ups" className="card-link">View follow-ups</Link></p>
                      )}
                    </>
                  )}
              </div>
            </section>

            <Card id="pipeline-overview" title="Pipeline Overview" subtitle="Leads and deal value by stage">
              {!data ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={26} style={{ margin: '9px 0' }} />) : (
                <PipelineOverview stages={data.stages} />
              )}
            </Card>
          </div>

          {/* 3. Pipeline performance  |  what's next */}
          <div className="dash-row">
            <section className="card" aria-labelledby="perf-title">
              <div className="card-header perf-head">
                <div>
                  <h2 className="card-title" id="perf-title">Sales Performance</h2>
                  <p className="card-subtitle">{METRIC_CAPTION[activeMetric]} · {RANGE_LABEL[range].toLowerCase()}</p>
                </div>
                <div className="seg" role="radiogroup" aria-label="Time range">
                  {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
                    <button key={r} type="button" role="radio" aria-checked={range === r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
                      {r === '7d' ? '7D' : r === '30d' ? '30D' : r === '3m' ? '3M' : '6M'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="card-body">
                <div className="metric-tabs" role="tablist" aria-label="Metric">
                  {(['pipeline', 'new', 'won'] as Metric[]).filter((m) => m !== 'won' || hasWon).map((m) => (
                    <button key={m} type="button" role="tab" aria-selected={activeMetric === m} onClick={() => setMetric(m)}>
                      {METRIC_LABEL[m]}
                    </button>
                  ))}
                </div>
                {pipe.error ? <ErrorState error={pipe.error} onRetry={pipe.reload} />
                  : !series ? <Skeleton h={250} /> : (
                    <>
                      <div className="trend-head">
                        <span className="trend-total">{formatMetric(activeMetric)(series.total)}</span>
                        {series.changePct !== null ? (
                          <span className={`trend-delta ${series.changePct > 0 ? 'up' : series.changePct < 0 ? 'down' : 'flat'}`}>
                            {series.changePct > 0 ? '▲' : series.changePct < 0 ? '▼' : '–'} {Math.abs(series.changePct)}%
                          </span>
                        ) : null}
                        <span className="muted" style={{ fontSize: 12.5 }}>
                          {series.changePct !== null ? `vs previous ${RANGE_LABEL[range].toLowerCase()}` : 'no data in the previous period to compare'}
                        </span>
                      </div>
                      <SalesTrendChart points={series.points} format={formatMetric(activeMetric)}
                        axisFormat={formatMetricAxis(activeMetric)} caption={METRIC_CAPTION[activeMetric]} />
                    </>
                  )}
              </div>
            </section>

            <Card id="upcoming" title="Upcoming Follow-ups" subtitle="Overdue first, then by due date"
              action={<Link to="/follow-ups" className="card-link">View all <ArrowRight size={14} /></Link>}>
              {!data ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={42} style={{ margin: '8px 0' }} />)
                : data.upcomingFollowUps.length === 0
                  ? <EmptyState icon={<CalendarCheck2 size={20} />} title="Nothing scheduled">Schedule follow-ups from a lead’s page.</EmptyState>
                  : (
                    <ul className="up-list">
                      {data.upcomingFollowUps.slice(0, 6).map((f) => (
                        <li key={f.id}>
                          <Link to={`/leads/${f.leadId}`} className={`up-item st-${f.status}`}>
                            <span className="up-main">
                              <span className="up-title">{f.title}</span>
                              <span className="up-who">{f.leadName} · {f.leadCompany}</span>
                            </span>
                            <span className="up-side">
                              <FollowUpBadge status={f.status} />
                              <span className="up-date num">{dueLabel(f.dueDate)}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
            </Card>
          </div>

          {/* 4. People  |  what happened recently */}
          <div className="dash-row">
            {isAdmin ? (
              <Card id="team" title="Team Performance" subtitle="Per owner, from current leads and follow-ups" bodyless>
                {!team ? <div className="card-body"><Skeleton h={140} /></div> : team.length === 0 ? (
                  <EmptyState title="No sales reps yet" />
                ) : (
                  <div className="table-wrap">
                    <table className="table team-table">
                      <thead>
                        <tr>
                          <th>Owner</th>
                          <th className="right">Leads</th>
                          <th className="right">Open pipeline</th>
                          <th className="right">Won</th>
                          <th className="right">Follow-ups</th>
                        </tr>
                      </thead>
                      <tbody>
                        {team.map((r) => (
                          <tr key={r.user.id}>
                            <td>
                              <span className="team-person">
                                <Avatar name={r.user.name} />
                                <span><strong>{r.user.name}</strong><small>{r.user.role === 'ADMIN' ? 'Admin' : 'Sales rep'}</small></span>
                              </span>
                            </td>
                            <td className="right num" data-label="Leads">{r.leads}<small> · {r.openCount} open</small></td>
                            <td className="right num" data-label="Open pipeline"><strong>{money(r.openValue)}</strong></td>
                            <td className="right num" data-label="Won">{r.wonCount}<small> · {money(r.wonValue)}</small></td>
                            <td className="right" data-label="Follow-ups">
                              <span className="team-fu">
                                {r.overdue > 0 && <span className="team-chip overdue"><AlertTriangle size={11} aria-hidden /> {r.overdue} overdue</span>}
                                {r.dueToday > 0 && <span className="team-chip today"><Clock3 size={11} aria-hidden /> {r.dueToday} today</span>}
                                {r.overdue === 0 && r.dueToday === 0 && <span className="muted">—</span>}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            ) : (
              <Card id="mine" title="My Performance" subtitle="From your current leads and follow-ups">
                {!team ? <Skeleton h={120} /> : (
                  <div className="my-stats">
                    <MyStat label="Leads owned" value={String(mine?.leads ?? 0)} sub={`${mine?.openCount ?? 0} open`} />
                    <MyStat label="Open pipeline" value={money(mine?.openValue ?? 0)} />
                    <MyStat label="Won (all time)" value={money(mine?.wonValue ?? 0)} sub={`${mine?.wonCount ?? 0} deal${mine?.wonCount === 1 ? '' : 's'}`} />
                    <MyStat label="Follow-ups assigned to you" value={String((mine?.overdue ?? 0) + (mine?.dueToday ?? 0))}
                      sub={`${mine?.overdue ?? 0} overdue · ${mine?.dueToday ?? 0} today`} tone={(mine?.overdue ?? 0) > 0 ? 'red' : undefined} />
                  </div>
                )}
              </Card>
            )}

            <Card id="recent-activity" title="Recent Activity" subtitle="Latest changes to your leads">
              {!data ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={34} style={{ marginBottom: 12 }} />)
                : data.recentActivity.length === 0
                  ? <EmptyState title="No activity yet">Changes to leads will show up here.</EmptyState>
                  : <div className="recent-compact"><ActivityTimeline items={data.recentActivity.slice(0, 6)} showLead /></div>}
            </Card>
          </div>
        </>
      )}
    </>
  )
}

const FOCUS_ICON: Record<FocusKind, ReactNode> = {
  overdue: <AlertTriangle size={16} />,
  today: <Clock3 size={16} />,
  proposal: <FileText size={16} />,
  idle: <Hourglass size={16} />,
}
const FOCUS_KIND: Record<FocusKind, string> = {
  overdue: 'Overdue', today: 'Due today', proposal: 'Pending proposal', idle: 'Idle lead',
}

function FocusStat({ kind, label, value, hint, to }: { kind: FocusKind; label: string; value?: number; hint?: string; to: string }) {
  return (
    <Link to={to} className={`focus-stat fk-${kind}${value ? ' has' : ''}`}>
      <span className="focus-icon" aria-hidden>{FOCUS_ICON[kind]}</span>
      <span>
        <strong className="num">{value === undefined ? '–' : value}</strong>
        <small>{label}{hint ? ` · ${hint}` : ''}</small>
      </span>
    </Link>
  )
}

/** One cell of the metric strip: label, figure, and a single line of real supporting context. */
function Metric({ to, label, value, foot, danger }: {
  to: string; label: string; value?: string | null; foot?: ReactNode; danger?: boolean
}) {
  const loading = value === undefined || value === null
  return (
    <Link to={to} className={`metric${danger ? ' is-danger' : ''}`}>
      <span className="metric-label">{label}<ArrowUpRight size={14} className="metric-go" aria-hidden /></span>
      {loading ? <Skeleton h={30} w="60%" /> : <span className="metric-value num">{value}</span>}
      <span className="metric-foot">{loading ? <Skeleton h={12} w="50%" /> : foot}</span>
    </Link>
  )
}

/** Minimal inline trend line (no axes): shape only, the number lives next to it. */
function Sparkline({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values)
  const w = 72
  const h = 22
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`)
  return (
    <svg className="sparkline" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <polyline points={pts.join(' ')} fill="none" />
    </svg>
  )
}

/** How open pipeline value splits across the open stages. */
function StageMix({ stages }: { stages: StageSummary[] }) {
  const open = stages.filter((s) => s.stage !== 'WON' && s.stage !== 'LOST' && s.totalValue > 0)
  const total = open.reduce((s, x) => s + x.totalValue, 0)
  if (!total) return null
  return (
    <span className="stage-mix" role="img"
      aria-label={open.map((s) => `${STAGE_LABEL[s.stage]} ${Math.round((s.totalValue / total) * 100)}%`).join(', ')}>
      {open.map((s) => (
        <span key={s.stage} title={`${STAGE_LABEL[s.stage]} · ${money(s.totalValue)}`}
          style={{ width: `${(s.totalValue / total) * 100}%`, background: STAGE_BAR[s.stage] }} />
      ))}
    </span>
  )
}

function PipelineOverview({ stages }: { stages: StageSummary[] }) {
  const max = Math.max(1, ...stages.map((s) => s.count))
  const total = stages.reduce((s, x) => s + x.count, 0)
  const rate = winRate(stages)
  return (
    <>
      <div className="po-list">
        {stages.map((s) => (
          <Link key={s.stage} to={`/leads?stage=${s.stage}`} className="po-row"
            aria-label={`${STAGE_LABEL[s.stage]}: ${s.count} leads, ${money(s.totalValue)}`}>
            <span className="po-name"><span className="po-swatch" style={{ background: STAGE_BAR[s.stage] }} />{STAGE_LABEL[s.stage]}</span>
            <span className="po-figs"><strong className="num">{s.count}</strong><span className="num">{moneyCompact(s.totalValue)}</span></span>
            <span className="po-track"><span style={{ width: `${(s.count / max) * 100}%`, background: STAGE_BAR[s.stage] }} /></span>
          </Link>
        ))}
      </div>
      <div className="po-foot">
        {rate
          ? <span title="Won ÷ (Won + Lost)"><strong className="num">{rate.pct}%</strong> win rate <span className="muted">· {rate.won} of {rate.closed} closed deals · {total} leads total</span></span>
          : <span className="muted">No closed deals yet · {total} leads total</span>}
        <Link to="/pipeline" className="card-link">View Pipeline <ArrowRight size={14} /></Link>
      </div>
    </>
  )
}

function MyStat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'red' }) {
  return (
    <div className={`my-stat${tone ? ` tone-${tone}` : ''}`}>
      <span className="my-stat-label">{label}</span>
      <strong className="num">{value}</strong>
      {sub && <span className="my-stat-sub">{sub}</span>}
    </div>
  )
}
