/**
 * Leads table columns: which exist, the default order/visibility, and the user's saved layout.
 * The layout is a per-user, per-browser preference (localStorage); storage may be unavailable, so
 * every read/write is guarded and the default layout is always a valid fallback.
 */
export type LeadColumnId =
  | 'lead' | 'company' | 'email' | 'phone' | 'source' | 'stage' | 'value' | 'owner' | 'nextFollowUp' | 'created' | 'updated'

export interface LeadColumn {
  id: LeadColumnId
  label: string
  /** API sort field, when the column is sortable (must be in LeadController.SORTABLE). */
  sort?: string
  /** Header/cell class (also drives the phone card layout). */
  className: string
  /** Always visible (the lead name is the row's link). */
  locked?: boolean
}

export const LEAD_COLUMNS: LeadColumn[] = [
  { id: 'lead', label: 'Lead', sort: 'name', className: 'c-lead', locked: true },
  { id: 'company', label: 'Company', sort: 'company', className: 'c-company' },
  { id: 'email', label: 'Email', className: 'c-email' },
  { id: 'phone', label: 'Phone', className: 'c-phone' },
  { id: 'source', label: 'Source', className: 'c-source' },
  { id: 'stage', label: 'Stage', sort: 'stage', className: 'c-stage' },
  { id: 'value', label: 'Deal Value', sort: 'expectedValue', className: 'right c-value' },
  { id: 'owner', label: 'Owner', className: 'c-owner' },
  { id: 'nextFollowUp', label: 'Next Follow-up', className: 'c-fu' },
  { id: 'created', label: 'Created', sort: 'createdAt', className: 'c-date' },
  { id: 'updated', label: 'Updated', sort: 'updatedAt', className: 'c-date' },
]

export interface ColumnLayout {
  order: LeadColumnId[]
  hidden: LeadColumnId[]
}

export const DEFAULT_LAYOUT: ColumnLayout = {
  order: ['lead', 'company', 'email', 'phone', 'stage', 'value', 'owner', 'nextFollowUp', 'source', 'created', 'updated'],
  hidden: ['updated'],
}

const BY_ID = new Map(LEAD_COLUMNS.map((c) => [c.id, c]))
export const columnById = (id: LeadColumnId) => BY_ID.get(id)!

/** Drops unknown ids, appends columns added in later versions, never hides a locked column. */
export function normalizeLayout(raw: Partial<ColumnLayout> | null | undefined): ColumnLayout {
  const known = (ids: unknown) => (Array.isArray(ids) ? ids.filter((id): id is LeadColumnId => BY_ID.has(id)) : [])
  const order = [...new Set(known(raw?.order))]
  for (const id of DEFAULT_LAYOUT.order) if (!order.includes(id)) order.push(id)
  const hidden = [...new Set(known(raw?.hidden ?? DEFAULT_LAYOUT.hidden))].filter((id) => !BY_ID.get(id)!.locked)
  return { order, hidden }
}

const storageKey = (userId: number) => `leadflow.leadColumns.${userId}`

export function loadLayout(userId: number | undefined): ColumnLayout {
  if (userId === undefined) return DEFAULT_LAYOUT
  try {
    const raw = localStorage.getItem(storageKey(userId))
    return raw ? normalizeLayout(JSON.parse(raw)) : DEFAULT_LAYOUT
  } catch {
    return DEFAULT_LAYOUT
  }
}

export function saveLayout(userId: number | undefined, layout: ColumnLayout) {
  if (userId === undefined) return
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(layout))
  } catch { /* storage unavailable: the layout still applies for this visit */ }
}

export function isDefaultLayout(layout: ColumnLayout) {
  return JSON.stringify(layout.order) === JSON.stringify(DEFAULT_LAYOUT.order)
    && [...layout.hidden].sort().join() === [...DEFAULT_LAYOUT.hidden].sort().join()
}
