import type {
  Activity, Dashboard, FilterCondition, FilterField, FollowUp, FollowUpStatus, Lead, LeadInput, LeadSource, LeadStage,
  MatchMode, Page, PipelineColumn, SavedView, User,
} from './types'

const TOKEN_KEY = 'leadflow.token'

/** Error thrown for any non-2xx response, carrying the backend's message and per-field errors. */
export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string>

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
  },
  set: (token: string) => {
    try { localStorage.setItem(TOKEN_KEY, token) } catch { /* storage unavailable */ }
  },
  clear: () => {
    try { localStorage.removeItem(TOKEN_KEY) } catch { /* storage unavailable */ }
  },
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }

  if (res.status === 401 && path !== '/auth/login') onUnauthorized()
  if (res.status === 204) return undefined as T

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(res.status, data?.message ?? `Request failed (${res.status})`, data?.fieldErrors ?? {})
  }
  return data as T
}

function qs(params: Record<string, string | number | undefined | null>) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') search.set(k, String(v))
  })
  const s = search.toString()
  return s ? `?${s}` : ''
}

export interface LeadQuery {
  q?: string
  stage?: LeadStage | ''
  ownerId?: number | string
  source?: LeadSource | ''
  page?: number
  size?: number
  sort?: string
  dir?: 'asc' | 'desc'
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('POST', '/auth/login', { email, password }),
  me: () => request<User>('GET', '/auth/me'),
  users: () => request<User[]>('GET', '/users'),

  leads: (query: LeadQuery) => request<Page<Lead>>('GET', `/leads${qs({ ...query })}`),
  /** Server-side search with quick + advanced filters; paging and sorting stay in the database. */
  searchLeads: (body: {
    q?: string; stage?: string; ownerId?: number; source?: string
    match: MatchMode; conditions: FilterCondition[]
    page: number; size: number; sort: string; dir: 'asc' | 'desc'
  }) => request<Page<Lead>>('POST', '/leads/search', body),
  filterFields: () => request<FilterField[]>('GET', '/leads/filter-fields'),

  savedViews: () => request<SavedView[]>('GET', '/saved-views'),
  createSavedView: (body: { name: string; isDefault: boolean; definition: SavedView['definition'] }) =>
    request<SavedView>('POST', '/saved-views', body),
  updateSavedView: (id: number, body: { name?: string; isDefault?: boolean }) =>
    request<SavedView>('PATCH', `/saved-views/${id}`, body),
  deleteSavedView: (id: number) => request<void>('DELETE', `/saved-views/${id}`),
  lead: (id: number) => request<Lead>('GET', `/leads/${id}`),
  createLead: (input: LeadInput) => request<Lead>('POST', '/leads', input),
  updateLead: (id: number, input: LeadInput) => request<Lead>('PUT', `/leads/${id}`, input),
  deleteLead: (id: number) => request<void>('DELETE', `/leads/${id}`),
  changeStage: (id: number, stage: LeadStage, lostReason?: string) =>
    request<Lead>('PATCH', `/leads/${id}/stage`, { stage, lostReason }),
  reassign: (id: number, ownerId: number) => request<Lead>('PATCH', `/leads/${id}/owner`, { ownerId }),
  activities: (id: number) => request<Activity[]>('GET', `/leads/${id}/activities`),

  leadFollowUps: (id: number) => request<FollowUp[]>('GET', `/leads/${id}/follow-ups`),
  createFollowUp: (leadId: number, input: { title: string; dueDate: string; assigneeId?: number }) =>
    request<FollowUp>('POST', `/leads/${leadId}/follow-ups`, input),
  followUps: (status?: FollowUpStatus) => request<FollowUp[]>('GET', `/follow-ups${qs({ status })}`),
  setFollowUpCompleted: (id: number, completed: boolean) =>
    request<FollowUp>('PATCH', `/follow-ups/${id}`, { completed }),
  /** Partial update: only the fields sent change (title / dueDate / assigneeId / completed). */
  updateFollowUp: (id: number, changes: { title?: string; dueDate?: string; assigneeId?: number; completed?: boolean }) =>
    request<FollowUp>('PATCH', `/follow-ups/${id}`, changes),
  deleteFollowUp: (id: number) => request<void>('DELETE', `/follow-ups/${id}`),

  dashboard: () => request<Dashboard>('GET', '/dashboard'),
  pipeline: (ownerId?: number | string) => request<PipelineColumn[]>('GET', `/pipeline${qs({ ownerId })}`),
}
