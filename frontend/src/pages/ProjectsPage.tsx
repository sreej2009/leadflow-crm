import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FolderKanban, Search, Share2, X } from 'lucide-react'
import { ShareInChatModal } from '../components/chat/ShareInChatModal'
import { api } from '../api/client'
import type { Project } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { money } from '../lib/format'
import { PHASE_LABEL, projectPhase, type ProjectPhase } from '../lib/projects'
import { useApi } from '../lib/useApi'
import { PageHeader } from '../components/PageHeader'
import { ProjectBody } from '../components/lead/ProjectCard'
import { EmptyState, ErrorState, Person, Skeleton } from '../components/ui'

type Tab = 'ALL' | ProjectPhase
const TABS: Tab[] = ['ALL', 'NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']

/** Delivery projects created automatically from Won leads, with their starter checklists. */
export function ProjectsPage() {
  const { isAdmin } = useAuth()
  const { data, error, loading, reload, setData } = useApi(() => api.projects(), [])
  const [tab, setTab] = useState<Tab>('ALL')
  const [q, setQ] = useState('')
  const [sharing, setSharing] = useState<Project | null>(null)

  // Links from chat cards use #project-<id>: scroll to and briefly highlight that project once loaded.
  useEffect(() => {
    if (!data || !window.location.hash.startsWith('#project-')) return
    const el = document.getElementById(window.location.hash.slice(1))
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('is-highlight')
    const t = window.setTimeout(() => el.classList.remove('is-highlight'), 2000)
    return () => window.clearTimeout(t)
  }, [data])

  const replace = (p: Project) => setData((list) => (list ?? []).map((x) => (x.id === p.id ? p : x)))

  const stats = useMemo(() => {
    const list = data ?? []
    const open = list.filter((p) => p.status !== 'COMPLETED')
    const tasks = list.reduce((n, p) => n + p.tasks.length, 0)
    const done = list.reduce((n, p) => n + p.doneCount, 0)
    return {
      open: open.length,
      completed: list.length - open.length,
      notStarted: list.filter((p) => projectPhase(p) === 'NOT_STARTED').length,
      tasks, done,
      pct: tasks ? Math.round((done / tasks) * 100) : 0,
      openValue: open.reduce((s, p) => s + p.dealValue, 0),
      totalValue: list.reduce((s, p) => s + p.dealValue, 0),
    }
  }, [data])

  const count = (t: Tab) => (t === 'ALL' ? data?.length ?? 0 : data?.filter((p) => projectPhase(p) === t).length ?? 0)

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data ?? [])
      .filter((p) => tab === 'ALL' || projectPhase(p) === tab)
      .filter((p) => !needle || [p.company, p.leadName, p.owner.name].some((s) => s.toLowerCase().includes(needle)))
      // Open work first; the API already orders newest first within each group.
      .sort((a, b) => Number(a.status === 'COMPLETED') - Number(b.status === 'COMPLETED'))
  }, [data, tab, q])

  const ready = !!data

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={isAdmin
          ? 'Client onboarding for every won deal across the team, created automatically on Won.'
          : 'Onboarding for your won deals, created automatically on Won.'}
      />
      {error ? <div className="card"><ErrorState error={error} onRetry={reload} /></div> : (
        <>
          <section className="card metric-strip" aria-label="Project summary">
            <StaticMetric label="Active projects" value={ready ? String(stats.open) : null}
              foot={<span>{stats.completed} completed</span>} />
            <StaticMetric label="Awaiting kickoff" value={ready ? String(stats.notStarted) : null}
              foot={<span>{stats.notStarted ? 'No checklist item done yet' : 'Every project has started'}</span>} />
            <StaticMetric label="Checklist progress" value={ready ? `${stats.pct}%` : null}
              foot={(
                <>
                  <span>{stats.done} of {stats.tasks} tasks</span>
                  <span className="mini-bar" aria-hidden><span style={{ width: `${stats.pct}%` }} /></span>
                </>
              )} />
            <StaticMetric label="Value in delivery" value={ready ? money(stats.openValue) : null}
              foot={<span>{money(stats.totalValue)} won in total</span>} />
          </section>

          <div className="card projects-toolbar-card">
            <div className="toolbar" role="search">
              <div className="input-affix search">
                <Search size={16} aria-hidden />
                <label htmlFor="project-search" className="sr-only">Search projects by company, contact or owner</label>
                <input id="project-search" className="input" placeholder="Search company, contact or owner…"
                  value={q} onChange={(e) => setQ(e.target.value)} />
                {q && <button type="button" className="search-clear" onClick={() => setQ('')} aria-label="Clear search"><X size={14} /></button>}
              </div>
              <div className="tabs" role="tablist" aria-label="Filter projects by status">
                {TABS.map((t) => (
                  <button key={t} role="tab" className="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
                    {t === 'ALL' ? 'All' : PHASE_LABEL[t]}
                    {ready && <span className="tab-count">{count(t)}</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading && !data ? (
            <div className="projects-grid">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={300} style={{ borderRadius: 18 }} />)}</div>
          ) : !data || data.length === 0 ? (
            <div className="card">
              <EmptyState icon={<FolderKanban size={20} />} title="No projects yet"
                action={<Link to="/pipeline" className="btn">Open pipeline</Link>}>
                Mark a lead as Won and its onboarding project, with a starter checklist, is created automatically.
              </EmptyState>
            </div>
          ) : visible.length === 0 ? (
            <div className="card">
              <EmptyState icon={<Search size={20} />} title="No projects match"
                action={<button type="button" className="btn" onClick={() => { setQ(''); setTab('ALL') }}>Clear filters</button>}>
                Try a different search or status.
              </EmptyState>
            </div>
          ) : (
            <div className="projects-grid">
              {visible.map((p) => (
                <section key={p.id} id={`project-${p.id}`} className={`card project-tile is-${projectPhase(p).toLowerCase()}`} aria-label={p.name}>
                  <div className="card-body">
                    <ProjectBody project={p} onChange={replace} />
                  </div>
                  <div className="project-foot">
                    <div className="project-fact">
                      <span>Deal value</span>
                      <strong className="num">{money(p.dealValue)}</strong>
                    </div>
                    <div className="project-fact">
                      <span>Owner</span>
                      <Person user={p.owner} />
                    </div>
                    <div className="project-foot-actions">
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setSharing(p)}
                        aria-label={`Share ${p.company} project in team chat`} title="Share in team chat">
                        <Share2 size={15} />
                      </button>
                      <Link to={`/leads/${p.leadId}`} className="card-link project-open" title={`Open lead: ${p.leadName}`}>
                        {p.leadName} <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
      <ShareInChatModal open={!!sharing} onClose={() => setSharing(null)} projectId={sharing?.id}
        title={sharing ? sharing.name : ''} />
    </>
  )
}

/** Same look as the dashboard metric strip, without the link affordance. */
function StaticMetric({ label, value, foot }: { label: string; value: string | null; foot: React.ReactNode }) {
  return (
    <div className="metric metric-static">
      <span className="metric-label">{label}</span>
      {value === null ? <Skeleton h={30} w="60%" /> : <span className="metric-value num">{value}</span>}
      <span className="metric-foot">{value === null ? <Skeleton h={12} w="50%" /> : foot}</span>
    </div>
  )
}
