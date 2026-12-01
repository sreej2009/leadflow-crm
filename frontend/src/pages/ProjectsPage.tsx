import { Link } from 'react-router-dom'
import { ArrowRight, FolderKanban } from 'lucide-react'
import { api } from '../api/client'
import type { Project } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { money } from '../lib/format'
import { useApi } from '../lib/useApi'
import { PageHeader } from '../components/PageHeader'
import { ProjectBody } from '../components/lead/ProjectCard'
import { EmptyState, ErrorState, Skeleton } from '../components/ui'

/** Delivery projects created automatically from Won leads, with their starter checklists. */
export function ProjectsPage() {
  const { isAdmin } = useAuth()
  const { data, error, loading, reload, setData } = useApi(() => api.projects(), [])

  const replace = (p: Project) => setData((list) => (list ?? []).map((x) => (x.id === p.id ? p : x)))
  const active = data?.filter((p) => p.status === 'ACTIVE').length ?? 0

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={data
          ? <>{data.length} project{data.length === 1 ? '' : 's'} · {active} active · created automatically when a deal is won</>
          : (isAdmin ? 'Delivery projects across the team.' : 'Delivery projects for your won deals.')}
      />
      {error ? <div className="card"><ErrorState error={error} onRetry={reload} /></div>
        : loading && !data ? <div className="projects-grid">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={220} style={{ borderRadius: 18 }} />)}</div>
        : !data || data.length === 0 ? (
          <div className="card">
            <EmptyState icon={<FolderKanban size={20} />} title="No projects yet"
              action={<Link to="/pipeline" className="btn">Open pipeline</Link>}>
              Mark a lead as Won and its delivery project, with a starter checklist, is created automatically.
            </EmptyState>
          </div>
        ) : (
          <div className="projects-grid">
            {data.map((p) => (
              <section key={p.id} id={`project-${p.id}`} className="card project-tile" aria-label={p.name}>
                <div className="card-body">
                  <ProjectBody project={p} onChange={replace} />
                  <div className="project-foot">
                    <span className="muted">Deal {money(p.dealValue)}</span>
                    <Link to={`/leads/${p.leadId}`} className="card-link">{p.leadName} <ArrowRight size={14} /></Link>
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}
    </>
  )
}
