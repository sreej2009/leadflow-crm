import { X } from 'lucide-react'
import type { FilterField, LeadFilterState, User } from '../../api/types'
import { conditionLabel, quickLabel } from '../../lib/leadFilters'

/** "12 results" plus one removable chip per active filter, so it's clear why the list is narrowed. */
export function FilterSummary({ filters, fields, users, total, loading, onRemoveQuick, onRemoveCondition, onClearAll }: {
  filters: LeadFilterState
  fields: FilterField[]
  users: User[]
  total?: number
  loading: boolean
  onRemoveQuick: (key: 'q' | 'stage' | 'ownerId' | 'source') => void
  onRemoveCondition: (index: number) => void
  onClearAll: () => void
}) {
  const chips: { key: string; label: string; remove: () => void }[] = []
  if (filters.q) chips.push({ key: 'q', label: `Search: “${filters.q}”`, remove: () => onRemoveQuick('q') })
  if (filters.stage) chips.push({ key: 'stage', label: quickLabel.stage(filters.stage), remove: () => onRemoveQuick('stage') })
  if (filters.ownerId) {
    const owner = users.find((u) => String(u.id) === filters.ownerId)?.name ?? `#${filters.ownerId}`
    chips.push({ key: 'owner', label: `Owner: ${owner}`, remove: () => onRemoveQuick('ownerId') })
  }
  if (filters.source) chips.push({ key: 'source', label: quickLabel.source(filters.source), remove: () => onRemoveQuick('source') })
  filters.conditions.forEach((c, i) =>
    chips.push({ key: `c${i}`, label: conditionLabel(c, fields), remove: () => onRemoveCondition(i) }))

  if (chips.length === 0) return null

  return (
    <div className="filter-summary" aria-live="polite">
      <span className="filter-count num">
        {loading || total === undefined ? 'Searching…' : `${total.toLocaleString('en-IN')} result${total === 1 ? '' : 's'}`}
      </span>
      {filters.conditions.length > 1 && filters.match === 'ANY' && <span className="filter-match">matching any of</span>}
      <ul className="chips">
        {chips.map((c) => (
          <li key={c.key} className="chip">
            <span>{c.label}</span>
            <button type="button" onClick={c.remove} aria-label={`Remove filter ${c.label}`}><X size={13} /></button>
          </li>
        ))}
      </ul>
      <button type="button" className="chip-clear" onClick={onClearAll}>Clear all</button>
    </div>
  )
}
