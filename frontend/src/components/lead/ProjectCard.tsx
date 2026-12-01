import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, FolderKanban, Share2 } from 'lucide-react'
import { ShareInChatModal } from '../chat/ShareInChatModal'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { Project } from '../../api/types'
import { shortDate } from '../../lib/format'
import { PHASE_LABEL, projectKind, projectPhase } from '../../lib/projects'
import { useApi } from '../../lib/useApi'
import { useToast } from '../Toast'
import { Avatar, ErrorState, Skeleton } from '../ui'

/** The delivery project created automatically when this lead was won, with its starter checklist. */
export function ProjectCard({ leadId }: { leadId: number }) {
  const req = useApi(() => api.leadProject(leadId), [leadId])
  const [shareOpen, setShareOpen] = useState(false)
  return (
    <section className="card project-card" aria-labelledby="project-title">
      <div className="card-header">
        <div>
          <h2 className="card-title ai-title" id="project-title"><FolderKanban size={16} aria-hidden /> Project</h2>
          <p className="card-subtitle">Created automatically when the deal was won</p>
        </div>
        <div className="card-header-actions">
          {req.data && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShareOpen(true)} title="Share this project in team chat">
              <Share2 size={14} aria-hidden /> Share
            </button>
          )}
          <Link to="/projects" className="card-link">All projects <ArrowRight size={14} /></Link>
        </div>
      </div>
      {req.data && (
        <ShareInChatModal open={shareOpen} onClose={() => setShareOpen(false)} projectId={req.data.id} title={req.data.name} />
      )}
      <div className="card-body">
        {req.error ? <ErrorState error={req.error} onRetry={req.reload} />
          : !req.data ? <Skeleton h={120} />
          : <ProjectBody project={req.data} onChange={req.setData} />}
      </div>
    </section>
  )
}

const PHASE_BADGE = { NOT_STARTED: 'stage-NEW', IN_PROGRESS: 'stage-QUALIFIED', COMPLETED: 'fu-COMPLETED' } as const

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

  const total = project.tasks.length
  const pct = total ? Math.round((project.doneCount / total) * 100) : 0
  const phase = projectPhase(project)
  const nextId = project.tasks.find((t) => !t.done)?.id

  return (
    <div className="project-body">
      <div className="project-head">
        <span className="project-mark"><Avatar name={project.company} size="lg" /></span>
        <div className="project-titles">
          <strong className="project-name">{project.company}</strong>
          <span className="project-meta">{projectKind(project)} · started {shortDate(project.createdAt)}</span>
        </div>
        <span className={`badge ${PHASE_BADGE[phase]}`}>
          {phase === 'COMPLETED' ? <Check size={12} aria-hidden /> : <span className="badge-dot" aria-hidden />}
          {PHASE_LABEL[phase]}
        </span>
      </div>

      <div className="project-progress-wrap">
        <div className="project-progress-label">
          <span>{project.doneCount} of {total} tasks done</span>
          <span className="num">{pct}%</span>
        </div>
        <div className={`project-progress${phase === 'COMPLETED' ? ' is-done' : ''}`} role="progressbar"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Checklist progress">
          <span style={{ width: `${pct}%` }} />
        </div>
      </div>

      <ul className="checklist">
        {project.tasks.map((t) => (
          <li key={t.id}>
            <label className={`${t.done ? 'done' : ''}${t.id === nextId ? ' is-next' : ''}`}>
              <input type="checkbox" checked={t.done} disabled={busy === t.id} onChange={(e) => toggle(t.id, e.target.checked)} />
              <span className="task-title">{t.title}</span>
              {t.id === nextId && <span className="task-next">Next</span>}
              {t.done && t.completedAt && <span className="task-when">{shortDate(t.completedAt)}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
