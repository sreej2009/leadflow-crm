import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, CalendarClock, CalendarX2, CheckCircle2, Clock3, MoreHorizontal, Plus, Trophy, XCircle,
} from 'lucide-react'
import { api } from '../api/client'
import type { ApiError } from '../api/client'
import type { FollowUp, Lead, LeadStage, PipelineColumn } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../lib/useApi'
import { useUsers } from '../lib/useUsers'
import { STAGES, STAGE_BAR, STAGE_LABEL, money, parseLocalDate, shortDate, todayIso } from '../lib/format'
import { nextFollowUpByLead } from '../lib/followUps'
import { Avatar, ErrorState, Skeleton } from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { Popover } from '../components/Popover'
import { StageChangeDialog } from '../components/StageChangeDialog'
import { LeadFormModal } from '../components/LeadFormModal'
import { useToast } from '../components/Toast'

const EMPTY_COPY: Partial<Record<LeadStage, [string, string]>> = {
  WON: ['No won leads yet', 'Successful deals will appear here'],
  LOST: ['No lost leads', 'Lost opportunities will appear here'],
}

/**
 * Kanban view of the pipeline. Drag and drop is a convenience only: every move goes through
 * the same PATCH /stage endpoint, so the backend still decides what is allowed. Cards also
 * have a "Move to" menu for keyboard and touch users.
 */
export function PipelinePage() {
  const { isAdmin } = useAuth()
  const users = useUsers()
  const toast = useToast()
  const navigate = useNavigate()
  const [ownerId, setOwnerId] = useState('')
  const { data, error, loading, reload } = useApi(() => api.pipeline(ownerId || undefined), [ownerId])
  const openFollowUps = useApi(() => api.followUps(), [])
  const nextFollowUp = useMemo(() => nextFollowUpByLead(openFollowUps.data ?? []), [openFollowUps.data])

  const [dragging, setDragging] = useState<Lead | null>(null)
  const [overStage, setOverStage] = useState<LeadStage | null>(null)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [terminal, setTerminal] = useState<{ lead: Lead; stage: LeadStage } | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  async function move(lead: Lead, stage: LeadStage) {
    if (stage === lead.stage) return
    if (!lead.allowedNextStages.includes(stage)) {
      toast.error(lead.allowedNextStages.length === 0
        ? `${STAGE_LABEL[lead.stage]} is a final stage.`
        : `Can’t move from ${STAGE_LABEL[lead.stage]} to ${STAGE_LABEL[stage]}. Next: ${lead.allowedNextStages.map((s) => STAGE_LABEL[s]).join(' or ')}.`)
      return
    }
    if (stage === 'WON' || stage === 'LOST') {
      setTerminal({ lead, stage })
      return
    }
    setSavingId(lead.id)
    try {
      await api.changeStage(lead.id, stage)
      toast.success(`${lead.name} moved to ${STAGE_LABEL[stage]}`)
      await reload()
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setSavingId(null)
    }
  }

  const openColumns = data?.filter((c) => c.stage !== 'WON' && c.stage !== 'LOST') ?? []
  const totalOpen = openColumns.reduce((sum, c) => sum + c.totalValue, 0)
  const openCount = openColumns.reduce((sum, c) => sum + c.count, 0)
  const columns = data ?? STAGES.map((stage) => ({ stage, count: 0, totalValue: 0, leads: [] }) as PipelineColumn)

  function endDrag() {
    setDragging(null)
    setOverStage(null)
  }

  return (
    <>
      <PageHeader
        title="Sales Pipeline"
        subtitle={data
          ? <><strong className="num">{openCount}</strong> open lead{openCount === 1 ? '' : 's'} · <strong className="num">{money(totalOpen)}</strong> pipeline value</>
          : 'Track every deal from first contact to close.'}
        actions={<>
          {isAdmin && (
            <>
              <label htmlFor="pipe-owner" className="sr-only">Owner</label>
              <select id="pipe-owner" className="select" style={{ width: 'auto', minWidth: 160, borderRadius: 10 }}
                value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                <option value="">All owners</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </>
          )}
          <button className="btn btn-primary" onClick={() => setFormOpen(true)}><Plus size={16} /> Add Lead</button>
        </>}
      />

      {error ? <div className="card"><ErrorState error={error} onRetry={reload} /></div> : (
        // One scroll viewport for the whole board: columns grow naturally, headers stay pinned.
        <div className={`board-viewport${dragging ? ' is-dragging' : ''}`} role="region" aria-label="Pipeline board" tabIndex={0}>
          <div className="board">
            {columns.map((col) => {
              const isSource = dragging?.stage === col.stage
              const canDrop = !!dragging && dragging.allowedNextStages.includes(col.stage)
              const dropClass = dragging && !isSource ? (canDrop ? ' drop-ok' : ' drop-no') : ''
              const over = canDrop && overStage === col.stage
              const [emptyTitle, emptyHint] = EMPTY_COPY[col.stage] ?? ['No leads here', 'Drag a lead into this stage']
              return (
                <section
                  key={col.stage}
                  className={`column stage-col-${col.stage}${dropClass}${over ? ' drop-over' : ''}`}
                  style={{ ['--col-bar' as string]: STAGE_BAR[col.stage] }}
                  aria-label={`${STAGE_LABEL[col.stage]}: ${col.count} leads, ${money(col.totalValue)}`}
                  onDragOver={(e) => { if (canDrop) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOverStage(col.stage) } }}
                  onDragLeave={(e) => {
                    // Ignore leave events fired when moving between the column's own children.
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStage((s) => (s === col.stage ? null : s))
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const lead = dragging
                    endDrag()
                    if (lead) move(lead, col.stage)
                  }}
                >
                  <header className="column-head">
                    <div className="column-title">
                      {col.stage === 'WON' && <Trophy size={14} aria-hidden />}
                      {col.stage === 'LOST' && <XCircle size={14} aria-hidden />}
                      <span>{STAGE_LABEL[col.stage]}</span>
                      {dragging && !isSource && !canDrop && <span className="column-blocked">Not allowed</span>}
                    </div>
                    {loading && !data ? <Skeleton h={12} w="60%" style={{ marginTop: 6 }} /> : (
                      <div className="column-stats">
                        <span>{col.count} lead{col.count === 1 ? '' : 's'}</span>
                        <span aria-hidden>·</span>
                        <strong className="num">{money(col.totalValue)}</strong>
                      </div>
                    )}
                  </header>

                  <div className="column-body">
                    {canDrop && (
                      <div className={`drop-zone${over ? ' over' : ''}`} aria-hidden>
                        <strong>Drop lead here</strong>
                        <span>Move to {STAGE_LABEL[col.stage]}</span>
                      </div>
                    )}
                    {loading && !data ? (
                      Array.from({ length: 2 }, (_, i) => <Skeleton key={i} h={104} style={{ borderRadius: 12 }} />)
                    ) : col.leads.length === 0 ? (
                      !canDrop && (
                        <div className="column-empty">
                          <strong>{emptyTitle}</strong>
                          <span>{emptyHint}</span>
                        </div>
                      )
                    ) : col.leads.map((lead) => (
                      <DealCard
                        key={lead.id}
                        lead={lead}
                        next={nextFollowUp.get(lead.id)}
                        dragging={dragging?.id === lead.id}
                        saving={savingId === lead.id}
                        onOpen={() => navigate(`/leads/${lead.id}`)}
                        onDragStart={() => setDragging(lead)}
                        onDragEnd={endDrag}
                        onMove={(s) => move(lead, s)}
                      />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      )}

      <StageChangeDialog
        lead={terminal?.lead ?? null}
        target={terminal?.stage ?? null}
        onClose={() => setTerminal(null)}
        onChanged={() => { setTerminal(null); reload() }}
      />
      <LeadFormModal open={formOpen} users={users} onClose={() => setFormOpen(false)}
        onSaved={() => { setFormOpen(false); reload() }} />
    </>
  )
}

function DealCard({ lead, next, dragging, saving, onOpen, onDragStart, onDragEnd, onMove }: {
  lead: Lead
  next?: FollowUp
  dragging: boolean
  saving: boolean
  onOpen: () => void
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (s: LeadStage) => void
}) {
  const terminal = lead.allowedNextStages.length === 0
  return (
    <article
      className={`deal${dragging ? ' dragging' : ''}${saving ? ' saving' : ''}${terminal ? ' terminal' : ''}`}
      draggable={!terminal && !saving}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(lead.id)); onDragStart() }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      aria-busy={saving}
    >
      <div className="deal-top">
        <div style={{ minWidth: 0 }}>
          <Link to={`/leads/${lead.id}`} className="deal-name" onClick={(e) => e.stopPropagation()}>{lead.name}</Link>
          <div className="deal-company">{lead.company}</div>
        </div>
        {!terminal && (
          <Popover label={`Move ${lead.name}`} trigger={<MoreHorizontal size={16} />} className="btn btn-ghost btn-icon btn-sm deal-menu"
            panelClassName="move-panel">
            {(close) => {
              const open = lead.allowedNextStages.filter((s) => s !== 'LOST')
              return (
                <>
                  <div className="popover-head">Move to…</div>
                  {open.map((s) => (
                    <button key={s} className="menu-item" onClick={() => { close(); onMove(s) }}>
                      <span className="move-dot" style={{ background: STAGE_BAR[s] }} aria-hidden />
                      {STAGE_LABEL[s]}
                      <ArrowRight size={14} className="move-arrow" aria-hidden />
                    </button>
                  ))}
                  {lead.allowedNextStages.includes('LOST') && (
                    <>
                      <div className="menu-sep" />
                      <button className="menu-item danger" onClick={() => { close(); onMove('LOST') }}>
                        <XCircle size={14} aria-hidden /> Mark as Lost
                      </button>
                    </>
                  )}
                </>
              )
            }}
          </Popover>
        )}
      </div>

      <div className="deal-value" title={money(lead.expectedValue)}>{money(lead.expectedValue)}</div>

      <div className="deal-foot">
        <FollowUpIndicator lead={lead} next={next} />
        <span className="deal-owner" title={`Owner: ${lead.owner.name}`}>
          <Avatar name={lead.owner.name} size="sm" />
          <span className="sr-only">Owner: {lead.owner.name}</span>
        </span>
      </div>
    </article>
  )
}

/** Icon + text, never colour alone. Closed deals show their close date instead. */
function FollowUpIndicator({ lead, next }: { lead: Lead; next?: FollowUp }) {
  if (lead.stage === 'WON' || lead.stage === 'LOST') {
    return (
      <span className={`fu-ind ${lead.stage === 'WON' ? 'won' : 'closed'}`}>
        {lead.stage === 'WON' ? <CheckCircle2 size={13} aria-hidden /> : <XCircle size={13} aria-hidden />}
        {lead.closedAt ? `Closed ${shortDate(lead.closedAt)}` : 'Closed'}
      </span>
    )
  }
  if (!next) {
    return <span className="fu-ind none"><CalendarX2 size={13} aria-hidden /> No follow-up scheduled</span>
  }
  if (next.status === 'OVERDUE') {
    const days = Math.round((parseLocalDate(todayIso()).getTime() - parseLocalDate(next.dueDate).getTime()) / 86_400_000)
    return <span className="fu-ind overdue"><AlertTriangle size={13} aria-hidden /> Overdue · {days} day{days === 1 ? '' : 's'}</span>
  }
  if (next.status === 'DUE_TODAY') {
    return <span className="fu-ind today"><Clock3 size={13} aria-hidden /> Due today</span>
  }
  return (
    <span className="fu-ind upcoming" title="Next follow-up">
      <CalendarClock size={13} aria-hidden /> {parseLocalDate(next.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
    </span>
  )
}
