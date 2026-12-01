import { useEffect, useState } from 'react'
import { AlertCircle, CheckSquare, Mail, Phone, Search, Users, X } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { FollowUp, Lead } from '../../api/types'
import { dueLabel, todayIso } from '../../lib/format'
import { useUsers } from '../../lib/useUsers'
import { ROLE_TITLE } from '../../lib/user'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Person, StageBadge } from '../ui'

export type FollowUpModalMode = 'create' | 'edit' | 'reschedule' | 'reassign'

const TYPES = [
  { id: 'Call', icon: Phone, placeholder: 'e.g. Discuss pricing options' },
  { id: 'Email', icon: Mail, placeholder: 'e.g. Send the case study' },
  { id: 'Meeting', icon: Users, placeholder: 'e.g. Demo with the buying team' },
  { id: 'Task', icon: CheckSquare, placeholder: 'e.g. Prepare the proposal' },
] as const

const TITLES: Record<FollowUpModalMode, string> = {
  create: 'Schedule follow-up', edit: 'Edit follow-up', reschedule: 'Reschedule follow-up', reassign: 'Reassign follow-up',
}
const SUBMIT: Record<FollowUpModalMode, string> = {
  create: 'Save Follow-up', edit: 'Save changes', reschedule: 'Reschedule', reassign: 'Reassign',
}

function addDays(n: number) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * The single follow-up form, used by Lead Detail and the Follow-ups page.
 * - create: on a given lead, or with a lead picker (server-side search over open leads)
 * - edit / reschedule / reassign: partial PATCH of an existing follow-up
 *
 * The backend validates everything again (no past due dates; assignee must be the lead owner or an
 * admin). Follow-ups store title, due date and assignee only; "type" is folded into the title.
 */
export function FollowUpModal({ open, mode, lead: leadProp, followUp, onClose, onSaved }: {
  open: boolean
  mode: FollowUpModalMode
  /** Known lead (Lead Detail). When omitted: create shows a lead picker; other modes load the lead. */
  lead?: Lead | null
  followUp?: FollowUp | null
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const users = useUsers()
  const [lead, setLead] = useState<Lead | null>(null)
  const [type, setType] = useState<(typeof TYPES)[number]['id']>('Call')
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState(todayIso())
  const [assigneeId, setAssigneeId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Reset the form each time it opens; load the lead when editing from a list (needed for assignee rules).
  useEffect(() => {
    if (!open) return
    setError(null)
    setType('Call')
    setTitle(mode === 'create' ? '' : followUp?.title ?? '')
    setDueDate(mode === 'create' ? todayIso() : followUp?.dueDate ?? todayIso())
    setAssigneeId(followUp ? String(followUp.assignee.id) : leadProp ? String(leadProp.owner.id) : '')
    setLead(leadProp ?? null)
    if (!leadProp && followUp) {
      let alive = true
      api.lead(followUp.leadId).then((l) => alive && setLead(l)).catch((e) => alive && setError((e as ApiError).message))
      return () => { alive = false }
    }
  }, [open, mode, followUp, leadProp])

  const assignees = lead ? users.filter((u) => u.id === lead.owner.id || u.role === 'ADMIN') : []
  const showLead = mode === 'create'
  const showType = mode === 'create'
  const showTitle = mode === 'create' || mode === 'edit'
  const showDate = mode !== 'reassign'
  const showAssignee = mode !== 'reschedule'

  function pickLead(l: Lead | null) {
    setLead(l)
    setAssigneeId(l ? String(l.owner.id) : '')
    setError(null)
  }

  async function submit() {
    if (!lead) { setError(showLead ? 'Choose the lead this follow-up is for.' : 'Lead is still loading.'); return }
    if (showTitle && !title.trim()) { setError(mode === 'create' ? 'Describe what needs to happen.' : 'Title is required.'); return }
    if (showDate && !dueDate) { setError('Pick a due date.'); return }
    const dateChanged = mode === 'create' || dueDate !== followUp?.dueDate
    if (showDate && dateChanged && dueDate < todayIso()) { setError('Due date can’t be in the past.'); return }

    setSaving(true)
    setError(null)
    try {
      if (mode === 'create') {
        await api.createFollowUp(lead.id, {
          title: `${type}: ${title.trim()}`, dueDate, assigneeId: assigneeId ? Number(assigneeId) : undefined,
        })
        toast.success('Follow-up scheduled')
      } else if (followUp) {
        // Send only what changed.
        const changes: { title?: string; dueDate?: string; assigneeId?: number } = {}
        if (showTitle && title.trim() !== followUp.title) changes.title = title.trim()
        if (showDate && dueDate !== followUp.dueDate) changes.dueDate = dueDate
        if (showAssignee && assigneeId && Number(assigneeId) !== followUp.assignee.id) changes.assigneeId = Number(assigneeId)
        if (Object.keys(changes).length === 0) { onClose(); return }
        await api.updateFollowUp(followUp.id, changes)
        toast.success(mode === 'reschedule' ? 'Follow-up rescheduled' : mode === 'reassign' ? 'Follow-up reassigned' : 'Follow-up updated')
      }
      onSaved()
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  const current = TYPES.find((t) => t.id === type)!
  const quickDates = [
    { label: 'Today', value: todayIso() },
    { label: 'Tomorrow', value: addDays(1) },
    { label: 'In 3 days', value: addDays(3) },
    { label: 'Next week', value: addDays(7) },
  ]

  return (
    <Modal
      open={open}
      title={TITLES[mode]}
      size={mode === 'reschedule' || mode === 'reassign' ? 'sm' : 'md'}
      description={followUp && mode !== 'create'
        ? <>“{followUp.title}” · {followUp.leadName}, {followUp.leadCompany}</>
        : lead && leadProp ? <>Plan the next touchpoint with <strong>{lead.name}</strong> at {lead.company}.</> : 'Plan the next touchpoint with one of your leads.'}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner" aria-hidden />} {SUBMIT[mode]}
          </button>
        </>
      }
    >
      {error && <div className="alert" role="alert"><AlertCircle size={16} />{error}</div>}

      {showLead && !leadProp && <LeadPicker value={lead} onChange={pickLead} />}

      {showType && (
        <fieldset className="fu-type">
          <legend className="label">Type</legend>
          <div className="fu-type-options">
            {TYPES.map(({ id, icon: Icon }) => (
              <label key={id} className={type === id ? 'on' : ''}>
                <input type="radio" name="fu-type" value={id} checked={type === id} onChange={() => setType(id)} />
                <Icon size={15} aria-hidden /> {id}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {showTitle && (
        <div className="field">
          <label htmlFor="fu-title">{mode === 'create' ? 'What needs to happen?' : 'Title'}<span className="req" aria-hidden>*</span></label>
          <input id="fu-title" className="input" autoFocus={mode === 'edit' || !!leadProp} maxLength={mode === 'create' ? 180 : 200}
            placeholder={current.placeholder} value={title} onChange={(e) => { setTitle(e.target.value); setError(null) }}
            aria-invalid={!!error && !title.trim()} />
        </div>
      )}

      {(showDate || showAssignee) && (
        <div className={showDate && showAssignee ? 'form-grid' : undefined}>
          {showDate && (
            <div className="field">
              <label htmlFor="fu-date">Due date<span className="req" aria-hidden>*</span></label>
              <input id="fu-date" className="input" type="date" autoFocus={mode === 'reschedule'}
                min={mode === 'create' || dueDate !== followUp?.dueDate ? todayIso() : undefined}
                value={dueDate} onChange={(e) => { setDueDate(e.target.value); setError(null) }} />
              {followUp && mode === 'reschedule' && <span className="hint">Currently due {dueLabel(followUp.dueDate).toLowerCase()}.</span>}
              <div className="date-chips" role="group" aria-label="Quick dates">
                {quickDates.map((q) => (
                  <button key={q.label} type="button" className={`date-chip${dueDate === q.value ? ' on' : ''}`}
                    aria-pressed={dueDate === q.value} onClick={() => { setDueDate(q.value); setError(null) }}>
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {showAssignee && (
            <div className="field">
              <label htmlFor="fu-assignee">Assign to</label>
              <select id="fu-assignee" className="select" value={assigneeId} autoFocus={mode === 'reassign'}
                disabled={!lead} onChange={(e) => setAssigneeId(e.target.value)}>
                {!lead && <option value="">{showLead ? 'Choose a lead first' : 'Loading…'}</option>}
                {assignees.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}{lead && u.id === lead.owner.id ? ' (lead owner)' : ` · ${ROLE_TITLE[u.role]}`}</option>
                ))}
              </select>
              <span className="hint">The lead owner or an admin.</span>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/** Server-side lead search (open leads only), so it works with thousands of leads. */
function LeadPicker({ value, onChange }: { value: Lead | null; onChange: (l: Lead | null) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Lead[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (value) return
    let alive = true
    setLoading(true)
    const t = setTimeout(() => {
      api.searchLeads({
        q: q.trim() || undefined, match: 'ALL',
        conditions: [{ field: 'STAGE', operator: 'IS_NOT', value: 'WON' }, { field: 'STAGE', operator: 'IS_NOT', value: 'LOST' }],
        page: 0, size: 6, sort: 'name', dir: 'asc',
      })
        .then((p) => alive && setResults(p.content))
        .catch(() => alive && setResults([]))
        .finally(() => alive && setLoading(false))
    }, 250)
    return () => { alive = false; clearTimeout(t) }
  }, [q, value])

  if (value) {
    return (
      <div className="field">
        <span className="label">Lead</span>
        <div className="lead-chosen">
          <div style={{ minWidth: 0 }}>
            <strong>{value.name}</strong>
            <span>{value.company}</span>
          </div>
          <StageBadge stage={value.stage} />
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onChange(null)} aria-label="Change lead">
            <X size={15} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="field">
      <label htmlFor="fu-lead">Lead<span className="req" aria-hidden>*</span></label>
      <div className="input-affix">
        <Search size={15} aria-hidden />
        <input id="fu-lead" className="input" autoFocus placeholder="Search open leads by name, company, email…"
          value={q} onChange={(e) => setQ(e.target.value)} aria-controls="fu-lead-results" autoComplete="off" />
      </div>
      <ul className="lead-results" id="fu-lead-results" aria-label="Matching leads" aria-busy={loading}>
        {results.length === 0 ? (
          <li className="lead-results-empty">{loading ? 'Searching…' : 'No open leads match.'}</li>
        ) : results.map((l) => (
          <li key={l.id}>
            <button type="button" className="lead-result" onClick={() => onChange(l)}>
              <span style={{ minWidth: 0 }}>
                <strong>{l.name}</strong>
                <span>{l.company}</span>
              </span>
              <span className="lead-result-owner"><Person user={l.owner} /></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
