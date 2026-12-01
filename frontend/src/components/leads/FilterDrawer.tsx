import { useEffect, useRef, useState } from 'react'
import { BookmarkPlus, Plus, SlidersHorizontal, X } from 'lucide-react'
import type { FilterCondition, FilterField, LeadFilterState, MatchMode, User } from '../../api/types'
import { EMPTY_FILTERS, newCondition, validateConditions } from '../../lib/leadFilters'
import { SOURCES, SOURCE_LABEL, STAGES, STAGE_LABEL } from '../../lib/format'
import { ConditionRow } from './ConditionRow'
import { Drawer } from '../Drawer'

/**
 * Right-side drawer (full screen on phones) for building filters. Edits a local draft; nothing
 * reaches the URL or the server until "Apply filters". Uses the shared Drawer (native <dialog>) for focus trapping and Esc.
 */
export function FilterDrawer({ open, initial, fields, users, isAdmin, onClose, onApply, onSaveView }: {
  open: boolean
  initial: LeadFilterState
  fields: FilterField[]
  users: User[]
  isAdmin: boolean
  onClose: () => void
  onApply: (f: LeadFilterState) => void
  onSaveView: (f: LeadFilterState) => void
}) {
  const ref = useRef<HTMLFormElement>(null)
  const [draft, setDraft] = useState<LeadFilterState>(initial)
  const [errors, setErrors] = useState<Record<number, string>>({})

  // Start each opening from the filters currently applied (not on every parent re-render).
  useEffect(() => {
    if (!open) return
    setDraft(initial)
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (patch: Partial<LeadFilterState>) => setDraft((d) => ({ ...d, ...patch }))

  function updateCondition(i: number, c: FilterCondition) {
    setDraft((d) => ({ ...d, conditions: d.conditions.map((x, j) => (j === i ? c : x)) }))
    if (errors[i]) setErrors((prev) => {
      const next = { ...prev }
      delete next[i]
      return next
    })
  }

  function removeCondition(i: number) {
    setDraft((d) => ({ ...d, conditions: d.conditions.filter((_, j) => j !== i) }))
    setErrors({})
  }

  function addCondition() {
    setDraft((d) => ({ ...d, conditions: [...d.conditions, newCondition(fields)] }))
    // Focus the new row's field select once it renders.
    requestAnimationFrame(() => {
      const rows = ref.current?.querySelectorAll<HTMLSelectElement>('.cond-field')
      rows?.[rows.length - 1]?.focus()
    })
  }

  function validDraft() {
    const errs = validateConditions(draft.conditions, fields)
    setErrors(errs)
    if (Object.keys(errs).length) {
      ref.current?.querySelector<HTMLElement>('.cond-row.has-error select, .cond-row.has-error input')?.focus()
      return false
    }
    return true
  }

  const hasAnything = !!(draft.stage || draft.ownerId || draft.source || draft.conditions.length)

  return (
    <Drawer open={open} onClose={onClose} labelledBy="filters-title" className="drawer-filters">
        <form ref={ref} className="drawer-form" noValidate onSubmit={(e) => { e.preventDefault(); if (validDraft()) onApply(draft) }}>
          <header className="drawer-head">
            <div className="drawer-title-wrap">
              <span className="drawer-icon" aria-hidden><SlidersHorizontal size={17} /></span>
              <div>
                <h2 id="filters-title" className="drawer-title">Advanced Filters</h2>
                <p className="drawer-sub">Filters run on the server across all leads you can access.</p>
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close filters">
              <X size={18} />
            </button>
          </header>

          <div className="drawer-body">
            {/* On narrow screens the toolbar's quick filters move in here. */}
            <section className="drawer-section drawer-quick" aria-labelledby="quick-title">
              <h3 className="drawer-section-title" id="quick-title">Quick filters</h3>
              <div className="quick-grid">
                <div className="field">
                  <label htmlFor="d-stage">Stage</label>
                  <select id="d-stage" className="select" value={draft.stage} onChange={(e) => set({ stage: e.target.value as LeadFilterState['stage'] })}>
                    <option value="">All stages</option>
                    {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                  </select>
                </div>
                {isAdmin && (
                  <div className="field">
                    <label htmlFor="d-owner">Owner</label>
                    <select id="d-owner" className="select" value={draft.ownerId} onChange={(e) => set({ ownerId: e.target.value })}>
                      <option value="">All owners</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="d-source">Source</label>
                  <select id="d-source" className="select" value={draft.source} onChange={(e) => set({ source: e.target.value as LeadFilterState['source'] })}>
                    <option value="">All sources</option>
                    {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
                  </select>
                </div>
              </div>
            </section>

            <section className="drawer-section" aria-labelledby="cond-title">
              <div className="drawer-section-head">
                <h3 className="drawer-section-title" id="cond-title">Conditions</h3>
                <fieldset className="match-toggle" disabled={draft.conditions.length < 2}>
                  <legend className="sr-only">Match</legend>
                  {(['ALL', 'ANY'] as MatchMode[]).map((m) => (
                    <label key={m} className={draft.match === m ? 'on' : ''}>
                      <input type="radio" name="match" value={m} checked={draft.match === m} onChange={() => set({ match: m })} />
                      {m === 'ALL' ? 'All conditions' : 'Any condition'}
                    </label>
                  ))}
                </fieldset>
              </div>
              <p className="drawer-hint">
                {draft.conditions.length < 2
                  ? 'Add conditions to narrow down your leads.'
                  : draft.match === 'ALL' ? 'Leads must match every condition.' : 'Leads may match any one condition.'}
              </p>

              {fields.length === 0 ? (
                <p className="drawer-hint">Loading fields…</p>
              ) : draft.conditions.length === 0 ? (
                <div className="cond-empty">
                  <p>No conditions yet.</p>
                </div>
              ) : (
                <div className="cond-list">
                  {draft.conditions.map((c, i) => (
                    <div key={i} className="cond-item">
                      {i > 0 && <span className="cond-joiner">{draft.match === 'ALL' ? 'and' : 'or'}</span>}
                      <ConditionRow index={i} condition={c} fields={fields} error={errors[i]}
                        onChange={(nc) => updateCondition(i, nc)} onRemove={() => removeCondition(i)} />
                    </div>
                  ))}
                </div>
              )}

              <div className="cond-actions">
                <button type="button" className="btn btn-sm" onClick={addCondition} disabled={fields.length === 0 || draft.conditions.length >= 20}>
                  <Plus size={15} /> Add condition
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={!hasAnything}
                  onClick={() => { if (validDraft()) onSaveView(draft) }}>
                  <BookmarkPlus size={15} /> Save as view
                </button>
              </div>
            </section>
          </div>

          <footer className="drawer-foot">
            <button type="button" className="btn btn-ghost" disabled={!hasAnything}
              onClick={() => { setDraft({ ...EMPTY_FILTERS, q: draft.q }); setErrors({}) }}>
              Clear all
            </button>
            <div className="drawer-foot-right">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary">Apply filters</button>
            </div>
          </footer>
        </form>
    </Drawer>
  )
}
