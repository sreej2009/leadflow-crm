import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, FolderKanban } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { Project } from '../../api/types'
import { shortDate } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { useToast } from '../Toast'
import { ErrorState, Person, Skeleton } from '../ui'

/** The delivery project created automatically when this lead was won, with its starter checklist. */
export function ProjectCard({ leadId }: { leadId: number }) {
  const req = useApi(() => api.leadProject(leadId), [leadId])
  return (
    <section className="card project-card" aria-labelledby="project-title">
      <div className="card-header">
        <div>
          <h2 className="card-title ai-title" id="project-title"><FolderKanban size={16} aria-hidden /> Project</h2>
          <p className="card-subtitle">Created automatically when the deal was won</p>
        </div>
        <Link to="/projects" className="card-link">All projects <ArrowRight size={14} /></Link>
      </div>
      <div className="card-body">
        {req.error ? <ErrorState error={req.error} onRetry={req.reload} />
          : !req.data ? <Skeleton h={120} />
          : <ProjectBody project={req.data} onChange={req.setData} />}
      </div>
    </section>
  )
}

export function ProjectBody({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<number | null>(null)

  async function toggle(taskId: number, done: boolean) {
    setBusy(taskId)
    try {
      onChange(await api.setProjectTask(project.id, taskId, done))
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setBusy(null)
    }
  }

  const pct = project.tasks.length ? Math.round((project.doneCount / project.tasks.length) * 100) : 0
  return (
    <div className="project-body">
      <div className="project-head">
        <div style={{ minWidth: 0 }}>
          <strong className="project-name">{project.name}</strong>
          <span className="project-meta">
            <Person user={project.owner} /> · since {shortDate(project.createdAt)}
          </span>
        </div>
        <span className={`badge ${project.status === 'COMPLETED' ? 'fu-COMPLETED' : 'stage-QUALIFIED'}`}>
          {project.status === 'COMPLETED' ? <Check size={12} aria-hidden /> : <span className="badge-dot" aria-hidden />}
          {project.status === 'COMPLETED' ? 'Completed' : 'Active'}
        </span>
      </div>
      <div className="project-progress" aria-label={`${project.doneCount} of ${project.tasks.length} checklist items done`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ul className="checklist">
        {project.tasks.map((t) => (
          <li key={t.id}>
            <label className={t.done ? 'done' : ''}>
              <input type="checkbox" checked={t.done} disabled={busy === t.id} onChange={(e) => toggle(t.id, e.target.checked)} />
              <span>{t.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
