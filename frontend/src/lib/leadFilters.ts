import type { FilterCondition, FilterField, FilterOperator, LeadFilterState, LeadSource, LeadStage, SavedView } from '../api/types'
import { SOURCE_LABEL, STAGE_LABEL, money } from './format'

/*
 * Lead filter state lives in the URL so filtered lists survive reloads, back/forward and sharing.
 * Quick filters keep their original params (q, stage, ownerId, source); advanced filters add
 * `match` and `cond` (JSON). `view` records which saved/system view produced the current filters.
 */

export const EMPTY_FILTERS: LeadFilterState = { q: '', stage: '', ownerId: '', source: '', match: 'ALL', conditions: [] }

export function readFilters(params: URLSearchParams): LeadFilterState {
  let conditions: FilterCondition[] = []
  try {
    const parsed = JSON.parse(params.get('cond') ?? '[]')
    if (Array.isArray(parsed)) conditions = parsed.filter((c) => c && typeof c.field === 'string' && typeof c.operator === 'string')
  } catch { /* malformed URL: ignore advanced filters */ }
  return {
    q: params.get('q') ?? '',
    stage: (params.get('stage') ?? '') as LeadStage | '',
    ownerId: params.get('ownerId') ?? '',
    source: (params.get('source') ?? '') as LeadSource | '',
    match: params.get('match') === 'ANY' ? 'ANY' : 'ALL',
    conditions,
  }
}

/** Writes filter state into a copy of `params`, keeping sort/dir; resets paging. */
export function writeFilters(params: URLSearchParams, f: LeadFilterState, view?: string): URLSearchParams {
  const next = new URLSearchParams(params)
  const set = (k: string, v?: string) => (v ? next.set(k, v) : next.delete(k))
  set('q', f.q?.trim())
  set('stage', f.stage || undefined)
  set('ownerId', f.ownerId || undefined)
  set('source', f.source || undefined)
  set('match', f.conditions.length > 1 && f.match === 'ANY' ? 'ANY' : undefined)
  set('cond', f.conditions.length ? JSON.stringify(f.conditions.map(clean)) : undefined)
  set('view', view)
  next.delete('page')
  return next
}

function clean(c: FilterCondition): FilterCondition {
  const out: FilterCondition = { field: c.field, operator: c.operator }
  if (needsValue(c.operator) && c.value) out.value = c.value.trim()
  if (c.operator === 'BETWEEN' && c.value2) out.value2 = c.value2.trim()
  return out
}

/** Filters counted on the "Filters" button: quick filters + advanced conditions (search is shown separately). */
export function activeFilterCount(f: LeadFilterState) {
  return (f.stage ? 1 : 0) + (f.ownerId ? 1 : 0) + (f.source ? 1 : 0) + f.conditions.length
}

export const needsValue = (op: FilterOperator) => op !== 'IS_EMPTY' && op !== 'IS_NOT_EMPTY'

/** Returns an error per condition index (missing values etc.); empty object when all are valid. */
export function validateConditions(conditions: FilterCondition[], fields: FilterField[]): Record<number, string> {
  const errors: Record<number, string> = {}
  conditions.forEach((c, i) => {
    const field = fields.find((f) => f.field === c.field)
    if (!field) { errors[i] = 'Choose a field.'; return }
    if (!needsValue(c.operator)) return
    if (!c.value?.trim()) { errors[i] = field.type === 'ENUM' ? 'Choose a value.' : 'Enter a value.'; return }
    if (c.operator === 'BETWEEN') {
      if (!c.value2?.trim()) { errors[i] = 'Enter both values.'; return }
      const a = field.type === 'NUMBER' ? Number(c.value) : c.value
      const b = field.type === 'NUMBER' ? Number(c.value2) : c.value2
      if (a > b) errors[i] = 'The first value must be smaller than the second.'
    }
    if (field.type === 'NUMBER' && Number.isNaN(Number(c.value))) errors[i] = 'Enter a valid amount.'
  })
  return errors
}

export function newCondition(fields: FilterField[]): FilterCondition {
  const f = fields[0]
  return { field: f?.field ?? 'NAME', operator: f?.operators[0]?.value ?? 'CONTAINS', value: '' }
}

// ---------------------------------------------------------------- human-readable labels (chips)

const OP_TEXT: Partial<Record<FilterOperator, string>> = {
  CONTAINS: 'contains', NOT_CONTAINS: 'doesn’t contain', EQUALS: 'is', NOT_EQUALS: 'is not',
  STARTS_WITH: 'starts with', ENDS_WITH: 'ends with', IS: 'is', IS_NOT: 'is not',
  GT: '>', GTE: '≥', LT: '<', LTE: '≤', BETWEEN: 'between', BEFORE: 'before', AFTER: 'after',
  IS_EMPTY: 'is empty', IS_NOT_EMPTY: 'is set',
}

export function shortDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function valueLabel(field: FilterField | undefined, v: string) {
  if (!field) return v
  if (field.type === 'ENUM') return field.options.find((o) => o.value === v)?.label ?? v
  if (field.type === 'NUMBER') return money(Number(v))
  if (field.type === 'DATE') return shortDate(v)
  return `“${v}”`
}

export function conditionLabel(c: FilterCondition, fields: FilterField[]) {
  const field = fields.find((f) => f.field === c.field)
  const name = field?.label ?? c.field
  const op = OP_TEXT[c.operator] ?? c.operator
  if (!needsValue(c.operator)) return `${name} ${op}`
  if (c.operator === 'BETWEEN') return `${name} between ${valueLabel(field, c.value ?? '')} and ${valueLabel(field, c.value2 ?? '')}`
  if (field?.type === 'ENUM' && c.operator === 'IS') return `${name}: ${valueLabel(field, c.value ?? '')}`
  return `${name} ${op} ${valueLabel(field, c.value ?? '')}`
}

export const quickLabel = {
  stage: (s: LeadStage) => `Stage: ${STAGE_LABEL[s]}`,
  source: (s: LeadSource) => `Source: ${SOURCE_LABEL[s]}`,
}

// ---------------------------------------------------------------- views

export function fromSavedView(v: SavedView): LeadFilterState {
  const d = v.definition
  return {
    q: d.q ?? '',
    stage: d.stage ?? '',
    ownerId: d.ownerId != null ? String(d.ownerId) : '',
    source: d.source ?? '',
    match: d.match ?? 'ALL',
    conditions: d.conditions ?? [],
  }
}

export function toViewDefinition(f: LeadFilterState): SavedView['definition'] {
  return {
    q: f.q?.trim() || null,
    stage: f.stage || null,
    ownerId: f.ownerId ? Number(f.ownerId) : null,
    source: f.source || null,
    match: f.match,
    conditions: f.conditions.map(clean),
  }
}

export interface SystemView {
  id: string
  name: string
  description: string
  /** Only meaningful for admins (a rep's list is already "their" leads). */
  adminOnly?: boolean
  /** Built at click time from the signed-in user, so views like "My leads" are never hard-coded. */
  build: (ctx: { userId: number }) => LeadFilterState
}

/** Built-in views. Each is a real query on existing fields, not a placeholder. */
export const SYSTEM_VIEWS: SystemView[] = [
  { id: 'all', name: 'All leads', description: 'No filters', build: () => ({ ...EMPTY_FILTERS }) },
  {
    id: 'mine', name: 'My leads', description: 'Leads you own', adminOnly: true,
    build: ({ userId }) => ({ ...EMPTY_FILTERS, ownerId: String(userId) }),
  },
  { id: 'new', name: 'New leads', description: 'Stage is New', build: () => ({ ...EMPTY_FILTERS, stage: 'NEW' }) },
  {
    id: 'today', name: 'Follow-up today', description: 'A follow-up is due today',
    build: () => ({ ...EMPTY_FILTERS, conditions: [{ field: 'FOLLOW_UP_STATUS', operator: 'IS', value: 'DUE_TODAY' }] }),
  },
  {
    id: 'overdue', name: 'Overdue leads', description: 'A follow-up is overdue',
    build: () => ({ ...EMPTY_FILTERS, conditions: [{ field: 'FOLLOW_UP_STATUS', operator: 'IS', value: 'OVERDUE' }] }),
  },
  { id: 'won', name: 'Won leads', description: 'Closed as Won', build: () => ({ ...EMPTY_FILTERS, stage: 'WON' }) },
  { id: 'lost', name: 'Lost leads', description: 'Closed as Lost', build: () => ({ ...EMPTY_FILTERS, stage: 'LOST' }) },
]
