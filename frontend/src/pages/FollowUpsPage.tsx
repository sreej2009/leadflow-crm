import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, CalendarCheck2, CalendarClock, CalendarDays, Check, CheckCircle2,
  Clock3, ExternalLink, ListChecks, MessageCircle, MoreHorizontal, Pencil, PartyPopper, Plus, RotateCcw, Search, SearchX, Trash2,
  UserRoundCog, X,
} from 'lucide-react'
import { hasWhatsAppNumber } from '../lib/whatsapp'
import { WhatsAppDrawer } from '../components/whatsapp/WhatsAppDrawer'
import { api } from '../api/client'
import type { ApiError } from '../api/client'
import type { FollowUp, FollowUpStatus } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../lib/useApi'
import { useUsers } from '../lib/useUsers'
import { parseLocalDate, todayIso } from '../lib/format'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { ConfirmDialog } from '../components/Modal'
import { Popover } from '../components/Popover'
import { useToast } from '../components/Toast'
import { EmptyState, ErrorState, FollowUpBadge, Person, Skeleton } from '../components/ui'
import { FollowUpModal, type FollowUpModalMode } from '../components/lead/FollowUpModal'

type Tab = 'ALL' | FollowUpStatus
type DateFilter = '' | 'overdue' | 'today' | 'tomorrow' | 'week' | 'custom'

const PAGE_SIZE = 25

const TABS: { id: Tab; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'DUE_TODAY', label: 'Today' },
  { id: 'UPCOMING', label: 'Upcoming' },
  { id: 'COMPLETED', label: 'Completed' },
]

const GROUPS: { status: FollowUpStatus; title: string; hint: string }[] = [
  { status: 'OVERDUE', title: 'Overdue', hint: 'Past their due date. Handle these first.' },
  { status: 'DUE_TODAY', title: 'Due today', hint: 'Scheduled for today.' },
  { status: 'UPCOMING', title: 'Upcoming', hint: 'Coming up next.' },
  { status: 'COMPLETED', title: 'Completed', hint: 'Most recently completed first.' },
]

const EMPTY: Record<Tab, { icon: React.ReactNode; title: string; text: string }> = {
  ALL: { icon: <CalendarCheck2 size={20} />, title: 'No follow-ups yet', text: 'Schedule the next touchpoint with one of your leads.' },
  OVERDUE: { icon: <PartyPopper size={20} />, title: 'You’re all caught up', text: 'No overdue follow-ups right now.' },
  DUE_TODAY: { icon: <Clock3 size={20} />, title: 'Nothing scheduled today', text: 'You have no follow-ups due today.' },
  UPCOMING: { icon: <CalendarClock size={20} />, title: 'No upcoming follow-ups', text: 'Schedule your next touchpoint to stay on track.' },
  COMPLETED: { icon: <CheckCircle2 size={20} />, title: 'Nothing completed yet', text: 'Completed follow-ups will appear here.' },
}

const DAY = 86_400_000
const daysFromToday = (iso: string) => Math.round((parseLocalDate(iso).getTime() - parseLocalDate(todayIso()).getTime()) / DAY)
const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  parseLocalDate(iso).toLocaleDateString('en-US', opts)

/** Status of an open follow-up from its due date (same rule as the backend). */
function openStatus(dueDate: string): FollowUpStatus {
  const d = daysFromToday(dueDate)
  return d < 0 ? 'OVERDUE' : d === 0 ? 'DUE_TODAY' : 'UPCOMING'
}

export function FollowUpsPage() {
  const { isAdmin } = useAuth()
  const users = useUsers()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  // Filter state lives in the URL (the dashboard links here with ?tab=...).
  const tabParam = params.get('tab') as Tab | null
  const tab: Tab = TABS.some((t) => t.id === tabParam) ? tabParam! : 'ALL'
  const q = params.get('q') ?? ''
  const assignee = params.get('assignee') ?? ''
  const date = (params.get('date') ?? '') as DateFilter
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const page = Math.max(0, Number(params.get('page') ?? 0))

  function setParam(changes: Record<string, string | undefined>, keepPage = false) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!keepPage) next.delete('page')
    setParams(next, { replace: true })
  }

  // Existing endpoints: open follow-ups (sorted by due date) and completed ones (newest first).
  const open = useApi(() => api.followUps(), [])
  const done = useApi(() => api.followUps('COMPLETED'), [])
  const all = useMemo(() => [...(open.data ?? []), ...(done.data ?? [])], [open.data, done.data])
  const loading = (open.loading && !open.data) || (done.loading && !done.data)
  const error = open.error ?? done.error
  const reloadAll = () => Promise.all([open.reload(), done.reload()])

  // ---------------------------------------------------------------- filtering (on the loaded data)
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((f) => {
      if (needle && ![f.title, f.leadName, f.leadCompany, f.assignee.name].some((s) => s.toLowerCase().includes(needle))) return false
      if (assignee && String(f.assignee.id) !== assignee) return false
      const d = daysFromToday(f.dueDate)
      if (date === 'overdue' && !(d < 0)) return false
      if (date === 'today' && d !== 0) return false
      if (date === 'tomorrow' && d !== 1) return false
      if (date === 'week' && !(d >= 0 && d <= 7)) return false
      if (date === 'custom' && ((from && f.dueDate < from) || (to && f.dueDate > to))) return false
      return true
    })
  }, [all, q, assignee, date, from, to])

  const count = (list: FollowUp[], s: FollowUpStatus) => list.filter((f) => f.status === s).length
  const tabCount = (t: Tab) => (t === 'ALL' ? filtered.length : count(filtered, t))
  const inTab = tab === 'ALL' ? filtered : filtered.filter((f) => f.status === tab)
  // Group order: overdue (most overdue first), today, upcoming (soonest first), completed (newest first).
  const ordered = GROUPS.flatMap((g) => inTab.filter((f) => f.status === g.status))
  const pageCount = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pageItems = ordered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const filtersActive = !!(q || assignee || date)

  // ---------------------------------------------------------------- actions
  const [modal, setModal] = useState<{ mode: FollowUpModalMode; followUp: FollowUp | null } | null>(null)
  const [deleting, setDeleting] = useState<FollowUp | null>(null)
  const [waLeadId, setWaLeadId] = useState<number | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)

  /** Optimistic: move the row immediately, then confirm with the server and revalidate. */
  async function toggle(f: FollowUp) {
    const completed = !f.completed
    const updated: FollowUp = {
      ...f, completed,
      completedAt: completed ? new Date().toISOString() : null,
      status: completed ? 'COMPLETED' : openStatus(f.dueDate),
    }
    const without = (list: FollowUp[] | null) => (list ?? []).filter((x) => x.id !== f.id)
    open.setData(completed ? without(open.data) : [...without(open.data), updated].sort((a, b) => a.dueDate.localeCompare(b.dueDate)))
    done.setData(completed ? [updated, ...without(done.data)] : without(done.data))
    setBusyId(f.id)
    try {
      await api.setFollowUpCompleted(f.id, completed)
      toast.success(completed ? `Completed “${f.title}”` : 'Follow-up reopened')
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setBusyId(null)
      reloadAll() // revalidate either way (reverts the optimistic move on failure)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await api.deleteFollowUp(deleting.id)
      toast.success('Follow-up deleted')
      setDeleting(null)
      reloadAll()
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setDeleteBusy(false)
    }
  }

  const kpis = [
    { id: 'ALL' as Tab, label: 'Total follow-ups', icon: <ListChecks size={17} />, tone: 'total', value: all.length,
      meta: `${open.data?.length ?? 0} open · ${done.data?.length ?? 0} done` },
    { id: 'OVERDUE' as Tab, label: 'Overdue', icon: <AlertTriangle size={17} />, tone: 'overdue', value: count(all, 'OVERDUE') },
    { id: 'DUE_TODAY' as Tab, label: 'Due today', icon: <Clock3 size={17} />, tone: 'today', value: count(all, 'DUE_TODAY') },
    { id: 'UPCOMING' as Tab, label: 'Upcoming', icon: <CalendarClock size={17} />, tone: 'upcoming', value: count(all, 'UPCOMING') },
    { id: 'COMPLETED' as Tab, label: 'Completed', icon: <CheckCircle2 size={17} />, tone: 'completed', value: count(all, 'COMPLETED') },
  ]

  return (
    <>
      <PageHeader
        title="Follow-ups"
        subtitle={isAdmin ? 'Every scheduled touchpoint across the team.' : 'Your scheduled touchpoints, most urgent first.'}
        actions={<button className="btn btn-primary" onClick={() => setModal({ mode: 'create', followUp: null })}><Plus size={16} /> Add Follow-up</button>}
      />

      {/* Snapshot of everything you can see (not affected by filters). */}
      <section className="fu-kpis" aria-label="Follow-up summary">
        {kpis.map((k) => (
          <button key={k.id} type="button" className={`fu-kpi tone-${k.tone}${tab === k.id ? ' active' : ''}`}
            onClick={() => setParam({ tab: k.id === 'ALL' ? undefined : k.id })} aria-pressed={tab === k.id}>
            <span className="fu-kpi-icon" aria-hidden>{k.icon}</span>
            <span className="fu-kpi-text">
              <span className="fu-kpi-label">{k.label}</span>
              {loading ? <Skeleton h={22} w={36} /> : <span className="fu-kpi-value num">{k.value}</span>}
            </span>
          </button>
        ))}
      </section>

      <div className="card fu-card">
        <div className="toolbar fu-toolbar" role="search">
          <div className="input-affix search">
            <Search size={16} aria-hidden />
            <label htmlFor="fu-search" className="sr-only">Search follow-ups, leads or companies</label>
            <input id="fu-search" className="input" placeholder="Search follow-ups, leads or companies…" value={q}
              onChange={(e) => setParam({ q: e.target.value || undefined })} />
            {q && (
              <button type="button" className="search-clear" onClick={() => setParam({ q: undefined })} aria-label="Clear search"><X size={14} /></button>
            )}
          </div>
          <div className="fu-filters">
            {isAdmin && (
              <>
                <label className="sr-only" htmlFor="fu-assignee-filter">Assigned to</label>
                <select id="fu-assignee-filter" className="select" value={assignee} onChange={(e) => setParam({ assignee: e.target.value || undefined })}>
                  <option value="">All assignees</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </>
            )}
            <label className="sr-only" htmlFor="fu-date-filter">Due date</label>
            <select id="fu-date-filter" className="select" value={date}
              onChange={(e) => setParam({ date: e.target.value || undefined, ...(e.target.value !== 'custom' ? { from: undefined, to: undefined } : {}) })}>
              <option value="">All dates</option>
              <option value="overdue">Overdue</option>
              <option value="today">Today</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="week">Next 7 days</option>
              <option value="custom">Custom range…</option>
            </select>
            {date === 'custom' && (
              <span className="fu-range">
                <label className="sr-only" htmlFor="fu-from">From</label>
                <input id="fu-from" type="date" className="input" value={from} max={to || undefined} onChange={(e) => setParam({ from: e.target.value || undefined })} />
                <span aria-hidden>–</span>
                <label className="sr-only" htmlFor="fu-to">To</label>
                <input id="fu-to" type="date" className="input" value={to} min={from || undefined} onChange={(e) => setParam({ to: e.target.value || undefined })} />
              </span>
            )}
            {/* Same state as the tabs; shown on narrow screens where the tab row scrolls. */}
            <label className="sr-only" htmlFor="fu-status-filter">Status</label>
            <select id="fu-status-filter" className="select fu-status-select" value={tab}
              onChange={(e) => setParam({ tab: e.target.value === 'ALL' ? undefined : e.target.value })}>
              {TABS.map((t) => <option key={t.id} value={t.id}>{t.id === 'ALL' ? 'All statuses' : t.label}</option>)}
            </select>
            {filtersActive && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setParam({ q: undefined, assignee: undefined, date: undefined, from: undefined, to: undefined })}>
                <X size={14} /> Clear filters
              </button>
            )}
          </div>
        </div>

        <div className="fu-tabs-row">
          <div className="tabs fu-tabs" role="tablist" aria-label="Filter follow-ups by status">
            {TABS.map((t) => {
              const n = tabCount(t.id)
              const tone = t.id === 'OVERDUE' && n ? ' danger' : t.id === 'DUE_TODAY' && n ? ' warning' : ''
              return (
                <button key={t.id} role="tab" className="tab" aria-selected={tab === t.id}
                  onClick={() => setParam({ tab: t.id === 'ALL' ? undefined : t.id })}>
                  {t.label}
                  {!loading && <span className={`tab-count${tone}`}>{n}</span>}
                </button>
              )
            })}
          </div>
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reloadAll} />
        ) : loading ? (
          <div className="card-body">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={48} style={{ margin: '8px 0' }} />)}</div>
        ) : ordered.length === 0 ? (
          filtersActive ? (
            <EmptyState icon={<SearchX size={20} />} title="No follow-ups found"
              action={<button className="btn" onClick={() => setParam({ q: undefined, assignee: undefined, date: undefined, from: undefined, to: undefined })}>Clear filters</button>}>
              Try changing your search or filters.
            </EmptyState>
          ) : (
            <EmptyState icon={EMPTY[tab].icon} title={EMPTY[tab].title}
              action={tab !== 'COMPLETED' && tab !== 'OVERDUE'
                ? <button className="btn btn-primary" onClick={() => setModal({ mode: 'create', followUp: null })}><Plus size={16} /> Add Follow-up</button>
                : undefined}>
              {EMPTY[tab].text}
            </EmptyState>
          )
        ) : (
          <div className="fu-sections">
            {GROUPS.map((g) => {
              const items = pageItems.filter((f) => f.status === g.status)
              if (!items.length) return null
              const total = inTab.filter((f) => f.status === g.status).length
              return (
                <section key={g.status} className={`fu-section sec-${g.status}`} aria-labelledby={`sec-${g.status}`}>
                  <header className="fu-section-head">
                    <h2 id={`sec-${g.status}`}><span className="fu-dot" aria-hidden />{g.title} <span className="num">({total})</span></h2>
                    <p>{g.hint}</p>
                  </header>
                  <ul className="fu-rows">
                    {items.map((f) => (
                      <FollowUpRow key={f.id} f={f} busy={busyId === f.id}
                        onToggle={() => toggle(f)}
                        onOpenLead={() => navigate(`/leads/${f.leadId}`)}
                        onAction={(mode) => setModal({ mode, followUp: f })}
                        onWhatsApp={() => setWaLeadId(f.leadId)}
                        onDelete={() => setDeleting(f)} />
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}

        {!loading && !error && ordered.length > 0 && (
          <Pagination
            summary={<>Showing <strong>{safePage * PAGE_SIZE + 1}–{Math.min(ordered.length, (safePage + 1) * PAGE_SIZE)}</strong> of <strong>{ordered.length}</strong> follow-up{ordered.length === 1 ? '' : 's'}</>}
            page={safePage}
            pageCount={pageCount}
            onPage={(p) => setParam({ page: p ? String(p) : undefined }, true)}
          />
        )}
      </div>

      <FollowUpModal
        open={!!modal}
        mode={modal?.mode ?? 'create'}
        followUp={modal?.followUp ?? null}
        onClose={() => setModal(null)}
        onSaved={() => { setModal(null); reloadAll() }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Delete follow-up?"
        message={<>“<strong>{deleting?.title}</strong>” for {deleting?.leadName} will be removed. This can’t be undone.</>}
        confirmLabel="Delete follow-up"
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
      {/* WhatsApp with the follow-up's lead (external), opened straight from the row. */}
      <WhatsAppDrawer open={waLeadId !== null} leadId={waLeadId} onClose={() => setWaLeadId(null)} />
    </>
  )
}

function FollowUpRow({ f, busy, onToggle, onOpenLead, onAction, onWhatsApp, onDelete }: {
  f: FollowUp
  busy: boolean
  onToggle: () => void
  onOpenLead: () => void
  onAction: (mode: FollowUpModalMode) => void
  onWhatsApp: () => void
  onDelete: () => void
}) {
  const canWhatsApp = hasWhatsAppNumber(f.leadPhone)
  const d = daysFromToday(f.dueDate)
  let primary: string
  let secondary: string
  if (f.completed) {
    primary = f.completedAt ? `Done ${new Date(f.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'Done'
    secondary = `Due ${fmtDate(f.dueDate)}`
  } else if (f.status === 'OVERDUE') {
    primary = `${-d} day${d === -1 ? '' : 's'} overdue`
    secondary = `Due ${fmtDate(f.dueDate)}`
  } else if (f.status === 'DUE_TODAY') {
    primary = 'Today'
    secondary = fmtDate(f.dueDate, { weekday: 'short', month: 'short', day: 'numeric' })
  } else {
    primary = d === 1 ? 'Tomorrow' : d < 7 ? `In ${d} days` : fmtDate(f.dueDate)
    secondary = fmtDate(f.dueDate, { weekday: 'short', month: 'short', day: 'numeric' })
  }

  return (
    <li className={`fu-item st-${f.status}`}>
      <button className="fu-check" role="checkbox" aria-checked={f.completed} disabled={busy} onClick={onToggle}
        aria-label={`${f.completed ? 'Reopen' : 'Mark complete'}: ${f.title}`} title={f.completed ? 'Reopen' : 'Mark complete'}>
        <Check size={13} strokeWidth={3} />
      </button>
      <div className="fu-item-main">
        <div className="fu-item-title">{f.title}</div>
        <div className="fu-item-lead">
          <Link to={`/leads/${f.leadId}`}>{f.leadName}</Link>
          <span aria-hidden>·</span>
          <span>{f.leadCompany}</span>
        </div>
      </div>
      <div className="fu-item-due">
        <strong className="num">{primary}</strong>
        <span className="num">{secondary}</span>
      </div>
      <div className="fu-item-status"><FollowUpBadge status={f.status} /></div>
      <div className="fu-item-owner"><Person user={f.assignee} /></div>
      <div className="fu-item-act">
        {!f.completed && (
          <button type="button" className="btn btn-sm fu-act" onClick={onToggle} disabled={busy} aria-label={`Mark done: ${f.title}`} title="Mark done">
            <Check size={14} aria-hidden /><span className="fu-act-label">Mark done</span>
          </button>
        )}
        <button type="button" className="btn btn-sm fu-act fu-act-wa" onClick={onWhatsApp} disabled={!canWhatsApp}
          aria-label={canWhatsApp ? `WhatsApp ${f.leadName}` : `WhatsApp unavailable for ${f.leadName}: phone number required`}
          title={canWhatsApp ? `WhatsApp ${f.leadName}` : 'Phone number required'}>
          <MessageCircle size={14} aria-hidden /><span className="fu-act-label">WhatsApp</span>
        </button>
      </div>
      <div className="fu-item-menu">
        <Popover label={`Actions for ${f.title}`} trigger={<MoreHorizontal size={16} />} className="btn btn-ghost btn-icon btn-sm">
          {(close) => (
            <>
              <button className="menu-item" onClick={() => { close(); onOpenLead() }}><ExternalLink size={14} /> View lead</button>
              <button className="menu-item" onClick={() => { close(); onAction('edit') }}><Pencil size={14} /> Edit</button>
              {!f.completed && (
                <>
                  <button className="menu-item" onClick={() => { close(); onAction('reschedule') }}><CalendarDays size={14} /> Reschedule</button>
                  <button className="menu-item" onClick={() => { close(); onAction('reassign') }}><UserRoundCog size={14} /> Reassign</button>
                </>
              )}
              {f.completed
                ? <button className="menu-item" onClick={() => { close(); onToggle() }}><RotateCcw size={14} /> Reopen</button>
                : <button className="menu-item" onClick={() => { close(); onToggle() }}><CheckCircle2 size={14} /> Mark complete</button>}
              <div className="menu-sep" />
              <button className="menu-item danger" onClick={() => { close(); onDelete() }}><Trash2 size={14} /> Delete</button>
            </>
          )}
        </Popover>
      </div>
    </li>
  )
}
